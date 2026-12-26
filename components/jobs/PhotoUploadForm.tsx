"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Camera, CheckCircle2, ImagePlus } from "lucide-react";
import { uploadJobPhotosAction } from "@/lib/actions/jobs";
import type { PhotoType, SerializedActionResult } from "@/lib/types";
import { Feedback } from "@/components/ui/Feedback";
import { SubmitButton } from "@/components/ui/SubmitButton";

const INITIAL: SerializedActionResult = { ok: false };

export function PhotoUploadForm({
  jobId,
  beforeCount = 0,
  afterCount = 0,
  mode = "field",
  siteCount = 0,
}: {
  jobId: string;
  beforeCount?: number;
  afterCount?: number;
  mode?: "field" | "site";
  siteCount?: number;
}) {
  const isSiteMode = mode === "site";
  const [state, formAction] = useActionState(uploadJobPhotosAction, INITIAL);
  const [photoType, setPhotoType] = useState<PhotoType>(() => {
    if (isSiteMode) return "site";
    return beforeCount === 0 ? "before" : afterCount === 0 ? "after" : "after";
  });
  const [fileCount, setFileCount] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok && formRef.current) {
      formRef.current.reset();
      setFileCount(0);
    }
  }, [state]);

  const tabs: Array<{ value: PhotoType; label: string; count: number }> = [
    { value: "before", label: "صور قبل التنفيذ", count: beforeCount },
    { value: "after", label: "صور بعد التنفيذ", count: afterCount },
  ];

  const effectiveType: PhotoType = isSiteMode ? "site" : photoType;
  const inputId = isSiteMode ? "job_site_photos_input" : "job_photos_input";

  return (
    <form ref={formRef} action={formAction} className="space-y-4">
      <input type="hidden" name="job_id" value={jobId} />
      <input type="hidden" name="photo_type" value={effectiveType} />

      {!isSiteMode && (
        <div className="grid grid-cols-2 gap-2 rounded-xl border border-cream-200/[0.07] bg-ink-950/40 p-1.5">
          {tabs.map((tab) => {
            const active = photoType === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                onClick={() => setPhotoType(tab.value)}
                className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                  active
                    ? "bg-cream-200 text-ink-950 shadow-cream"
                    : "text-cream-200/55 hover:bg-cream-100/[0.05] hover:text-cream-100"
                }`}
              >
                <Camera className="h-3.5 w-3.5" />
                {tab.label}
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] leading-none ${
                    tab.count > 0
                      ? active
                        ? "bg-ink-950/15 text-ink-950"
                        : "bg-success-500/15 text-success-400"
                      : active
                        ? "bg-ink-950/10 text-ink-950/60"
                        : "bg-cream-100/[0.06] text-cream-200/40"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <div>
        <label htmlFor={inputId} className="label">
          {isSiteMode ? (
            <>
              اختر صور الموقع{" "}
              <span className="font-normal text-cream-200/35">(حتى 8 صور · كل صورة ≤ 10 م.ب)</span>
            </>
          ) : (
            <>
              اختر الصور{" "}
              <span className="font-normal text-cream-200/35">(حتى 8 صور · كل صورة ≤ 10 م.ب)</span>
            </>
          )}
        </label>
        <label
          htmlFor={inputId}
          className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-cream-200/15 bg-ink-950/40 px-4 py-5 text-center transition hover:border-cream-300/35 hover:bg-cream-100/[0.03]"
        >
          <span className="mb-2 flex h-10 w-10 items-center justify-center rounded-xl border border-cream-200/10 bg-cream-100/[0.04] text-cream-300">
            {fileCount > 0 ? <CheckCircle2 className="h-5 w-5" /> : <ImagePlus className="h-5 w-5" />}
          </span>
          <span className="text-xs font-medium text-cream-100">
            {fileCount > 0
              ? `تم اختيار ${fileCount} صورة`
              : isSiteMode
                ? "اضغط لاختيار صور الموقع"
                : "اضغط لاختيار الصور"}
          </span>
          <span className="mt-1 text-[10px] leading-5 text-cream-200/35">
            JPG / PNG / WEBP · حتى 8 صور في المرة الواحدة
          </span>
          <input
            id={inputId}
            name="photos"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            required
            className="sr-only"
            onChange={(event) => setFileCount(event.target.files?.length ?? 0)}
          />
        </label>
        {isSiteMode && (
          <p className="field-hint">
            صور موقع العمل المرفوعة سابقاً: {siteCount > 0 ? `${siteCount} صورة` : "لا توجد"}
          </p>
        )}
      </div>

      <Feedback state={state} />

      <SubmitButton className="btn btn-secondary w-full" pendingText="جارٍ رفع الصور...">
        <Camera className="h-4 w-4" />
        {isSiteMode
          ? "رفع صور الموقع"
          : photoType === "before"
            ? "رفع صور «قبل»"
            : "رفع صور «بعد»"}
      </SubmitButton>
    </form>
  );
}
