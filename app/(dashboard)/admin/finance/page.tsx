import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowLeft,
  BadgeCheck,
  Clock,
  Coins,
  ExternalLink,
  FileText,
  Wallet,
} from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { getJobs, getPayments, getProfiles, getWorkTypes } from "@/lib/queries";
import { formatCurrency, formatDateTime, formatDate } from "@/lib/format";
import { paidByJob, percentOf, roundMoney } from "@/lib/finance";
import { PAYMENT_METHOD_LABELS, PAYMENT_TYPE_LABELS } from "@/lib/constants";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatCard } from "@/components/ui/StatCard";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { EmptyState } from "@/components/ui/EmptyState";
import { PricingQueue, type PricingQueueRow } from "@/components/admin/PricingQueue";
import {
  ReceivablesTable,
  type ReceivableRow,
} from "@/components/admin/ReceivablesTable";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "المالية والدفعات — الإدارة" };

export default async function AdminFinancePage() {
  const { supabase, permissions } = await requirePermission("finance.view");
  const canViewReports =
    hasPermission(permissions, "reports.view") && hasPermission(permissions, "jobs.view_all");
  const canPrice = hasPermission(permissions, "jobs.price");
  const canReject = hasPermission(permissions, "jobs.reject");
  const showPricingQueue = canPrice || canReject;

  const [jobs, payments, profiles, workTypes] = await Promise.all([
    getJobs(supabase),
    getPayments(supabase),
    getProfiles(supabase),
    getWorkTypes(supabase, { includeInactive: true }),
  ]);

  const typeById = new Map(workTypes.map((type) => [type.id, type.name]));
  const profileById = new Map(profiles.map((person) => [person.id, person]));
  const jobById = new Map(jobs.map((job) => [job.id, job]));
  const paidMap = paidByJob(payments);

  // طابور التسعير: الطلبات الجديدة أو قيد التسعير (الأقدم أولاً)
  const pricingJobs = jobs
    .filter((job) => job.status === "new" || job.status === "pricing")
    .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());

  const pricingRows: PricingQueueRow[] = pricingJobs.map((job) => ({
    id: job.id,
    jobCode: job.job_code,
    customerName: job.customer_name,
    workTypeName: typeById.get(job.work_type_id) ?? "نوع عمل غير متاح",
    creatorName: profileById.get(job.created_by)?.full_name ?? "غير معروف",
    budget: job.budget !== null ? Number(job.budget) : null,
    status: job.status,
    createdAt: job.created_at,
  }));

  // الطلبات المسعّرة غير المرفوضة
  const pricedJobs = jobs.filter(
    (job) => job.status !== "rejected" && job.agreed_price !== null,
  );
  const contractedTotal = roundMoney(
    pricedJobs.reduce((sum, job) => sum + Number(job.agreed_price), 0),
  );
  const paidTotal = roundMoney(payments.reduce((sum, payment) => sum + Number(payment.amount), 0));
  const outstandingTotal = roundMoney(
    pricedJobs.reduce((sum, job) => {
      const agreed = Number(job.agreed_price);
      return sum + Math.max(agreed - (paidMap.get(job.id) ?? 0), 0);
    }, 0),
  );
  const collectionPct = percentOf(paidTotal, contractedTotal);

  const receivableRows: ReceivableRow[] = pricedJobs
    .map((job) => {
      const agreedPrice = Number(job.agreed_price);
      const paid = paidMap.get(job.id) ?? 0;
      return {
        id: job.id,
        jobCode: job.job_code,
        customerName: job.customer_name,
        workTypeName: typeById.get(job.work_type_id) ?? "نوع عمل غير متاح",
        status: job.status,
        agreedPrice,
        paid,
        remaining: Math.max(roundMoney(agreedPrice - paid), 0),
      };
    })
    .filter((row) => row.remaining > 0.005)
    .sort((a, b) => b.remaining - a.remaining);

  const sortedPayments = [...payments].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
  );

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="الإدارة المالية"
        title="المالية والدفعات"
        description="اعتمد عروض الأسعار، تابع المستحقات على العملاء، وسجّل الدفعات المقدمة والجزئية والنهائية لكل طلب مع طريقة الدفع وإيصالها."
        actions={
          canViewReports ? (
            <Link href="/admin/reports" className="btn btn-secondary btn-sm sm:px-4 sm:py-2.5">
              <FileText className="h-4 w-4" />
              التقرير المالي والهدر
            </Link>
          ) : undefined
        }
      />

      <div
        className={`mb-5 grid grid-cols-2 gap-3 sm:gap-4 ${
          showPricingQueue ? "xl:grid-cols-4" : "sm:grid-cols-3"
        }`}
      >
        <StatCard
          label="القيمة المعتمدة"
          value={formatCurrency(contractedTotal)}
          hint={`${pricedJobs.length} طلب مسعّر غير مرفوض`}
          icon={FileText}
          tone="cream"
        />
        <StatCard
          label="إجمالي المحصّل"
          value={formatCurrency(paidTotal)}
          hint={`${payments.length} دفعة مسجلة`}
          icon={Coins}
          tone="success"
        />
        <StatCard
          label="المستحقات المتبقية"
          value={formatCurrency(outstandingTotal)}
          hint={`${receivableRows.length} طلب عليه رصيد`}
          icon={Clock}
          tone={outstandingTotal > 0 ? "danger" : "default"}
        />
        {showPricingQueue && (
          <StatCard
            label="بانتظار التسعير"
            value={pricingJobs.length}
            hint="طلب جديد أو قيد التسعير"
            icon={Wallet}
            tone={pricingJobs.length > 0 ? "cream" : "default"}
          />
        )}
      </div>

      <section className="surface mb-6 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-cream-50">
            <BadgeCheck className="h-4 w-4 text-cream-300" />
            نسبة التحصيل من القيمة المعتمدة
          </div>
          <span className="text-lg font-bold text-cream-50">{collectionPct}%</span>
        </div>
        <ProgressBar
          value={collectionPct}
          tone={collectionPct >= 100 ? "success" : "cream"}
          className="mt-3"
        />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-cream-200/45">
          <span>
            المحصّل: <span className="font-semibold text-success-400">{formatCurrency(paidTotal)}</span>
          </span>
          <span>
            المتبقي: <span className="font-semibold text-cream-100">{formatCurrency(outstandingTotal)}</span>
          </span>
          <span>
            الإجمالي المعتمد:{" "}
            <span className="font-semibold text-cream-100">{formatCurrency(contractedTotal)}</span>
          </span>
        </div>
      </section>

      <div className="space-y-6">
        {showPricingQueue && (
          <section id="pricing" className="surface scroll-mt-24 p-5">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="section-title">
                  <Wallet className="h-[18px] w-[18px] text-cream-300" />
                  طابور التسعير
                </h2>
                <p className="mt-1.5 text-[11px] leading-6 text-cream-200/45">
                  الطلبات الجديدة تظهر هنا بانتظار اعتماد عرض السعر أو رفضه. بعد الاعتماد ينتقل
                  الطلب تلقائياً إلى المشرف للمقاسات النهائية وإسناد الفني.
                </p>
              </div>
              <span className="chip">{pricingRows.length} بانتظار التسعير</span>
            </div>
            <PricingQueue rows={pricingRows} permissions={permissions} />
          </section>
        )}

        <section id="receivables" className="surface scroll-mt-24 p-5">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="section-title">
                <Coins className="h-[18px] w-[18px] text-cream-300" />
                المستحقات والدفعات
              </h2>
              <p className="mt-1.5 text-[11px] leading-6 text-cream-200/45">
                الطلبات المسعّرة التي لم تُحصّل بالكامل. سجّل الدفعات المقدمة أو الجزئية أو
                النهائية؛ لا يمكن أن يتجاوز مجموع الدفعات السعر المعتمد.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="chip">{receivableRows.length} طلب عليه رصيد</span>
              <span className="chip border-cream-300/25 bg-cream-300/[0.08] text-cream-100">
                إجمالي المتبقي: {formatCurrency(outstandingTotal)}
              </span>
            </div>
          </div>
          <ReceivablesTable rows={receivableRows} permissions={permissions} />
        </section>

        <section id="payments" className="surface scroll-mt-24 p-5">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="section-title">
                <Coins className="h-[18px] w-[18px] text-cream-300" />
                سجل الدفعات
              </h2>
              <p className="mt-1.5 text-[11px] leading-6 text-cream-200/45">
                جميع الدفعات المسجلة على الطلبات مرتبة من الأحدث إلى الأقدم.
              </p>
            </div>
            <span className="chip">{sortedPayments.length} دفعة</span>
          </div>

          {sortedPayments.length === 0 ? (
            <EmptyState
              icon={Coins}
              title="لم تُسجل أي دفعات بعد"
              description="بعد اعتماد عرض السعر لأي طلب ستتمكن من تسجيل الدفعة المقدمة أو الجزئية من قسم المستحقات أعلاه."
              compact
            />
          ) : (
            <>
              <div className="hidden overflow-x-auto md:block">
                <table className="table-shell">
                  <thead>
                    <tr>
                      <th>التاريخ</th>
                      <th>الطلب</th>
                      <th>العميل</th>
                      <th>نوع الدفعة</th>
                      <th>طريقة الدفع</th>
                      <th>المبلغ</th>
                      <th>الإيصال</th>
                      <th>سجّلها</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedPayments.map((payment) => {
                      const job = jobById.get(payment.job_id);
                      return (
                        <tr key={payment.id}>
                          <td>
                            <span className="whitespace-nowrap text-xs text-cream-200/60">
                              {formatDateTime(payment.created_at)}
                            </span>
                          </td>
                          <td>
                            <Link
                              href={`/jobs/${payment.job_id}`}
                              dir="ltr"
                              className="inline-flex items-center gap-1 text-[11px] font-semibold tracking-wider text-cream-300/70 transition hover:text-cream-100"
                            >
                              {job?.job_code ?? "—"}
                              <ArrowLeft className="h-3 w-3" />
                            </Link>
                          </td>
                          <td>
                            <span className="block max-w-[200px] truncate text-xs font-medium text-cream-100">
                              {job?.customer_name ?? "طلب غير متاح"}
                            </span>
                          </td>
                          <td>
                            <span className="chip">{PAYMENT_TYPE_LABELS[payment.payment_type]}</span>
                          </td>
                          <td>
                            <span className="chip whitespace-nowrap">
                              {PAYMENT_METHOD_LABELS[payment.method] ?? payment.method}
                            </span>
                          </td>
                          <td>
                            <span className="whitespace-nowrap text-xs font-semibold text-success-400">
                              {formatCurrency(payment.amount)}
                            </span>
                          </td>
                          <td>
                            {payment.receiptUrl ? (
                              <a
                                href={payment.receiptUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 whitespace-nowrap text-[11px] font-medium text-cream-300 transition hover:text-cream-50"
                              >
                                <ExternalLink className="h-3 w-3" />
                                عرض الإيصال
                              </a>
                            ) : payment.receipt_path ? (
                              <span className="whitespace-nowrap text-[11px] text-cream-200/35">
                                الإيصال غير متاح
                              </span>
                            ) : (
                              <span className="whitespace-nowrap text-[11px] text-cream-200/35">
                                لا يوجد إيصال
                              </span>
                            )}
                          </td>
                          <td>
                            <span className="text-xs text-cream-200/55">
                              {payment.recorded_by
                                ? (profileById.get(payment.recorded_by)?.full_name ?? "غير معروف")
                                : "—"}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <ul className="space-y-2.5 md:hidden">
                {sortedPayments.map((payment) => {
                  const job = jobById.get(payment.job_id);
                  return (
                    <li
                      key={payment.id}
                      className="rounded-2xl border border-cream-200/[0.07] bg-ink-950/35 p-3.5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-cream-50">
                            {job?.customer_name ?? "طلب غير متاح"}
                          </p>
                          <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[10px] text-cream-200/40">
                            <span dir="ltr">{job?.job_code ?? "—"}</span>
                            <span>·</span>
                            <span>{formatDate(payment.created_at)}</span>
                          </p>
                        </div>
                        <span className="shrink-0 text-xs font-semibold text-success-400">
                          {formatCurrency(payment.amount)}
                        </span>
                      </div>
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="chip">{PAYMENT_TYPE_LABELS[payment.payment_type]}</span>
                          <span className="chip">
                            {PAYMENT_METHOD_LABELS[payment.method] ?? payment.method}
                          </span>
                        </div>
                        {payment.receiptUrl ? (
                          <a
                            href={payment.receiptUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-cream-300 transition hover:text-cream-50"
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
                      <p className="mt-2 text-[10px] text-cream-200/35">
                        سجّلها:{" "}
                        {payment.recorded_by
                          ? (profileById.get(payment.recorded_by)?.full_name ?? "غير معروف")
                          : "—"}
                      </p>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
