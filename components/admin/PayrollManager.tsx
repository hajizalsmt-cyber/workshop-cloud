"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import {
  Banknote,
  CalendarDays,
  CheckCircle2,
  HandCoins,
  Landmark,
  Plus,
  Trash2,
} from "lucide-react";
import {
  addBonusAction,
  addPayrollEntryAction,
  deleteBonusAction,
  deletePayrollEntryAction,
  markPayrollPaidAction,
} from "@/lib/actions/finance";
import {
  FINANCE_METHODS,
  FINANCE_METHOD_LABELS,
  PAYROLL_STATUS_LABELS,
} from "@/lib/constants";
import {
  formatCurrency,
  formatDate,
  formatDateTimeRiyadh,
  formatMonthLabel,
} from "@/lib/format";
import type {
  EmployeeBonus,
  FinanceMethod,
  PayrollEntry,
  PayrollStatus,
  SerializedActionResult,
} from "@/lib/types";
import { EmptyState } from "@/components/ui/EmptyState";
import { Feedback, InfoNote } from "@/components/ui/Feedback";
import { Modal } from "@/components/ui/Modal";
import { SubmitButton } from "@/components/ui/SubmitButton";

const INITIAL: SerializedActionResult = { ok: false };

export type PayrollEmployee = {
  id: string;
  full_name: string;
};

export type PayrollRow = PayrollEntry & {
  employeeName: string;
  creatorName: string | null;
};

export type BonusRow = EmployeeBonus & {
  employeeName: string;
  creatorName: string | null;
};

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

/** نموذج تأكيد تسليم الراتب واختيار طريقة الصرف (داخل نافذة منبثقة). */
function MarkPaidForm({ entry, onDone }: { entry: PayrollRow; onDone: () => void }) {
  const [state, action] = useActionState(markPayrollPaidAction, INITIAL);

  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="id" value={entry.id} />

      <div>
        <label htmlFor={`pay_method_${entry.id}`} className="label">
          طريقة صرف الراتب
        </label>
        <select
          id={`pay_method_${entry.id}`}
          name="method"
          defaultValue={entry.method}
          className="input"
        >
          {FINANCE_METHODS.map((method) => (
            <option key={method} value={method}>
              {FINANCE_METHOD_LABELS[method]}
            </option>
          ))}
        </select>
        <p className="field-hint">
          سيُخصم صافي الراتب ({formatCurrency(entry.net_salary)}) من الصندوق (كاش) أو الحساب البنكي
          حسب الطريقة المختارة، ويُسجَّل تاريخ التسليم تلقائياً.
        </p>
      </div>

      <Feedback state={state} />

      <div className="flex flex-wrap items-center justify-end gap-2">
        <button type="button" onClick={onDone} className="btn btn-secondary">
          إلغاء
        </button>
        <SubmitButton className="btn btn-primary" pendingText="جارٍ تسليم الراتب...">
          <CheckCircle2 className="h-4 w-4" />
          تأكيد التسليم
        </SubmitButton>
      </div>
    </form>
  );
}

