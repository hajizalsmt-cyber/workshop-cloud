import type { Metadata } from "next";
import Link from "next/link";
import { Banknote, Landmark, ReceiptText, TrendingUp } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { getExpenses, getProfiles } from "@/lib/queries";
import { formatCurrency, todayISO } from "@/lib/format";
import { percentOf, roundMoney } from "@/lib/finance";
import { EXPENSE_CATEGORIES, EXPENSE_CATEGORY_LABELS } from "@/lib/constants";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatCard } from "@/components/ui/StatCard";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { ExpensesManager, type ExpenseRow } from "@/components/admin/ExpensesManager";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "المصاريف — الإدارة" };

export default async function AdminExpensesPage() {
  const { supabase, permissions } = await requirePermission("expenses.view");
  const canManage = hasPermission(permissions, "expenses.manage");
  const canViewAccounts =
    hasPermission(permissions, "accounts.view") &&
    hasPermission(permissions, "finance.view") &&
    hasPermission(permissions, "jobs.view_all");

  const [expenses, profiles] = await Promise.all([getExpenses(supabase), getProfiles(supabase)]);
  const profileById = new Map(profiles.map((person) => [person.id, person]));

  const rows: ExpenseRow[] = expenses.map((expense) => ({
    ...expense,
    creatorName: expense.created_by
      ? (profileById.get(expense.created_by)?.full_name ?? null)
      : null,
  }));

  const total = roundMoney(expenses.reduce((sum, expense) => sum + Number(expense.amount), 0));
  const cashTotal = roundMoney(
    expenses
      .filter((expense) => expense.method === "cash")
      .reduce((sum, expense) => sum + Number(expense.amount), 0),
  );
  const bankTotal = roundMoney(
    expenses
      .filter((expense) => expense.method === "bank")
      .reduce((sum, expense) => sum + Number(expense.amount), 0),
  );

  const byCategory = EXPENSE_CATEGORIES.map((category) => ({
    category,
    total: roundMoney(
      expenses
        .filter((expense) => expense.category === category)
        .reduce((sum, expense) => sum + Number(expense.amount), 0),
    ),
  }))
    .filter((item) => item.total > 0)
    .sort((a, b) => b.total - a.total);

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="المصاريف"
        title="مصاريف المؤسسة"
        description="سجّل مصاريف التشغيل (كهرباء، ماء، إنترنت، إيجار، صيانة، مستلزمات...) وحدّد مصدر الدفع من الصندوق أو الحساب البنكي. تظهر المصاريف تلقائياً في صفحة الحسابات والأرباح."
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
          label="إجمالي المصاريف"
          value={formatCurrency(total)}
          hint={`${expenses.length} مصروف مسجل`}
          icon={ReceiptText}
          tone={total > 0 ? "danger" : "default"}
        />
        <StatCard
          label="مصاريف الصندوق (كاش)"
          value={formatCurrency(cashTotal)}
          hint="مدفوعة نقداً"
          icon={Banknote}
        />
        <StatCard
          label="مصاريف الحساب البنكي"
          value={formatCurrency(bankTotal)}
          hint="شبكة / تحويل بنكي"
          icon={Landmark}
        />
        <StatCard
          label="عدد الأنواع المستخدمة"
          value={byCategory.length}
          hint={`من أصل ${EXPENSE_CATEGORIES.length} أنواع`}
          icon={ReceiptText}
          tone="cream"
        />
      </div>

      {byCategory.length > 0 && (
        <section className="surface mb-6 p-5">
          <h2 className="section-title mb-4">توزيع المصاريف حسب النوع</h2>
          <div className="grid gap-x-8 gap-y-3.5 sm:grid-cols-2 xl:grid-cols-3">
            {byCategory.map((item) => {
              const pct = percentOf(item.total, Math.max(total, 1));
              return (
                <div key={item.category}>
                  <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                    <span className="text-cream-100">{EXPENSE_CATEGORY_LABELS[item.category]}</span>
                    <span className="font-semibold text-cream-200">
                      {formatCurrency(item.total)}
                      <span className="mr-1.5 text-[10px] font-normal text-cream-200/35">
                        {pct}%
                      </span>
                    </span>
                  </div>
                  <ProgressBar value={pct} tone="danger" />
                </div>
              );
            })}
          </div>
        </section>
      )}

      <ExpensesManager expenses={rows} canManage={canManage} defaultDate={todayISO()} />
    </div>
  );
}
