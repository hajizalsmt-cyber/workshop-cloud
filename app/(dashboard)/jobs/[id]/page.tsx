import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowRight,
  Boxes,
  CalendarClock,
  CalendarDays,
  Camera,
  ClipboardList,
  Coins,
  ExternalLink,
  FileText,
  History,
  Layers,
  ListChecks,
  Phone,
  Ruler,
  TrendingUp,
  UserRound,
  Wallet,
  Wrench,
} from "lucide-react";
import { requireProfile } from "@/lib/auth";
import { canEditFieldwork, hasPermission } from "@/lib/permissions";
import { getJobDetail, getProfiles, getWorkTypes } from "@/lib/queries";
import { getOrgSettings } from "@/lib/org";
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatDateTimeRiyadh,
  isJobOverdue,
  jobProgress,
  sumNumbers,
} from "@/lib/format";
import { jobMaterialsCost, jobNetProfit } from "@/lib/finance";
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_TYPE_LABELS,
  STATUS_HINTS,
  STATUS_LABELS,
} from "@/lib/constants";
import { roleHome } from "@/lib/roles";
import type { JobStatus, WorkType } from "@/lib/types";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { InfoNote, Feedback } from "@/components/ui/Feedback";
import { PrintShareBar } from "@/components/jobs/PrintShareBar";
import { StageManager } from "@/components/jobs/StageManager";
import { MaterialManager } from "@/components/jobs/MaterialManager";
import { PhotosGallery } from "@/components/jobs/PhotosGallery";
import { AuditTimeline } from "@/components/jobs/AuditTimeline";
import { SupervisorActionPanel } from "@/components/jobs/SupervisorActionPanel";
import { PricingPanel } from "@/components/jobs/PricingPanel";
import { RecordPaymentPanel } from "@/components/jobs/RecordPaymentPanel";
import { PhotoUploadForm } from "@/components/jobs/PhotoUploadForm";
import { ClosurePanel } from "@/components/jobs/ClosurePanel";
import { EditJobPanel } from "@/components/jobs/EditJobPanel";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "بطاقة الطلب" };

function salesNextStep(status: JobStatus): string {
  switch (status) {
    case "new":
    case "pricing":
      return "طلبك لدى الإدارة لمراجعة التسعير واعتماد عرض السعر.";
    case "approved":
      return "تم اعتماد السعر، وبانتظار اعتماد المقاسات النهائية وإسناد الفني من المشرف.";
    case "in_workshop":
      return "الطلب قيد التنفيذ حالياً. يمكنك متابعة المراحل والصور أولاً بأول.";
    case "ready_install":
      return "أرسل الفني طلب الإغلاق، والطلب الآن بانتظار اعتماد المشرف.";
    case "completed":
      return "تم إغلاق الطلب بنجاح واعتماده من المشرف.";
    case "rejected":
      return "تم رفض عرض السعر. تواصل مع الإدارة لمعرفة التفاصيل.";
  }
}

function DetailRow({
  icon: Icon,
  label,
  value,
  ltr = false,
  className = "",
}: {
  icon: typeof Layers;
  label: string;
  value: React.ReactNode;
  ltr?: boolean;
  className?: string;
}) {
  return (
    <div className={`rounded-xl border border-cream-200/[0.06] bg-ink-950/30 p-3.5 ${className}`}>
      <p className="flex items-center gap-1.5 text-[11px] text-cream-200/40">
        <Icon className="h-3.5 w-3.5 text-cream-300/60" />
        {label}
      </p>
      <div
        className="mt-1.5 whitespace-pre-line text-sm font-medium leading-6 text-cream-100"
        dir={ltr ? "ltr" : undefined}
        style={ltr ? { textAlign: "right" } : undefined}
      >
        {value}
      </div>
    </div>
  );
}

