import type { AppSupabaseClient } from "./supabase/server";
import type { OrgSettings } from "./types";

/** العنوان العام المستخدم عند عدم اكتمال بيانات المؤسسة — لا يحتوي أي اسم تجاري. */
export const FALLBACK_ORG_TITLE = "لوحة إدارة الأعمال";

export function orgDisplayName(org: OrgSettings | null | undefined): string {
  return org?.org_name?.trim() || FALLBACK_ORG_TITLE;
}

export function isOrgNameMissing(org: OrgSettings | null | undefined): boolean {
  return !org?.org_name?.trim();
}

export function isOrgSettingsEmpty(org: OrgSettings | null | undefined): boolean {
  if (!org) return true;
  return ![org.org_name, org.phone, org.address, org.tax_number, org.logo_url].some(
    (v) => typeof v === "string" && v.trim().length > 0,
  );
}

export async function getOrgSettings(supabase: AppSupabaseClient): Promise<OrgSettings | null> {
  const { data, error } = await supabase.from("organization_settings").select("*").eq("id", 1).maybeSingle();
  if (error || !data) return null;
  return data as OrgSettings;
}
