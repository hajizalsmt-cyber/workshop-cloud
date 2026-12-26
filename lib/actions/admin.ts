"use server";

import { revalidatePath } from "next/cache";
import { requireProfile } from "@/lib/auth";
import { arabicError } from "@/lib/errors";
import { optionalText, text } from "@/lib/format";
import {
  hasPermission,
  isPermissionKey,
  PERMISSION_DENIED_MESSAGES,
  type PermissionKey,
} from "@/lib/permissions";
import { createAdminClient } from "@/lib/supabase/admin";
import type { AppSupabaseClient } from "@/lib/supabase/server";
import { extensionForMime, isFileLike, MAX_LOGO_BYTES } from "@/lib/upload";
import type { Role, SerializedActionResult } from "@/lib/types";

const ROLES: Role[] = ["sales", "technician", "supervisor", "admin"];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function refreshApp() {
  revalidatePath("/", "layout");
}

function denied(key: PermissionKey): SerializedActionResult {
  return { ok: false, error: PERMISSION_DENIED_MESSAGES[key] };
}

async function logAdminAction(
  supabase: AppSupabaseClient,
  actorId: string,
  action: string,
  details: Record<string, unknown>,
) {
  const { error } = await supabase.from("audit_logs").insert({
    job_id: null,
    actor_id: actorId,
    action,
    details,
  });
  if (error) console.error(`audit log (${action}) failed:`, error.message);
}

function publicOrgAssetPath(url: string | null | undefined): string | null {
  if (!url) return null;
  const marker = "/storage/v1/object/public/org-assets/";
  const idx = url.indexOf(marker);
  if (idx === -1) return null;
  const path = url.slice(idx + marker.length).split("?")[0];
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}

