"use client";

import { useActionState, useEffect, useRef } from "react";
import {
  Mail,
  Phone,
  Save,
  ShieldCheck,
  UserPlus,
  UserRound,
  Users,
} from "lucide-react";
import { createUserAction, updateUserAction } from "@/lib/actions/admin";
import { ROLE_DESCRIPTIONS, ROLE_LABELS } from "@/lib/constants";
import { formatDate, initials } from "@/lib/format";
import type { Profile, Role, SerializedActionResult } from "@/lib/types";
import { Feedback, InfoNote } from "@/components/ui/Feedback";
import { SubmitButton } from "@/components/ui/SubmitButton";

const INITIAL: SerializedActionResult = { ok: false };
const ROLE_ORDER: Role[] = ["sales", "technician", "supervisor", "admin"];

function RoleOptions() {
  return (
    <>
      {ROLE_ORDER.map((role) => (
        <option key={role} value={role}>
          {ROLE_LABELS[role]}
        </option>
      ))}
    </>
  );
}

function CreateUserForm({ enabled }: { enabled: boolean }) {
  const [state, formAction] = useActionState(createUserAction, INITIAL);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);

  return (
    <section className="surface glass-glow p-5">
      <h2 className="mb-1.5 flex items-center gap-2 text-sm font-semibold text-cream-50">
        <UserPlus className="h-4 w-4 text-cream-300" />
        إنشاء مستخدم جديد
      </h2>
      <p className="mb-4 text-[11px] leading-6 text-cream-200/45">
        أضف عضواً جديداً لفريق العمل وحدّد دوره. سيتمكن من تسجيل الدخول بالبريد وكلمة المرور
        مباشرة بعد الإنشاء.
      </p>

      {!enabled && (
        <InfoNote tone="warning" className="mb-4">
          إنشاء حسابات جديدة يتطلب إضافة المتغير السري{" "}
          <code dir="ltr" className="rounded bg-ink-950/60 px-1.5 py-0.5 text-[10px] text-cream-100">
            SUPABASE_SERVICE_ROLE_KEY
          </code>{" "}
          إلى ملف <code dir="ltr" className="rounded bg-ink-950/60 px-1.5 py-0.5 text-[10px] text-cream-100">.env.local</code>{" "}
          وإعادة تشغيل الخادم. يمكنك حالياً تعديل أدوار وبيانات المستخدمين الحاليين من القائمة
          أدناه.
        </InfoNote>
      )}

      <form ref={formRef} action={formAction} className="space-y-3.5">
        <fieldset disabled={!enabled} className="space-y-3.5 disabled:opacity-60">
          <div>
            <label htmlFor="new_user_full_name" className="label">
              الاسم الكامل <span className="text-cream-300">*</span>
            </label>
            <input
              id="new_user_full_name"
              name="full_name"
              required
              minLength={2}
              className="input"
              placeholder="اسم الموظف كما سيظهر في النظام"
              autoComplete="off"
            />
          </div>

          <div>
            <label htmlFor="new_user_email" className="label">
              البريد الإلكتروني <span className="text-cream-300">*</span>
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-cream-200/25" />
              <input
                id="new_user_email"
                name="email"
                type="email"
                required
                dir="ltr"
                className="input pr-10 text-right"
                placeholder="name@example.com"
                autoComplete="off"
              />
            </div>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <label htmlFor="new_user_phone" className="label">
                رقم الجوال
              </label>
              <input
                id="new_user_phone"
                name="phone"
                type="tel"
                inputMode="tel"
                dir="ltr"
                className="input text-right"
                placeholder="05xxxxxxxx"
                autoComplete="off"
              />
            </div>
            <div>
              <label htmlFor="new_user_role" className="label">
                الدور <span className="text-cream-300">*</span>
              </label>
              <select
                id="new_user_role"
                name="role"
                required
                defaultValue="sales"
                className="input"
              >
                <RoleOptions />
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="new_user_password" className="label">
              كلمة المرور المؤقتة <span className="text-cream-300">*</span>
            </label>
            <input
              id="new_user_password"
              name="password"
              type="password"
              required
              minLength={8}
              className="input"
              placeholder="8 أحرف على الأقل"
              autoComplete="new-password"
            />
            <p className="field-hint">شارك كلمة المرور مع المستخدم بشكل آمن واطلب منه تغييرها لاحقاً.</p>
          </div>

          <Feedback state={state} />

          <SubmitButton
            className="btn btn-primary w-full"
            pendingText="جارٍ إنشاء الحساب..."
            disabled={!enabled}
          >
            <UserPlus className="h-4 w-4" />
            إنشاء الحساب
          </SubmitButton>
        </fieldset>
      </form>
    </section>
  );
}

