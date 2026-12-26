"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireProfile } from "@/lib/auth";
import { arabicError } from "@/lib/errors";
import {
  formatCurrency,
  numeric,
  optionalNumeric,
  optionalText,
  parseRiyadhDateTimeInput,
  sumNumbers,
  text,
  todayISO,
} from "@/lib/format";
import {
  canEditFieldwork,
  hasPermission,
  PERMISSION_DENIED_MESSAGES,
  type PermissionKey,
} from "@/lib/permissions";
import { roleHome } from "@/lib/roles";
import { PAYMENT_METHODS, PAYMENT_METHOD_LABELS } from "@/lib/constants";
import {
  collectImageFiles,
  extensionForMime,
  MAX_RECEIPT_BYTES,
  uploadJobPhotos,
} from "@/lib/upload";
import type {
  JobStatus,
  PaymentMethod,
  PaymentType,
  PhotoType,
  SerializedActionResult,
  StageStatus,
} from "@/lib/types";

const STAGE_STATUSES: StageStatus[] = ["pending", "in_progress", "done"];
const PAYMENT_TYPES: PaymentType[] = ["deposit", "partial", "final"];
const PHOTO_TYPES: PhotoType[] = ["site", "before", "after"];
const FIELD_PHOTO_TYPES: PhotoType[] = ["before", "after"];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function refreshApp() {
  revalidatePath("/", "layout");
}

function denied(key: PermissionKey): SerializedActionResult {
  return { ok: false, error: PERMISSION_DENIED_MESSAGES[key] };
}

// =============================================================================
// إنشاء طلب جديد
// =============================================================================
export async function createJobAction(
  _prevState: SerializedActionResult,
  formData: FormData,
): Promise<SerializedActionResult> {
  const { supabase, profile, permissions } = await requireProfile();
  if (!hasPermission(permissions, "jobs.create")) return denied("jobs.create");

  const customerName = text(formData.get("customer_name"));
  const customerPhone = text(formData.get("customer_phone"));
  const workTypeId = text(formData.get("work_type_id"));
  const initialDimensions = text(formData.get("initial_dimensions"));
  const notes = optionalText(formData.get("notes"));
  const dueDate = optionalText(formData.get("due_date"));
  const budget = optionalNumeric(formData.get("budget"));

  if (customerName.length < 2) return { ok: false, error: "يرجى إدخال اسم العميل." };
  if (customerPhone.replace(/\D/g, "").length < 7)
    return { ok: false, error: "يرجى إدخال رقم جوال صحيح للعميل." };
  if (!UUID_RE.test(workTypeId)) return { ok: false, error: "يرجى اختيار نوع العمل." };
  if (initialDimensions.length < 2) return { ok: false, error: "يرجى إدخال المقاسات الأولية." };
  if (budget !== null && budget < 0) return { ok: false, error: "الميزانية لا يمكن أن تكون سالبة." };
  if (dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(dueDate))
    return { ok: false, error: "تاريخ التسليم غير صالح." };
  if (dueDate && dueDate < todayISO())
    return { ok: false, error: "تاريخ التسليم يجب أن يكون اليوم أو بعده." };

  const filesResult = collectImageFiles(formData, "site_photos", 8);
  if (filesResult.error) return { ok: false, error: filesResult.error };

  if (filesResult.files.length > 0 && !hasPermission(permissions, "photos.site")) {
    return denied("photos.site");
  }

  // التأكد من أن نوع العمل نشط ومتاح
  const { data: workType } = await supabase
    .from("work_types")
    .select("id")
    .eq("id", workTypeId)
    .eq("is_active", true)
    .maybeSingle();
  if (!workType) return { ok: false, error: "نوع العمل المختار غير متاح أو تم تعطيله." };

  const { data: inserted, error } = await supabase
    .from("jobs")
    .insert({
      customer_name: customerName,
      customer_phone: customerPhone,
      work_type_id: workTypeId,
      initial_dimensions: initialDimensions,
      budget,
      notes,
      due_date: dueDate,
      created_by: profile.id,
      status: "new",
    })
    .select("id")
    .single();

  if (error || !inserted) return { ok: false, error: arabicError(error) };
  const jobId = String((inserted as { id: string }).id);

  let hadFailures = false;
  if (filesResult.files.length > 0) {
    const upload = await uploadJobPhotos(supabase, {
      jobId,
      files: filesResult.files,
      photoType: "site",
      userId: profile.id,
    });
    hadFailures = upload.failed > 0;
  }

  refreshApp();

  // قد لا يملك المنشئ صلاحية رؤية الطلب إن مُنعت عنه view_own/view_all
  const canViewCreated =
    hasPermission(permissions, "jobs.view_all") ||
    hasPermission(permissions, "jobs.view_own") ||
    hasPermission(permissions, "jobs.create");

  if (!canViewCreated) {
    redirect(roleHome(profile.role));
  }
  redirect(hadFailures ? `/jobs/${jobId}?warning=photos` : `/jobs/${jobId}`);
}