// =============================================================================
// إعدادات المؤسسة (الاسم، الهاتف، العنوان، الرقم الضريبي، الشعار)
// =============================================================================
export async function saveOrgSettingsAction(
  _prevState: SerializedActionResult,
  formData: FormData,
): Promise<SerializedActionResult> {
  const { supabase, profile, permissions } = await requireProfile();
  if (!hasPermission(permissions, "settings.manage")) return denied("settings.manage");

  const orgName = text(formData.get("org_name"));
  const phone = optionalText(formData.get("phone"));
  const address = optionalText(formData.get("address"));
  const taxNumber = optionalText(formData.get("tax_number"));
  const removeLogo = text(formData.get("remove_logo")) === "1";

  if (orgName.length < 2) return { ok: false, error: "اسم المؤسسة مطلوب (حرفان على الأقل)." };
  if (orgName.length > 160) return { ok: false, error: "اسم المؤسسة طويل جداً." };

  const logoEntry = formData.get("logo");
  const logoFile = isFileLike(logoEntry) && logoEntry.size > 0 ? logoEntry : null;

  if (logoFile) {
    if (!extensionForMime(logoFile.type))
      return { ok: false, error: "شعار المؤسسة يجب أن يكون بصيغة JPG أو PNG أو WEBP." };
    if (logoFile.size > MAX_LOGO_BYTES)
      return { ok: false, error: "حجم الشعار أكبر من الحد المسموح (3 م.ب)." };
  }

  const { data: existingRow } = await supabase
    .from("organization_settings")
    .select("*")
    .eq("id", 1)
    .maybeSingle();
  const existing = existingRow as { logo_url: string | null } | null;

  let logoUrl: string | null = removeLogo ? null : (existing?.logo_url ?? null);
  let newlyUploadedPath: string | null = null;

  if (logoFile) {
    const ext = extensionForMime(logoFile.type);
    if (!ext) return { ok: false, error: "نوع ملف الشعار غير مدعوم." };
    const path = `logo-${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
    const buffer = await logoFile.arrayBuffer();
    const { error: uploadError } = await supabase.storage.from("org-assets").upload(path, buffer, {
      contentType: logoFile.type,
      upsert: false,
      cacheControl: "3600",
    });
    if (uploadError) return { ok: false, error: `تعذر رفع الشعار: ${arabicError(uploadError)}` };

    const { data: publicUrlData } = supabase.storage.from("org-assets").getPublicUrl(path);
    logoUrl = publicUrlData.publicUrl;
    newlyUploadedPath = path;
  }

  const { error } = await supabase.from("organization_settings").upsert(
    {
      id: 1,
      org_name: orgName,
      phone,
      address,
      tax_number: taxNumber,
      logo_url: logoUrl,
    },
    { onConflict: "id" },
  );

  if (error) {
    if (newlyUploadedPath) {
      await supabase.storage.from("org-assets").remove([newlyUploadedPath]);
    }
    return { ok: false, error: arabicError(error) };
  }

  // حذف الشعار القديم من التخزين بعد نجاح الحفظ (اختياري ولا يعطل العملية)
  const oldPath = publicOrgAssetPath(existing?.logo_url);
  if (oldPath && oldPath !== newlyUploadedPath && (logoFile || removeLogo)) {
    await supabase.storage.from("org-assets").remove([oldPath]);
  }

  await logAdminAction(supabase, profile.id, "org_settings_updated", {
    org_name: orgName,
    phone,
    address,
    tax_number: taxNumber,
    logo_changed: Boolean(logoFile) || removeLogo,
  });

  refreshApp();
  return { ok: true, message: "تم حفظ إعدادات المؤسسة بنجاح." };
}

// =============================================================================
// أنواع الأعمال (إضافة / تعديل / تعطيل / حذف)
// =============================================================================
export async function addWorkTypeAction(
  _prevState: SerializedActionResult,
  formData: FormData,
): Promise<SerializedActionResult> {
  const { supabase, profile, permissions } = await requireProfile();
  if (!hasPermission(permissions, "work_types.manage")) return denied("work_types.manage");
  const name = text(formData.get("name"));
  if (name.length < 2) return { ok: false, error: "اسم نوع العمل مطلوب (حرفان على الأقل)." };
  if (name.length > 120) return { ok: false, error: "اسم نوع العمل طويل جداً." };

  const { data: inserted, error } = await supabase
    .from("work_types")
    .insert({ name, is_active: true })
    .select("id, name")
    .single();
  if (error || !inserted) return { ok: false, error: arabicError(error) };

  const row = inserted as { id: string; name: string };
  await logAdminAction(supabase, profile.id, "work_type_added", { id: row.id, name: row.name });

  refreshApp();
  return { ok: true, message: `تمت إضافة نوع العمل «${row.name}».` };
}

export async function updateWorkTypeAction(
  _prevState: SerializedActionResult,
  formData: FormData,
): Promise<SerializedActionResult> {
  const { supabase, profile, permissions } = await requireProfile();
  if (!hasPermission(permissions, "work_types.manage")) return denied("work_types.manage");
  const id = text(formData.get("id"));
  const name = text(formData.get("name"));

  if (!UUID_RE.test(id)) return { ok: false, error: "نوع العمل غير موجود." };
  if (name.length < 2) return { ok: false, error: "اسم نوع العمل مطلوب (حرفان على الأقل)." };
  if (name.length > 120) return { ok: false, error: "اسم نوع العمل طويل جداً." };

  const { data: updated, error } = await supabase
    .from("work_types")
    .update({ name })
    .eq("id", id)
    .select("id, name");
  if (error) return { ok: false, error: arabicError(error) };
  if (!updated || updated.length === 0) return { ok: false, error: "تعذر تعديل نوع العمل." };

  await logAdminAction(supabase, profile.id, "work_type_updated", { id, name });

  refreshApp();
  return { ok: true, message: "تم تعديل نوع العمل." };
}

export async function toggleWorkTypeAction(
  _prevState: SerializedActionResult,
  formData: FormData,
): Promise<SerializedActionResult> {
  const { supabase, profile, permissions } = await requireProfile();
  if (!hasPermission(permissions, "work_types.manage")) return denied("work_types.manage");
  const id = text(formData.get("id"));
  const nextActive = text(formData.get("next_active")) === "true";

  if (!UUID_RE.test(id)) return { ok: false, error: "نوع العمل غير موجود." };

  const { data: updated, error } = await supabase
    .from("work_types")
    .update({ is_active: nextActive })
    .eq("id", id)
    .select("id, name");
  if (error) return { ok: false, error: arabicError(error) };
  if (!updated || updated.length === 0) return { ok: false, error: "تعذر تحديث حالة نوع العمل." };

  await logAdminAction(supabase, profile.id, "work_type_updated", {
    id,
    is_active: nextActive,
  });

  refreshApp();
  return { ok: true, message: nextActive ? "تم تفعيل نوع العمل." : "تم تعطيل نوع العمل." };
}

export async function deleteWorkTypeAction(
  _prevState: SerializedActionResult,
  formData: FormData,
): Promise<SerializedActionResult> {
  const { supabase, profile, permissions } = await requireProfile();
  if (!hasPermission(permissions, "work_types.manage")) return denied("work_types.manage");
  const id = text(formData.get("id"));
  if (!UUID_RE.test(id)) return { ok: false, error: "نوع العمل غير موجود." };

  const { data: deleted, error } = await supabase
    .from("work_types")
    .delete()
    .eq("id", id)
    .select("id, name");
  if (error) return { ok: false, error: arabicError(error) };
  if (!deleted || deleted.length === 0) return { ok: false, error: "تعذر حذف نوع العمل." };

  const row = deleted[0] as { id: string; name: string };
  await logAdminAction(supabase, profile.id, "work_type_deleted", { id: row.id, name: row.name });

  refreshApp();
  return { ok: true, message: `تم حذف نوع العمل «${row.name}».` };
}

// =============================================================================
// المستخدمون والأدوار
// =============================================================================
export async function updateUserAction(
  _prevState: SerializedActionResult,
  formData: FormData,
): Promise<SerializedActionResult> {
  const { supabase, profile, permissions } = await requireProfile();
  if (!hasPermission(permissions, "users.manage")) return denied("users.manage");
  const userId = text(formData.get("user_id"));
  const fullName = text(formData.get("full_name"));
  const phone = optionalText(formData.get("phone"));
  const role = text(formData.get("role")) as Role;

  if (!UUID_RE.test(userId)) return { ok: false, error: "المستخدم غير موجود." };
  if (fullName.length < 2) return { ok: false, error: "اسم المستخدم مطلوب." };
  if (!ROLES.includes(role)) return { ok: false, error: "الدور المحدد غير صالح." };

  // منع المستخدم من تغيير دوره بنفسه (يمنعه المشغّل في قاعدة البيانات أيضاً)
  if (userId === profile.id && role !== profile.role)
    return { ok: false, error: "لا يمكنك تغيير دورك الحالي بنفسك." };

  const { data: updated, error } = await supabase
    .from("profiles")
    .update({ full_name: fullName, phone, role })
    .eq("id", userId)
    .select("id");

  if (error) return { ok: false, error: arabicError(error) };
  if (!updated || updated.length === 0) return { ok: false, error: "تعذر تحديث المستخدم." };

  await logAdminAction(supabase, profile.id, "user_role_updated", {
    user_id: userId,
    full_name: fullName,
    role,
  });

  refreshApp();
  return { ok: true, message: "تم تحديث بيانات المستخدم ودوره." };
}

export async function createUserAction(
  _prevState: SerializedActionResult,
  formData: FormData,
): Promise<SerializedActionResult> {
  const { supabase, profile, permissions } = await requireProfile();
  if (!hasPermission(permissions, "users.manage")) return denied("users.manage");
  const fullName = text(formData.get("full_name"));
  const email = text(formData.get("email")).toLowerCase();
  const phone = optionalText(formData.get("phone"));
  const role = text(formData.get("role")) as Role;
  const password = String(formData.get("password") ?? "");

  if (fullName.length < 2) return { ok: false, error: "اسم المستخدم مطلوب." };
  if (!EMAIL_RE.test(email)) return { ok: false, error: "البريد الإلكتروني غير صالح." };
  if (!ROLES.includes(role)) return { ok: false, error: "الدور المحدد غير صالح." };
  if (password.length < 8) return { ok: false, error: "كلمة المرور يجب أن تكون 8 أحرف على الأقل." };

  const adminClient = createAdminClient();
  if (!adminClient) {
    return {
      ok: false,
      error:
        "إنشاء مستخدم جديد يتطلب إضافة SUPABASE_SERVICE_ROLE_KEY إلى متغيرات البيئة (ملف .env.local). يمكنك تعديل أدوار المستخدمين الحاليين دون هذا المفتاح.",
    };
  }

  const { data: created, error: createError } = await adminClient.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    // لا نمرّر الهاتف إلى Supabase Auth (لتجنّب التحقق عبر SMS)؛ يُحفظ في الملف الشخصي فقط.
    user_metadata: { full_name: fullName, phone: phone ?? null },
  });
  // تعيد supabase-js النتيجة بالشكل { data: { user }, error }
  const newUser = created?.user ?? null;
  if (createError || !newUser)
    return { ok: false, error: createError ? arabicError(createError) : "تعذر إنشاء المستخدم، حاول مرة أخرى." };

  const newUserId = newUser.id;
  const { error: profileError } = await supabase
    .from("profiles")
    .update({ full_name: fullName, phone, role })
    .eq("id", newUserId);

  if (profileError) {
    await adminClient.auth.admin.deleteUser(newUserId);
    return { ok: false, error: `تعذر إعداد الملف الشخصي: ${arabicError(profileError)}` };
  }

  await logAdminAction(supabase, profile.id, "user_created", {
    user_id: newUserId,
    email,
    full_name: fullName,
    role,
  });

  refreshApp();
  return { ok: true, message: `تم إنشاء حساب «${fullName}» بدور ${role}.` };
}

// =============================================================================
// الصلاحيات والأدوار (مصفوفة الصلاحيات × الأدوار)
// =============================================================================
export async function saveRolePermissionsAction(
  _prevState: SerializedActionResult,
  formData: FormData,
): Promise<SerializedActionResult> {
  const { supabase, profile, permissions } = await requireProfile();
  if (!hasPermission(permissions, "permissions.manage")) return denied("permissions.manage");

  const [catalogRes, currentRes] = await Promise.all([
    supabase.from("permissions").select("key").order("sort_order", { ascending: true }),
    supabase.from("role_permissions").select("role, permission_key, allowed"),
  ]);

  const catalogKeys = ((catalogRes.data ?? []) as Array<{ key: string }>)
    .map((row) => row.key)
    .filter(isPermissionKey);

  const current = new Map<string, boolean>();
  ((currentRes.data ?? []) as Array<{ role: string; permission_key: string; allowed: boolean }>).forEach(
    (row) => current.set(`${row.role}|${row.permission_key}`, row.allowed),
  );

  const desired = new Set<string>();
  for (const role of ROLES) {
    for (const key of catalogKeys) {
      if (text(formData.get(`perm|${role}|${key}`)) === "1") {
        desired.add(`${role}|${key}`);
      }
    }
  }
  // حماية إضافية: صلاحية إدارة الصلاحيات تبقى مفعّلة دائماً لدور الإدارة
  desired.add("admin|permissions.manage");

  const changes: Array<{ role: Role; permission_key: string; allowed: boolean }> = [];
  for (const role of ROLES) {
    for (const key of catalogKeys) {
      const want = desired.has(`${role}|${key}`);
      const have = current.get(`${role}|${key}`) ?? false;
      if (want !== have) {
        changes.push({ role, permission_key: key, allowed: want });
      }
    }
  }

  if (changes.length === 0) {
    return { ok: true, message: "لم تتغير أي صلاحية." };
  }

  const { error } = await supabase
    .from("role_permissions")
    .upsert(changes, { onConflict: "role,permission_key" });
  if (error) return { ok: false, error: arabicError(error) };

  await logAdminAction(supabase, profile.id, "role_permissions_updated", { changes });

  refreshApp();
  return { ok: true, message: "تم حفظ الصلاحيات بنجاح." };
}