function PayrollRowItem({
  entry,
  canManage,
}: {
  entry: PayrollRow;
  canManage: boolean;
}) {
  const [deleteState, deleteAction] = useActionState(deletePayrollEntryAction, INITIAL);
  const [payOpen, setPayOpen] = useState(false);
  const pending = entry.status !== "paid";

  return (
    <tr>
      <td>
        <p className="max-w-[180px] truncate text-sm font-medium text-cream-50">
          {entry.employeeName}
        </p>
        {entry.notes && (
          <p className="mt-0.5 max-w-[200px] truncate text-[10px] text-cream-200/40" title={entry.notes}>
            {entry.notes}
          </p>
        )}
      </td>
      <td className="whitespace-nowrap text-xs font-medium text-cream-100">
        {formatMonthLabel(entry.period)}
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
      {canManage && (
        <td className="text-left">
          {pending ? (
            <div className="inline-flex flex-col items-end gap-1.5">
              <div className="flex flex-wrap items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setPayOpen(true)}
                  className="btn btn-success btn-sm"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  تسليم الراتب
                </button>
                <form action={deleteAction} className="inline-flex">
                  <input type="hidden" name="id" value={entry.id} />
                  <SubmitButton
                    className="btn btn-danger btn-sm"
                    pendingText="جارٍ الحذف..."
                    title="حذف سجل الراتب"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    حذف
                  </SubmitButton>
                </form>
              </div>
              {deleteState.error && (
                <span className="max-w-[200px] text-[10px] leading-4 text-danger-400">
                  {deleteState.error}
                </span>
              )}
              <Modal
                open={payOpen}
                onClose={() => setPayOpen(false)}
                title="تسليم الراتب"
                description={`${entry.employeeName} · ${formatMonthLabel(entry.period)} · صافي المستحق ${formatCurrency(entry.net_salary)}`}
                size="sm"
              >
                <MarkPaidForm entry={entry} onDone={() => setPayOpen(false)} />
              </Modal>
            </div>
          ) : (
            <span className="text-[11px] text-cream-200/35">تم التسليم</span>
          )}
        </td>
      )}
    </tr>
  );
}

