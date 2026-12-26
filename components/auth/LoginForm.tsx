"use client";

import { useActionState, useState } from "react";
import { Eye, EyeOff, KeyRound, LockKeyhole, Mail } from "lucide-react";
import { signInAction } from "@/lib/actions/auth";
import type { SerializedActionResult } from "@/lib/types";
import { Feedback } from "@/components/ui/Feedback";
import { SubmitButton } from "@/components/ui/SubmitButton";

const INITIAL: SerializedActionResult = { ok: false };

export function LoginForm() {
  const [state, formAction] = useActionState(signInAction, INITIAL);
  const [showPassword, setShowPassword] = useState(false);

  return (
    <form action={formAction} className="surface glass-glow space-y-5 p-6 sm:p-7" noValidate>
      <div>
        <label htmlFor="email" className="label">
          البريد الإلكتروني
        </label>
        <div className="relative">
          <Mail className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-cream-200/30" />
          <input
            id="email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            required
            dir="ltr"
            placeholder="name@example.com"
            className="input pr-10 text-left"
          />
        </div>
      </div>

      <div>
        <label htmlFor="password" className="label">
          كلمة المرور
        </label>
        <div className="relative">
          <LockKeyhole className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-cream-200/30" />
          <input
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            required
            dir="ltr"
            placeholder="••••••••"
            className="input px-10 text-left"
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            className="absolute left-2.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-cream-200/40 transition hover:bg-cream-100/[0.06] hover:text-cream-200"
            aria-label={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
            tabIndex={-1}
          >
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
      </div>

      <Feedback state={state} />

      <SubmitButton className="btn btn-primary w-full py-3" pendingText="جارٍ التحقق من الحساب...">
        <KeyRound className="h-4 w-4" />
        دخول إلى لوحة التحكم
      </SubmitButton>

      <p className="text-center text-[11px] leading-6 text-cream-200/35">
        يتم توجيه كل دور تلقائياً إلى لوحته الخاصة بعد الدخول.
      </p>
    </form>
  );
}
