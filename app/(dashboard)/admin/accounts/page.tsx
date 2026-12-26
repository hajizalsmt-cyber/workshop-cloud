import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowLeft,
  Banknote,
  HandCoins,
  Landmark,
  PiggyBank,
  ReceiptText,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { requirePermissions } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import {
  getBonuses,
  getExpenses,
  getJobs,
  getMaterials,
  getPayments,
  getPayroll,
  getProfiles,
} from "@/lib/queries";
import {
  formatCurrency,
  formatDate,
  formatDateTimeRiyadh,
  formatMonthLabel,
  sumNumbers,
} from "@/lib/format";
import {
  jobMaterialsCost,
  jobNetProfit,
  percentOf,
  roundMoney,
  summarizeCashflow,
} from "@/lib/finance";
import {
  EXPENSE_CATEGORIES,
  EXPENSE_CATEGORY_LABELS,
  FINANCE_METHOD_LABELS,
} from "@/lib/constants";
import type { ExpenseCategory } from "@/lib/types";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatCard } from "@/components/ui/StatCard";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { EmptyState } from "@/components/ui/EmptyState";
import { StatusBadge } from "@/components/ui/StatusBadge";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "الحسابات والأرباح — الإدارة" };

function MoneyRow({
  label,
  value,
  hint,
  negative = false,
  strong = false,
}: {
  label: string;
  value: number;
  hint?: string;
  negative?: boolean;
  strong?: boolean;
}) {
  return (
    <div
      className={`flex items-center justify-between gap-3 py-2.5 ${
        strong ? "border-t border-cream-200/[0.1] pt-3" : ""
      }`}
    >
      <div className="min-w-0">
        <p className={`text-xs ${strong ? "font-semibold text-cream-50" : "text-cream-200/60"}`}>
          {label}
        </p>
        {hint && <p className="mt-0.5 text-[10px] leading-5 text-cream-200/35">{hint}</p>}
      </div>
      <span
        className={`shrink-0 whitespace-nowrap text-xs font-semibold ${
          strong
            ? value >= 0
              ? "text-success-400"
              : "text-danger-400"
            : negative
              ? "text-danger-400"
              : "text-cream-100"
        }`}
      >
        {negative ? "− " : ""}
        {formatCurrency(Math.abs(value))}
      </span>
    </div>
  );
}

