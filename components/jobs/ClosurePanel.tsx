"use client";

import { useActionState } from "react";
import { CheckCircle2, CircleAlert, Send, XCircle } from "lucide-react";
import { requestClosureAction } from "@/lib/actions/jobs";
import type { JobStatus, SerializedActionResult } from "@/lib/types";
import { Feedback, InfoNote } from "@/components/ui/Feedback";
import { SubmitButton } from "@/components/ui/SubmitButton";

const INITIAL: SerializedActionResult = { ok: false };

export function ClosurePanel({
  jobId,
  status,
  beforeCount,
  afterCount,
  canRequest: hasPermissionToRequest = true,
}: {
  jobId: string;
  status: JobStatus;
  beforeCount: number;
  afterCount: number;
  canRequest?: boolean;
}) {
  const [state, formAction] = useActionState(requestClosureAction, INITIAL);
  const hasBefore = beforeCount > 0;
  const hasAfter = afterCount > 0;
  const requirementsMet = hasBefore && hasAfter;
  const canRequest = status === "in_workshop" && requirementsMet;
  const inClosableStatus = status === "in_workshop" || status === "ready_install";

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <div
          className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-[11px] font-medium ${
            hasBefore
              ? "border-success-400/20 bg-success-500/[0.07] text-success-400"
              : "border-danger-400/20 bg-danger-500/[0.06] text-danger-400"
          }`}
        >
          {hasBefore ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> : <XCircle className="h-3.5 w-3.5 shrink-0" />}
          صورة «قبل» {hasBefore ? `(${beforeCount})` : "مطلوبة"}
        </div>
        <div
          className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-[11px] font-medium ${
            hasAfter
              ? "border-success-400/20 bg-success-500/[0.07] text-success-400"
              : "border-danger-400/20 bg-danger-500/[0.06] text-danger-400"
          }`}
        >
          {hasAfter ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> : <XCircle className="h-3.5 w-3.5 shrink-0" />}
          صورة «بعد» {hasAfter ? `(${afterCount})` : "مطلوبة"}
        </div>
      </div>

      {status === "ready_install" && (
        <div className="flex items-start gap-2.5 rounded-xl border border-violet-300/20 bg-violet-400/[0.07] px-3.5 py-3 text-xs leading-6 text-violet-100/85">
          <Send className="mt-0.5 h-4 w-4 shrink-0" />
          <span>تم إرسال طلب الإغلاق. الطلب الآن بانتظار اعتماد المشرف.</span>
        </div>
      )}

      {status === "completed" && (
        <div className="flex items-start gap-2.5 rounded-xl border border-success-400/25 bg-success-500/10 px-3.5 py-3 text-xs leading-6 text-success-400">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>تم اعتماد إغلاق الطلب بنجاح.</span>
        </div>
      )}

      {inClosableStatus && !hasPermissionToRequest && (
        <InfoNote tone="neutral">طلب الإغلاق يتطلب صلاحية «طلب إغلاق الطلب».</InfoNote>
      )}

      {inClosableStatus && hasPermissionToRequest && (
        <form action={formAction} className="space-y-3">
          <input type="hidden" name="job_id" value={jobId} />
          {!requirementsMet && (
            <p className="flex items-start gap-2 rounded-xl border border-amber-300/20 bg-amber-400/[0.06] px-3.5 py-3 text-[11px] leading-6 text-amber-100/80">
              <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              لا يمكن إرسال طلب الإغلاق قبل رفع صورة «قبل» وصورة «بعد» على الأقل. هذا الشرط مطبّق في الواجهة وفي قاعدة البيانات.
            </p>
          )}
          <Feedback state={state} />
          <SubmitButton
            className="btn btn-primary w-full"
            pendingText="جارٍ إرسال طلب الإغلاق..."
            disabled={!canRequest}
          >
            <Send className="h-4 w-4" />
            {status === "ready_install" ? "تم إرسال طلب الإغلاق" : "إرسال طلب الإغلاق للمشرف"}
          </SubmitButton>
        </form>
      )}

      {status === "rejected" && (
        <div className="rounded-xl border border-danger-400/25 bg-danger-500/10 px-3.5 py-3 text-xs leading-6 text-danger-400">
          هذا الطلب مرفوض، ولا يمكن تنفيذ إجراءات عليه.
        </div>
      )}
    </div>
  );
}
