import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarDays,
  Camera,
  CheckCircle2,
  ClipboardList,
  Clock,
  Layers,
  ListChecks,
  PackagePlus,
  Wrench,
} from "lucide-react";
import { requireProfile } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { getJobs, getMaterials, getPhotos, getStages, getWorkTypes } from "@/lib/queries";
import { formatDate, isJobOverdue, jobProgress } from "@/lib/format";
import { ROLE_LABELS } from "@/lib/constants";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatCard } from "@/components/ui/StatCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { EmptyState } from "@/components/ui/EmptyState";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "لوحة الفني" };

export default async function TechnicianPage() {
  const { supabase, profile, permissions } = await requireProfile();
  const hasRequestClosurePermission = hasPermission(permissions, "jobs.request_closure");
  const canViewAll = hasPermission(permissions, "jobs.view_all");

  const [jobs, stages, photos, materials, workTypes] = await Promise.all([
    getJobs(supabase),
    getStages(supabase),
    getPhotos(supabase),
    getMaterials(supabase),
    getWorkTypes(supabase, { includeInactive: true }),
  ]);

  const typeById = new Map(workTypes.map((type) => [type.id, type.name]));
  const activeJobs = jobs.filter((job) => job.status === "in_workshop" || job.status === "ready_install");
  const closedJobs = jobs.filter((job) => job.status === "completed" || job.status === "rejected");
  const waitingClosure = jobs.filter((job) => job.status === "ready_install");
  const completedJobs = jobs.filter((job) => job.status === "completed");

  const ordered = [...activeJobs, ...closedJobs];

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="مساحة الفني"
        title={`مهامك، ${profile.full_name}`}
        description="حدّث مراحل التنفيذ، سجّل صرف الخامات، وارفع صور «قبل» و«بعد» قبل طلب إغلاق المهمة."
        actions={
          <span className="chip">
            <Wrench className="h-3.5 w-3.5 text-cream-300" />
            {ROLE_LABELS.technician}
          </span>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label="المهام المسندة إليّ" value={jobs.length} icon={ClipboardList} />
        <StatCard
          label="قيد التنفيذ"
          value={activeJobs.filter((j) => j.status === "in_workshop").length}
          icon={Wrench}
          tone="cream"
        />
        <StatCard
          label="بانتظار اعتماد الإغلاق"
          value={waitingClosure.length}
          icon={Clock}
        />
        <StatCard label="مهام مكتملة" value={completedJobs.length} icon={CheckCircle2} tone="success" />
      </div>

      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="section-title">
          <ClipboardList className="h-[18px] w-[18px] text-cream-300" />
          المهام المسندة
          <span className="rounded-full border border-cream-200/10 bg-cream-100/[0.04] px-2 py-0.5 text-[11px] font-medium text-cream-200/60">
            {ordered.length}
          </span>
        </h2>
      </div>

      {ordered.length === 0 ? (
        <EmptyState
          icon={Wrench}
          title="لا توجد مهام مسندة إليك حالياً"
          description="عندما يعتمد المشرف مقاسات طلب ويُسنده إليك، ستظهر المهمة هنا مع كل التفاصيل المطلوبة للتنفيذ."
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {ordered.map((job) => {
            const jobStages = stages.filter((s) => s.job_id === job.id);
            const doneStages = jobStages.filter((s) => s.status === "done").length;
            const beforePhotos = photos.filter(
              (p) => p.job_id === job.id && p.photo_type === "before",
            ).length;
            const afterPhotos = photos.filter(
              (p) => p.job_id === job.id && p.photo_type === "after",
            ).length;
            const materialsCount = materials.filter((m) => m.job_id === job.id).length;
            const progress = jobProgress(job, jobStages);
            const overdue = isJobOverdue(job);
            const closed = job.status === "completed" || job.status === "rejected";
            const canRequestClosure =
              hasRequestClosurePermission &&
              (job.assigned_technician_id === profile.id || canViewAll) &&
              job.status === "in_workshop" &&
              beforePhotos > 0 &&
              afterPhotos > 0;

            return (
              <article
                key={job.id}
                className={`surface flex flex-col p-5 ${
                  closed ? "opacity-80" : "surface-hover"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span
                      dir="ltr"
                      className="inline-block text-[11px] font-semibold tracking-wider text-cream-300/70"
                    >
                      {job.job_code}
                    </span>
                    <h3 className="mt-1.5 truncate text-base font-semibold text-cream-50">
                      {job.customer_name}
                    </h3>
                  </div>
                  <StatusBadge status={job.status} />
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className="chip">
                    <Layers className="h-3 w-3 text-cream-300/70" />
                    {typeById.get(job.work_type_id) ?? "نوع عمل غير متاح"}
                  </span>
                  {job.due_date && (
                    <span
                      className={`chip ${
                        overdue ? "border-danger-400/25 bg-danger-500/10 text-danger-400" : ""
                      }`}
                    >
                      <CalendarDays className="h-3 w-3" />
                      {overdue ? "متأخر · " : "التسليم · "}
                      {formatDate(job.due_date)}
                    </span>
                  )}
                  {job.final_dimensions && (
                    <span className="chip max-w-full truncate">المقاسات: {job.final_dimensions}</span>
                  )}
                </div>

                <div className="mt-5">
                  <div className="mb-2 flex items-center justify-between text-[11px]">
                    <span className="text-cream-200/45">نسبة الإنجاز</span>
                    <span className="font-semibold text-cream-100">{progress}%</span>
                  </div>
                  <ProgressBar
                    value={progress}
                    tone={job.status === "completed" ? "success" : overdue ? "danger" : "cream"}
                  />
                </div>

                <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-cream-200/[0.06] bg-ink-950/35 p-3 text-center">
                  <div>
                    <p className="flex items-center justify-center gap-1 text-[10px] text-cream-200/35">
                      <ListChecks className="h-3 w-3" />
                      المراحل
                    </p>
                    <p className="mt-1 text-xs font-semibold text-cream-100">
                      {jobStages.length > 0 ? `${doneStages}/${jobStages.length}` : "—"}
                    </p>
                  </div>
                  <div className="border-x border-cream-200/[0.06]">
                    <p className="flex items-center justify-center gap-1 text-[10px] text-cream-200/35">
                      <Camera className="h-3 w-3" />
                      قبل / بعد
                    </p>
                    <p className="mt-1 text-xs font-semibold text-cream-100">
                      <span className={beforePhotos > 0 ? "text-cream-100" : "text-danger-400"}>
                        {beforePhotos}
                      </span>
                      {" / "}
                      <span className={afterPhotos > 0 ? "text-cream-100" : "text-danger-400"}>
                        {afterPhotos}
                      </span>
                    </p>
                  </div>
                  <div>
                    <p className="flex items-center justify-center gap-1 text-[10px] text-cream-200/35">
                      <PackagePlus className="h-3 w-3" />
                      الخامات
                    </p>
                    <p className="mt-1 text-xs font-semibold text-cream-100">{materialsCount}</p>
                  </div>
                </div>

                {job.status === "ready_install" && (
                  <p className="mt-4 rounded-xl border border-violet-300/20 bg-violet-400/[0.07] px-3.5 py-2.5 text-[11px] leading-6 text-violet-100/85">
                    تم إرسال طلب الإغلاق وهو بانتظار اعتماد المشرف. يمكنك متابعة التفاصيل أو إضافة
                    صور إضافية.
                  </p>
                )}
                {job.status === "in_workshop" && !canRequestClosure && (
                  <p className="mt-4 rounded-xl border border-amber-300/20 bg-amber-400/[0.06] px-3.5 py-2.5 text-[11px] leading-6 text-amber-100/80">
                    {hasRequestClosurePermission
                      ? "لإرسال طلب الإغلاق يلزم رفع صورة «قبل» وصورة «بعد» على الأقل."
                      : "إرسال طلب الإغلاق يتطلب صلاحية «طلب إغلاق الطلب»."}
                  </p>
                )}
                {job.status === "in_workshop" && canRequestClosure && (
                  <p className="mt-4 rounded-xl border border-success-400/20 bg-success-500/[0.07] px-3.5 py-2.5 text-[11px] leading-6 text-success-400">
                    صور «قبل» و«بعد» مكتملة — يمكنك الآن إرسال طلب الإغلاق من داخل المهمة.
                  </p>
                )}

                <div className="mt-5 flex items-center justify-between gap-3 border-t border-cream-200/[0.06] pt-4">
                  <span className="text-[11px] text-cream-200/35">
                    {closed
                      ? "المهمة مغلقة"
                      : job.status === "ready_install"
                        ? "بانتظار قرار المشرف"
                        : "تحديث المراحل والخامات والصور"}
                  </span>
                  <Link
                    href={`/jobs/${job.id}#tech-workspace`}
                    className={`btn btn-sm ${closed ? "btn-secondary" : "btn-primary"}`}
                  >
                    {closed ? "عرض البطاقة" : "فتح المهمة وتحديثها"}
                    <ArrowLeft className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