export default async function AdminAccountsPage() {
  const { supabase, permissions } = await requirePermissions([
    "accounts.view",
    "finance.view",
    "jobs.view_all",
  ]);
  const canViewExpenses = hasPermission(permissions, "expenses.view");
  const canViewPayroll = hasPermission(permissions, "payroll.view");

  const [jobs, payments, expenses, bonuses, payroll, materials, profiles] = await Promise.all([
    getJobs(supabase),
    getPayments(supabase),
    getExpenses(supabase),
    getBonuses(supabase),
    getPayroll(supabase),
    getMaterials(supabase),
    getProfiles(supabase),
  ]);

  const summary = summarizeCashflow({ payments, expenses, bonuses, payroll, jobs, materials });
  const profileById = new Map(profiles.map((person) => [person.id, person]));

  const materialsByJob = new Map<string, typeof materials>();
  for (const item of materials) {
    const list = materialsByJob.get(item.job_id);
    if (list) list.push(item);
    else materialsByJob.set(item.job_id, [item]);
  }

  const pricedJobs = jobs
    .map((job) => {
      const items = materialsByJob.get(job.id) ?? [];
      const profit = jobNetProfit(job, items);
      return {
        job,
        materialsCost: jobMaterialsCost(items),
        profit,
      };
    })
    .filter((row): row is { job: (typeof jobs)[number]; materialsCost: number; profit: number } =>
      row.profit !== null,
    )
    .map((row) => ({ ...row, profit: row.profit as number }));

  const expensesByCategory = EXPENSE_CATEGORIES.map((category) => ({
    category,
    total: roundMoney(
      expenses
        .filter((expense) => expense.category === category)
        .reduce((sum, expense) => sum + Number(expense.amount), 0),
    ),
  }))
    .filter((item) => item.total > 0)
    .sort((a, b) => b.total - a.total);

  const latestExpenses = expenses.slice(0, 8);
  const paidPayroll = payroll.filter((entry) => entry.status === "paid");
  const latestBonus = bonuses[0] ?? null;

  const formulaRows = [
    { label: "ربح الطلبات (السعر المعتمد − تكلفة الخامات)", value: summary.jobsProfit },
    { label: "إجمالي المصاريف", value: -summary.expensesTotal },
    { label: "الرواتب المسلّمة", value: -summary.payrollPaidTotal },
    { label: "المكافآت الممنوحة", value: -summary.bonusesTotal },
  ];

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="الحسابات والأرباح"
        title="الحسابات والأرباح"
        description="صورة مالية موحّدة للمؤسسة: رصيد الصندوق (الكاش)، الحساب البنكي، الإيرادات المحصّلة، أرباح الطلبات، المصاريف، الرواتب والمكافآت وصافي الربح."
        actions={
          <>
            <Link href="/admin/finance" className="btn btn-secondary btn-sm sm:px-4 sm:py-2.5">
              <Wallet className="h-4 w-4" />
              المالية والدفعات
            </Link>
            {canViewExpenses && (
              <Link href="/admin/expenses" className="btn btn-secondary btn-sm sm:px-4 sm:py-2.5">
                <ReceiptText className="h-4 w-4" />
                المصاريف
              </Link>
            )}
            {canViewPayroll && (
              <Link href="/admin/payroll" className="btn btn-primary btn-sm sm:px-4 sm:py-2.5">
                <HandCoins className="h-4 w-4" />
                الرواتب والمكافآت
              </Link>
            )}
          </>
        }
      />

      {/* البطاقات الرئيسية */}
      <div className="mb-4 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard
          label="الصندوق (كاش)"
          value={formatCurrency(summary.cashBalance)}
          hint={`داخل ${formatCurrency(summary.cashIn)} · خارج ${formatCurrency(summary.cashOut)}`}
          icon={Banknote}
          tone={summary.cashBalance >= 0 ? "success" : "danger"}
        />
        <StatCard
          label="الحساب البنكي"
          value={formatCurrency(summary.bankBalance)}
          hint={`شبكة وتحويلات ${formatCurrency(summary.bankIn)} · خارج ${formatCurrency(summary.bankOut)}`}
          icon={Landmark}
          tone={summary.bankBalance >= 0 ? "success" : "danger"}
        />
        <StatCard
          label="إجمالي السيولة (كاش + بنك)"
          value={formatCurrency(summary.totalBalance)}
          hint="رصيد الصندوق والحساب البنكي بعد كل المصروفات المدفوعة"
          icon={PiggyBank}
          tone="cream"
        />
        <StatCard
          label="صافي الربح"
          value={formatCurrency(summary.netProfit)}
          hint="أرباح الطلبات − المصاريف − الرواتب المسلّمة − المكافآت"
          icon={TrendingUp}
          tone={summary.netProfit >= 0 ? "success" : "danger"}
        />
      </div>

      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard
          label="الإيرادات المحصّلة"
          value={formatCurrency(summary.totalIn)}
          hint={`${payments.length} دفعة مسجلة (كاش ${formatCurrency(summary.cashIn)} · بنك ${formatCurrency(summary.bankIn)})`}
          icon={Wallet}
        />
        <StatCard
          label="أرباح الطلبات"
          value={formatCurrency(summary.jobsProfit)}
          hint={`${summary.pricedJobsCount} طلب مسعّر (السعر المعتمد − تكلفة الخامات)`}
          icon={TrendingUp}
        />
        <StatCard
          label="إجمالي المصاريف"
          value={formatCurrency(summary.expensesTotal)}
          hint={`${expenses.length} مصروف (كاش ${formatCurrency(summary.cashExpenses)} · بنك ${formatCurrency(summary.bankExpenses)})`}
          icon={ReceiptText}
          tone={summary.expensesTotal > 0 ? "danger" : "default"}
        />
        <StatCard
          label="الرواتب المسلّمة والمكافآت"
          value={formatCurrency(summary.payrollPaidTotal + summary.bonusesTotal)}
          hint={`رواتب ${formatCurrency(summary.payrollPaidTotal)} · مكافآت ${formatCurrency(summary.bonusesTotal)}`}
          icon={HandCoins}
        />
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_390px]">
        <div className="min-w-0 space-y-6">
          {/* تفصيل الصندوق والبنك */}
          <section className="surface p-5">
            <h2 className="section-title mb-4">
              <Landmark className="h-[18px] w-[18px] text-cream-300" />
              تفصيل الصندوق والحساب البنكي
            </h2>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-2xl border border-cream-200/[0.07] bg-ink-950/30 p-4">
                <div className="mb-2 flex items-center gap-2">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-cream-200/10 bg-cream-100/[0.05] text-cream-200">
                    <Banknote className="h-4 w-4" />
                  </span>
                  <div>
                    <h3 className="text-sm font-semibold text-cream-50">الصندوق (كاش)</h3>
                    <p className="text-[10px] text-cream-200/40">النقدية في الورشة</p>
                  </div>
                </div>
                <MoneyRow
                  label="دفعات العملاء النقدية"
                  value={summary.cashIn}
                  hint={`${payments.filter((p) => p.method === "cash").length} دفعة`}
                />
                <MoneyRow label="المصاريف النقدية" value={summary.cashExpenses} negative />
                <MoneyRow
                  label="رواتب مسلّمة نقداً"
                  value={summary.cashPayroll}
                  hint={`${paidPayroll.filter((e) => e.method === "cash").length} راتب`}
                  negative
                />
                <MoneyRow label="مكافآت نقدية" value={summary.cashBonuses} negative />
                <MoneyRow label="رصيد الصندوق" value={summary.cashBalance} strong />
              </div>

              <div className="rounded-2xl border border-cream-200/[0.07] bg-ink-950/30 p-4">
                <div className="mb-2 flex items-center gap-2">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-cream-200/10 bg-cream-100/[0.05] text-cream-200">
                    <Landmark className="h-4 w-4" />
                  </span>
                  <div>
                    <h3 className="text-sm font-semibold text-cream-50">الحساب البنكي</h3>
                    <p className="text-[10px] text-cream-200/40">الشبكة والتحويلات البنكية</p>
                  </div>
                </div>
                <MoneyRow
                  label="دفعات العملاء (شبكة / تحويل)"
                  value={summary.bankIn}
                  hint={`${payments.filter((p) => p.method !== "cash").length} دفعة`}
                />
                <MoneyRow label="المصاريف البنكية" value={summary.bankExpenses} negative />
                <MoneyRow
                  label="رواتب مسلّمة تحويلاً بنكياً"
                  value={summary.bankPayroll}
                  hint={`${paidPayroll.filter((e) => e.method === "bank").length} راتب`}
                  negative
                />
                <MoneyRow label="مكافآت تحويل بنكي" value={summary.bankBonuses} negative />
                <MoneyRow label="رصيد الحساب البنكي" value={summary.bankBalance} strong />
              </div>
            </div>
            <p className="mt-4 text-[11px] leading-6 text-cream-200/40">
              الرصيد = الدفعات المحصّلة − المصاريف − الرواتب المسلّمة − المكافآت، موزّعة حسب طريقة
              الدفع/الصرف. الرواتب التي لم تُسلَّم بعد لا تُخصم من الرصيد حتى اعتماد تسليمها.
            </p>
          </section>

          {/* احتساب صافي الربح */}
          <section className="surface p-5">
            <h2 className="section-title mb-4">
              <TrendingUp className="h-[18px] w-[18px] text-cream-300" />
              احتساب صافي الربح
            </h2>
            <div className="divide-y divide-cream-200/[0.05]">
              {formulaRows.map((row) => (
                <MoneyRow
                  key={row.label}
                  label={row.label}
                  value={row.value}
                  negative={row.value < 0}
                />
              ))}
              <MoneyRow label="صافي الربح" value={summary.netProfit} strong />
            </div>
            <p className="mt-4 text-[11px] leading-6 text-cream-200/40">
              ربح كل طلب = السعر المعتمد − تكلفة خاماته (تُحسب بالكمية الفعلية إن سُجّلت، وإلا بالكمية
              المقدرة). ثم يُطرح من مجموع أرباح الطلبات: المصاريف + الرواتب المسلّمة + المكافآت.
            </p>
          </section>

          {/* أرباح الطلبات */}
          <section className="surface p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="section-title">
                <Wallet className="h-[18px] w-[18px] text-cream-300" />
                أرباح الطلبات
              </h2>
              <span className="chip">{pricedJobs.length} طلب مسعّر</span>
            </div>
            {pricedJobs.length === 0 ? (
              <EmptyState
                icon={Wallet}
                compact
                title="لا توجد طلبات مسعّرة بعد"
                description="عند اعتماد أسعار الطلبات ستظهر أرباحها هنا تلقائياً."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="table-shell">
                  <thead>
                    <tr>
                      <th>الطلب</th>
                      <th>الحالة</th>
                      <th>السعر المعتمد</th>
                      <th>تكلفة الخامات</th>
                      <th>صافي الربح</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pricedJobs.map(({ job, materialsCost, profit }) => (
                      <tr key={job.id}>
                        <td>
                          <Link
                            href={`/jobs/${job.id}`}
                            className="block max-w-[200px] truncate text-sm font-semibold text-cream-50 transition hover:text-cream-200"
                          >
                            {job.customer_name}
                          </Link>
                          <span
                            dir="ltr"
                            className="mt-0.5 block text-right text-[10px] text-cream-300/60"
                          >
                            {job.job_code}
                          </span>
                        </td>
                        <td>
                          <StatusBadge status={job.status} />
                        </td>
                        <td className="whitespace-nowrap font-semibold text-cream-100">
                          {formatCurrency(job.agreed_price)}
                        </td>
                        <td className="whitespace-nowrap text-cream-200/70">
                          {formatCurrency(materialsCost)}
                        </td>
                        <td
                          className={`whitespace-nowrap font-semibold ${
                            profit >= 0 ? "text-success-400" : "text-danger-400"
                          }`}
                        >
                          {formatCurrency(profit)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* أحدث المصاريف */}
          <section className="surface p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="section-title">
                <ReceiptText className="h-[18px] w-[18px] text-cream-300" />
                أحدث المصاريف
              </h2>
              {canViewExpenses && (
                <Link href="/admin/expenses" className="btn btn-secondary btn-sm">
                  إدارة المصاريف
                  <ArrowLeft className="h-3.5 w-3.5" />
                </Link>
              )}
            </div>
            {latestExpenses.length === 0 ? (
              <EmptyState
                icon={ReceiptText}
                compact
                title="لا توجد مصاريف مسجلة"
                description="أضف مصاريف الكهرباء والماء والإنترنت وغيرها لتظهر ضمن الحسابات."
              />
            ) : (
              <ul className="divide-y divide-cream-200/[0.05]">
                {latestExpenses.map((expense) => (
                  <li key={expense.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-cream-100">
                        {expense.title}
                      </p>
                      <p className="mt-0.5 text-[10px] text-cream-200/40">
                        {EXPENSE_CATEGORY_LABELS[expense.category as ExpenseCategory] ??
                          expense.category}{" "}
                        · {formatDate(expense.expense_date)} ·{" "}
                        {FINANCE_METHOD_LABELS[expense.method] ?? expense.method}
                        {expense.created_by && profileById.get(expense.created_by)
                          ? ` · ${profileById.get(expense.created_by)?.full_name}`
                          : ""}
                      </p>
                    </div>
                    <span className="shrink-0 whitespace-nowrap text-xs font-semibold text-danger-400">
                      − {formatCurrency(expense.amount)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="min-w-0 space-y-6">
          {/* توزيع المصاريف */}
          <section className="surface p-5">
            <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-cream-50">
              <ReceiptText className="h-4 w-4 text-cream-300" />
              المصاريف حسب النوع
            </h2>
            {expensesByCategory.length === 0 ? (
              <p className="rounded-xl border border-dashed border-cream-200/[0.12] px-4 py-5 text-center text-[11px] text-cream-200/35">
                لا توجد مصاريف مسجلة بعد.
              </p>
            ) : (
              <ul className="space-y-3.5">
                {expensesByCategory.map((item) => {
                  const pct = percentOf(item.total, Math.max(summary.expensesTotal, 1));
                  return (
                    <li key={item.category}>
                      <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                        <span className="text-cream-100">
                          {EXPENSE_CATEGORY_LABELS[item.category]}
                        </span>
                        <span className="font-semibold text-cream-200">
                          {formatCurrency(item.total)}
                          <span className="mr-1.5 text-[10px] font-normal text-cream-200/35">
                            {pct}%
                          </span>
                        </span>
                      </div>
                      <ProgressBar value={pct} tone="danger" />
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* الرواتب والمكافآت */}
          <section className="surface p-5">
            <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-cream-50">
              <HandCoins className="h-4 w-4 text-cream-300" />
              الرواتب والمكافآت
            </h2>
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-cream-200/55">رواتب مسلّمة</span>
                <span className="font-semibold text-cream-100">
                  {formatCurrency(summary.payrollPaidTotal)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-cream-200/55">
                  رواتب بانتظار التسليم ({summary.pendingPayrollCount})
                </span>
                <span className="font-semibold text-cream-200">
                  {formatCurrency(summary.payrollPendingTotal)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-cream-200/55">مكافآت ممنوحة</span>
                <span className="font-semibold text-cream-100">
                  {formatCurrency(summary.bonusesTotal)}
                </span>
              </div>
              {latestBonus && (
                <p className="rounded-xl border border-cream-200/[0.06] bg-ink-950/30 px-3 py-2 text-[10px] leading-5 text-cream-200/45">
                  آخر مكافأة: {profileById.get(latestBonus.employee_id)?.full_name ?? "موظف"} ·{" "}
                  {formatCurrency(latestBonus.amount)} · {formatDate(latestBonus.bonus_date)}
                </p>
              )}
              {latestBonus?.created_at && (
                <p className="text-[10px] text-cream-200/30">
                  آخر تحديث للرواتب: {formatDateTimeRiyadh(latestBonus.created_at)}
                </p>
              )}
            </div>
            {canViewPayroll && (
              <Link href="/admin/payroll" className="btn btn-secondary btn-sm mt-4 w-full">
                إدارة الرواتب والمكافآت
                <ArrowLeft className="h-3.5 w-3.5" />
              </Link>
            )}
            <p className="mt-3 text-[11px] leading-6 text-cream-200/40">
              {paidPayroll.length > 0
                ? `آخر شهر مسلّم: ${formatMonthLabel(
                    [...paidPayroll].sort((a, b) => (a.period < b.period ? 1 : -1))[0]?.period,
                  )}`
                : "لم يتم تسليم أي راتب بعد. الرواتب غير المسلّمة تظهر كالتزامات ولا تُخصم من الرصيد."}
            </p>
          </section>

          <section className="surface p-5">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-cream-50">
              <PiggyBank className="h-4 w-4 text-cream-300" />
              ملخص سريع
            </h2>
            <dl className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-cream-200/45">إجمالي الإيرادات المحصّلة</dt>
                <dd className="font-semibold text-cream-100">
                  {formatCurrency(sumNumbers(payments.map((p) => p.amount)))}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-cream-200/45">إجمالي المصاريف والالتزامات المدفوعة</dt>
                <dd className="font-semibold text-cream-100">{formatCurrency(summary.totalOut)}</dd>
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-cream-200/[0.08] pt-2.5">
                <dt className="text-cream-200/55">إجمالي السيولة</dt>
                <dd className="font-semibold text-cream-50">
                  {formatCurrency(summary.totalBalance)}
                </dd>
              </div>
            </dl>
          </section>
        </aside>
      </div>
    </div>
  );
}
