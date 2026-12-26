import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getSupabaseConfig } from "./config";

export type AppSupabaseClient = ReturnType<typeof createServerClient>;

/**
 * عميل Supabase للخادم (Server Components / Server Actions / Route Handlers)
 * يعيد null إذا لم تُضبط متغيرات البيئة بعد.
 */
export async function createClient(): Promise<AppSupabaseClient | null> {
  const { url, anonKey, configured } = getSupabaseConfig();
  if (!configured) return null;

  const cookieStore = await cookies();
  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // يمكن استدعاء هذه الدالة من Server Component (لا يمكنه كتابة الكوكيز)
          // تحديث الجلسة يتم في middleware.
        }
      },
    },
  });
}

/** يستخدم داخل الصفحات المحمية؛ يعيد التوجيه لصفحة الدخول إن لم يُضبط الاتصال. */
export async function requireClient(): Promise<AppSupabaseClient> {
  const client = await createClient();
  if (!client) redirect("/login?setup=1");
  return client;
}