export default async function JobCardPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ warning?: string }>;
}) {
  const { supabase, profile, permissions } = await requireProfile();
  const { id } = await params;
  const sp = await searchParams;

  const detail = await getJobDetail(supabase, id);
  if (!detail) notFound();

  const canEditJob = hasPermission(permissions, "jobs.edit");

  const [profiles, org, workTypes] = await Promise.all([
    getProfiles(supabase),
    getOrgSettings(supabase),
    canEditJob
      ? getWorkTypes(supabase, { includeInactive: true })
      : Promise.resolve<WorkType[]>([]),
  ]);

  const { job, workType, creator, technician, stages, materials, photos, payments, auditLogs } =
    detail;

  const workTypeName = workType?.name ?? "نوع عمل غير متاح";
  const creatorName = creator?.full_name ?? "غير معروف";
  const technicianName = technician?.full_name ?? "لم يُسند بعد";
  const agreed = job.agreed_price !== null ? Number(job.agreed_price) : null;
  const budget = job.budget !== null ? Number(job.budget) : null;
  const progress = jobProgress(job, stages);
  const overdue = isJobOverdue(job);
  const materialsCost = jobMaterialsCost(materials);
  const netProfit = jobNetProfit(job, materials);

  // الصلاحيات الفعلية للمستخدم الحالي
  const canViewFinance = hasPermission(permissions, "finance.view");
  const canRecordPayment = hasPermission(permissions, "finance.record_payment");
  const canPrice = hasPermission(permissions, "jobs.price");
  const canReject = hasPermission(permissions, "jobs.reject");
  const canSetup = hasPermission(permissions, "jobs.setup");
  const canApproveClosure = hasPermission(permissions, "jobs.approve_closure");
  const canRequestClosure = hasPermission(permissions, "jobs.request_closure");
  const canViewAudit = hasPermission(permissions, "audit.view");
  const canUploadSitePhotos = hasPermission(permissions, "photos.site");
  const canViewAll = hasPermission(permissions, "jobs.view_all");

  // الصلاحيات الميدانية (تطابق can_edit_fieldwork في قاعدة البيانات)
  const fieldCtx = {
    status: job.status,
    assignedTechnicianId: job.assigned_technician_id,
    userId: profile.id,
  };
  const canEditStages = canEditFieldwork(permissions, "stages.manage", fieldCtx);
  const canEditMaterials = canEditFieldwork(permissions, "materials.manage", fieldCtx);
  const canUploadField = canEditFieldwork(permissions, "photos.upload", fieldCtx);

  const isAssignedTechnician = job.assigned_technician_id === profile.id;
  const showClosure = canRequestClosure && (isAssignedTechnician || canViewAll);
  const showFieldWorkspace = canUploadField || showClosure;
  const showPricing = canPrice || canReject;
  const showSupervisor = canSetup || canApproveClosure;

  const canTakeAction =
    canEditJob ||
    showPricing ||
    showSupervisor ||
    canRecordPayment ||
    showFieldWorkspace;
  const showFollowUp = profile.role === "sales" || !canTakeAction;

  const paidTotal = canViewFinance ? sumNumbers(payments.map((p) => p.amount)) : 0;
  const remaining = agreed !== null && canViewFinance ? Math.max(agreed - paidTotal, 0) : null;

  const siteCount = photos.filter((p) => p.photo_type === "site").length;
  const beforeCount = photos.filter((p) => p.photo_type === "before").length;
  const afterCount = photos.filter((p) => p.photo_type === "after").length;

  const technicians = profiles
    .filter((p) => p.role === "technician")
    .map((p) => ({ id: p.id, full_name: p.full_name }));

  const paymentsSorted = [...payments].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
  );

  const showFieldQuickLinks = canEditStages || canEditMaterials;

  return (
    <div className="animate-fade-up">
      <div className="no-print mb-4">
        <Link
          href={roleHome(profile.role)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-cream-200/50 transition hover:text-cream-100"
        >
          <ArrowRight className="h-3.5 w-3.5" />
          العودة إلى لوحة التحكم
        </Link>
      </div>

      <PageHeader
        eyebrow={`بطاقة الطلب الرقمية · ${job.job_code}`}
        title={job.customer_name}
        description={`${workTypeName} · آخر تحديث ${formatDateTime(job.updated_at)}${overdue ? " · متأخر عن تاريخ التسليم" : ""}`}
        actions={
          <PrintShareBar
            job={job}
            org={org}
            workTypeName={workTypeName}
            creatorName={creatorName}
            technicianName={technician?.full_name ?? ""}
            stages={stages}
            materials={materials}
            paidTotal={paidTotal}
            photoCounts={{ site: siteCount, before: beforeCount, after: afterCount }}
            showFinance={canViewFinance}
          />
        }
      />

      {sp.warning === "photos" && (
        <Feedback
          state={{
            ok: false,
            error:
              "تم إنشاء الطلب بنجاح، لكن تعذر رفع بعض صور الموقع. يمكنك إعادة المحاولة لاحقاً أو إبلاغ الإدارة.",
          }}
          className="mb-5"
        />
      )}

      {/* شريط الحالة السريع */}
      <div className="mb-6 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <div className="surface p-4">
          <p className="text-[11px] text-cream-200/40">حالة الطلب</p>
          <div className="mt-2">
            <StatusBadge status={job.status} />
          </div>
          <p className="mt-2 text-[11px] leading-5 text-cream-200/40">{STATUS_HINTS[job.status]}</p>
        </div>

        <div className="surface p-4">
          <div className="flex items-center justify-between">
            <p className="text-[11px] text-cream-200/40">نسبة الإنجاز</p>
            <span className="text-lg font-bold text-cream-50">{progress}%</span>
          </div>
          <ProgressBar
            value={progress}
            className="mt-4"
            tone={job.status === "completed" ? "success" : overdue ? "danger" : "cream"}
          />
          <p className="mt-3 text-[11px] text-cream-200/40">
            {stages.length > 0
              ? `${stages.filter((s) => s.status === "done").length} من ${stages.length} مرحلة مكتملة`
              : "لم تُضف مراحل تنفيذ بعد"}
          </p>
        </div>

        {canViewFinance ? (
          <>
            <div className="surface p-4">
              <p className="flex items-center gap-1.5 text-[11px] text-cream-200/40">
                <Wallet className="h-3.5 w-3.5 text-cream-300/60" />
                السعر المعتمد
              </p>
              <p className="mt-2 truncate text-xl font-bold text-cream-50">
                {agreed !== null ? formatCurrency(agreed) : "غير مسعّر"}
              </p>
              <p className="mt-1.5 text-[11px] text-cream-200/40">
                {budget !== null
                  ? `الميزانية التقديرية: ${formatCurrency(budget)}`
                  : "لا توجد ميزانية مسجلة"}
              </p>
            </div>
            <div className="surface p-4">
              <p className="flex items-center gap-1.5 text-[11px] text-cream-200/40">
                <Coins className="h-3.5 w-3.5 text-cream-300/60" />
                المدفوع / المتبقي
              </p>
              <p className="mt-2 truncate text-xl font-bold text-cream-50">
                {formatCurrency(paidTotal)}
                <span className="mx-1.5 text-base font-normal text-cream-200/25">/</span>
                <span className="text-cream-200">
                  {remaining !== null ? formatCurrency(remaining) : "—"}
                </span>
              </p>
              <p className="mt-1.5 text-[11px] text-cream-200/40">
                {payments.length > 0 ? `${payments.length} دفعة مسجلة` : "لم تُسجل دفعات بعد"}
              </p>
            </div>
          </>
        ) : (
          <>
            <div className="surface p-4">
              <p className="flex items-center gap-1.5 text-[11px] text-cream-200/40">
                <Camera className="h-3.5 w-3.5 text-cream-300/60" />
                صور قبل / بعد
              </p>
              <p className="mt-2 text-xl font-bold text-cream-50">
                <span className={beforeCount > 0 ? "text-cream-50" : "text-danger-400"}>
                  {beforeCount}
                </span>
                <span className="mx-1.5 text-cream-200/25">/</span>
                <span className={afterCount > 0 ? "text-cream-50" : "text-danger-400"}>
                  {afterCount}
                </span>
              </p>
              <p className="mt-1.5 text-[11px] text-cream-200/40">مطلوبتان لطلب الإغلاق</p>
            </div>
            <div className="surface p-4">
              <p className="flex items-center gap-1.5 text-[11px] text-cream-200/40">
                <Boxes className="h-3.5 w-3.5 text-cream-300/60" />
                بنود الخامات
              </p>
              <p className="mt-2 text-xl font-bold text-cream-50">{materials.length}</p>
              <p className="mt-1.5 text-[11px] text-cream-200/40">
                {siteCount > 0 ? `${siteCount} صورة للموقع` : "لا توجد صور للموقع"}
              </p>
            </div>
          </>
        )}
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_390px]">
        {/* العمود الرئيسي */}
        <div className="min-w-0 space-y-6">
          <section className="surface p-5">
            <h2 className="section-title mb-4">
              <FileText className="h-[18px] w-[18px] text-cream-300" />
              تفاصيل الطلب
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <DetailRow icon={UserRound} label="العميل" value={job.customer_name} />
              <DetailRow icon={Phone} label="رقم الجوال" value={job.customer_phone || "—"} ltr />
              <DetailRow icon={Layers} label="نوع العمل" value={workTypeName} />
              <DetailRow
                icon={CalendarDays}
                label="تاريخ التسليم"
                value={
                  job.due_date ? (
                    <span className={overdue ? "text-danger-400" : undefined}>
                      {formatDate(job.due_date)}
                      {overdue ? " (متأخر)" : ""}
                    </span>
                  ) : (
                    "غير محدد"
                  )
                }
              />
              <DetailRow
                icon={CalendarClock}
                label="موعد الاكتمال المتوقع"
                value={
                  job.expected_completion_at
                    ? formatDateTimeRiyadh(job.expected_completion_at)
                    : "يُحدد عند إسناد الطلب للفني"
                }
              />
              <DetailRow icon={Ruler} label="المقاسات الأولية" value={job.initial_dimensions || "—"} />
              <DetailRow
                icon={Ruler}
                label="المقاسات النهائية المعتمدة"
                value={job.final_dimensions || "لم تُعتمد بعد"}
              />
              <DetailRow
                icon={Wallet}
                label="الميزانية التقديرية"
                value={budget !== null ? formatCurrency(budget) : "غير محددة"}
              />
              <DetailRow
                icon={Wallet}
                label="السعر المعتمد"
                value={agreed !== null ? formatCurrency(agreed) : "لم يُعتمد بعد"}
              />
              <DetailRow
                icon={FileText}
                label="ملاحظات"
                value={job.notes || "لا توجد ملاحظات"}
                className="sm:col-span-2"
              />
            </div>

            {canEditJob && (
              <div className="mt-5 border-t border-cream-200/[0.06] pt-5">
                <EditJobPanel job={job} workTypes={workTypes} />
              </div>
            )}
          </section>

          {canViewFinance && netProfit !== null && agreed !== null && (
            <section id="profit" className="surface scroll-mt-24 p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 className="section-title">
                  <TrendingUp className="h-[18px] w-[18px] text-cream-300" />
                  ربحية الطلب
                </h2>
                <span
                  className={`chip font-semibold ${
                    netProfit >= 0 ? "text-success-400" : "text-danger-400"
                  }`}
                >
                  صافي الربح: {formatCurrency(netProfit)}
                </span>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-cream-200/[0.06] bg-ink-950/30 p-3.5">
                  <p className="text-[11px] text-cream-200/40">السعر المعتمد</p>
                  <p className="mt-1.5 truncate text-lg font-bold text-cream-50">
                    {formatCurrency(agreed)}
                  </p>
                </div>
                <div className="rounded-xl border border-cream-200/[0.06] bg-ink-950/30 p-3.5">
                  <p className="text-[11px] text-cream-200/40">تكلفة الخامات</p>
                  <p className="mt-1.5 truncate text-lg font-bold text-cream-50">
                    {formatCurrency(materialsCost)}
                  </p>
                </div>
                <div
                  className={`rounded-xl border p-3.5 ${
                    netProfit >= 0
                      ? "border-success-400/20 bg-success-500/[0.06]"
                      : "border-danger-400/20 bg-danger-500/[0.06]"
                  }`}
                >
                  <p className="text-[11px] text-cream-200/40">صافي ربح الطلب</p>
                  <p
                    className={`mt-1.5 truncate text-lg font-bold ${
                      netProfit >= 0 ? "text-success-400" : "text-danger-400"
                    }`}
                  >
                    {formatCurrency(netProfit)}
                  </p>
                </div>
              </div>
              <p className="mt-3 text-[11px] leading-6 text-cream-200/40">
                صافي ربح الطلب = السعر المعتمد − تكلفة الخامات (تُحسب بالكمية الفعلية إن سُجلت، وإلا
                بالكمية المقدرة). لا يشمل المصاريف العامة والرواتب والمكافآت.
              </p>
            </section>
          )}

          <section id="stages" className="surface scroll-mt-24 p-5">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="section-title">
                <ListChecks className="h-[18px] w-[18px] text-cream-300" />
                مراحل التنفيذ
              </h2>
              <span className="chip">{progress}% مكتمل</span>
            </div>
            <StageManager jobId={job.id} stages={stages} canEdit={canEditStages} />
          </section>

          <section id="materials" className="surface scroll-mt-24 p-5">
            <h2 className="section-title mb-4">
              <Boxes className="h-[18px] w-[18px] text-cream-300" />
              الخامات المصروفة
            </h2>
            <MaterialManager
              jobId={job.id}
              materials={materials}
              canEdit={canEditMaterials}
              canDelete={canEditMaterials}
            />
          </section>

          <section id="photos" className="surface scroll-mt-24 p-5">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="section-title">
                <Camera className="h-[18px] w-[18px] text-cream-300" />
                الصور المرفقة
              </h2>
              <span className="chip">{photos.length} صورة</span>
            </div>
            <PhotosGallery photos={photos} jobCode={job.job_code} />

            {canUploadSitePhotos && (
              <div className="mt-5 border-t border-cream-200/[0.06] pt-5">
                <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold text-cream-100">
                  <Camera className="h-3.5 w-3.5 text-cream-300" />
                  إضافة صور الموقع
                </h3>
                <PhotoUploadForm jobId={job.id} mode="site" siteCount={siteCount} />
              </div>
            )}
          </section>

          {canViewAudit && (
            <section id="audit" className="surface scroll-mt-24 p-5">
              <div className="mb-4 flex items-center justify-between gap-3">
                <h2 className="section-title">
                  <History className="h-[18px] w-[18px] text-cream-300" />
                  سجل التدقيق
                </h2>
                <span className="chip">{auditLogs.length} حدث</span>
              </div>
              <div className="max-h-[560px] overflow-y-auto pl-1">
                <AuditTimeline logs={auditLogs} profiles={profiles} />
              </div>
            </section>
          )}
        </div>

        {/* العمود الجانبي */}
        <aside className="min-w-0 space-y-6">
          {showFieldWorkspace && (
            <section id="tech-workspace" className="surface glass-glow scroll-mt-24 p-5">
              <div className="mb-4 flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-cream-100/25 bg-gradient-to-br from-cream-100 to-cream-300 text-ink-950">
                  <Wrench className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold text-cream-50">العمل الميداني</h2>
                  <p className="text-[11px] text-cream-200/40">الصور وطلب الإغلاق</p>
                </div>
              </div>

              <div className="space-y-5">
                {showFieldQuickLinks && (
                  <div className="grid grid-cols-2 gap-2">
                    {canEditStages && (
                      <a href="#stages" className="btn btn-secondary btn-sm w-full">
                        <ListChecks className="h-3.5 w-3.5" />
                        تحديث المراحل
                      </a>
                    )}
                    {canEditMaterials && (
                      <a href="#materials" className="btn btn-secondary btn-sm w-full">
                        <Boxes className="h-3.5 w-3.5" />
                        تسجيل الخامات
                      </a>
                    )}
                  </div>
                )}

                {canUploadField && (
                  <div>
                    <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold text-cream-100">
                      <Camera className="h-3.5 w-3.5 text-cream-300" />
                      رفع صور «قبل» و«بعد»
                    </h3>
                    <PhotoUploadForm
                      jobId={job.id}
                      beforeCount={beforeCount}
                      afterCount={afterCount}
                    />
                  </div>
                )}

                {canUploadField && showClosure && <div className="divider" />}

                {showClosure && (
                  <div>
                    <h3 className="mb-3 text-xs font-semibold text-cream-100">طلب الإغلاق</h3>
                    <ClosurePanel
                      jobId={job.id}
                      status={job.status}
                      beforeCount={beforeCount}
                      afterCount={afterCount}
                      canRequest={canRequestClosure}
                    />
                  </div>
                )}
              </div>
            </section>
          )}

          {showFollowUp && (
            <section className="surface glass-glow p-5">
              <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-cream-50">
                <ClipboardList className="h-4 w-4 text-cream-300" />
                متابعة الطلب
              </h2>
              <StatusBadge status={job.status} />
              <p className="mt-3 text-xs leading-7 text-cream-200/55">{salesNextStep(job.status)}</p>
              <div className="mt-4">
                <div className="mb-2 flex items-center justify-between text-[11px]">
                  <span className="text-cream-200/40">نسبة الإنجاز</span>
                  <span className="font-semibold text-cream-100">{progress}%</span>
                </div>
                <ProgressBar
                  value={progress}
                  tone={job.status === "completed" ? "success" : "cream"}
                />
              </div>
            </section>
          )}

          {showPricing && (
            <section id="pricing" className="surface glass-glow scroll-mt-24 p-5">
              <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-cream-50">
                <Wallet className="h-4 w-4 text-cream-300" />
                التسعير والاعتماد
              </h2>
              <PricingPanel
                jobId={job.id}
                status={job.status}
                agreedPrice={agreed}
                budget={budget}
                canPrice={canPrice}
                canReject={canReject}
              />
            </section>
          )}

          {showSupervisor && (
            <section id="supervisor" className="surface scroll-mt-24 p-5">
              <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-cream-50">
                <ClipboardList className="h-4 w-4 text-cream-300" />
                الإجراءات الإشرافية
              </h2>
              <SupervisorActionPanel
                job={job}
                technicians={technicians}
                permissions={permissions}
              />
            </section>
          )}

          {canRecordPayment && (
            <section id="payments" className="surface scroll-mt-24 p-5">
              <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-cream-50">
                <Coins className="h-4 w-4 text-cream-300" />
                تسجيل دفعة
              </h2>
              {canViewFinance ? (
                <RecordPaymentPanel
                  jobId={job.id}
                  status={job.status}
                  agreedPrice={agreed}
                  paid={paidTotal}
                />
              ) : (
                <InfoNote tone="warning">
                  تسجيل الدفعات يتطلب صلاحية «عرض المالية والدفعات» إضافة إلى صلاحية «تسجيل
                  الدفعات».
                </InfoNote>
              )}
            </section>
          )}

          {canViewFinance && (
            <section className="surface p-5">
              <div className="mb-4 flex items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-cream-50">
                  <Coins className="h-4 w-4 text-cream-300" />
                  الدفعات المسجلة
                </h2>
                <span className="chip">{payments.length}</span>
              </div>

              {agreed === null ? (
                <InfoNote tone="warning" className="mb-4">
                  لم يُعتمد سعر لهذا الطلب بعد، ولا يمكن تسجيل دفعات قبل اعتماد عرض السعر.
                </InfoNote>
              ) : (
                <div className="mb-4 grid grid-cols-3 gap-2 rounded-xl border border-cream-200/[0.06] bg-ink-950/35 p-3 text-center">
                  <div>
                    <p className="text-[10px] text-cream-200/40">المعتمد</p>
                    <p className="mt-1 text-[11px] font-semibold text-cream-100">
                      {formatCurrency(agreed)}
                    </p>
                  </div>
                  <div className="border-x border-cream-200/[0.06]">
                    <p className="text-[10px] text-cream-200/40">المدفوع</p>
                    <p className="mt-1 text-[11px] font-semibold text-success-400">
                      {formatCurrency(paidTotal)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-cream-200/40">المتبقي</p>
                    <p className="mt-1 text-[11px] font-semibold text-cream-200">
                      {formatCurrency(remaining ?? 0)}
                    </p>
                  </div>
                </div>
              )}

              {paymentsSorted.length === 0 ? (
                <p className="rounded-xl border border-dashed border-cream-200/[0.12] px-4 py-5 text-center text-[11px] text-cream-200/35">
                  لا توجد دفعات مسجلة على هذا الطلب.
                </p>
              ) : (
                <ul className="space-y-2">
                  {paymentsSorted.map((payment) => (
                    <li
                      key={payment.id}
                      className="rounded-xl border border-cream-200/[0.06] bg-ink-950/30 px-3.5 py-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-cream-100">
                            {PAYMENT_TYPE_LABELS[payment.payment_type]}
                          </p>
                          <p className="mt-1 text-[10px] text-cream-200/45">
                            طريقة الدفع:{" "}
                            {PAYMENT_METHOD_LABELS[payment.method] ?? payment.method}
                          </p>
                          <p className="mt-0.5 text-[10px] text-cream-200/35">
                            {formatDateTime(payment.created_at)}
                          </p>
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-1.5">
                          <span className="text-xs font-semibold text-success-400">
                            {formatCurrency(payment.amount)}
                          </span>
                          {payment.receiptUrl ? (
                            <a
                              href={payment.receiptUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[10px] font-medium text-cream-300 transition hover:text-cream-50"
                            >
                              <ExternalLink className="h-3 w-3" />
                              عرض الإيصال
                            </a>
                          ) : payment.receipt_path ? (
                            <span className="text-[10px] text-cream-200/35">الإيصال غير متاح</span>
                          ) : (
                            <span className="text-[10px] text-cream-200/35">لا يوجد إيصال</span>
                          )}
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          <section className="surface p-5">
            <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-cream-50">
              <UserRound className="h-4 w-4 text-cream-300" />
              أطراف الطلب والتواريخ
            </h2>
            <dl className="space-y-3 text-xs">
              <div className="flex items-start justify-between gap-3">
                <dt className="text-cream-200/40">أنشأ الطلب</dt>
                <dd className="text-left font-medium text-cream-100">{creatorName}</dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="text-cream-200/40">الفني المسؤول</dt>
                <dd className="text-left font-medium text-cream-100">{technicianName}</dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="text-cream-200/40">موعد الاكتمال المتوقع</dt>
                <dd className="text-left font-medium text-cream-100">
                  {job.expected_completion_at
                    ? formatDateTimeRiyadh(job.expected_completion_at)
                    : "غير محدد"}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="text-cream-200/40">تاريخ الإنشاء</dt>
                <dd className="text-left font-medium text-cream-100">
                  {formatDateTime(job.created_at)}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="text-cream-200/40">آخر تحديث</dt>
                <dd className="text-left font-medium text-cream-100">
                  {formatDateTime(job.updated_at)}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="text-cream-200/40">الحالة</dt>
                <dd className="text-left font-medium text-cream-100">{STATUS_LABELS[job.status]}</dd>
              </div>
            </dl>
          </section>
        </aside>
      </div>
    </div>
  );
}
