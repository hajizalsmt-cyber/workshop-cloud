import type { Metadata } from "next";
import Link from "next/link";
import {
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Filter,
  RotateCcw,
  Search,
  Wrench,
} from "lucide-react";
import { requireProfile } from "@/lib/auth";
import { getJobs, getPhotos, getProfiles, getStages, getWorkTypes } from "@/lib/queries";
import { isJobOverdue, jobProgress } from "@/lib/format";
import { JOB_STATUS_ORDER, ROLE_LABELS, STATUS_LABELS } from "@/lib/constants";
import type { JobStatus } from "@/lib/types";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatCard } from "@/components/ui/StatCard";
import { Feedback } from "@/components/ui/Feedback";
import {
  SupervisorJobsTable,
  type SupervisorJobRow,
} from "@/components/supervisor/SupervisorJobsTable";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "لوحة المشرف" };

type SearchParams = Record<string, string | string[] | undefined>;

function single(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

const STATUS_PRIORITY: Record<JobStatus, number> = {
  ready_install: 0,
  approved: 1,
  in_workshop: 2,
  pricing: 3,
  new: 4,
  completed: 5,
  rejected: 6,
};

export default async function SupervisorPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const { supabase, profile, permissions } = await requireProfile();
  const sp = await searchParams;

  const [jobs, stages, photos, workTypes, profiles] = await Promise.all([
    getJobs(supabase),
    getStages(supabase),
    getPhotos(supabase),
    getWorkTypes(supabase, { includeInactive: true }),
    getProfiles(supabase),
  ]);

  const technicians = profiles
    .filter((p) => p.role === "technician")
    .map((p) => ({ id: p.id, full_name: p.full_name }));
  const profileById = new Map(profiles.map((p) => [p.id, p]));
  const typeById = new Map(workTypes.map((t) => [t.id, t.name]));

  const q = single(sp.q).trim();
  const statusFilter = single(sp.status);
  const typeFilter = single(sp.type);
  const techFilter = single(sp.tech);
  const overdueOnly = single(sp.overdue) === "1";

  const filtered = jobs.filter((job) => {
    if (q) {
      const haystack = `${job.job_code} ${job.customer_name} ${job.customer_phone}`.toLowerCase();
      if (!haystack.includes(q.toLowerCase())) return false;
    }
    if (statusFilter && job.status !== statusFilter) return false;
    if (typeFilter && job.work_type_id !== typeFilter) return false;
    if (techFilter === "unassigned" && job.assigned_technician_id) return false;
    if (techFilter && techFilter !== "unassigned" && job.assigned_technician_id !== techFilter)
      return false;
    if (overdueOnly && !isJobOverdue(job)) return false;
    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    const weight = STATUS_PRIORITY[a.status] - STATUS_PRIORITY[b.status];
    if (weight !== 0) return weight;
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  });

  const rows: SupervisorJobRow[] = sorted.map((job) => {
    const jobStages = stages.filter((s) => s.job_id === job.id);
    return {
      job,
      workTypeName: typeById.get(job.work_type_id) ?? "نوع عمل غير متاح",
      technicianName: job.assigned_technician_id
        ? (profileById.get(job.assigned_technician_id)?.full_name ?? "فني غير معروف")
        : null,
      progress: jobProgress(job, jobStages),
      doneStages: jobStages.filter((s) => s.status === "done").length,
      totalStages: jobStages.length,
      beforeCount: photos.filter((p) => p.job_id === job.id && p.photo_type === "before").length,
      afterCount: photos.filter((p) => p.job_id === job.id && p.photo_type === "after").length,
      overdue: isJobOverdue(job),
    };
  });

  const inWorkshop = jobs.filter((j) => j.status === "in_workshop").length;
  const waitingClosure = jobs.filter((j) => j.status === "ready_install").length;
  const overdueCount = jobs.filter((j) => isJobOverdue(j)).length;
  const hasActiveFilters = Boolean(q || statusFilter || typeFilter || techFilter || overdueOnly);

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="مساحة المشرف"
        title="إدارة الطلبات"
        description="راجع الطلبات، اعتمد المقاسات النهائية وأسند الفنيين، وتابع نسب الإنجاز والتأخير، ثم اعتمد أو ارفض إغلاق الطلبات."
        actions={
          <span className="chip">
            <ClipboardCheck className="h-3.5 w-3.5 text-cream-300" />
            {ROLE_LABELS[profile.role]} · {profile.full_name}
          </span>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label="إجمالي الطلبات" value={jobs.length} icon={ClipboardList} />
        <StatCard label="قيد التنفيذ" value={inWorkshop} icon={Wrench} tone="cream" />
        <StatCard
          label="بانتظار قرار الإغلاق"
          value={waitingClosure}
          hint="تحتاج مراجعة واعتماد أو رفض"
          icon={CheckCircle2}
        />
        <StatCard
          label="طلبات متأخرة"
          value={overdueCount}
          hint="تجاوزت تاريخ التسليم"
          icon={CalendarClock}
          tone={overdueCount > 0 ? "danger" : "default"}
        />
      </div>

      <section className="surface mb-6 p-4 sm:p-5">
        <form method="get" action="/supervisor" className="space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-cream-50">
            <Filter className="h-4 w-4 text-cream-300" />
            تصفية الطلبات
            {hasActiveFilters && (
              <span className="rounded-full border border-cream-300/25 bg-cream-300/10 px-2 py-0.5 text-[10px] font-medium text-cream-200">
                مفعّلة
              </span>
            )}
          </div>

          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
            <div className="xl:col-span-1">
              <label htmlFor="filter_q" className="label">
                بحث
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-cream-200/25" />
                <input
                  id="filter_q"
                  name="q"
                  defaultValue={q}
                  className="input pr-10"
                  placeholder="رقم الطلب، العميل، الجوال"
                />
              </div>
            </div>

            <div>
              <label htmlFor="filter_status" className="label">
                الحالة
              </label>
              <select id="filter_status" name="status" defaultValue={statusFilter} className="input">
                <option value="">كل الحالات</option>
                {JOB_STATUS_ORDER.map((status) => (
                  <option key={status} value={status}>
                    {STATUS_LABELS[status]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="filter_type" className="label">
                نوع العمل
              </label>
              <select id="filter_type" name="type" defaultValue={typeFilter} className="input">
                <option value="">كل الأنواع</option>
                {workTypes.map((type) => (
                  <option key={type.id} value={type.id}>
                    {type.name}
                    {!type.is_active ? " (معطّل)" : ""}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="filter_tech" className="label">
                الفني
              </label>
              <select id="filter_tech" name="tech" defaultValue={techFilter} className="input">
                <option value="">كل الفنيين</option>
                <option value="unassigned">غير مُسند</option>
                {technicians.map((tech) => (
                  <option key={tech.id} value={tech.id}>
                    {tech.full_name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-end">
              <label className="flex h-[42px] w-full cursor-pointer items-center gap-2.5 rounded-xl border border-cream-200/10 bg-ink-950/70 px-3.5 text-xs text-cream-200/70">
                <input
                  type="checkbox"
                  name="overdue"
                  value="1"
                  defaultChecked={overdueOnly}
                  className="h-4 w-4 accent-[#dec193]"
                />
                المتأخرة فقط
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button type="submit" className="btn btn-primary btn-sm">
              <Filter className="h-3.5 w-3.5" />
              تطبيق الفلاتر
            </button>
            {hasActiveFilters && (
              <Link href="/supervisor" className="btn btn-secondary btn-sm">
                <RotateCcw className="h-3.5 w-3.5" />
                إعادة تعيين
              </Link>
            )}
            <span className="mr-auto text-[11px] text-cream-200/40">
              عرض {rows.length} من أصل {jobs.length} طلب
            </span>
          </div>
        </form>
      </section>

      {technicians.length === 0 && (
        <Feedback
          state={{
            ok: false,
            error:
              "لا يوجد مستخدمون بدور «فني» حالياً. أضف فنيين من صفحة المستخدمين والأدوار (مدير النظام) لتتمكن من إسناد الطلبات.",
          }}
          className="mb-5"
        />
      )}

      <SupervisorJobsTable rows={rows} technicians={technicians} permissions={permissions} />
    </div>
  );
}