// =============================================================================
// تعديل بيانات الطلب الأساسية
// =============================================================================
export async function updateJobDetailsAction(
  _prevState: SerializedActionResult,
  formData: FormData,
): Promise<SerializedActionResult> {
  const { supabase, permissions } = await requireProfile();
  if (!hasPermission(permissions, "jobs.edit")) return denied("jobs.edit");

  const jobId = text(formData.get("job_id"));
  const customerName = text(formData.get("customer_name"));
  const customerPhone = text(formData.get("customer_phone"));
  const workTypeId = text(formData.get("work_type_id"));
  const initialDimensions = text(formData.get("initial_dimensions"));
  const notes = optionalText(formData.get("notes"));
  const dueDate = optionalText(formData.get("due_date"));
  const budget = optionalNumeric(formData.get("budget"));

  if (!UUID_RE.test(jobId)) return { ok: false, error: "طلب غير صالح." };
  if (customerName.length < 2) return { ok: false, error: "يرجى إدخال اسم العميل." };
  if (customerPhone.replace(/\D/g, "").length < 7)
    return { ok: false, error: "يرجى إدخال رقم جوال صحيح للعميل." };
  if (!UUID_RE.test(workTypeId)) return { ok: false, error: "يرجى اختيار نوع العمل." };
  if (initialDimensions.length < 2) return { ok: false, error: "يرجى إدخال المقاسات الأولية." };
  if (budget !== null && budget < 0) return { ok: false, error: "الميزانية لا يمكن أن تكون سالبة." };
  if (dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(dueDate))
    return { ok: false, error: "تاريخ التسليم غير صالح." };

  const { data: jobRow } = await supabase
    .from("jobs")
    .select("id, work_type_id")
    .eq("id", jobId)
    .maybeSingle();
  if (!jobRow) return { ok: false, error: "الطلب غير موجود أو لا تملك صلاحية الوصول إليه." };
  const currentWorkTypeId = String((jobRow as { work_type_id: string }).work_type_id);

  // نوع العمل يجب أن يكون نشطاً أو هو النوع الحالي للطلب (حتى يمكن إبقاؤه)
  const { data: workType } = await supabase
    .from("work_types")
    .select("id, is_active")
    .eq("id", workTypeId)
    .maybeSingle();
  const selectedType = workType as { id: string; is_active: boolean } | null;
  if (!selectedType || (!selectedType.is_active && selectedType.id !== currentWorkTypeId)) {
    return { ok: false, error: "نوع العمل المختار غير متاح أو تم تعطيله." };
  }

  const { data: updated, error } = await supabase
    .from("jobs")
    .update({
      customer_name: customerName,
      customer_phone: customerPhone,
      work_type_id: workTypeId,
      initial_dimensions: initialDimensions,
      budget,
      notes,
      due_date: dueDate,
    })
    .eq("id", jobId)
    .select("id");

  if (error) return { ok: false, error: arabicError(error) };
  if (!updated || updated.length === 0)
    return { ok: false, error: "تعذر تحديث بيانات الطلب. تحقق من الصلاحيات." };

  refreshApp();
  return { ok: true, message: "تم حفظ تعديلات الطلب بنجاح." };
}

