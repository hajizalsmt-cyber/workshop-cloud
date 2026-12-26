import type { Metadata } from "next";
import {
  Banknote,
  CalendarDays,
  CheckCircle2,
  Clock,
  HandCoins,
  Landmark,
  Wallet,
} from "lucide-react";
import { requireProfile } from "@/lib/auth";
import { getMyBonuses, getMyPayroll } from "@/lib/queries";
import {
  formatCurrency,
  formatDate,
  formatDateTimeRiyadh,
  formatMonthLabel,
  sumNumbers,
} from "@/lib/format";
import { roundMoney } from "@/lib/finance";
import { FINANCE_METHOD_LABELS, PAYROLL_STATUS_LABELS } from "@/lib/constants";
import type { FinanceMethod, PayrollStatus } from "@/lib/types";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatCard } from "@/components/ui/StatCard";
import { EmptyState } from "@/components/ui/EmptyState";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "حساباتي" };

function MethodLabel({ method }: { method: FinanceMethod }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[11px] text-cream-200/70">
      {method === "cash" ? (
        <Banknote className="h-3.5 w-3.5 text-cream-300/70" />
      ) : (
        <Landmark className="h-3.5 w-3.5 text-cream-300/70" />
      )}
      {FINANCE_METHOD_LABELS[method] ?? method}
    </span>
  );
}

