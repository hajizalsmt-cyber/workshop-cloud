"use client";

import { useActionState, useEffect, useRef } from "react";
import { Banknote, Landmark, Plus, ReceiptText, Trash2 } from "lucide-react";
import { addExpenseAction, deleteExpenseAction } from "@/lib/actions/finance";
import {
  EXPENSE_CATEGORIES,
  EXPENSE_CATEGORY_LABELS,
  FINANCE_METHODS,
  FINANCE_METHOD_LABELS,
} from "@/lib/constants";
import { formatCurrency, formatDate } from "@/lib/format";
import type { Expense, FinanceMethod, SerializedActionResult } from "@/lib/types";
import { EmptyState } from "@/components/ui/EmptyState";
import { Feedback, InfoNote } from "@/components/ui/Feedback";
import { SubmitButton } from "@/components/ui/SubmitButton";

const INITIAL: SerializedActionResult = { ok: false };

export type ExpenseRow = Expense & {
  creatorName: string | null;
};

function MethodChip({ method }: { method: FinanceMethod }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[11px] text-cream-200/65">
      {method === "cash" ? (
        <Banknote className="h-3.5 w-3.5 text-cream-300/70" />
      ) : (
        <Landmark className="h-3.5 w-3.5 text-cream-300/70" />
      )}
      {FINANCE_METHOD_LABELS[method] ?? method}
    </span>
  );
}

function ExpenseRowItem({
  expense,
  canManage,
}: {
  expense: ExpenseRow;
  canManage: boolean;
}) {
  const [deleteState, deleteAction] = useActionState(deleteExpenseAction, INITIAL);

  return (
    <tr>
      <td>
        <p className="max-w-[240px] truncate text-sm font-medium text-cream-50">{expense.title}</p>
        {expense.notes && (
          <p className="mt-0.5 max-w-[240px] truncate text-[11px] text-cream-200/40">
            {expense.notes}
          </p>
        )}
      </td>
      <td>
        <span className="chip">{EXPENSE_CATEGORY_LABELS[expense.category] ?? expense.category}</span>
      </td>
      <td className="whitespace-nowrap text-xs text-cream-200/70">
        {formatDate(expense.expense_date)}
      </td>
      <td>
        <MethodChip method={expense.method} />
      </td>
      <td className="whitespace-nowrap text-sm font-semibold text-danger-400">
        {formatCurrency(expense.amount)}
      </td>
      <td className="whitespace-nowrap text-[11px] text-cream-200/50">
        {expense.creatorName ?? "—"}
      </td>
      {canManage && (
        <td className="text-left">
          <form action={deleteAction} className="inline-flex flex-col items-end gap-1">
            <input type="hidden" name="id" value={expense.id} />
            <SubmitButton
              className="btn btn-danger btn-sm"
              pendingText="جارٍ الحذف..."
              title="حذف المصروف"
            >
              <Trash2 className="h-3.5 w-3.5" />
              حذف
            </SubmitButton>
            {deleteState.error && (
              <span className="max-w-[180px] text-[10px] leading-4 text-danger-400">
                {deleteState.error}
              </span>
            )}
          </form>
        </td>
      )}
    </tr>
  );
}

export function ExpensesManager({
  expenses,
  canManage,
  defaultDate,
}: {
  expenses: ExpenseRow[];
  canManage: boolean;
  defaultDate: string;
}) {
  const [state, formAction] = useActionState(addExpenseAction, INITIAL);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok && formRef.current) {
      formRef.current.reset();
    }
  }, [state]);

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[380px_minmax(0,1fr)]">
      {canManage ? (
        <section className="surface p-5">
          <h2 className="section-title mb-4">
            <Plus className="h-[18px] w-[18px] text-cream-300" />
            إضافة مصروف جديد
          </h2>
          <form ref={formRef} action={formAction} className="space-y-3.5" noValidate>
            <div>
              <label htmlFor="expense_title" className="label">
                وصف المصروف
              </label>
              <input
                id="expense_title"
                name="title"
                required
                maxLength={160}
                placeholder="مثال: فاتورة كهرباء شهر ديسمبر"
                className="input"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="expense_category" className="label">
                  النوع
                </label>
                <select id="expense_category" name="category" defaultValue="electricity" className="input">
                  {EXPENSE_CATEGORIES.map((category) => (
                    <option key={category} value={category}>
                      {EXPENSE_CATEGORY_LABELS[category]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="expense_amount" className="label">
                  المبلغ
                </label>
                <input
                  id="expense_amount"
                  name="amount"
                  type="number"
                  min="0.01"
                  step="0.01"
                  inputMode="decimal"
                  required
                  placeholder="0.00"
                  className="input"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="expense_date" className="label">
                  التاريخ
                </label>
                <input
                  id="expense_date"
                  name="expense_date"
                  type="date"
                  defaultValue={defaultDate}
                  className="input"
                />
              </div>
              <div>
                <label htmlFor="expense_method" className="label">
                  مصدر الدفع
                </label>
                <select id="expense_method" name="method" defaultValue="cash" className="input">
                  {FINANCE_METHODS.map((method) => (
                    <option key={method} value={method}>
                      {FINANCE_METHOD_LABELS[method]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="expense_notes" className="label">
                ملاحظات <span className="font-normal text-cream-200/35">(اختياري)</span>
              </label>
              <textarea
                id="expense_notes"
                name="notes"
                rows={2}
                placeholder="أي تفاصيل إضافية عن المصروف"
                className="input"
              />
            </div>

            <Feedback state={state} />
            <SubmitButton className="btn btn-primary w-full" pendingText="جارٍ حفظ المصروف...">
              <Plus className="h-4 w-4" />
              إضافة المصروف
            </SubmitButton>
            <p className="text-[11px] leading-6 text-cream-200/40">
              يُخصم المصروف فوراً من الصندوق (كاش) أو الحساب البنكي حسب مصدر الدفع، ويظهر في صفحة
              الحسابات والأرباح.
            </p>
          </form>
        </section>
      ) : (
        <InfoNote tone="neutral">
          لديك صلاحية عرض المصاريف فقط. إضافة المصاريف وحذفها تتطلب صلاحية «إدارة المصاريف».
        </InfoNote>
      )}

      <section className="surface min-w-0 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cream-200/[0.07] px-5 py-4">
          <h2 className="section-title">
            <ReceiptText className="h-[18px] w-[18px] text-cream-300" />
            قائمة المصاريف
          </h2>
          <span className="chip">{expenses.length} مصروف</span>
        </div>

        {expenses.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={ReceiptText}
              title="لا توجد مصاريف مسجلة"
              description={
                canManage
                  ? "أضف أول مصروف (كهرباء، ماء، إنترنت، إيجار...) من النموذج المجاور."
                  : "لم تُسجَّل أي مصاريف حتى الآن."
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="table-shell">
              <thead>
                <tr>
                  <th>المصروف</th>
                  <th>النوع</th>
                  <th>التاريخ</th>
                  <th>مصدر الدفع</th>
                  <th>المبلغ</th>
                  <th>أضافه</th>
                  {canManage && <th className="text-left">إجراء</th>}
                </tr>
              </thead>
              <tbody>
                {expenses.map((expense) => (
                  <ExpenseRowItem key={expense.id} expense={expense} canManage={canManage} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