// =============================================================================
// مراحل التنفيذ
// =============================================================================
export async function addStageAction(
  _prevState: SerializedActionResult,
  formData: FormData,
): Promise<SerializedActionResult> {
  const { supabase, profile, permissions } = await requireProfile();
  if (!hasPermission(permissions, "stages.manage")) return denied("stages.manage");

  const jobId = text(formData.get("job_id"));
  const stageName = text(formData.get("stage_name"));
  const status = text(formData.get("status")) as StageStatus;
  const notes = optionalText(formData.get("notes"));

  if (!UUID_RE.test(jobId)) return { ok: false, error: "طلب غير صالح." };
  if (stageName.length < 2) return { ok: false, error: "يرجى إدخال اسم المرحلة." };
  if (!STAGE_STATUSES.includes(status)) return { ok: false, error: "حالة المرحلة غير صالحة." };

  const { error } = await supabase.from("job_stages").insert({
    job_id: jobId,
    stage_name: stageName,
    status,
    notes,
    updated_by: profile.id,
  });
  if (error) return { ok: false, error: arabicError(error) };

  refreshApp();
  return { ok: true, message: "تمت إضافة المرحلة." };
}

export async function updateStageAction(
  _prevState: SerializedActionResult,
  formData: FormData,
): Promise<SerializedActionResult> {
  const { supabase, profile, permissions } = await requireProfile();
  if (!hasPermission(permissions, "stages.manage")) return denied("stages.manage");

  const stageId = text(formData.get("stage_id"));
  const jobId = text(formData.get("job_id"));
  const status = text(formData.get("status")) as StageStatus;
  const notes = optionalText(formData.get("notes"));

  if (!UUID_RE.test(stageId) || !UUID_RE.test(jobId)) return { ok: false, error: "بيانات غير صالحة." };
  if (!STAGE_STATUSES.includes(status)) return { ok: false, error: "حالة المرحلة غير صالحة." };

  const { data: updated, error } = await supabase
    .from("job_stages")
    .update({ status, notes, updated_by: profile.id })
    .eq("id", stageId)
    .eq("job_id", jobId)
    .select("id");

  if (error) return { ok: false, error: arabicError(error) };
  if (!updated || updated.length === 0)
    return { ok: false, error: "تعذر تحديث المرحلة. تأكد من أن الطلب قيد التنفيذ وأن لديك الصلاحية." };

  refreshApp();
  return { ok: true, message: "تم تحديث المرحلة." };
}

// =============================================================================
// تسجيل صرف الخامات
// =============================================================================
export async function addMaterialAction(
  _prevState: SerializedActionResult,
  formData: FormData,
): Promise<SerializedActionResult> {
  const { supabase, profile, permissions } = await requireProfile();
  if (!hasPermission(permissions, "materials.manage")) return denied("materials.manage");

  const jobId = text(formData.get("job_id"));
  const itemName = text(formData.get("item_name"));
  const estimatedQty = numeric(formData.get("estimated_qty"));
  const actualQty = numeric(formData.get("actual_qty"));
  const unit = text(formData.get("unit")) || "وحدة";
  const cost = numeric(formData.get("cost"));

  if (!UUID_RE.test(jobId)) return { ok: false, error: "طلب غير صالح." };
  if (itemName.length < 2) return { ok: false, error: "يرجى إدخال اسم الخامة." };
  if (estimatedQty < 0 || actualQty < 0 || cost < 0)
    return { ok: false, error: "الكميات والتكلفة لا يمكن أن تكون سالبة." };

  const { error } = await supabase.from("materials_usage").insert({
    job_id: jobId,
    item_name: itemName,
    estimated_qty: estimatedQty,
    actual_qty: actualQty,
    unit,
    cost,
    recorded_by: profile.id,
  });
  if (error) return { ok: false, error: arabicError(error) };

  refreshApp();
  return { ok: true, message: "تم تسجيل صرف الخامة." };
}

export async function deleteMaterialAction(
  _prevState: SerializedActionResult,
  formData: FormData,
): Promise<SerializedActionResult> {
  const { supabase, permissions } = await requireProfile();
  if (!hasPermission(permissions, "materials.manage")) return denied("materials.manage");

  const materialId = text(formData.get("material_id"));
  const jobId = text(formData.get("job_id"));
  if (!UUID_RE.test(materialId) || !UUID_RE.test(jobId)) return { ok: false, error: "بيانات غير صالحة." };

  const { data: deleted, error } = await supabase
    .from("materials_usage")
    .delete()
    .eq("id", materialId)
    .eq("job_id", jobId)
    .select("id");

  if (error) return { ok: false, error: arabicError(error) };
  if (!deleted || deleted.length === 0)
    return { ok: false, error: "تعذر حذف السجل. قد لا تكون لديك صلاحية التعديل في هذه المرحلة." };

  refreshApp();
  return { ok: true, message: "تم حذف سجل الخامة." };
}

