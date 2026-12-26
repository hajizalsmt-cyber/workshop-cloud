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
  Plus,
  Wallet,
} from "lucide-react";
import { requireProfile } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { getJobs, getPhotos, getStages, getWorkTypes } from "@/lib/queries";
import {
  formatCurrency,
  formatDate,
  isJobOverdue,
  jobProgress,
  sumNumbers,
} from "@/lib/format";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatCard } from "@/components/ui/StatCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { EmptyState } from "@/components/ui/EmptyState";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "لوحة المندوب" };

export default async function SalesPage() {
  const { supabase, profile, permissions } = await requireProfile();
  const canCreate = hasPermission(permissions, "jobs.create");

  const [workTypes, jobs, stages, photos] = await Promise.all([
    getWorkTypes(supabase, { includeInactive: true }),
    getJobs(supabase),
    getStages(supabase),
    getPhotos(supabase),
  ]);

  const stagesByJob = new Map<string, typeof stages>();
  for (const stage of stages) {
    const list = stagesByJob.get(stage.job_id) ?? [];
    list.push(stage);
    stagesByJob.set(stage.job_id, list);
  }

  const typeById = new Map(workTypes.map((type) => [type.id, type.name]));
  const activeJobs = jobs.filter((job) => job.status !== "completed" && job.status !== "rejected");
  const completedJobs = jobs.filter((job) => job.status === "completed");
  const approvedValue = sumNumbers(
    jobs.filter((job) => job.status !== "rejected").map((job) => job.agreed_price),
  );

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="مساحة المندوب"
        title={`أهلاً، ${profile.full_name}`}
        description="أنشئ طلباً جديداً وتابع حالة طلباتك لحظة بلحظة من التسعير حتى الإغلاق."
        actions={
          canCreate ? (
            <Link href="/jobs/new" className="btn btn-primary">
              <Plus className="h-4 w-4" />
              طلب جديد
            </Link>
          ) : undefined
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label="إجمالي طلباتي" value={jobs.length} icon={ClipboardList} />
        <StatCard
          label="قيد المتابعة"
          value={activeJobs.length}
          hint="تشمل الجديدة وقيد التنفيذ"
          icon={Clock}
          tone="cream"
        />
        <StatCard label="طلبات مكتملة" value={completedJobs.length} icon={CheckCircle2} tone="success" />
        <StatCard
          label="قيمة الطلبات المعتمدة"
          value={formatCurrency(approvedValue)}
          icon={Wallet}
        />
      </div>

      <section className="min-w-0">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="section-title">
            <ClipboardList className="h-[18px] w-[18px] text-cream-300" />
            طلباتي
            <span className="rounded-full border border-cream-200/10 bg-cream-100/[0.04] px-2 py-0.5 text-[11px] font-medium text-cream-200/60">
              {jobs.length}
            </span>
          </h2>
        </div>

        {jobs.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            title="لا توجد طلبات بعد"
            description={
              canCreate
                ? "ابدأ بإنشاء أول طلب من زر «طلب جديد»، وستظهر هنا حالة الطلب ونسبة الإنجاز مباشرة."
                : "لا توجد طلبات مرتبطة بحسابك حالياً. إنشاء الطلبات يتطلب صلاحية «إنشاء طلب جديد»."
            }
            action={
              canCreate ? (
                <Link href="/jobs/new" className="btn btn-secondary btn-sm">
                  <Plus className="h-3.5 w-3.5" />
                  إنشاء أول طلب
                </Link>
              ) : undefined
            }
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {jobs.map((job) => {
              const jobStages = stagesByJob.get(job.id) ?? [];
              const doneStages = jobStages.filter((s) => s.status === "done").length;
              const progress = jobProgress(job, jobStages);
              const sitePhotos = photos.filter(
                (p) => p.job_id === job.id && p.photo_type === "site",
              ).length;
              const overdue = isJobOverdue(job);
              const value = job.agreed_price ?? job.budget;

              return (
                <Link
                  key={job.id}
                  href={`/jobs/${job.id}`}
                  className="surface surface-hover group flex flex-col p-5"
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
                    {overdue && (
                      <span className="chip border-danger-400/25 bg-danger-500/10 text-danger-400">
                        متأخر عن التسليم
                      </span>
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

                  <div className="mt-5 grid grid-cols-3 gap-2 border-t border-cream-200/[0.06] pt-4 text-[11px]">
                    <div>
                      <p className="text-cream-200/35">
                        {job.agreed_price !== null ? "السعر المعتمد" : "الميزانية"}
                      </p>
                      <p className="mt-1 truncate font-semibold text-cream-100">
                        {value !== null && value !== undefined ? formatCurrency(value) : "غير مسعّر"}
                      </p>
                    </div>
                    <div>
                      <p className="flex items-center gap-1 text-cream-200/35">
                        <CalendarDays className="h-3 w-3" />
                        التسليم
                      </p>
                      <p
                        className={`mt-1 truncate font-semibold ${
                          overdue ? "text-danger-400" : "text-cream-100"
                        }`}
                      >
                        {job.due_date ? formatDate(job.due_date) : "غير محدد"}
                      </p>
                    </div>
                    <div>
                      <p className="flex items-center gap-1 text-cream-200/35">
                        <ListChecks className="h-3 w-3" />
                        المراحل
                      </p>
                      <p className="mt-1 truncate font-semibold text-cream-100">
                        {jobStages.length > 0 ? `${doneStages} من ${jobStages.length}` : "لم تبدأ"}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-cream-200/[0.06] pt-3.5">
                    <span className="flex items-center gap-1.5 text-[11px] text-cream-200/35">
                      <Camera className="h-3.5 w-3.5" />
                      {sitePhotos > 0 ? `${sitePhotos} صورة للموقع` : "لا توجد صور للموقع"}
                    </span>
                    <span className="flex items-center gap-1 text-[11px] font-semibold text-cream-200/70 transition group-hover:text-cream-50">
                      عرض البطاقة
                      <ArrowLeft className="h-3.5 w-3.5 transition group-hover:-translate-x-0.5" />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
