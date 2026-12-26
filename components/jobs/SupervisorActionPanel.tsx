"use client";

import { useActionState } from "react";
import {
  BadgeCheck,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Ruler,
  UserRound,
  XCircle,
} from "lucide-react";
import {
  supervisorClosureDecisionAction,
  supervisorSetupJobAction,
} from "@/lib/actions/jobs";
import { STATUS_LABELS } from "@/lib/constants";
import { defaultExpectedCompletionInput, riyadhDateTimeInputValue } from "@/lib/format";
import { hasPermission, type PermissionKey } from "@/lib/permissions";
import type { Job, SerializedActionResult } from "@/lib/types";
import { Feedback, InfoNote } from "@/components/ui/Feedback";
import { SubmitButton } from "@/components/ui/SubmitButton";

const INITIAL: SerializedActionResult = { ok: false };

export type TechnicianOption = {
  id: string;
  full_name: string;
};

type SupervisorJob = Pick<
  Job,
  | "id"
  | "status"
  | "final_dimensions"
  | "assigned_technician_id"
  | "due_date"
  | "expected_completion_at"
>;

export function SupervisorActionPanel({
  job,
  technicians,
  permissions,
}: {
  job: SupervisorJob;
  technicians: TechnicianOption[];
  permissions: PermissionKey[];
}) {
  const [setupState, setupAction] = useActionState(supervisorSetupJobAction, INITIAL);
  const [approveState, approveAction] = useActionState(supervisorClosureDecisionAction, INITIAL);
  const [rejectState, rejectAction] = useActionState(supervisorClosureDecisionAction, INITIAL);

  const status = job.status;
  const setupStatusAllowed =
    status === "approved" || status === "in_workshop" || status === "ready_install";
  const canSetup = setupStatusAllowed && hasPermission(permissions, "jobs.setup");
  const canDecideClosure =
    status === "ready_install" && hasPermission(permissions, "jobs.approve_closure");
  const setupInputKey = `${job.id}:${job.final_dimensions ?? ""}:${job.assigned_technician_id ?? ""}:${job.expected_completion_at ?? ""}:${job.due_date ?? ""}`;

  if (status === "new" || status === "pricing") {
    return (
      <InfoNote tone="warning">
        الطلب حالته «{STATUS_LABELS[status]}». يلزم اعتماد عرض السعر من الإدارة أولاً قبل اعتماد
        المقاسات وإسناد الفني.
      </InfoNote>
    );
  }

  if (status === "completed") {
    return (
      <div className="flex items-start gap-2.5 rounded-xl border border-success-400/25 bg-success-500/10 px-3.5 py-3 text-xs leading-6 text-success-400">
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
        <span>تم اعتماد إغلاق هذا الطلب وإكماله.</span>
      </div>
    );
  }

  if (status === "rejected") {
    return (
      <InfoNote tone="neutral">هذا الطلب مرفوض، ولا توجد إجراءات إشرافية متاحة عليه.</InfoNote>
    );
  }

  if (!canSetup && !canDecideClosure) {
    return (
      <InfoNote tone="neutral">
        ليس لديك صلاحية لتنفيذ أي من الإجراءات الإشرافية المتاحة على هذا الطلب.
      </InfoNote>
    );
  }

  return (
    <div className="space-y-5">
      {canSetup && (
        <form action={setupAction} className="space-y-3.5">
          <input type="hidden" name="job_id" value={job.id} />

          {status === "approved" && (
            <InfoNote tone="warning">
              راجع المقاسات الأولية ثم أدخل المقاسات النهائية المعتمدة وأسند الطلب لفني. بعد الحفظ
              ينتقل الطلب إلى «قيد التنفيذ».
            </InfoNote>
          )}
          {status === "in_workshop" && (
            <p className="text-[11px] leading-6 text-cream-200/45">
              يمكنك تحديث المقاسات النهائية أو إعادة إسناد الطلب لفني آخر أثناء التنفيذ.
            </p>
          )}

          <div>
            <label htmlFor={`final_dimensions_${job.id}`} className="label">
              المقاسات النهائية المعتمدة
            </label>
            <div className="relative">
              <Ruler className="pointer-events-none absolute right-3.5 top-3.5 h-4 w-4 text-cream-200/25" />
              <textarea
                id={`final_dimensions_${job.id}`}
                name="final_dimensions"
                required
                rows={2}
                defaultValue={job.final_dimensions ?? ""}
                placeholder="المقاسات النهائية بعد المعاينة والاعتماد"
                className="input pr-10"
              />
            </div>
          </div>

          <div>
            <label htmlFor={`assigned_technician_${job.id}`} className="label">
              الفني المسؤول عن التنفيذ
            </label>
            <div className="relative">
              <UserRound className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-cream-200/25" />
              <select
                key={setupInputKey}
                id={`assigned_technician_${job.id}`}
                name="assigned_technician_id"
                required
                defaultValue={job.assigned_technician_id ?? ""}
                className="input pr-10"
                disabled={technicians.length === 0}
              >
                <option value="" disabled>
                  اختر الفني...
                </option>
                {technicians.map((tech) => (
                  <option key={tech.id} value={tech.id}>
                    {tech.full_name}
                  </option>
                ))}
              </select>
            </div>
            {technicians.length === 0 && (
              <p className="mt-1.5 text-[11px] leading-6 text-amber-200/70">
                لا يوجد مستخدمون بدور «فني». يضيفهم مدير النظام من صفحة المستخدمين والأدوار.
              </p>
            )}
          </div>

          <div>
            <label htmlFor={`expected_completion_${job.id}`} className="label">
              تاريخ ووقت الاكتمال المتوقع
            </label>
            <div className="relative">
              <CalendarClock className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-cream-200/25" />
              <input
                key={`expected-${setupInputKey}`}
                id={`expected_completion_${job.id}`}
                name="expected_completion_at"
                type="datetime-local"
                required
                defaultValue={
                  job.expected_completion_at
                    ? riyadhDateTimeInputValue(job.expected_completion_at)
                    : defaultExpectedCompletionInput(job.due_date)
                }
                className="input pr-10"
              />
            </div>
            <p className="field-hint">
              يُعرض ويُحفظ بتوقيت الرياض. القيمة الافتراضية هي تاريخ التسليم (أو الغد) الساعة 5:00
              مساءً ويمكن تعديلها.
            </p>
          </div>

          <Feedback state={setupState} />
          <SubmitButton
            className="btn btn-primary w-full"
            pendingText="جارٍ حفظ الاعتماد..."
            disabled={technicians.length === 0}
          >
            <ClipboardCheck className="h-4 w-4" />
            {status === "approved" ? "اعتماد المقاسات وبدء التنفيذ" : "حفظ المقاسات والإسناد"}
          </SubmitButton>
        </form>
      )}

      {canSetup && canDecideClosure && <div className="divider" />}

      {canDecideClosure && (
        <div className="rounded-2xl border border-violet-300/20 bg-violet-400/[0.06] p-4">
          <div className="mb-3 flex items-start gap-2.5">
            <BadgeCheck className="mt-0.5 h-5 w-5 shrink-0 text-violet-200" />
            <div>
              <h3 className="text-sm font-semibold text-cream-50">قرار إغلاق الطلب</h3>
              <p className="mt-1 text-[11px] leading-6 text-cream-200/45">
                أرسل الفني طلب الإغلاق بعد رفع صور «قبل» و«بعد». راجع التفاصيل والصور ثم اعتمد
                الإغلاق أو ارفضه مع ذكر السبب.
              </p>
            </div>
          </div>

          <form action={approveAction} className="space-y-2.5">
            <input type="hidden" name="job_id" value={job.id} />
            <input type="hidden" name="decision" value="approve" />
            <Feedback state={approveState} />
            <SubmitButton className="btn btn-success w-full" pendingText="جارٍ اعتماد الإغلاق...">
              <CheckCircle2 className="h-4 w-4" />
              اعتماد الإغلاق وإكمال الطلب
            </SubmitButton>
          </form>

          <div className="my-4 h-px bg-cream-200/[0.07]" />

          <form action={rejectAction} className="space-y-2.5">
            <input type="hidden" name="job_id" value={job.id} />
            <input type="hidden" name="decision" value="reject" />
            <label htmlFor={`reject_reason_${job.id}`} className="label">
              سبب رفض الإغلاق
            </label>
            <textarea
              id={`reject_reason_${job.id}`}
              name="reason"
              required
              minLength={3}
              rows={2}
              placeholder="اذكر الملاحظات المطلوبة لإعادة التنفيذ"
              className="input"
            />
            <Feedback state={rejectState} />
            <SubmitButton className="btn btn-danger w-full" pendingText="جارٍ رفض الإغلاق...">
              <XCircle className="h-4 w-4" />
              رفض الإغلاق وإعادة الطلب للتنفيذ
            </SubmitButton>
          </form>
        </div>
      )}
    </div>
  );
}
