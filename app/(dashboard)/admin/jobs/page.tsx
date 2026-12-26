import type { Metadata } from "next";
import Link from "next/link";
import {
  CalendarClock,
  ClipboardList,
  Filter,
  RotateCcw,
  Search,
  Wallet,
} from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import {
  getJobs,
  getMaterials,
  getPayments,
  getProfiles,
  getStages,
  getWorkTypes,
} from "@/lib/queries";
import {
  formatCurrency,
  isJobOverdue,
  jobProgress,
  sumNumbers,
} from "@/lib/format";
import { jobMaterialsCost, jobNetProfit, paidByJob } from "@/lib/finance";
import { JOB_STATUS_ORDER, STATUS_LABELS } from "@/lib/constants";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatCard } from "@/components/ui/StatCard";
import { AdminJobsTable, type AdminJobRow } from "@/components/admin/AdminJobsTable";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "جميع الطلبات — الإدارة" };

type SearchParams = Record<string, string | string[] | undefined>;

function single(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

export default async function AdminJobsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const { supabase, permissions } = await requirePermission("jobs.view_all");
  const canViewFinance = hasPermission(permissions, "finance.view");
  const sp = await searchParams;

  const [jobs, stages, payments, materials, workTypes, profiles] = await Promise.all([
    getJobs(supabase),
    getStages(supabase),
    canViewFinance ? getPayments(supabase) : Promise.resolve([]),
    canViewFinance ? getMaterials(supabase) : Promise.resolve([]),
    getWorkTypes(supabase, { includeInactive: true }),
    getProfiles(supabase),
  ]);

  const technicians = profiles
    .filter((person) => person.role === "technician")
    .map((person) => ({ id: person.id, full_name: person.full_name }));
  const profileById = new Map(profiles.map((person) => [person.id, person]));
  const typeById = new Map(workTypes.map((type) => [type.id, type.name]));
  const paidMap = paidByJob(payments);
  const materialsByJob = new Map<string, typeof materials>();
  for (const item of materials) {
    const list = materialsByJob.get(item.job_id);
    if (list) list.push(item);
    else materialsByJob.set(item.job_id, [item]);
  }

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

  const rows: AdminJobRow[] = filtered.map((job) => {
    const jobStages = stages.filter((stage) => stage.job_id === job.id);
    const paid = canViewFinance ? (paidMap.get(job.id) ?? 0) : 0;
    const agreed = canViewFinance && job.agreed_price !== null ? Number(job.agreed_price) : null;
    const jobMaterials = materialsByJob.get(job.id) ?? [];
    const profit = canViewFinance ? jobNetProfit(job, jobMaterials) : null;
    const materialsCost = canViewFinance ? jobMaterialsCost(jobMaterials) : 0;
    return {
      job,
      workTypeName: typeById.get(job.work_type_id) ?? "نوع عمل غير متاح",
      creatorName: profileById.get(job.created_by)?.full_name ?? "غير معروف",
      technicianName: job.assigned_technician_id
        ? (profileById.get(job.assigned_technician_id)?.full_name ?? "فني غير معروف")
        : null,
      paid,
      remaining: agreed !== null ? Math.max(agreed - paid, 0) : null,
      profit,
      materialsCost,
      progress: jobProgress(job, jobStages),
      overdue: isJobOverdue(job),
    };
  });

  const pricedFiltered = filtered.filter(
    (job) => job.status !== "rejected" && job.agreed_price !== null,
  );
  const contractedTotal = sumNumbers(pricedFiltered.map((job) => job.agreed_price));
  const jobsProfitTotal = rows.reduce((sum, row) => sum + (row.profit ?? 0), 0);
  const outstandingTotal = rows.reduce((sum, row) => sum + (row.remaining ?? 0), 0);
  const overdueCount = rows.filter((row) => row.overdue).length;
  const hasActiveFilters = Boolean(q || statusFilter || typeFilter || techFilter || overdueOnly);

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="إدارة الطلبات"
        title="جميع الطلبات"
        description="ابحث وفلتر في كل طلبات المؤسسة، وافتح أي طلب لإدارة التسعير والإسناد وقرارات الإغلاق وتسجيل الدفعات من مكان واحد."
        actions={
          <Link href="/admin/jobs" className="btn btn-secondary btn-sm sm:px-4 sm:py-2.5">
            <RotateCcw className="h-4 w-4" />
            تحديث القائمة
          </Link>
        }
      />

      <div
        className={`mb-6 grid grid-cols-2 gap-3 sm:gap-4 ${
          canViewFinance ? "xl:grid-cols-4" : "sm:grid-cols-2"
        }`}
      >
        <StatCard
          label="إجمالي الطلبات"
          value={jobs.length}
          hint={`${overdueCount} طلب متأخر ضمن النتائج`}
          icon={ClipboardList}
        />
        <StatCard
          label="نتائج الفلترة"
          value={rows.length}
          hint={hasActiveFilters ? "حسب الفلاتر المطبقة" : "جميع الطلبات"}
          icon={Filter}
          tone="cream"
        />
        {canViewFinance && (
          <>
            <StatCard
              label="القيمة المعتمدة للنتائج"
              value={formatCurrency(contractedTotal)}
              hint={`${pricedFiltered.length} طلب مسعّر · صافي الربح ${formatCurrency(jobsProfitTotal)}`}
              icon={Wallet}
            />
            <StatCard
              label="مستحقات النتائج"
              value={formatCurrency(outstandingTotal)}
              hint="المتبقي بعد خصم الدفعات"
              icon={CalendarClock}
              tone={outstandingTotal > 0 ? "danger" : "default"}
            />
          </>
        )}
      </div>

      <section className="surface mb-6 p-4 sm:p-5">
        <form method="get" action="/admin/jobs" className="space-y-4">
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
            <div>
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
              <label className="flex h-[42px] w-full cursor-pointer items-center gap-2.5 rounded-xl border border-cream-200/[0.1] bg-ink-950/70 px-3.5 text-xs text-cream-200/70">
                <input
                  type="checkbox"
                  name="overdue"
                  value="1"
                  defaultChecked={overdueOnly}
                  className="h-4 w-4 accent-cream-300"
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
              <Link href="/admin/jobs" className="btn btn-secondary btn-sm">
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

      <AdminJobsTable
        rows={rows}
        technicians={technicians}
        permissions={permissions}
        showFinance={canViewFinance}
      />
    </div>
  );
}