// =============================================================================
// رفع الصور (صور الموقع site / صور قبل وبعد before, after)
// =============================================================================
export async function uploadJobPhotosAction(
  _prevState: SerializedActionResult,
  formData: FormData,
): Promise<SerializedActionResult> {
  const { supabase, profile, permissions } = await requireProfile();
  const jobId = text(formData.get("job_id"));
  const photoType = text(formData.get("photo_type")) as PhotoType;

  if (!UUID_RE.test(jobId)) return { ok: false, error: "طلب غير صالح." };
  if (!PHOTO_TYPES.includes(photoType)) return { ok: false, error: "نوع الصورة غير صالح." };

  const isSite = photoType === "site";
  const requiredPermission: PermissionKey = isSite ? "photos.site" : "photos.upload";
  if (!hasPermission(permissions, requiredPermission)) return denied(requiredPermission);

  const filesResult = collectImageFiles(formData, "photos", 8);
  if (filesResult.error) return { ok: false, error: filesResult.error };
  if (filesResult.files.length === 0) return { ok: false, error: "يرجى اختيار صورة واحدة على الأقل." };

  const { data: jobRow } = await supabase
    .from("jobs")
    .select("assigned_technician_id, status")
    .eq("id", jobId)
    .maybeSingle();
  if (!jobRow) return { ok: false, error: "الطلب غير موجود أو لا تملك صلاحية الوصول إليه." };
  const job = jobRow as { assigned_technician_id: string | null; status: JobStatus };

  if (!FIELD_PHOTO_TYPES.includes(photoType)) {
    // صور الموقع: يكفي أن الطلب مرئي للمستخدم (تم التحقق عبر RLS) وصلاحية photos.site
  } else {
    if (
      job.assigned_technician_id !== profile.id &&
      !hasPermission(permissions, "jobs.view_all")
    ) {
      return { ok: false, error: "هذا الطلب غير مسند إليك." };
    }
    const allowed = canEditFieldwork(permissions, "photos.upload", {
      status: job.status,
      assignedTechnicianId: job.assigned_technician_id,
      userId: profile.id,
    });
    if (!allowed) {
      return { ok: false, error: "لا يمكن رفع الصور إلا أثناء تنفيذ الطلب." };
    }
  }

  const result = await uploadJobPhotos(supabase, {
    jobId,
    files: filesResult.files,
    photoType,
    userId: profile.id,
  });

  if (result.uploaded === 0 && result.failed > 0) {
    return { ok: false, error: `تعذر رفع الصور: ${arabicError(result.firstError)}` };
  }

  refreshApp();
  return {
    ok: true,
    message:
      result.failed > 0
        ? `تم رفع ${result.uploaded} صورة، وتعذر رفع ${result.failed} صورة.`
        : `تم رفع ${result.uploaded} صورة بنجاح.`,
  };
}

// =============================================================================
// طلب إغلاق الطلب (يشترط وجود صور قبل وبعد — يُتحقق منه في قاعدة البيانات أيضاً)
// =============================================================================
export async function requestClosureAction(
  _prevState: SerializedActionResult,
  formData: FormData,
): Promise<SerializedActionResult> {
  const { supabase, permissions } = await requireProfile();
  if (!hasPermission(permissions, "jobs.request_closure")) return denied("jobs.request_closure");

  const jobId = text(formData.get("job_id"));
  if (!UUID_RE.test(jobId)) return { ok: false, error: "طلب غير صالح." };

  const { error } = await supabase.rpc("request_job_closure", { p_job_id: jobId });
  if (error) return { ok: false, error: arabicError(error) };

  refreshApp();
  return { ok: true, message: "تم إرسال طلب الإغلاق إلى المشرف للمراجعة." };
}