function UserRow({
  user,
  email,
  isSelf,
}: {
  user: Profile;
  email?: string;
  isSelf: boolean;
}) {
  const [state, formAction] = useActionState(updateUserAction, INITIAL);

  return (
    <li className="rounded-2xl border border-cream-200/[0.07] bg-ink-950/35 p-4">
      <div className="mb-3.5 flex flex-wrap items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-cream-200 to-cream-400 text-xs font-bold text-ink-950">
          {initials(user.full_name || "مستخدم")}
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-cream-50">
            <span className="truncate">{user.full_name || "بدون اسم"}</span>
            {isSelf && (
              <span className="rounded-full border border-cream-300/25 bg-cream-300/10 px-2 py-0.5 text-[10px] font-medium text-cream-200">
                أنت
              </span>
            )}
          </p>
          <p
            dir="ltr"
            className="mt-0.5 flex items-center justify-end gap-1.5 truncate text-[11px] text-cream-200/40 sm:justify-start"
            style={{ textAlign: "right" }}
          >
            <Mail className="h-3 w-3 shrink-0" />
            {email || "البريد غير متاح"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-cream-200/40">
          <span className="chip">
            <ShieldCheck className="h-3 w-3 text-cream-300/70" />
            {ROLE_LABELS[user.role]}
          </span>
          <span>أُضيف في {formatDate(user.created_at)}</span>
        </div>
      </div>

      <form action={formAction} className="space-y-3">
        <input type="hidden" name="user_id" value={user.id} />
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,0.9fr)_minmax(0,0.7fr)_auto] xl:items-end">
          <div>
            <label htmlFor={`full_name_${user.id}`} className="label">
              الاسم الكامل
            </label>
            <input
              id={`full_name_${user.id}`}
              name="full_name"
              required
              minLength={2}
              defaultValue={user.full_name}
              className="input py-2 text-xs"
            />
          </div>
          <div>
            <label htmlFor={`phone_${user.id}`} className="label">
              رقم الجوال
            </label>
            <div className="relative">
              <Phone className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-cream-200/25" />
              <input
                id={`phone_${user.id}`}
                name="phone"
                type="tel"
                inputMode="tel"
                dir="ltr"
                defaultValue={user.phone ?? ""}
                className="input py-2 pr-9 text-right text-xs"
                placeholder="05xxxxxxxx"
              />
            </div>
          </div>
          <div>
            <label htmlFor={`role_${user.id}`} className="label">
              الدور
            </label>
            {isSelf ? (
              <>
                <input type="hidden" name="role" value="admin" />
                <select id={`role_${user.id}`} disabled defaultValue="admin" className="input py-2 text-xs">
                  <option value="admin">{ROLE_LABELS.admin}</option>
                </select>
              </>
            ) : (
              <select
                id={`role_${user.id}`}
                name="role"
                required
                defaultValue={user.role}
                className="input py-2 text-xs"
              >
                <RoleOptions />
              </select>
            )}
          </div>
          <SubmitButton
            className="btn btn-primary btn-sm h-[38px] w-full xl:w-auto"
            pendingText="جارٍ الحفظ..."
          >
            <Save className="h-3.5 w-3.5" />
            حفظ التعديلات
          </SubmitButton>
        </div>
        <p className="text-[10px] leading-5 text-cream-200/35">
          {isSelf
            ? "لا يمكنك تغيير دورك من «إدارة» إلى دور آخر حمايةً لصلاحيات الإدارة."
            : `صلاحيات الدور: ${ROLE_DESCRIPTIONS[user.role]}`}
        </p>
        <Feedback state={state} />
      </form>
    </li>
  );
}

export function UsersManager({
  profiles,
  currentUserId,
  emailByUserId,
  serviceRoleAvailable,
}: {
  profiles: Profile[];
  currentUserId: string;
  emailByUserId: Record<string, string>;
  serviceRoleAvailable: boolean;
}) {
  const ordered = [...profiles].sort((a, b) => {
    if (a.id === currentUserId) return -1;
    if (b.id === currentUserId) return 1;
    const roleWeight = ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role);
    if (roleWeight !== 0) return roleWeight;
    return a.full_name.localeCompare(b.full_name, "ar");
  });

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[380px_minmax(0,1fr)]">
      <CreateUserForm enabled={serviceRoleAvailable} />

      <section className="surface min-w-0 p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="section-title">
            <Users className="h-[18px] w-[18px] text-cream-300" />
            أعضاء الفريق
          </h2>
          <span className="chip">{profiles.length} مستخدم</span>
        </div>

        {ordered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-cream-200/[0.12] bg-cream-100/[0.02] px-4 py-8 text-center text-xs text-cream-200/40">
            <UserRound className="mx-auto mb-2 h-5 w-5 text-cream-300/50" />
            لا يوجد مستخدمون مسجلون بعد.
          </div>
        ) : (
          <ul className="space-y-3">
            {ordered.map((user) => (
              <UserRow
                key={user.id}
                user={user}
                email={emailByUserId[user.id]}
                isSelf={user.id === currentUserId}
              />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
