"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { arabicError } from "@/lib/errors";
import { roleHome } from "@/lib/roles";
import { text } from "@/lib/format";
import type { Role, SerializedActionResult } from "@/lib/types";

export async function signInAction(
  _prevState: SerializedActionResult,
  formData: FormData,
): Promise<SerializedActionResult> {
  const email = text(formData.get("email")).toLowerCase();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    return { ok: false, error: "يرجى إدخال البريد الإلكتروني وكلمة المرور." };
  }

  const supabase = await createClient();
  if (!supabase) {
    return {
      ok: false,
      error: "لم يتم ربط المشروع بـ Supabase بعد. أضف المتغيرات في ملف .env.local ثم أعد التشغيل.",
    };
  }

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) {
    return { ok: false, error: arabicError(error) };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", data.user.id)
    .maybeSingle();

  if (!profile) {
    await supabase.auth.signOut();
    return {
      ok: false,
      error: "لا يوجد ملف شخصي مرتبط بهذا الحساب. تواصل مع مدير النظام.",
    };
  }

  redirect(roleHome(profile.role as Role));
}

export async function signOutAction(): Promise<void> {
  const supabase = await createClient();
  if (supabase) {
    await supabase.auth.signOut();
  }
  redirect("/login");
}