// =============================================================================
// اعتماد المقاسات النهائية وإسناد الفني
// =============================================================================
export async function supervisorSetupJobAction(
  _prevState: SerializedActionResult,
  formData: FormData,
): Promise<SerializedActionResult> {
  const { supabase, permissions } = await requireProfile();
  if (!hasPermission(permissions, "jobs.setup")) return denied("jobs.setup");

  const jobId = text(formData.get("job_id"));
  const finalDimensions = text(formData.get("final_dimensions"));
  const technicianId = text(formData.get("assigned_technician_id"));
  const expectedRaw = text(formData.get("expected_completion_at"));

  if (!UUID_RE.test(jobId)) return { ok: false, error: "طلب غير صالح." };
  if (finalDimensions.length < 2) return { ok: false, error: "يرجى إدخال المقاسات النهائية المعتمدة." };
  if (!UUID_RE.test(technicianId)) return { ok: false, error: "يرجى اختيار الفني المسؤول." };
  if (!expectedRaw)
    return { ok: false, error: "يرجى تحديد تاريخ ووقت الاكتمال المتوقع للطلب." };
  const expectedCompletionAt = parseRiyadhDateTimeInput(expectedRaw);
  if (!expectedCompletionAt)
    return { ok: false, error: "صيغة تاريخ ووقت الاكتمال المتوقع غير صالحة." };

  const { data: jobRow } = await supabase.from("jobs").select("status").eq("id", jobId).maybeSingle();
  if (!jobRow) return { ok: false, error: "الطلب غير موجود." };
  const currentStatus = (jobRow as { status: JobStatus }).status;

  if (currentStatus === "new" || currentStatus === "pricing") {
    return { ok: false, error: "يجب اعتماد عرض السعر من الإدارة قبل اعتماد المقاسات وإسناد الفني." };
  }
  if (!["approved", "in_workshop", "ready_install"].includes(currentStatus)) {
    return { ok: false, error: "لا يمكن اعتماد المقاسات أو تعديل الإسناد في الحالة الحالية للطلب." };
  }

  const { data: techRow } = await supabase
    .from("profiles")
    .select("id, role")
    .eq("id", technicianId)
    .maybeSingle();
  if (!techRow || (techRow as { role: string }).role !== "technician")
    return { ok: false, error: "الفني المختار غير صالح." };

  const nextStatus: JobStatus = currentStatus === "approved" ? "in_workshop" : currentStatus;

  const { data: updated, error } = await supabase
    .from("jobs")
    .update({
      final_dimensions: finalDimensions,
      assigned_technician_id: technicianId,
      expected_completion_at: expectedCompletionAt,
      status: nextStatus,
    })
    .eq("id", jobId)
    .select("id");

  if (error) return { ok: false, error: arabicError(error) };
  if (!updated || updated.length === 0)
    return { ok: false, error: "تعذر تحديث الطلب. تحقق من الصلاحيات." };

  refreshApp();
  return {
    ok: true,
    message:
      currentStatus === "approved"
        ? "تم اعتماد المقاسات وإسناد الطلب للفني وبدء التنفيذ."
        : "تم تحديث المقاسات النهائية وإسناد الفني.",
  };
}

// =============================================================================
// اعتماد أو رفض إغلاق الطلب
// =============================================================================
export async function supervisorClosureDecisionAction(
  _prevState: SerializedActionResult,
  formData: FormData,
): Promise<SerializedActionResult> {
  const { supabase, profile, permissions } = await requireProfile();
  if (!hasPermission(permissions, "jobs.approve_closure")) return denied("jobs.approve_closure");

  const jobId = text(formData.get("job_id"));
  const decision = text(formData.get("decision"));
  const reason = text(formData.get("reason"));

  if (!UUID_RE.test(jobId)) return { ok: false, error: "طلب غير صالح." };
  if (!["approve", "reject"].includes(decision)) return { ok: false, error: "قرار غير صالح." };

  const { data: jobRow } = await supabase.from("jobs").select("status").eq("id", jobId).maybeSingle();
  if (!jobRow) return { ok: false, error: "الطلب غير موجود." };
  if ((jobRow as { status: JobStatus }).status !== "ready_install")
    return { ok: false, error: "الطلب ليس بانتظار اعتماد الإغلاق." };

  if (decision === "approve") {
    const { data: updated, error } = await supabase
      .from("jobs")
      .update({ status: "completed" })
      .eq("id", jobId)
      .eq("status", "ready_install")
      .select("id");
    if (error) return { ok: false, error: arabicError(error) };
    if (!updated || updated.length === 0)
      return { ok: false, error: "تعذر اعتماد الإغلاق. تحقق من الصلاحيات." };

    refreshApp();
    return { ok: true, message: "تم اعتماد إغلاق الطلب بنجاح." };
  }

  if (reason.length < 3)
    return { ok: false, error: "يرجى كتابة سبب رفض الإغلاق (3 أحرف على الأقل)." };

  const { data: updated, error } = await supabase
    .from("jobs")
    .update({ status: "in_workshop" })
    .eq("id", jobId)
    .eq("status", "ready_install")
    .select("id");
  if (error) return { ok: false, error: arabicError(error) };
  if (!updated || updated.length === 0)
    return { ok: false, error: "تعذر رفض الإغلاق. تحقق من الصلاحيات." };

  const { error: logError } = await supabase.from("audit_logs").insert({
    job_id: jobId,
    actor_id: profile.id,
    action: "closure_rejected",
    details: { reason, previous_status: "ready_install" },
  });
  if (logError) console.error("closure_rejected audit log failed:", logError.message);

  refreshApp();
  return { ok: true, message: "تم رفض الإغلاق وإعادة الطلب إلى مرحلة التنفيذ." };
}

