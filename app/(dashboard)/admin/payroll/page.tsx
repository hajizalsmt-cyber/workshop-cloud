import type { Metadata } from "next";
import Link from "next/link";
import {
  BadgePercent,
  Banknote,
  Clock,
  HandCoins,
  Landmark,
  TrendingUp,
} from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { getBonuses, getPayroll, getProfiles } from "@/lib/queries";
import {
  currentRiyadhMonth,
  formatCurrency,
  formatMonthLabel,
  sumNumbers,
  todayISO,
} from "@/lib/format";
import { roundMoney } from "@/lib/finance";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatCard } from "@/components/ui/StatCard";
import {
  PayrollManager,
  type BonusRow,
  type PayrollEmployee,
  type PayrollRow,
} from "@/components/admin/PayrollManager";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "الرواتب والمكافآت — الإدارة" };

export default async function AdminPayrollPage() {
  const { supabase, permissions } = await requirePermission("payroll.view");
  const canManage = hasPermission(permissions, "payroll.manage");
  const canViewAccounts =
    hasPermission(permissions, "accounts.view") &&
    hasPermission(permissions, "finance.view") &&
    hasPermission(permissions, "jobs.view_all");

  const [payroll, bonuses, profiles] = await Promise.all([
    getPayroll(supabase),
    getBonuses(supabase),
    getProfiles(supabase),
  ]);

  const profileById = new Map(profiles.map((person) => [person.id, person]));

  const employees: PayrollEmployee[] = profiles
    .map((person) => ({ id: person.id, full_name: person.full_name }))
    .sort((a, b) => a.full_name.localeCompare(b.full_name, "ar"));

  const payrollRows: PayrollRow[] = payroll.map((entry) => ({
    ...entry,
    employeeName: profileById.get(entry.employee_id)?.full_name ?? "موظف غير معروف",
    creatorName: entry.created_by
      ? (profileById.get(entry.created_by)?.full_name ?? null)
      : null,
  }));

  const bonusRows: BonusRow[] = bonuses.map((bonus) => ({
    ...bonus,
    employeeName: profileById.get(bonus.employee_id)?.full_name ?? "موظف غير معروف",
    creatorName: bonus.created_by
      ? (profileById.get(bonus.created_by)?.full_name ?? null)
      : null,
  }));

  const paidEntries = payroll.filter((entry) => entry.status === "paid");
  const pendingEntries = payroll.filter((entry) => entry.status !== "paid");

  const paidTotal = roundMoney(sumNumbers(paidEntries.map((entry) => entry.net_salary)));
  const pendingTotal = roundMoney(sumNumbers(pendingEntries.map((entry) => entry.net_salary)));
  const paidCash = roundMoney(
    sumNumbers(
      paidEntries.filter((entry) => entry.method === "cash").map((entry) => entry.net_salary),
    ),
  );
  const paidBank = roundMoney(paidTotal - paidCash);
  const deductionsTotal = roundMoney(
    sumNumbers(payroll.map((entry) => entry.deduction)),
  );
  const bonusesTotal = roundMoney(sumNumbers(bonuses.map((bonus) => bonus.amount)));
  const bonusesCash = roundMoney(
    sumNumbers(bonuses.filter((bonus) => bonus.method === "cash").map((bonus) => bonus.amount)),
  );
  const bonusesBank = roundMoney(bonusesTotal - bonusesCash);

  const latestPeriod = [...payroll]
    .sort((a, b) => (a.period < b.period ? 1 : -1))[0]?.period;

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="الرواتب والمكافآت"
        title="الرواتب والمكافآت"
        description="سجّل رواتب الموظفين عن كل شهر مع الخصومات وأسبابها، وسلّم الراتب بطريقة الصرف (كاش أو تحويل بنكي)، وامنح المكافآت المالية. تظهر كلها للموظف في صفحة «حساباتي» وتنعكس على الصندوق والبنك والأرباح."
        actions={
          canViewAccounts ? (
            <Link href="/admin/accounts" className="btn btn-secondary btn-sm sm:px-4 sm:py-2.5">
              <TrendingUp className="h-4 w-4" />
              الحسابات والأرباح
            </Link>
          ) : undefined
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard
          label="رواتب مسلّمة"
          value={formatCurrency(paidTotal)}
          hint={`كاش ${formatCurrency(paidCash)} · بنك ${formatCurrency(paidBank)}`}
          icon={Banknote}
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
          hint={`${payroll.length} سجل راتب${latestPeriod ? ` · آخر شهر: ${formatMonthLabel(latestPeriod)}` : ""}`}
          icon={BadgePercent}
          tone={deductionsTotal > 0 ? "danger" : "default"}
        />
        <StatCard
          label="المكافآت الممنوحة"
          value={formatCurrency(bonusesTotal)}
          hint={`${bonuses.length} مكافأة · كاش ${formatCurrency(bonusesCash)} · بنك ${formatCurrency(bonusesBank)}`}
          icon={HandCoins}
        />
      </div>

      <PayrollManager
        employees={employees}
        payroll={payrollRows}
        bonuses={bonusRows}
        canManage={canManage}
        defaultMonth={currentRiyadhMonth()}
        defaultDate={todayISO()}
      />

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <div className="surface-soft flex items-start gap-3 p-4">
          <span className="stat-icon">
            <Landmark className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h3 className="text-xs font-semibold text-cream-100">أثر الرواتب على الحسابات</h3>
            <p className="mt-1 text-[11px] leading-6 text-cream-200/45">
              عند تسليم الراتب يُخصم صافي الراتب من الصندوق (كاش) أو الحساب البنكي حسب طريقة الصرف
              المختارة. الرواتب المعلّقة لا تُخصم من الرصيد حتى تسليمها، بينما تُحتسب المكافآت فور
              منحها.
            </p>
          </div>
        </div>
        <div className="surface-soft flex items-start gap-3 p-4">
          <span className="stat-icon">
            <HandCoins className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h3 className="text-xs font-semibold text-cream-100">ظهورها للموظف</h3>
            <p className="mt-1 text-[11px] leading-6 text-cream-200/45">
              يرى كل موظف رواتبه ومكافآته الخاصة فقط في صفحة «حساباتي»: الشهر، الراتب الأساسي،
              الخصم وسببه، صافي الراتب، طريقة الصرف، حالة التسليم وتاريخه.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
