"use client";

import { useActionState } from "react";
import { BadgeCheck, CircleX, Save, Wallet } from "lucide-react";
import { rejectPricingAction, saveAgreedPriceAction } from "@/lib/actions/jobs";
import { formatCurrency } from "@/lib/format";
import type { JobStatus, SerializedActionResult } from "@/lib/types";
import { Feedback, InfoNote } from "@/components/ui/Feedback";
import { SubmitButton } from "@/components/ui/SubmitButton";

const INITIAL: SerializedActionResult = { ok: false };

export function PricingPanel({
  jobId,
  status,
  agreedPrice,
  budget,
  canPrice,
  canReject,
}: {
  jobId: string;
  status: JobStatus;
  agreedPrice: number | null;
  budget: number | null;
  canPrice: boolean;
  canReject: boolean;
}) {
  const [saveState, saveAction] = useActionState(saveAgreedPriceAction, INITIAL);
  const [rejectState, rejectAction] = useActionState(rejectPricingAction, INITIAL);

  if (status === "rejected") {
    return (
      <InfoNote tone="neutral">
        تم رفض عرض السعر لهذا الطلب. يمكن للمندوب إنشاء طلب جديد عند الحاجة.
      </InfoNote>
    );
  }

  if (!canPrice && !canReject) {
    return (
      <InfoNote tone="neutral">
        ليس لديك صلاحية تسعير الطلبات أو رفضها. يمكنك مراجعة تفاصيل السعر الحالية من بطاقة الطلب.
      </InfoNote>
    );
  }

  const unpriced = status === "new" || status === "pricing";
  const showSaveForm = canPrice;
  const showRejectForm = canReject && unpriced;

  return (
    <div className="space-y-5">
      {unpriced ? (
        <InfoNote tone="warning">
          هذا الطلب بانتظار التسعير. أدخل السعر المعتمد ثم اضغط «اعتماد عرض السعر» ليتحول الطلب
          إلى مرحلة الاعتماد ويتمكن المشرف من إسناده.
        </InfoNote>
      ) : (
        <div className="flex items-center gap-2 rounded-xl border border-success-400/20 bg-success-500/[0.07] px-3.5 py-2.5 text-[11px] leading-6 text-success-400">
          <BadgeCheck className="h-4 w-4 shrink-0" />
          <span>السعر المعتمد حالياً: {formatCurrency(agreedPrice)}</span>
        </div>
      )}

      {budget !== null && (
        <p className="text-[11px] text-cream-200/40">
          الميزانية التقديرية المسجلة من المندوب: {formatCurrency(budget)}
        </p>
      )}

      {showSaveForm && (
        <form action={saveAction} className="space-y-3">
          <input type="hidden" name="job_id" value={jobId} />
          <div>
            <label htmlFor="agreed_price" className="label">
              {unpriced ? "السعر المعتمد" : "تعديل السعر المعتمد"}
            </label>
            <div className="relative">
              <Wallet className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-cream-200/25" />
              <input
                id="agreed_price"
                name="agreed_price"
                type="number"
                min="0.01"
                step="0.01"
                inputMode="decimal"
                required
                defaultValue={agreedPrice ?? budget ?? ""}
                placeholder="0.00"
                className="input pr-10"
              />
            </div>
            <p className="field-hint">القيمة الإجمالية المعتمدة للطلب قبل احتساب الدفعات.</p>
          </div>
          <Feedback state={saveState} />
          <SubmitButton className="btn btn-primary w-full" pendingText="جارٍ حفظ السعر...">
            {unpriced ? <BadgeCheck className="h-4 w-4" /> : <Save className="h-4 w-4" />}
            {unpriced ? "اعتماد عرض السعر" : "تحديث السعر المعتمد"}
          </SubmitButton>
        </form>
      )}

      {!showSaveForm && !unpriced && (
        <InfoNote tone="neutral">
          تعديل السعر المعتمد يتطلب صلاحية «تسعير الطلبات واعتماد السعر».
        </InfoNote>
      )}

      {!showSaveForm && unpriced && !canReject && (
        <InfoNote tone="neutral">
          اعتماد عرض السعر أو رفضه يتطلب صلاحية التسعير أو رفض العروض.
        </InfoNote>
      )}

      {showSaveForm && showRejectForm && <div className="divider" />}

      {showRejectForm && (
        <form action={rejectAction} className="space-y-3">
          <input type="hidden" name="job_id" value={jobId} />
          <div>
            <label htmlFor="pricing_reject_reason" className="label">
              سبب رفض العرض <span className="font-normal text-cream-200/35">(اختياري)</span>
            </label>
            <input
              id="pricing_reject_reason"
              name="reason"
              className="input"
              placeholder="اذكر سبب الرفض إن وجد"
            />
          </div>
          <Feedback state={rejectState} />
          <SubmitButton className="btn btn-danger w-full" pendingText="جارٍ رفض العرض...">
            <CircleX className="h-4 w-4" />
            رفض عرض السعر
          </SubmitButton>
        </form>
      )}
    </div>
  );
}
