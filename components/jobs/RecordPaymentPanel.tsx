/* eslint-disable @next/next/no-img-element */
"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { BadgeCheck, Camera, Coins, ImagePlus, Wallet, X } from "lucide-react";
import { recordPaymentAction } from "@/lib/actions/jobs";
import {
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_TYPE_LABELS,
} from "@/lib/constants";
import { formatCurrency, formatFileSize } from "@/lib/format";
import { MAX_RECEIPT_BYTES } from "@/lib/upload";
import type {
  JobStatus,
  PaymentMethod,
  PaymentType,
  SerializedActionResult,
} from "@/lib/types";
import { Feedback, InfoNote } from "@/components/ui/Feedback";
import { SubmitButton } from "@/components/ui/SubmitButton";

const INITIAL: SerializedActionResult = { ok: false };
const PAYMENT_TYPES: PaymentType[] = ["deposit", "partial", "final"];

export function RecordPaymentPanel({
  jobId,
  status,
  agreedPrice,
  paid,
}: {
  jobId: string;
  status: JobStatus;
  agreedPrice: number | null;
  paid: number;
}) {
  const [state, formAction] = useActionState(recordPaymentAction, INITIAL);
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [receiptPreview, setReceiptPreview] = useState<string | null>(null);
  const [receiptName, setReceiptName] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const receiptInputRef = useRef<HTMLInputElement>(null);

  // إعادة تعيين النموذج بعد نجاح التسجيل
  useEffect(() => {
    if (state.ok && formRef.current) {
      formRef.current.reset();
      setMethod("cash");
      setReceiptName(null);
      setReceiptPreview(null);
    }
  }, [state]);

  // تحرير رابط المعاينة المؤقت عند تغييره أو إلغاء التركيب
  useEffect(() => {
    return () => {
      if (receiptPreview) URL.revokeObjectURL(receiptPreview);
    };
  }, [receiptPreview]);

  if (status === "rejected") {
    return <InfoNote tone="neutral">لا يمكن تسجيل دفعات على طلب مرفوض.</InfoNote>;
  }

  if (agreedPrice === null) {
    return (
      <InfoNote tone="warning">
        يجب اعتماد عرض السعر أولاً من لوحة الإدارة قبل تسجيل أي دفعة.
      </InfoNote>
    );
  }

  const remaining = Math.max(Number(agreedPrice) - paid, 0);
  const defaultAmount = remaining > 0 ? String(Number(remaining.toFixed(2))) : "";
  const requiresReceipt = method !== "cash";

  const handleReceiptChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    if (!file) {
      setReceiptName(null);
      setReceiptPreview(null);
      return;
    }
    setReceiptName(file.name);
    setReceiptPreview(URL.createObjectURL(file));
  };

  const clearReceipt = () => {
    if (receiptInputRef.current) receiptInputRef.current.value = "";
    setReceiptName(null);
    setReceiptPreview(null);
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2 rounded-2xl border border-cream-200/[0.07] bg-ink-950/40 p-3 text-center">
        <div>
          <p className="text-[10px] text-cream-200/40">السعر المعتمد</p>
          <p className="mt-1 text-xs font-semibold text-cream-100">{formatCurrency(agreedPrice)}</p>
        </div>
        <div className="border-x border-cream-200/[0.07]">
          <p className="text-[10px] text-cream-200/40">المدفوع</p>
          <p className="mt-1 text-xs font-semibold text-success-400">{formatCurrency(paid)}</p>
        </div>
        <div>
          <p className="text-[10px] text-cream-200/40">المتبقي</p>
          <p className={`mt-1 text-xs font-semibold ${remaining > 0 ? "text-cream-200" : "text-success-400"}`}>
            {formatCurrency(remaining)}
          </p>
        </div>
      </div>

      {remaining <= 0 ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-success-400/25 bg-success-500/10 px-3.5 py-3 text-xs leading-6 text-success-400">
          <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0" />
          <span>تم سداد كامل قيمة الطلب المعتمدة.</span>
        </div>
      ) : (
        <form ref={formRef} action={formAction} className="space-y-3">
          <input type="hidden" name="job_id" value={jobId} />
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor={`pay_amount_${jobId}`} className="label">
                مبلغ الدفعة
              </label>
              <div className="relative">
                <Wallet className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-cream-200/25" />
                <input
                  id={`pay_amount_${jobId}`}
                  name="amount"
                  type="number"
                  min="0.01"
                  max={Number(remaining.toFixed(2))}
                  step="0.01"
                  inputMode="decimal"
                  required
                  defaultValue={defaultAmount}
                  className="input pr-10"
                />
              </div>
            </div>
            <div>
              <label htmlFor={`pay_type_${jobId}`} className="label">
                نوع الدفعة
              </label>
              <select
                id={`pay_type_${jobId}`}
                name="payment_type"
                defaultValue={paid <= 0 ? "deposit" : "partial"}
                className="input"
              >
                {PAYMENT_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {PAYMENT_TYPE_LABELS[type]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor={`pay_method_${jobId}`} className="label">
              طريقة الدفع
            </label>
            <select
              id={`pay_method_${jobId}`}
              name="method"
              value={method}
              onChange={(event) => setMethod(event.target.value as PaymentMethod)}
              className="input"
            >
              {PAYMENT_METHODS.map((item) => (
                <option key={item} value={item}>
                  {PAYMENT_METHOD_LABELS[item]}
                </option>
              ))}
            </select>
            <p className="field-hint">
              {requiresReceipt
                ? "صورة إثبات الإيصال (إشعار الشبكة أو الحوالة البنكية) إلزامية لهذه الطريقة."
                : "صورة إثبات الإيصال غير مطلوبة للكاش، ويمكن إرفاقها اختيارياً."}
            </p>
          </div>

          <div>
            <label htmlFor={`pay_receipt_${jobId}`} className="label">
              صورة إثبات الإيصال{" "}
              {requiresReceipt ? (
                <span className="text-cream-300">*</span>
              ) : (
                <span className="font-normal text-cream-200/35">(اختياري)</span>
              )}
            </label>
            <label
              htmlFor={`pay_receipt_${jobId}`}
              className="flex cursor-pointer items-center gap-3 rounded-2xl border border-dashed border-cream-200/15 bg-ink-950/40 px-4 py-3.5 transition hover:border-cream-300/35 hover:bg-cream-100/[0.03]"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cream-200/10 bg-cream-100/[0.04] text-cream-300">
                {receiptName ? <ImagePlus className="h-5 w-5" /> : <Camera className="h-5 w-5" />}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-xs font-medium text-cream-100">
                  {receiptName ?? "اضغط لتصوير أو اختيار صورة الإيصال"}
                </span>
                <span className="mt-0.5 block text-[10px] leading-5 text-cream-200/35">
                  JPG / PNG / WEBP · بحد أقصى {formatFileSize(MAX_RECEIPT_BYTES)} · يمكن التصوير
                  بالجوال مباشرة
                </span>
              </span>
              <input
                ref={receiptInputRef}
                id={`pay_receipt_${jobId}`}
                name="receipt"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                capture="environment"
                required={requiresReceipt}
                className="sr-only"
                onChange={handleReceiptChange}
              />
            </label>

            {receiptPreview && (
              <div className="relative mt-3 overflow-hidden rounded-xl border border-cream-200/[0.1] bg-ink-950/50">
                <img
                  src={receiptPreview}
                  alt="معاينة صورة إثبات الإيصال"
                  className="mx-auto max-h-52 w-full object-contain"
                />
                <button
                  type="button"
                  onClick={clearReceipt}
                  aria-label="إزالة صورة الإيصال"
                  className="absolute left-2 top-2 flex h-8 w-8 items-center justify-center rounded-lg bg-ink-950/80 text-cream-200/70 transition hover:bg-danger-500/20 hover:text-danger-400"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>

          <Feedback state={state} />
          <SubmitButton className="btn btn-primary w-full" pendingText="جارٍ تسجيل الدفعة...">
            <Coins className="h-4 w-4" />
            تسجيل الدفعة
          </SubmitButton>
        </form>
      )}
    </div>
  );
}