function PayrollStatusChip({ status }: { status: PayrollStatus }) {
  const paid = status === "paid";
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[10px] font-medium leading-4 ${
        paid
          ? "border-success-400/25 bg-success-500/10 text-success-400"
          : "border-amber-300/25 bg-amber-400/10 text-amber-200"
      }`}
    >
      {paid ? <CheckCircle2 className="h-3 w-3" /> : <CalendarDays className="h-3 w-3" />}
      {PAYROLL_STATUS_LABELS[status] ?? status}
    </span>
  );
}

export default async function MyAccountPage() {
  const { supabase, profile } = await requireProfile();

  const [payroll, bonuses] = await Promise.all([
    getMyPayroll(supabase, profile.id),
    getMyBonuses(supabase, profile.id),
  ]);

  const paidEntries = payroll.filter((entry) => entry.status === "paid");
  const pendingEntries = payroll.filter((entry) => entry.status !== "paid");

  const paidTotal = roundMoney(sumNumbers(paidEntries.map((entry) => entry.net_salary)));
  const pendingTotal = roundMoney(sumNumbers(pendingEntries.map((entry) => entry.net_salary)));
  const deductionsTotal = roundMoney(sumNumbers(payroll.map((entry) => entry.deduction)));
  const bonusesTotal = roundMoney(sumNumbers(bonuses.map((bonus) => bonus.amount)));
  const bonusesCash = roundMoney(
    sumNumbers(bonuses.filter((bonus) => bonus.method === "cash").map((bonus) => bonus.amount)),
  );
  const bonusesBank = roundMoney(bonusesTotal - bonusesCash);

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="حساباتي"
        title="حساباتي"
        description="رواتبك ومكافآتك المسجلة من قِبل الإدارة: الراتب الأساسي، الخصومات وأسبابها، صافي المستحق، طريقة الصرف، حالة التسليم وتاريخه."
        actions={
          <span className="chip">
            <Wallet className="h-3.5 w-3.5 text-cream-300" />
            {profile.full_name}
          </span>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard
          label="الرواتب المسلّمة"
          value={formatCurrency(paidTotal)}
          hint={`${paidEntries.length} راتب تم تسليمه`}
          icon={CheckCircle2}
          tone={paidTotal > 0 ? "success" : "default"}
        />
        <StatCard
          label="رواتب بانتظار التسليم"
          value={formatCurrency(pendingTotal)}
          hint={`${pendingEntries.length} راتب لم يُسلَّم بعد`}
          icon={Clock}
          tone={pendingEntries.length > 0 ? "cream" : "default"}
        />
        <StatCard
          label="إجمالي الخصومات"
          value={formatCurrency(deductionsTotal)}
          hint={`على ${payroll.length} سجل راتب`}
          icon={CalendarDays}
          tone={deductionsTotal > 0 ? "danger" : "default"}
        />
        <StatCard
          label="إجمالي المكافآت"
          value={formatCurrency(bonusesTotal)}
          hint={`${bonuses.length} مكافأة · كاش ${formatCurrency(bonusesCash)} · بنك ${formatCurrency(bonusesBank)}`}
          icon={HandCoins}
        />
      </div>

      <div className="space-y-6">
        <section className="surface min-w-0 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cream-200/[0.07] px-5 py-4">
            <h2 className="section-title">
              <Banknote className="h-[18px] w-[18px] text-cream-300" />
              راتبي الشهري
            </h2>
            <span className="chip">{payroll.length} سجل</span>
          </div>

          {payroll.length === 0 ? (
            <div className="p-5">
              <EmptyState
                icon={Banknote}
                title="لا توجد رواتب مسجلة بعد"
                description="عندما تضيف الإدارة راتبك الشهري سيظهر هنا مع الراتب الأساسي والخصومات وصافي المستحق وطريقة الصرف."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="table-shell">
                <thead>
                  <tr>
                    <th>الشهر</th>
                    <th>الراتب الأساسي</th>
                    <th>الخصم</th>
                    <th>صافي الراتب</th>
                    <th>طريقة الصرف</th>
                    <th>الحالة</th>
                    <th>تاريخ التسليم</th>
                  </tr>
                </thead>
                <tbody>
                  {payroll.map((entry) => (
                    <tr key={entry.id}>
                      <td>
                        <p className="whitespace-nowrap text-sm font-medium text-cream-50">
                          {formatMonthLabel(entry.period)}
                        </p>
                        {entry.notes && (
                          <p
                            className="mt-0.5 max-w-[200px] truncate text-[10px] text-cream-200/40"
                            title={entry.notes}
                          >
                            {entry.notes}
                          </p>
                        )}
                      </td>
                      <td className="whitespace-nowrap text-xs text-cream-200/75">
                        {formatCurrency(entry.base_salary)}
                      </td>
                      <td>
                        {Number(entry.deduction) > 0 ? (
                          <>
                            <span className="whitespace-nowrap text-xs font-semibold text-danger-400">
                              − {formatCurrency(entry.deduction)}
                            </span>
                            {entry.deduction_note && (
                              <p
                                className="mt-0.5 max-w-[180px] truncate text-[10px] text-cream-200/40"
                                title={entry.deduction_note}
                              >
                                {entry.deduction_note}
                              </p>
                            )}
                          </>
                        ) : (
                          <span className="text-xs text-cream-200/35">—</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap text-sm font-semibold text-cream-50">
                        {formatCurrency(entry.net_salary)}
                      </td>
                      <td>
                        <MethodLabel method={entry.method} />
                      </td>
                      <td>
                        <PayrollStatusChip status={entry.status} />
                      </td>
                      <td className="whitespace-nowrap text-[11px] text-cream-200/55">
                        {entry.paid_at ? formatDateTimeRiyadh(entry.paid_at) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="surface min-w-0 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cream-200/[0.07] px-5 py-4">
            <h2 className="section-title">
              <HandCoins className="h-[18px] w-[18px] text-cream-300" />
              مكافآتي
            </h2>
            <span className="chip">{bonuses.length} مكافأة</span>
          </div>

          {bonuses.length === 0 ? (
            <div className="p-5">
              <EmptyState
                icon={HandCoins}
                title="لا توجد مكافآت حتى الآن"
                description="عندما تمنحك الإدارة مكافأة مالية ستظهر هنا مع المبلغ وتاريخه وطريقة الصرف وسببه."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="table-shell">
                <thead>
                  <tr>
                    <th>التاريخ</th>
                    <th>المبلغ</th>
                    <th>طريقة الصرف</th>
                    <th>السبب</th>
                  </tr>
                </thead>
                <tbody>
                  {bonuses.map((bonus) => (
                    <tr key={bonus.id}>
                      <td className="whitespace-nowrap text-xs text-cream-200/70">
                        {formatDate(bonus.bonus_date)}
                      </td>
                      <td className="whitespace-nowrap text-sm font-semibold text-success-400">
                        + {formatCurrency(bonus.amount)}
                      </td>
                      <td>
                        <MethodLabel method={bonus.method} />
                      </td>
                      <td>
                        <p
                          className="max-w-[280px] truncate text-xs text-cream-200/65"
                          title={bonus.reason ?? undefined}
                        >
                          {bonus.reason || "—"}
                        </p>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <p className="mt-6 text-[11px] leading-6 text-cream-200/40">
        تُسجَّل الرواتب والمكافآت من قِبل الإدارة. يظهر لك هنا ما يخصّك فقط: الراتب الأساسي، الخصم
        وسببه، صافي الراتب، طريقة الصرف (كاش أو تحويل بنكي)، حالة التسليم وتاريخه. للاستفسار عن أي
        بند تواصل مع الإدارة.
      </p>
    </div>
  );
}
