import type { Metadata } from "next";
import Link from "next/link";
import {
  BarChart3,
  CalendarDays,
  Coins,
  FileText,
  Filter,
  RotateCcw,
  Wallet,
} from "lucide-react";
import { requirePermissions } from "@/lib/auth";
import {
  getJobs,
  getMaterials,
  getPayments,
  getWorkTypes,
} from "@/lib/queries";
import { getOrgSettings } from "@/lib/org";
import {
  formatCurrency,
  formatDate,
  formatNumber,
  isJobOverdue,
  sumNumbers,
} from "@/lib/format";
import {
  formatSignedCurrency,
  materialActualCost,
  materialEstimatedCost,
  materialSaving,
  materialVariance,
  materialWasteCost,
  paidByJob,
  roundMoney,
  summarizeMaterials,
  type MaterialsSummary,
} from "@/lib/finance";
import { STATUS_LABELS } from "@/lib/constants";
import type { Job, JobStatus, MaterialUsage } from "@/lib/types";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatCard } from "@/components/ui/StatCard";
import { BrandMark } from "@/components/ui/BrandMark";
import { PrintReportButton } from "@/components/admin/PrintReportButton";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "التقارير والهدر — الإدارة" };

type SearchParams = Record<string, string | string[] | undefined>;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function single(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

/** تحويل الطابع الزمني إلى تاريخ محلي بصيغة YYYY-MM-DD للمقارنة مع الفلاتر. */
function localISODate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

type JobWasteRow = {
  jobId: string;
  jobCode: string;
  customerName: string;
  workTypeName: string;
  status: JobStatus;
  itemsCount: number;
  summary: MaterialsSummary;
  topWasteItemName: string | null;
  topWasteItemCost: number;
};

function SummaryLine({
  label,
  value,
  emphasis = false,
}: {
  label: string;
  value: string;
  emphasis?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-cream-200/[0.06] py-2.5 text-xs last:border-b-0">
      <span className="text-cream-200/45">{label}</span>
      <span className={`text-left font-semibold ${emphasis ? "text-cream-50" : "text-cream-100"}`}>
        {value}
      </span>
    </div>
  );
}

export default async function AdminReportsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const { supabase, profile } = await requirePermissions([
    "reports.view",
    "jobs.view_all",
    "finance.view",
  ]);
  const sp = await searchParams;

  const [jobs, materials, payments, workTypes, org] = await Promise.all([
    getJobs(supabase),
    getMaterials(supabase),
    getPayments(supabase),
    getWorkTypes(supabase, { includeInactive: true }),
    getOrgSettings(supabase),
  ]);

  const typeById = new Map(workTypes.map((type) => [type.id, type.name]));
  const jobById = new Map<string, Job>(jobs.map((job) => [job.id, job]));

  // فترة التقرير
  const fromRaw = single(sp.from);
  const toRaw = single(sp.to);
  let fromDate = DATE_RE.test(fromRaw) ? fromRaw : "";
  let toDate = DATE_RE.test(toRaw) ? toRaw : "";
  if (fromDate && toDate && fromDate > toDate) {
    const swap = fromDate;
    fromDate = toDate;
    toDate = swap;
  }

  const materialsInRange = materials.filter((material) => {
    const iso = localISODate(material.created_at);
    if (fromDate && iso < fromDate) return false;
    if (toDate && iso > toDate) return false;
    return true;
  });

  const totals = summarizeMaterials(materialsInRange);

  // الهدر مجمّعاً حسب الطلب
  const materialsByJob = new Map<string, MaterialUsage[]>();
  for (const material of materialsInRange) {
    const list = materialsByJob.get(material.job_id) ?? [];
    list.push(material);
    materialsByJob.set(material.job_id, list);
  }

  const jobWasteRows: JobWasteRow[] = Array.from(materialsByJob.entries())
    .map(([jobId, items]) => {
      const job = jobById.get(jobId);
      const summary = summarizeMaterials(items);
      const topItem = items.reduce((best, item) =>
        materialWasteCost(item) > materialWasteCost(best) ? item : best,
      );
      const topCost = materialWasteCost(topItem);
      return {
        jobId,
        jobCode: job?.job_code ?? "—",
        customerName: job?.customer_name ?? "طلب غير متاح",
        workTypeName: job ? (typeById.get(job.work_type_id) ?? "نوع عمل غير متاح") : "—",
        status: job?.status ?? "new",
        itemsCount: items.length,
        summary,
        topWasteItemName: topCost > 0 ? topItem.item_name : null,
        topWasteItemCost: topCost,
      };
    })
    .sort(
      (a, b) =>
        b.summary.wasteCost - a.summary.wasteCost ||
        b.summary.actualCost - a.summary.actualCost,
    );

  const materialRows = [...materialsInRange].sort(
    (a, b) =>
      materialWasteCost(b) - materialWasteCost(a) ||
      new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
  );

  // الملخص التشغيلي
  const activeJobs = jobs.filter(
    (job) => !["completed", "rejected"].includes(job.status),
  );
  const inWorkshop = jobs.filter((job) => job.status === "in_workshop").length;
  const readyInstall = jobs.filter((job) => job.status === "ready_install").length;
  const completedJobs = jobs.filter((job) => job.status === "completed").length;
  const rejectedJobs = jobs.filter((job) => job.status === "rejected").length;
  const pricingJobs = jobs.filter((job) => job.status === "new" || job.status === "pricing").length;
  const overdueJobs = jobs.filter((job) => isJobOverdue(job)).length;

  // الملخص المالي
  const paidMap = paidByJob(payments);
  const pricedJobs = jobs.filter(
    (job) => job.status !== "rejected" && job.agreed_price !== null,
  );
  const contractedTotal = roundMoney(sumNumbers(pricedJobs.map((job) => job.agreed_price)));
  const paidTotal = roundMoney(sumNumbers(payments.map((payment) => payment.amount)));
  const outstandingTotal = roundMoney(
    pricedJobs.reduce((sum, job) => {
      const remaining = Number(job.agreed_price) - (paidMap.get(job.id) ?? 0);
      return sum + Math.max(remaining, 0);
    }, 0),
  );

  const periodLabel =
    fromDate && toDate
      ? `من ${formatDate(fromDate)} إلى ${formatDate(toDate)}`
      : fromDate
        ? `من ${formatDate(fromDate)} حتى اليوم`
        : toDate
          ? `حتى ${formatDate(toDate)}`
          : "جميع الفترات";
  const hasFilter = Boolean(fromDate || toDate);

  const orgMeta = [
    org?.phone?.trim() ? `هاتف: ${org.phone.trim()}` : "",
    org?.address?.trim() ? `العنوان: ${org.address.trim()}` : "",
    org?.tax_number?.trim() ? `الرقم الضريبي: ${org.tax_number.trim()}` : "",
  ].filter(Boolean);

  return (
    <div className="animate-fade-up">
      <div className="no-print">
        <PageHeader
          eyebrow="التقارير الإدارية"
          title="التقارير والهدر"
          description="تحليل استهلاك الخامات ومقارنة الكميات المقدرة بالفعلي، مع ملخص تشغيلي ومالي شامل قابل للطباعة أو الحفظ بصيغة PDF."
          actions={<PrintReportButton />}
        />

        <section className="surface mb-6 p-4 sm:p-5">
          <form method="get" action="/admin/reports" className="space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-cream-50">
              <Filter className="h-4 w-4 text-cream-300" />
              فترة التقرير
              {hasFilter && (
                <span className="rounded-full border border-cream-300/25 bg-cream-300/10 px-2 py-0.5 text-[10px] font-medium text-cream-200">
                  مفعّلة
                </span>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[220px_220px_auto] lg:items-end">
              <div>
                <label htmlFor="report_from" className="label">
                  من تاريخ
                </label>
                <div className="relative">
                  <CalendarDays className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-cream-200/25" />
                  <input
                    id="report_from"
                    name="from"
                    type="date"
                    defaultValue={fromDate}
                    className="input pr-10"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="report_to" className="label">
                  إلى تاريخ
                </label>
                <div className="relative">
                  <CalendarDays className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-cream-200/25" />
                  <input
                    id="report_to"
                    name="to"
                    type="date"
                    defaultValue={toDate}
                    className="input pr-10"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button type="submit" className="btn btn-primary btn-sm">
                  <Filter className="h-3.5 w-3.5" />
                  تطبيق الفترة
                </button>
                {hasFilter && (
                  <Link href="/admin/reports" className="btn btn-secondary btn-sm">
                    <RotateCcw className="h-3.5 w-3.5" />
                    كل الفترات
                  </Link>
                )}
              </div>
            </div>
            <p className="text-[11px] leading-6 text-cream-200/40">
              تُفلتر بنود الخامات حسب تاريخ تسجيلها. اترك الحقلين فارغين لعرض جميع الفترات.
            </p>
          </form>
        </section>
      </div>

      <div className="report-print space-y-6">
        {/* ترويسة التقرير */}
        <section className="surface overflow-hidden p-5 sm:p-6">
          <div className="flex flex-col gap-5 md:flex-row md:items-start md:justify-between">
            <div className="min-w-0">
              <BrandMark org={org} size="lg" subtitle="تقرير الهدر واستهلاك الخامات" />
              {orgMeta.length > 0 && (
                <p className="mt-3 text-[11px] leading-6 text-cream-200/45">
                  {orgMeta.join(" · ")}
                </p>
              )}
            </div>
            <div className="shrink-0 md:text-left">
              <p className="eyebrow">تقرير دوري</p>
              <h2 className="mt-1.5 text-lg font-bold text-cream-50 sm:text-xl">
                تقرير الهدر واستهلاك الخامات
              </h2>
              <dl className="mt-3 space-y-1.5 text-[11px] text-cream-200/50">
                <div className="flex items-center gap-2 md:justify-end">
                  <dt className="text-cream-200/40">الفترة:</dt>
                  <dd className="font-medium text-cream-100">{periodLabel}</dd>
                </div>
                <div className="flex items-center gap-2 md:justify-end">
                  <dt className="text-cream-200/40">تاريخ الإصدار:</dt>
                  <dd className="font-medium text-cream-100">
                    {formatDate(new Date().toISOString())}
                  </dd>
                </div>
                <div className="flex items-center gap-2 md:justify-end">
                  <dt className="text-cream-200/40">أعدّه:</dt>
                  <dd className="font-medium text-cream-100">{profile.full_name}</dd>
                </div>
              </dl>
            </div>
          </div>
        </section>

        {/* مؤشرات الهدر */}
        <section>
          <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
            <h2 className="section-title">
              <BarChart3 className="h-[18px] w-[18px] text-cream-300" />
              ملخص الهدر والتكاليف
            </h2>
            <span className="text-[11px] text-cream-200/40">
              {totals.itemsCount} بند خامات · {totals.wasteItemsCount} بند تجاوز التقدير
            </span>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-5">
            <StatCard
              label="التكلفة المقدرة"
              value={formatCurrency(totals.estimatedCost)}
              hint="الكمية المقدرة × تكلفة الوحدة"
              icon={FileText}
            />
            <StatCard
              label="التكلفة الفعلية"
              value={formatCurrency(totals.actualCost)}
              hint="الكمية الفعلية × تكلفة الوحدة"
              icon={Wallet}
              tone="cream"
            />
            <StatCard
              label="قيمة الهدر"
              value={formatCurrency(totals.wasteCost)}
              hint="تجاوز الكمية المقدرة"
              icon={BarChart3}
              tone={totals.wasteCost > 0 ? "danger" : "success"}
            />
            <StatCard
              label="قيمة التوفير"
              value={formatCurrency(totals.saving)}
              hint="انخفاض الفعلي عن المقدر"
              icon={Coins}
              tone="success"
            />
            <StatCard
              label="صافي الفارق"
              value={formatSignedCurrency(totals.netVariance)}
              hint="الفعلي − المقدر"
              icon={BarChart3}
              tone={totals.netVariance > 0 ? "danger" : "default"}
            />
          </div>
        </section>

        {/* ملخص تشغيلي ومالي */}
        <section className="grid gap-4 lg:grid-cols-2">
          <div className="surface p-5">
            <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-cream-50">
              <FileText className="h-4 w-4 text-cream-300" />
              الملخص التشغيلي
            </h2>
            <SummaryLine label="إجمالي الطلبات" value={formatNumber(jobs.length)} />
            <SummaryLine label="الطلبات النشطة" value={formatNumber(activeJobs.length)} />
            <SummaryLine label="قيد التنفيذ" value={formatNumber(inWorkshop)} />
            <SummaryLine label="جاهزة لقرار الإغلاق" value={formatNumber(readyInstall)} />
            <SummaryLine label="الطلبات المكتملة" value={formatNumber(completedJobs)} />
            <SummaryLine label="الطلبات المرفوضة" value={formatNumber(rejectedJobs)} />
            <SummaryLine label="بانتظار التسعير" value={formatNumber(pricingJobs)} />
            <SummaryLine label="الطلبات المتأخرة" value={formatNumber(overdueJobs)} />
          </div>

          <div className="surface p-5">
            <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-cream-50">
              <Wallet className="h-4 w-4 text-cream-300" />
              الملخص المالي
            </h2>
            <SummaryLine
              label="القيمة المعتمدة للطلبات"
              value={formatCurrency(contractedTotal)}
              emphasis
            />
            <SummaryLine label="إجمالي المحصّل" value={formatCurrency(paidTotal)} />
            <SummaryLine label="المستحقات المتبقية" value={formatCurrency(outstandingTotal)} />
            <SummaryLine label="تكلفة الخامات الفعلية" value={formatCurrency(totals.actualCost)} />
            <SummaryLine label="قيمة الهدر" value={formatCurrency(totals.wasteCost)} />
            <SummaryLine
              label="نسبة الهدر من التكلفة المقدرة"
              value={
                totals.estimatedCost > 0
                  ? `${Math.round((totals.wasteCost / totals.estimatedCost) * 100)}%`
                  : "0%"
              }
            />
            <SummaryLine
              label="حالة الطلبات المرفوضة"
              value={`${formatNumber(rejectedJobs)} طلب`}
            />
          </div>
        </section>

        {/* الهدر حسب الطلب */}
        <section className="surface p-5">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="section-title">
                <BarChart3 className="h-[18px] w-[18px] text-cream-300" />
                الهدر حسب الطلب
              </h2>
              <p className="mt-1.5 text-[11px] leading-6 text-cream-200/45">
                الطلبات مرتبة تنازلياً حسب قيمة الهدر، ثم حسب التكلفة الفعلية للخامات.
              </p>
            </div>
            <span className="chip">{jobWasteRows.length} طلب</span>
          </div>

          {jobWasteRows.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-cream-200/[0.12] px-4 py-8 text-center text-xs text-cream-200/40">
              لا توجد بنود خامات مسجلة خلال الفترة المحددة.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="table-shell">
                <thead>
                  <tr>
                    <th>الطلب</th>
                    <th>نوع العمل</th>
                    <th>الحالة</th>
                    <th>البنود</th>
                    <th>التكلفة المقدرة</th>
                    <th>التكلفة الفعلية</th>
                    <th>قيمة الهدر</th>
                    <th>قيمة التوفير</th>
                    <th>صافي الفارق</th>
                    <th>أكبر بند هدر</th>
                  </tr>
                </thead>
                <tbody>
                  {jobWasteRows.map((row) => (
                    <tr key={row.jobId}>
                      <td>
                        <span
                          dir="ltr"
                          className="block text-[10px] font-semibold tracking-wider text-cream-300/60"
                        >
                          {row.jobCode}
                        </span>
                        <span className="mt-0.5 block max-w-[180px] truncate text-xs font-semibold text-cream-50">
                          {row.customerName}
                        </span>
                      </td>
                      <td>
                        <span className="block max-w-[140px] truncate text-xs text-cream-200/70">
                          {row.workTypeName}
                        </span>
                      </td>
                      <td>
                        <span className="whitespace-nowrap text-xs text-cream-200/70">
                          {STATUS_LABELS[row.status]}
                        </span>
                      </td>
                      <td>
                        <span className="whitespace-nowrap text-xs text-cream-200/70">
                          {row.itemsCount}
                        </span>
                      </td>
                      <td>
                        <span className="whitespace-nowrap text-xs text-cream-100">
                          {formatCurrency(row.summary.estimatedCost)}
                        </span>
                      </td>
                      <td>
                        <span className="whitespace-nowrap text-xs text-cream-100">
                          {formatCurrency(row.summary.actualCost)}
                        </span>
                      </td>
                      <td>
                        <span
                          className={`whitespace-nowrap text-xs font-semibold ${
                            row.summary.wasteCost > 0 ? "text-danger-400" : "text-cream-200/40"
                          }`}
                        >
                          {row.summary.wasteCost > 0
                            ? formatCurrency(row.summary.wasteCost)
                            : "—"}
                        </span>
                      </td>
                      <td>
                        <span
                          className={`whitespace-nowrap text-xs font-semibold ${
                            row.summary.saving > 0 ? "text-success-400" : "text-cream-200/40"
                          }`}
                        >
                          {row.summary.saving > 0 ? formatCurrency(row.summary.saving) : "—"}
                        </span>
                      </td>
                      <td>
                        <span className="whitespace-nowrap text-xs font-semibold text-cream-100">
                          {formatSignedCurrency(row.summary.netVariance)}
                        </span>
                      </td>
                      <td>
                        {row.topWasteItemName ? (
                          <span className="block max-w-[160px] truncate text-xs text-cream-100">
                            {row.topWasteItemName}
                            <span className="mt-0.5 block text-[10px] text-danger-400">
                              {formatCurrency(row.topWasteItemCost)}
                            </span>
                          </span>
                        ) : (
                          <span className="text-[11px] text-cream-200/35">لا يوجد هدر</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-cream-200/[0.12] bg-cream-100/[0.03]">
                    <td colSpan={4} className="px-4 py-3 text-xs font-semibold text-cream-50">
                      الإجمالي العام
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs font-semibold text-cream-50">
                      {formatCurrency(totals.estimatedCost)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs font-semibold text-cream-50">
                      {formatCurrency(totals.actualCost)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs font-semibold text-danger-400">
                      {formatCurrency(totals.wasteCost)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs font-semibold text-success-400">
                      {formatCurrency(totals.saving)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs font-semibold text-cream-50">
                      {formatSignedCurrency(totals.netVariance)}
                    </td>
                    <td className="px-4 py-3" />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </section>

        {/* تفاصيل الخامات */}
        <section className="surface p-5">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="section-title">
                <FileText className="h-[18px] w-[18px] text-cream-300" />
                تفاصيل استهلاك الخامات
              </h2>
              <p className="mt-1.5 text-[11px] leading-6 text-cream-200/45">
                كل بند خامة مسجل خلال الفترة، مرتباً حسب قيمة الهدر ثم الأحدث.
              </p>
            </div>
            <span className="chip">{materialRows.length} بند</span>
          </div>

          {materialRows.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-cream-200/[0.12] px-4 py-8 text-center text-xs text-cream-200/40">
              لا توجد بنود خامات مسجلة خلال الفترة المحددة.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="table-shell">
                <thead>
                  <tr>
                    <th>التاريخ</th>
                    <th>الطلب</th>
                    <th>الخامة</th>
                    <th>المقدر</th>
                    <th>الفعلي</th>
                    <th>الوحدة</th>
                    <th>الفارق</th>
                    <th>تكلفة الوحدة</th>
                    <th>قيمة الهدر</th>
                    <th>قيمة التوفير</th>
                    <th>صافي الفارق</th>
                  </tr>
                </thead>
                <tbody>
                  {materialRows.map((material) => {
                    const job = jobById.get(material.job_id);
                    const variance = materialVariance(material);
                    const waste = materialWasteCost(material);
                    const saving = materialSaving(material);
                    const net = roundMoney(
                      materialActualCost(material) - materialEstimatedCost(material),
                    );
                    return (
                      <tr key={material.id}>
                        <td>
                          <span className="whitespace-nowrap text-[11px] text-cream-200/55">
                            {formatDate(material.created_at)}
                          </span>
                        </td>
                        <td>
                          <Link
                            href={`/jobs/${material.job_id}`}
                            dir="ltr"
                            className="block text-[10px] font-semibold tracking-wider text-cream-300/70 transition hover:text-cream-100"
                          >
                            {job?.job_code ?? "—"}
                          </Link>
                          <span className="mt-0.5 block max-w-[150px] truncate text-[11px] text-cream-200/50">
                            {job?.customer_name ?? "طلب غير متاح"}
                          </span>
                        </td>
                        <td>
                          <span className="block max-w-[160px] truncate text-xs font-medium text-cream-100">
                            {material.item_name}
                          </span>
                        </td>
                        <td>
                          <span className="whitespace-nowrap text-xs text-cream-100">
                            {formatNumber(material.estimated_qty)}
                          </span>
                        </td>
                        <td>
                          <span className="whitespace-nowrap text-xs text-cream-100">
                            {formatNumber(material.actual_qty)}
                          </span>
                        </td>
                        <td>
                          <span className="whitespace-nowrap text-[11px] text-cream-200/55">
                            {material.unit}
                          </span>
                        </td>
                        <td>
                          <span
                            className={`whitespace-nowrap text-xs font-semibold ${
                              variance > 0.0001
                                ? "text-danger-400"
                                : variance < -0.0001
                                  ? "text-success-400"
                                  : "text-cream-200/40"
                            }`}
                          >
                            {variance > 0 ? "+" : ""}
                            {formatNumber(variance)}
                          </span>
                        </td>
                        <td>
                          <span className="whitespace-nowrap text-xs text-cream-100">
                            {formatCurrency(material.cost)}
                          </span>
                        </td>
                        <td>
                          <span
                            className={`whitespace-nowrap text-xs font-semibold ${
                              waste > 0 ? "text-danger-400" : "text-cream-200/35"
                            }`}
                          >
                            {waste > 0 ? formatCurrency(waste) : "—"}
                          </span>
                        </td>
                        <td>
                          <span
                            className={`whitespace-nowrap text-xs font-semibold ${
                              saving > 0 ? "text-success-400" : "text-cream-200/35"
                            }`}
                          >
                            {saving > 0 ? formatCurrency(saving) : "—"}
                          </span>
                        </td>
                        <td>
                          <span className="whitespace-nowrap text-xs font-semibold text-cream-100">
                            {Math.abs(net) > 0.004 ? formatSignedCurrency(net) : "—"}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <p className="text-[11px] leading-6 text-cream-200/40">
          ملاحظة: يُحتسب الهدر على أساس تجاوز الكمية الفعلية للكمية المقدرة مضروباً في تكلفة
          الوحدة، بينما يُحتسب التوفير عند انخفاض الكمية الفعلية عن المقدرة. تُعرض جميع المبالغ
          بعملة النظام المعتمدة.
        </p>
      </div>
    </div>
  );
}
