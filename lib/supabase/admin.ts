import "server-only";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * عميل بصلاحية service_role — يُستخدم فقط في Server Actions الإدارية
 * (مثل إنشاء مستخدم جديد في Supabase Auth). لا يُستورد أبداً في مكوّنات العميل.
 */
export function createAdminClient(): SupabaseClient | null {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim();
  if (!url.startsWith("http") || serviceKey.length < 20 || serviceKey.includes("your-service-role-key")) {
    return null;
  }

  return createSupabaseClient(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
