import { redirect } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { createClient, requireClient, type AppSupabaseClient } from "./supabase/server";
import {
  hasAllPermissions,
  hasAnyPermission,
  hasPermission,
  isPermissionKey,
  type PermissionKey,
} from "./permissions";
import type { Profile, Role } from "./types";
import { roleHome } from "./roles";

export type SessionContext = {
  supabase: AppSupabaseClient;
  user: User;
  profile: Profile;
  permissions: PermissionKey[];
};

/** جلب الصلاحيات المفعّلة لدور معيّن من جدول role_permissions. */
async function loadPermissions(supabase: AppSupabaseClient, role: Role): Promise<PermissionKey[]> {
  const { data } = await supabase
    .from("role_permissions")
    .select("permission_key")
    .eq("role", role)
    .eq("allowed", true);
  return ((data ?? []) as Array<{ permission_key: string }>)
    .map((row) => row.permission_key)
    .filter(isPermissionKey);
}

/** قراءة الجلسة الحالية دون إجبار المستخدم على تسجيل الدخول. */
export async function getSessionProfile(): Promise<SessionContext | null> {
  const supabase = await createClient();
  if (!supabase) return null;

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
  if (!profile) return null;

  const typedProfile = profile as Profile;
  const permissions = await loadPermissions(supabase, typedProfile.role);

  return { supabase, user, profile: typedProfile, permissions };
}

/**
 * حماية الصفحات: يتطلب جلسة + ملفاً شخصياً، ويعيد الصلاحيات المفعّلة للدور.
 */
export async function requireProfile(): Promise<SessionContext> {
  const supabase = await requireClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: profile } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
  if (!profile) {
    await supabase.auth.signOut();
    redirect("/login?error=missing_profile");
  }

  const typedProfile = profile as Profile;
  const permissions = await loadPermissions(supabase, typedProfile.role);

  return { supabase, user, profile: typedProfile, permissions };
}

/** يتطلب صلاحية محددة، وإلا يعيد المستخدم إلى لوحة دوره. */
export async function requirePermission(permission: PermissionKey): Promise<SessionContext> {
  const session = await requireProfile();
  if (!hasPermission(session.permissions, permission)) {
    redirect(roleHome(session.profile.role));
  }
  return session;
}

/** يتطلب واحدةً على الأقل من الصلاحيات المحددة. */
export async function requireAnyPermission(permissions: PermissionKey[]): Promise<SessionContext> {
  const session = await requireProfile();
  if (!hasAnyPermission(session.permissions, permissions)) {
    redirect(roleHome(session.profile.role));
  }
  return session;
}

/** يتطلب جميع الصلاحيات المحددة. */
export async function requirePermissions(permissions: PermissionKey[]): Promise<SessionContext> {
  const session = await requireProfile();
  if (!hasAllPermissions(session.permissions, permissions)) {
    redirect(roleHome(session.profile.role));
  }
  return session;
}
