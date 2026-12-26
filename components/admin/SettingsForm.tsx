"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import {
  Building2,
  ImagePlus,
  MapPin,
  Phone,
  ReceiptText,
  Save,
  Trash2,
} from "lucide-react";
import { saveOrgSettingsAction } from "@/lib/actions/admin";
import { formatDateTime } from "@/lib/format";
import type { OrgSettings, SerializedActionResult } from "@/lib/types";
import { BrandMark } from "@/components/ui/BrandMark";
import { Feedback, InfoNote } from "@/components/ui/Feedback";
import { SubmitButton } from "@/components/ui/SubmitButton";

const INITIAL: SerializedActionResult = { ok: false };

export function SettingsForm({ org }: { org: OrgSettings | null }) {
  const [state, formAction] = useActionState(saveOrgSettingsAction, INITIAL);
  const [orgName, setOrgName] = useState(org?.org_name ?? "");
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [removeLogo, setRemoveLogo] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!logoFile) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(logoFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [logoFile]);

  useEffect(() => {
    if (!state.ok) return;
    setLogoFile(null);
    setRemoveLogo(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, [state]);

  const hasSavedLogo = Boolean(org?.logo_url);

  const previewOrg: OrgSettings = useMemo(
    () => ({
      id: 1,
      org_name: orgName.trim() || org?.org_name || null,
      logo_url: previewUrl ?? (removeLogo ? null : (org?.logo_url ?? null)),
      phone: org?.phone ?? null,
      address: org?.address ?? null,
      tax_number: org?.tax_number ?? null,
      updated_at: org?.updated_at ?? "",
    }),
    [orgName, previewUrl, removeLogo, org],
  );

  return (
    <form action={formAction} className="space-y-6">
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          <section className="surface p-5">
            <h2 className="mb-1.5 flex items-center gap-2 text-sm font-semibold text-cream-50">
              <Building2 className="h-4 w-4 text-cream-300" />
              بيانات المؤسسة
            </h2>
            <p className="mb-4 text-[11px] leading-6 text-cream-200/45">
              تظهر هذه البيانات في الشريط الجانبي، وفي عروض الأسعار وأوامر الشغل المطبوعة، وفي
              رسائل المشاركة عبر واتساب.
            </p>

            <div className="space-y-4">
              <div>
                <label htmlFor="org_name" className="label">
                  اسم المؤسسة <span className="text-cream-300">*</span>
                </label>
                <div className="relative">
                  <Building2 className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-cream-200/25" />
                  <input
                    id="org_name"
                    name="org_name"
                    required
                    minLength={2}
                    maxLength={160}
                    value={orgName}
                    onChange={(event) => setOrgName(event.target.value)}
                    className="input pr-10"
                    placeholder="أدخل الاسم الرسمي لمؤسستك"
                    autoComplete="organization"
                  />
                </div>
                <p className="field-hint">الاسم التجاري أو الرسمي كما تريد ظهوره للعملاء.</p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="phone" className="label">
                    رقم التواصل
                  </label>
                  <div className="relative">
                    <Phone className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-cream-200/25" />
                    <input
                      id="phone"
                      name="phone"
                      type="tel"
                      inputMode="tel"
                      dir="ltr"
                      defaultValue={org?.phone ?? ""}
                      className="input pr-10 text-right"
                      placeholder="05xxxxxxxx"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="tax_number" className="label">
                    الرقم الضريبي
                  </label>
                  <div className="relative">
                    <ReceiptText className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-cream-200/25" />
                    <input
                      id="tax_number"
                      name="tax_number"
                      dir="ltr"
                      defaultValue={org?.tax_number ?? ""}
                      className="input pr-10 text-right"
                      placeholder="اختياري"
                      autoComplete="off"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label htmlFor="address" className="label">
                  العنوان
                </label>
                <div className="relative">
                  <MapPin className="pointer-events-none absolute right-3.5 top-3.5 h-4 w-4 text-cream-200/25" />
                  <textarea
                    id="address"
                    name="address"
                    rows={2}
                    defaultValue={org?.address ?? ""}
                    className="input min-h-[76px] pr-10"
                    placeholder="المدينة، الحي، الشارع (اختياري)"
                  />
                </div>
              </div>
            </div>
          </section>

          <section className="surface p-5">
            <h2 className="mb-1.5 flex items-center gap-2 text-sm font-semibold text-cream-50">
              <ImagePlus className="h-4 w-4 text-cream-300" />
              شعار المؤسسة
            </h2>
            <p className="mb-4 text-[11px] leading-6 text-cream-200/45">
              شعار مربع أو أفقي بخلفية شفافة أو فاتحة يظهر بأفضل شكل. الصيغ المدعومة: JPG أو PNG
              أو WEBP، وبحجم أقصى 3 م.ب.
            </p>

            <div className="space-y-3.5">
              <div>
                <label htmlFor="logo" className="label">
                  {hasSavedLogo ? "استبدال الشعار" : "رفع الشعار"}
                </label>
                <input
                  ref={fileInputRef}
                  id="logo"
                  name="logo"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="input"
                  onChange={(event) => {
                    const file = event.target.files?.[0] ?? null;
                    setLogoFile(file && file.size > 0 ? file : null);
                    if (file && file.size > 0) setRemoveLogo(false);
                  }}
                />
                {logoFile && (
                  <p className="field-hint">
                    تم اختيار: {logoFile.name} — سيُستبدل الشعار الحالي بعد الحفظ.
                  </p>
                )}
              </div>

              {hasSavedLogo && (
                <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-cream-200/[0.08] bg-ink-950/40 px-3.5 py-3 text-xs text-cream-200/70">
                  <input
                    type="checkbox"
                    name="remove_logo"
                    value="1"
                    checked={removeLogo}
                    onChange={(event) => setRemoveLogo(event.target.checked)}
                    className="h-4 w-4 accent-[#dec193]"
                  />
                  <Trash2 className="h-3.5 w-3.5 text-cream-300/60" />
                  إزالة الشعار الحالي عند الحفظ
                </label>
              )}

              {removeLogo && (
                <InfoNote tone="warning">
                  سيتم حذف الشعار الحالي واستبداله بالأيقونة الافتراضية إلى أن ترفع شعاراً جديداً.
                </InfoNote>
              )}
            </div>
          </section>
        </div>

        <aside className="space-y-6">
          <section className="surface glass-glow overflow-hidden">
            <div className="border-b border-cream-200/[0.07] px-5 py-4">
              <p className="eyebrow">معاينة مباشرة</p>
              <h2 className="mt-1.5 text-sm font-semibold text-cream-50">هوية مؤسستك</h2>
            </div>
            <div className="bg-grid-cream px-5 py-6">
              <div className="rounded-2xl border border-cream-200/[0.08] bg-ink-900/80 p-4">
                <BrandMark
                  org={previewOrg}
                  size="lg"
                  subtitle={orgName.trim() ? "إدارة الورش والأعمال" : undefined}
                />
              </div>
              <p className="mt-3 text-[11px] leading-6 text-cream-200/40">
                {previewUrl
                  ? "معاينة الشعار الجديد قبل الحفظ."
                  : removeLogo
                    ? "سيظهر الشعار الافتراضي بعد إزالة الشعار الحالي."
                    : hasSavedLogo
                      ? "الشعار المحفوظ حالياً."
                      : "لم يتم رفع شعار بعد."}
              </p>
            </div>
          </section>

          <section className="surface p-5">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-cream-50">
              <ReceiptText className="h-4 w-4 text-cream-300" />
              أين تظهر هذه البيانات؟
            </h2>
            <ul className="space-y-2.5 text-[11px] leading-6 text-cream-200/50">
              <li className="flex items-start gap-2">
                <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-cream-300/70" />
                الشريط الجانبي وأعلى صفحات النظام.
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-cream-300/70" />
                مستندات «عرض السعر» و«أمر الشغل» القابلة للطباعة والحفظ بصيغة PDF.
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-cream-300/70" />
                ملخصات المشاركة عبر واتساب مع العملاء.
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-cream-300/70" />
                ترويسة التقارير الإدارية المطبوعة.
              </li>
            </ul>
            {org?.updated_at && (
              <p className="mt-4 border-t border-cream-200/[0.06] pt-3 text-[10px] text-cream-200/30">
                آخر تحديث للبيانات: {formatDateTime(org.updated_at)}
              </p>
            )}
          </section>
        </aside>
      </div>

      <div className="surface sticky bottom-4 z-20 flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1">
          <Feedback
            state={state}
            className={state.error || state.message ? "" : "hidden"}
          />
          {!state.error && !state.message && (
            <p className="text-[11px] leading-6 text-cream-200/40">
              راجع البيانات ثم اضغط «حفظ إعدادات المؤسسة» لتطبيق التغييرات على كل النظام.
            </p>
          )}
        </div>
        <SubmitButton
          className="btn btn-primary shrink-0 sm:min-w-[210px]"
          pendingText="جارٍ حفظ الإعدادات..."
        >
          <Save className="h-4 w-4" />
          حفظ إعدادات المؤسسة
        </SubmitButton>
      </div>
    </form>
  );
}
