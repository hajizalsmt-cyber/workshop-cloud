"use client";

import { useActionState, useEffect, useRef } from "react";
import { CheckCircle2, CircleDashed, Loader2, Plus, Save } from "lucide-react";
import { addStageAction, updateStageAction } from "@/lib/actions/jobs";
import { STAGE_STATUS_LABELS } from "@/lib/constants";
import type { JobStage, SerializedActionResult, StageStatus } from "@/lib/types";
import { Feedback } from "@/components/ui/Feedback";
import { SubmitButton } from "@/components/ui/SubmitButton";

const INITIAL: SerializedActionResult = { ok: false };
const STAGE_STATUSES: StageStatus[] = ["pending", "in_progress", "done"];

const STATUS_CHIP: Record<StageStatus, string> = {
  pending: "border-cream-200/15 bg-cream-100/[0.04] text-cream-200/60",
  in_progress: "border-cream-300/25 bg-cream-300/10 text-cream-200",
  done: "border-success-400/25 bg-success-500/10 text-success-400",
};

function StageRow({ stage, jobId }: { stage: JobStage; jobId: string }) {
  const [state, formAction] = useActionState(updateStageAction, INITIAL);

  return (
    <form
      action={formAction}
      className="rounded-2xl border border-cream-200/[0.07] bg-ink-950/35 p-3.5"
    >
      <input type="hidden" name="stage_id" value={stage.id} />
      <input type="hidden" name="job_id" value={jobId} />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span
            className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${
              stage.status === "done"
                ? "border-success-400/25 bg-success-500/10 text-success-400"
                : "border-cream-200/10 bg-cream-100/[0.04] text-cream-300"
            }`}
          >
            {stage.status === "done" ? (
              <CheckCircle2 className="h-4 w-4" />
            ) : stage.status === "in_progress" ? (
              <Loader2 className="h-4 w-4" />
            ) : (
              <CircleDashed className="h-4 w-4" />
            )}
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-cream-50">{stage.stage_name}</p>
            <span
              className={`mt-1.5 inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium ${STATUS_CHIP[stage.status]}`}
            >
              {STAGE_STATUS_LABELS[stage.status]}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 flex-col gap-1.5 sm:w-40">
          <label htmlFor={`stage_status_${stage.id}`} className="sr-only">
            حالة المرحلة
          </label>
          <select
            id={`stage_status_${stage.id}`}
            name="status"
            defaultValue={stage.status}
            className="input py-2 text-xs"
          >
            {STAGE_STATUSES.map((value) => (
              <option key={value} value={value}>
                {STAGE_STATUS_LABELS[value]}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <input
          name="notes"
          defaultValue={stage.notes ?? ""}
          placeholder="ملاحظات على المرحلة (اختياري)"
          className="input py-2 text-xs"
          aria-label="ملاحظات المرحلة"
        />
        <SubmitButton className="btn btn-secondary btn-sm shrink-0" pendingText="جارٍ الحفظ...">
          <Save className="h-3.5 w-3.5" />
          حفظ
        </SubmitButton>
      </div>

      <Feedback state={state} className="mt-2.5" />
    </form>
  );
}

function NewStageForm({ jobId }: { jobId: string }) {
  const [state, formAction] = useActionState(addStageAction, INITIAL);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok && formRef.current) formRef.current.reset();
  }, [state]);

  return (
    <form
      ref={formRef}
      action={formAction}
      className="rounded-2xl border border-dashed border-cream-200/15 bg-cream-100/[0.02] p-3.5"
    >
      <input type="hidden" name="job_id" value={jobId} />
      <p className="mb-3 flex items-center gap-2 text-xs font-semibold text-cream-100">
        <Plus className="h-3.5 w-3.5 text-cream-300" />
        إضافة مرحلة جديدة
      </p>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_150px]">
        <div>
          <label htmlFor="new_stage_name" className="label">
            اسم المرحلة
          </label>
          <input
            id="new_stage_name"
            name="stage_name"
            required
            className="input py-2 text-xs"
            placeholder="اكتب اسم المرحلة"
          />
        </div>
        <div>
          <label htmlFor="new_stage_status" className="label">
            الحالة
          </label>
          <select
            id="new_stage_status"
            name="status"
            defaultValue="pending"
            className="input py-2 text-xs"
          >
            {STAGE_STATUSES.map((value) => (
              <option key={value} value={value}>
                {STAGE_STATUS_LABELS[value]}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="mt-3">
        <label htmlFor="new_stage_notes" className="label">
          ملاحظات (اختياري)
        </label>
        <input
          id="new_stage_notes"
          name="notes"
          className="input py-2 text-xs"
          placeholder="تفاصيل مختصرة عن المرحلة"
        />
      </div>
      <Feedback state={state} className="mt-3" />
      <SubmitButton className="btn btn-secondary btn-sm mt-3" pendingText="جارٍ الإضافة...">
        <Plus className="h-3.5 w-3.5" />
        إضافة المرحلة
      </SubmitButton>
    </form>
  );
}

export function StageManager({
  jobId,
  stages,
  canEdit,
}: {
  jobId: string;
  stages: JobStage[];
  canEdit: boolean;
}) {
  if (stages.length === 0 && !canEdit) {
    return (
      <p className="rounded-2xl border border-dashed border-cream-200/[0.12] bg-cream-100/[0.02] px-4 py-6 text-center text-xs text-cream-200/40">
        لم تُسجَّل مراحل تنفيذ بعد.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {stages.length === 0 && canEdit && (
        <p className="text-[11px] leading-6 text-cream-200/40">
          لا توجد مراحل بعد. أضف مراحل العمل ليتمكن المشرف من متابعة نسبة الإنجاز.
        </p>
      )}

      {canEdit
        ? stages.map((stage) => (
            <StageRow key={`${stage.id}-${stage.updated_at}`} stage={stage} jobId={jobId} />
          ))
        : stages.map((stage) => (
            <div
              key={stage.id}
              className="flex items-start justify-between gap-3 rounded-2xl border border-cream-200/[0.07] bg-ink-950/35 p-3.5"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium text-cream-100">{stage.stage_name}</p>
                {stage.notes && (
                  <p className="mt-1 text-[11px] leading-6 text-cream-200/45">{stage.notes}</p>
                )}
              </div>
              <span
                className={`inline-flex shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium ${STATUS_CHIP[stage.status]}`}
              >
                {STAGE_STATUS_LABELS[stage.status]}
              </span>
            </div>
          ))}

      {canEdit && <NewStageForm jobId={jobId} />}
    </div>
  );
}