function BonusRowItem({ bonus, canManage }: { bonus: BonusRow; canManage: boolean }) {
  const [deleteState, deleteAction] = useActionState(deleteBonusAction, INITIAL);

  return (
    <tr>
      <td>
        <p className="max-w-[180px] truncate text-sm font-medium text-cream-50">
          {bonus.employeeName}
        </p>
      </td>
      <td className="whitespace-nowrap text-xs text-cream-200/70">{formatDate(bonus.bonus_date)}</td>
      <td className="whitespace-nowrap text-sm font-semibold text-success-400">
        + {formatCurrency(bonus.amount)}
      </td>
      <td>
        <MethodLabel method={bonus.method} />
      </td>
      <td>
        <p className="max-w-[220px] truncate text-xs text-cream-200/65" title={bonus.reason ?? undefined}>
          {bonus.reason || "—"}
        </p>
      </td>
      <td className="whitespace-nowrap text-[11px] text-cream-200/50">
        {bonus.creatorName ?? "—"}
      </td>
      {canManage && (
        <td className="text-left">
          <form action={deleteAction} className="inline-flex flex-col items-end gap-1">
            <input type="hidden" name="id" value={bonus.id} />
            <SubmitButton
              className="btn btn-danger btn-sm"
              pendingText="جارٍ الحذف..."
              title="حذف المكافأة"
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

export function PayrollManager({
  employees,
  payroll,
  bonuses,
  canManage,
  defaultMonth,
  defaultDate,
}: {
  employees: PayrollEmployee[];
  payroll: PayrollRow[];
  bonuses: BonusRow[];
  canManage: boolean;
  defaultMonth: string;
  defaultDate: string;
}) {
  const [payrollState, payrollAction] = useActionState(addPayrollEntryAction, INITIAL);
  const [bonusState, bonusAction] = useActionState(addBonusAction, INITIAL);
  const payrollFormRef = useRef<HTMLFormElement>(null);
  const bonusFormRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (payrollState.ok && payrollFormRef.current) payrollFormRef.current.reset();
  }, [payrollState]);

  useEffect(() => {
    if (bonusState.ok && bonusFormRef.current) bonusFormRef.current.reset();
  }, [bonusState]);

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[390px_minmax(0,1fr)]">
      <div className="min-w-0 space-y-6">
        {canManage ? (
          <>
            {/* إضافة راتب / خصم */}
            <section className="surface p-5">
              <h2 className="section-title mb-4">
                <Plus className="h-[18px] w-[18px] text-cream-300" />
                إضافة راتب / خصم
              </h2>
              <form ref={payrollFormRef} action={payrollAction} className="space-y-3.5" noValidate>
                <div>
                  <label htmlFor="payroll_employee" className="label">
                    الموظف
                  </label>
                  <select
                    id="payroll_employee"
                    name="employee_id"
                    defaultValue=""
                    required
                    className="input"
                  >
                    <option value="" disabled>
                      اختر الموظف
                    </option>
                    {employees.map((employee) => (
                      <option key={employee.id} value={employee.id}>
                        {employee.full_name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="payroll_period" className="label">
                      شهر الراتب
                    </label>
                    <input
                      id="payroll_period"
                      name="period"
                      type="month"
                      defaultValue={defaultMonth}
                      required
                      className="input"
                    />
                  </div>
                  <div>
                    <label htmlFor="payroll_base" className="label">
                      الراتب الأساسي
                    </label>
                    <input
                      id="payroll_base"
                      name="base_salary"
                      type="number"
                      min="0"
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
                    <label htmlFor="payroll_deduction" className="label">
                      الخصم <span className="font-normal text-cream-200/35">(اختياري)</span>
                    </label>
                    <input
                      id="payroll_deduction"
                      name="deduction"
                      type="number"
                      min="0"
                      step="0.01"
                      inputMode="decimal"
                      placeholder="0.00"
                      className="input"
                    />
                  </div>
                  <div>
                    <label htmlFor="payroll_method" className="label">
                      طريقة الصرف
                    </label>
                    <select id="payroll_method" name="method" defaultValue="cash" className="input">
                      {FINANCE_METHODS.map((method) => (
                        <option key={method} value={method}>
                          {FINANCE_METHOD_LABELS[method]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="payroll_deduction_note" className="label">
                    سبب الخصم <span className="font-normal text-cream-200/35">(اختياري)</span>
                  </label>
                  <input
                    id="payroll_deduction_note"
                    name="deduction_note"
                    maxLength={200}
                    placeholder="مثال: غياب يوم، سلفة..."
                    className="input"
                  />
                </div>

                <div>
                  <label htmlFor="payroll_notes" className="label">
                    ملاحظات <span className="font-normal text-cream-200/35">(اختياري)</span>
                  </label>
                  <textarea
                    id="payroll_notes"
                    name="notes"
                    rows={2}
                    placeholder="أي تفاصيل إضافية عن الراتب"
                    className="input"
                  />
                </div>

                <Feedback state={payrollState} />
                <SubmitButton className="btn btn-primary w-full" pendingText="جارٍ حفظ الراتب...">
                  <Plus className="h-4 w-4" />
                  إضافة الراتب
                </SubmitButton>
                <p className="text-[11px] leading-6 text-cream-200/40">
                  يُسجَّل الراتب كـ«بانتظار التسليم»، ولا يُخصم من الصندوق أو البنك إلا بعد الضغط على
                  «تسليم الراتب» واختيار طريقة الصرف. صافي الراتب = الأساسي − الخصم.
                </p>
              </form>
            </section>

            {/* منح مكافأة */}
            <section className="surface p-5">
              <h2 className="section-title mb-4">
                <HandCoins className="h-[18px] w-[18px] text-cream-300" />
                منح مكافأة لموظف
              </h2>
              <form ref={bonusFormRef} action={bonusAction} className="space-y-3.5" noValidate>
                <div>
                  <label htmlFor="bonus_employee" className="label">
                    الموظف
                  </label>
                  <select
                    id="bonus_employee"
                    name="employee_id"
                    defaultValue=""
                    required
                    className="input"
                  >
                    <option value="" disabled>
                      اختر الموظف
                    </option>
                    {employees.map((employee) => (
                      <option key={employee.id} value={employee.id}>
                        {employee.full_name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="bonus_amount" className="label">
                      مبلغ المكافأة
                    </label>
                    <input
                      id="bonus_amount"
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
                  <div>
                    <label htmlFor="bonus_date" className="label">
                      تاريخ المكافأة
                    </label>
                    <input
                      id="bonus_date"
                      name="bonus_date"
                      type="date"
                      defaultValue={defaultDate}
                      className="input"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="bonus_method" className="label">
                    طريقة الصرف
                  </label>
                  <select id="bonus_method" name="method" defaultValue="cash" className="input">
                    {FINANCE_METHODS.map((method) => (
                      <option key={method} value={method}>
                        {FINANCE_METHOD_LABELS[method]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="bonus_reason" className="label">
                    سبب المكافأة <span className="font-normal text-cream-200/35">(اختياري)</span>
                  </label>
                  <input
                    id="bonus_reason"
                    name="reason"
                    maxLength={200}
                    placeholder="مثال: أداء متميز، إنجاز طلب كبير..."
                    className="input"
                  />
                </div>

                <Feedback state={bonusState} />
                <SubmitButton className="btn btn-primary w-full" pendingText="جارٍ منح المكافأة...">
                  <HandCoins className="h-4 w-4" />
                  منح المكافأة
                </SubmitButton>
                <p className="text-[11px] leading-6 text-cream-200/40">
                  تُسجَّل المكافأة فوراً وتُخصم من الصندوق أو الحساب البنكي حسب طريقة الصرف، وتظهر
                  للموظف مباشرة في صفحة «حساباتي».
                </p>
              </form>
            </section>
          </>
        ) : (
          <InfoNote tone="neutral">
            لديك صلاحية عرض الرواتب والمكافآت فقط. إضافة الرواتب والخصومات والمكافآت وتسليم الرواتب
            تتطلب صلاحية «إدارة الرواتب والمكافآت».
          </InfoNote>
        )}
      </div>

      <div className="min-w-0 space-y-6">
        {/* جدول الرواتب */}
        <section className="surface min-w-0 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cream-200/[0.07] px-5 py-4">
            <h2 className="section-title">
              <Banknote className="h-[18px] w-[18px] text-cream-300" />
              سجل الرواتب والخصومات
            </h2>
            <span className="chip">{payroll.length} سجل</span>
          </div>

          {payroll.length === 0 ? (
            <div className="p-5">
              <EmptyState
                icon={Banknote}
                title="لا توجد رواتب مسجلة"
                description={
                  canManage
                    ? "أضف راتب الموظف عن الشهر المحدد (مع أي خصومات) من النموذج المجاور، ثم سلّمه لتسجيل طريقة الصرف."
                    : "لم تُسجَّل أي رواتب حتى الآن."
                }
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="table-shell">
                <thead>
                  <tr>
                    <th>الموظف</th>
                    <th>الشهر</th>
                    <th>الأساسي</th>
                    <th>الخصم</th>
                    <th>الصافي</th>
                    <th>طريقة الصرف</th>
                    <th>الحالة</th>
                    <th>تاريخ التسليم</th>
                    {canManage && <th className="text-left">إجراء</th>}
                  </tr>
                </thead>
                <tbody>
                  {payroll.map((entry) => (
                    <PayrollRowItem key={entry.id} entry={entry} canManage={canManage} />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* جدول المكافآت */}
        <section className="surface min-w-0 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cream-200/[0.07] px-5 py-4">
            <h2 className="section-title">
              <HandCoins className="h-[18px] w-[18px] text-cream-300" />
              سجل المكافآت
            </h2>
            <span className="chip">{bonuses.length} مكافأة</span>
          </div>

          {bonuses.length === 0 ? (
            <div className="p-5">
              <EmptyState
                icon={HandCoins}
                title="لا توجد مكافآت ممنوحة"
                description={
                  canManage
                    ? "امنح مكافأة مالية لموظف من النموذج المجاور لتظهر فوراً في حسابه."
                    : "لم تُمنح أي مكافآت حتى الآن."
                }
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="table-shell">
                <thead>
                  <tr>
                    <th>الموظف</th>
                    <th>التاريخ</th>
                    <th>المبلغ</th>
                    <th>طريقة الصرف</th>
                    <th>السبب</th>
                    <th>أضافها</th>
                    {canManage && <th className="text-left">إجراء</th>}
                  </tr>
                </thead>
                <tbody>
                  {bonuses.map((bonus) => (
                    <BonusRowItem key={bonus.id} bonus={bonus} canManage={canManage} />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
