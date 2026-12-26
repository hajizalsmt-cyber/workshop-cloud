import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { roleHome } from "@/lib/roles";
import type { Role } from "@/lib/types";

/**
 * تحديث جلسة Supabase + حماية المسارات حسب الدور.
 * (طبقة إضافية؛ الصفحات نفسها تعيد التحقق عبر requireProfile).
 */
export async function middleware(request: NextRequest) {
  const { url, anonKey, configured } = getSupabaseConfig();
  const { pathname } = request.nextUrl;

  // إذا لم يُضبط Supabase بعد، تُترك الصفحات تعرض شاشة الإعداد المناسبة.
  if (!configured) return NextResponse.next();

  let response = NextResponse.next({ request });

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isPublic = pathname === "/login" || pathname.startsWith("/auth/");

  if (!user) {
    if (!isPublic) {
      const redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = "/login";
      redirectUrl.search = "";
      return NextResponse.redirect(redirectUrl);
    }
    return response;
  }

  // المستخدم مسجّل: نجلب دوره لتوجيهه للمساحة الصحيحة
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile) {
    // ملف شخصي مفقود: نترك الصفحات المحمية تعالجه (تسجيل خروج + رسالة)
    return response;
  }

  const role = (profile as { role: Role }).role;

  if (pathname === "/" || pathname === "/login") {
    const target = request.nextUrl.clone();
    target.pathname = roleHome(role);
    target.search = "";
    return NextResponse.redirect(target);
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff|woff2|ttf|css|js|map)$).*)",
  ],
};
