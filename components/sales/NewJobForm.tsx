"use client";

import { useActionState, useRef, useState } from "react";
import {
  CalendarDays,
  Camera,
  FilePlus2,
  ImagePlus,
  MessageSquareText,
  Phone,
  Ruler,
  UserRound,
  Wallet,
} from "lucide-react";
import { createJobAction } from "@/lib/actions/jobs";
import type { SerializedActionResult, WorkType } from "@/lib/types";
import { Feedback, InfoNote } from "@/components/ui/Feedback";
import { SubmitButton } from "@/components/ui/SubmitButton";

const INITIAL: SerializedActionResult = { ok: false };

export function NewJobForm({
  workTypes,
  canUploadSitePhotos = true,
}: {
  workTypes: WorkType[];
  canUploadSitePhotos?: boolean;
}) {
  const [state, formAction] = useActionState(createJobAction, INITIAL);
  const [fileCount, setFileCount] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  const hasTypes = workTypes.length > 0;

  return (
    <section id="new-job" className="surface glass-glow scroll-mt-24 overflow-hidden">
      <div className="border-b border-cream-200/[0.07] bg-cream-100/[0.02] px-5 py-4">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-cream-100/25 bg-gradient-to-br from-cream-100 to-cream-300 text-ink-950">
            <FilePlus2 className="h-5 w-5" strokeWidth={1.8} />
          </span>
          <div>
            <h2 className="text-base font-semibold text-cream-50">طلب جديد</h2>
            <p className="text-[11px] text-cream-200/40">سجّل بيانات العميل والمقاسات خلال دقيقة</p>
          </div>
        </div>
      </div>

      <form ref={formRef} action={formAction} className="space-y-4 p-5" noValidate>
        <div>
          <label htmlFor="customer_name" className="label">
            اسم العميل <span className="text-cream-300">*</span>
          </label>
          <div className="relative">
            <UserRound className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-cream-200/25" />
            <input
              id="customer_name"
              name="customer_name"
              required
              className="input pr-10"
              placeholder="مثال: محمد العلي"
              autoComplete="off"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1">
          <div>
            <label htmlFor="customer_phone" className="label">
              رقم الجوال <span className="text-cream-300">*</span>
            </label>
            <div className="relative">
              <Phone className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-cream-200/25" />
              <input
                id="customer_phone"
                name="customer_phone"
                type="tel"
                inputMode="tel"
                required
                dir="ltr"
                className="input pr-10 text-right"
                placeholder="05xxxxxxxx"
                autoComplete="off"
              />
            </div>
          </div>

          <div>
            <label htmlFor="work_type_id" className="label">
              نوع العمل <span className="text-cream-300">*</span>
            </label>
            {hasTypes ? (
              <select id="work_type_id" name="work_type_id" required className="input" defaultValue="">
                <option value="" disabled>
                  اختر نوع العمل...
                </option>
                {workTypes.map((type) => (
                  <option key={type.id} value={type.id}>
                    {type.name}
                  </option>
                ))}
              </select>
            ) : (
              <div className="rounded-xl border border-dashed border-cream-200/15 bg-cream-100/[0.02] px-3.5 py-2.5 text-xs leading-6 text-cream-200/50">
                لا توجد أنواع أعمال مفعّلة حالياً. يرجى مراجعة الإدارة لإضافتها.
              </div>
            )}
          </div>
        </div>

        <div>
          <label htmlFor="initial_dimensions" className="label">
            المقاسات الأولية <span className="text-cream-300">*</span>
          </label>
          <div className="relative">
            <Ruler className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-cream-200/25" />
            <input
              id="initial_dimensions"
              name="initial_dimensions"
              required
              className="input pr-10"
              placeholder="الطول × العرض × الارتفاع / وصف المقاس"
            />
          </div>
          <p className="field-hint">تُعتمد المقاسات النهائية لاحقاً من المشرف قبل بدء التنفيذ.</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1">
          <div>
            <label htmlFor="budget" className="label">
              الميزانية التقديرية
            </label>
            <div className="relative">
              <Wallet className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-cream-200/25" />
              <input
                id="budget"
                name="budget"
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                className="input pr-10"
                placeholder="اختياري"
              />
            </div>
          </div>

          <div>
            <label htmlFor="due_date" className="label">
              تاريخ التسليم المطلوب
            </label>
            <div className="relative">
              <CalendarDays className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-cream-200/25" />
              <input id="due_date" name="due_date" type="date" className="input pr-10" />
            </div>
          </div>
        </div>

        <div>
          <label htmlFor="notes" className="label">
            ملاحظات
          </label>
          <div className="relative">
            <MessageSquareText className="pointer-events-none absolute right-3.5 top-3.5 h-4 w-4 text-cream-200/25" />
            <textarea
              id="notes"
              name="notes"
              className="input pr-10"
              rows={3}
              placeholder="تفاصيل إضافية عن الموقع أو متطلبات العميل..."
            />
          </div>
        </div>

        {canUploadSitePhotos ? (
          <div>
            <label htmlFor="site_photos" className="label">
              صور الموقع <span className="font-normal text-cream-200/35">(اختياري — حتى 8 صور)</span>
            </label>
            <label
              htmlFor="site_photos"
              className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-cream-200/15 bg-ink-950/40 px-4 py-5 text-center transition hover:border-cream-300/35 hover:bg-cream-100/[0.03]"
            >
              <span className="mb-2 flex h-10 w-10 items-center justify-center rounded-xl border border-cream-200/10 bg-cream-100/[0.04] text-cream-300">
                {fileCount > 0 ? <Camera className="h-5 w-5" /> : <ImagePlus className="h-5 w-5" />}
              </span>
              <span className="text-xs font-medium text-cream-100">
                {fileCount > 0 ? `تم اختيار ${fileCount} صورة` : "اضغط لاختيار صور الموقع"}
              </span>
              <span className="mt-1 text-[10px] leading-5 text-cream-200/35">
                JPG / PNG / WEBP · بحد أقصى 10 م.ب للصورة
              </span>
              <input
                id="site_photos"
                name="site_photos"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                className="sr-only"
                onChange={(event) => setFileCount(event.target.files?.length ?? 0)}
              />
            </label>
          </div>
        ) : (
          <InfoNote tone="neutral">
            رفع صور الموقع عند إنشاء الطلب يتطلب صلاحية «رفع صور الموقع». يمكنك إنشاء الطلب الآن
            دون صور، أو مراجعة الإدارة لمنحك الصلاحية.
          </InfoNote>
        )}

        {!hasTypes && (
          <InfoNote tone="warning">
            لا يمكن إنشاء طلب قبل إضافة أنواع الأعمال من لوحة الإدارة وتفعيلها.
          </InfoNote>
        )}

        <Feedback state={state} />

        <SubmitButton
          className="btn btn-primary w-full py-3"
          pendingText="جارٍ إنشاء الطلب ورفع الصور..."
          disabled={!hasTypes}
        >
          <FilePlus2 className="h-4 w-4" />
          إنشاء الطلب
        </SubmitButton>
      </form>
    </section>
  );
}