// =============================================================================
// اعتماد عروض الأسعار / تعديل السعر المعتمد
// =============================================================================
export async function saveAgreedPriceAction(
  _prevState: SerializedActionResult,
  formData: FormData,
): Promise<SerializedActionResult> {
  const { supabase, permissions } = await requireProfile();
  if (!hasPermission(permissions, "jobs.price")) return denied("jobs.price");

  const jobId = text(formData.get("job_id"));
  const price = optionalNumeric(formData.get("agreed_price"));

  if (!UUID_RE.test(jobId)) return { ok: false, error: "طلب غير صالح." };
  if (price === null || price <= 0) return { ok: false, error: "يرجى إدخال سعر معتمد أكبر من صفر." };

  const { data: jobRow } = await supabase.from("jobs").select("status").eq("id", jobId).maybeSingle();
  if (!jobRow) return { ok: false, error: "الطلب غير موجود." };
  const status = (jobRow as { status: JobStatus }).status;
  if (status === "rejected") return { ok: false, error: "لا يمكن تسعير طلب مرفوض." };

  const wasUnpriced = status === "new" || status === "pricing";
  const payload = wasUnpriced
    ? { agreed_price: price, status: "approved" as JobStatus }
    : { agreed_price: price };

  const { data: updated, error } = await supabase
    .from("jobs")
    .update(payload)
    .eq("id", jobId)
    .select("id");

  if (error) return { ok: false, error: arabicError(error) };
  if (!updated || updated.length === 0) return { ok: false, error: "تعذر تحديث السعر. تحقق من الصلاحيات." };

  refreshApp();
  return {
    ok: true,
    message: wasUnpriced ? "تم اعتماد عرض السعر وتحويل الطلب للاعتماد." : "تم تحديث السعر المعتمد.",
  };
}

export async function rejectPricingAction(
  _prevState: SerializedActionResult,
  formData: FormData,
): Promise<SerializedActionResult> {
  const { supabase, profile, permissions } = await requireProfile();
  if (!hasPermission(permissions, "jobs.reject")) return denied("jobs.reject");

  const jobId = text(formData.get("job_id"));
  const reason = optionalText(formData.get("reason"));

  if (!UUID_RE.test(jobId)) return { ok: false, error: "طلب غير صالح." };

  const { data: jobRow } = await supabase.from("jobs").select("status").eq("id", jobId).maybeSingle();
  if (!jobRow) return { ok: false, error: "الطلب غير موجود." };
  const status = (jobRow as { status: JobStatus }).status;
  if (status !== "new" && status !== "pricing")
    return { ok: false, error: "يمكن رفض العرض فقط للطلبات الجديدة أو قيد التسعير." };

  const { data: updated, error } = await supabase
    .from("jobs")
    .update({ status: "rejected" })
    .eq("id", jobId)
    .select("id");
  if (error) return { ok: false, error: arabicError(error) };
  if (!updated || updated.length === 0) return { ok: false, error: "تعذر رفض العرض. تحقق من الصلاحيات." };

  const { error: logError } = await supabase.from("audit_logs").insert({
    job_id: jobId,
    actor_id: profile.id,
    action: "pricing_rejected",
    details: { reason: reason ?? "بدون سبب محدد", previous_status: status },
  });
  if (logError) console.error("pricing_rejected audit log failed:", logError.message);

  refreshApp();
  return { ok: true, message: "تم رفض عرض السعر." };
}

// =============================================================================
// تسجيل الدفعات (مع طريقة الدفع وإيصال إلزامي للشبكة/التحويل)
// =============================================================================
export async function recordPaymentAction(
  _prevState: SerializedActionResult,
  formData: FormData,
): Promise<SerializedActionResult> {
  const { supabase, profile, permissions } = await requireProfile();
  if (!hasPermission(permissions, "finance.record_payment")) return denied("finance.record_payment");
  // سياسات الدفعات تشترط أيضاً finance.view
  if (!hasPermission(permissions, "finance.view")) return denied("finance.view");

  const jobId = text(formData.get("job_id"));
  const amount = optionalNumeric(formData.get("amount"));
  const paymentType = text(formData.get("payment_type")) as PaymentType;
  const method = text(formData.get("method")) as PaymentMethod;

  if (!UUID_RE.test(jobId)) return { ok: false, error: "طلب غير صالح." };
  if (amount === null || amount <= 0) return { ok: false, error: "يرجى إدخال مبلغ أكبر من صفر." };
  if (!PAYMENT_TYPES.includes(paymentType)) return { ok: false, error: "نوع الدفعة غير صالح." };
  if (!PAYMENT_METHODS.includes(method)) return { ok: false, error: "يرجى اختيار طريقة الدفع." };

  const filesResult = collectImageFiles(formData, "receipt", 1, MAX_RECEIPT_BYTES);
  if (filesResult.error) return { ok: false, error: filesResult.error };
  const receiptFile = filesResult.files[0] ?? null;
  const requiresReceipt = method !== "cash";
  if (requiresReceipt && !receiptFile) {
    return {
      ok: false,
      error: "يرجى إرفاق صورة إثبات الإيصال لطريقة الدفع المختارة (بطاقة/شبكة أو تحويل بنكي).",
    };
  }

  const { data: jobRow } = await supabase
    .from("jobs")
    .select("id, status, agreed_price")
    .eq("id", jobId)
    .maybeSingle();
  if (!jobRow) return { ok: false, error: "الطلب غير موجود." };

  const job = jobRow as { id: string; status: JobStatus; agreed_price: number | null };
  if (job.status === "rejected") return { ok: false, error: "لا يمكن تسجيل دفعة على طلب مرفوض." };
  if (job.agreed_price === null)
    return { ok: false, error: "يجب اعتماد عرض السعر أولاً قبل تسجيل الدفعات." };

  const { data: existing } = await supabase.from("payments").select("amount").eq("job_id", jobId);
  const paid = sumNumbers(
    ((existing ?? []) as Array<{ amount: number }>).map((payment) => payment.amount),
  );
  const remaining = Math.max(Number(job.agreed_price) - paid, 0);

  if (amount > remaining + 0.001)
    return { ok: false, error: `المبلغ يتجاوز المتبقي على الطلب (${formatCurrency(remaining)}).` };

  let receiptPath: string | null = null;
  if (receiptFile) {
    const ext = extensionForMime(receiptFile.type);
    if (!ext) return { ok: false, error: "نوع ملف الإيصال غير مدعوم. المسموح: JPG أو PNG أو WEBP." };
    const path = `${jobId}/${crypto.randomUUID()}.${ext}`;
    try {
      const buffer = await receiptFile.arrayBuffer();
      const { error: uploadError } = await supabase.storage
        .from("payment-receipts")
        .upload(path, buffer, {
          contentType: receiptFile.type,
          upsert: false,
          cacheControl: "3600",
        });
      if (uploadError) {
        return { ok: false, error: `تعذر رفع صورة الإيصال: ${arabicError(uploadError)}` };
      }
      receiptPath = path;
    } catch (err) {
      return {
        ok: false,
        error: `تعذر رفع صورة الإيصال: ${err instanceof Error ? err.message : "خطأ غير متوقع"}`,
      };
    }
  }

  const { error } = await supabase.from("payments").insert({
    job_id: jobId,
    amount,
    payment_type: paymentType,
    method,
    receipt_path: receiptPath,
    recorded_by: profile.id,
  });

  if (error) {
    if (receiptPath) {
      await supabase.storage.from("payment-receipts").remove([receiptPath]);
    }
    return { ok: false, error: arabicError(error) };
  }

  refreshApp();
  return {
    ok: true,
    message: `تم تسجيل دفعة بمبلغ ${formatCurrency(amount)} عبر ${PAYMENT_METHOD_LABELS[method]}.`,
  };
}
