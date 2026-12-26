import { formatCurrency } from "./format";
import type {
  EmployeeBonus,
  Expense,
  FinanceMethod,
  Job,
  MaterialUsage,
  Payment,
  PayrollEntry,
} from "./types";

type MaterialCostFields = Pick<MaterialUsage, "estimated_qty" | "actual_qty" | "cost">;

/** تقريب المبالغ إلى خانتين عشريتين لتفادي أخطاء الفاصلة العائمة. */
export function roundMoney(value: number): number {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

/** تكلفة الكمية المقدرة = الكمية المقدرة × تكلفة الوحدة. */
export function materialEstimatedCost(m: MaterialCostFields): number {
  return roundMoney(Number(m.estimated_qty) * Number(m.cost));
}

/** تكلفة الكمية الفعلية = الكمية الفعلية × تكلفة الوحدة. */
export function materialActualCost(m: MaterialCostFields): number {
  return roundMoney(Number(m.actual_qty) * Number(m.cost));
}

/** الفارق بين الفعلي والمقدر (موجب = احتياج إضافي). */
export function materialVariance(m: MaterialCostFields): number {
  return roundMoney(Number(m.actual_qty) - Number(m.estimated_qty));
}

/** قيمة الهدر = (الفعلي − المقدر) × تكلفة الوحدة عند الموجب فقط. */
export function materialWasteCost(m: MaterialCostFields): number {
  const excess = Number(m.actual_qty) - Number(m.estimated_qty);
  return excess > 0 ? roundMoney(excess * Number(m.cost)) : 0;
}

/** قيمة التوفير = (المقدر − الفعلي) × تكلفة الوحدة عند الموجب فقط. */
export function materialSaving(m: MaterialCostFields): number {
  const saved = Number(m.estimated_qty) - Number(m.actual_qty);
  return saved > 0 ? roundMoney(saved * Number(m.cost)) : 0;
}

export type MaterialsSummary = {
  estimatedCost: number;
  actualCost: number;
  wasteCost: number;
  saving: number;
  netVariance: number;
  itemsCount: number;
  wasteItemsCount: number;
};

export function summarizeMaterials(items: MaterialCostFields[]): MaterialsSummary {
  let estimatedCost = 0;
  let actualCost = 0;
  let wasteCost = 0;
  let saving = 0;
  let wasteItemsCount = 0;

  for (const item of items) {
    estimatedCost += materialEstimatedCost(item);
    actualCost += materialActualCost(item);
    wasteCost += materialWasteCost(item);
    saving += materialSaving(item);
    if (materialVariance(item) > 0.0001) wasteItemsCount += 1;
  }

  return {
    estimatedCost: roundMoney(estimatedCost),
    actualCost: roundMoney(actualCost),
    wasteCost: roundMoney(wasteCost),
    saving: roundMoney(saving),
    netVariance: roundMoney(actualCost - estimatedCost),
    itemsCount: items.length,
    wasteItemsCount,
  };
}

/** تكلفة الخامة المعتمدة في ربح الطلب: الفعلي إن سُجّل (> 0) وإلا المقدر. */
export function materialProfitCost(m: MaterialCostFields): number {
  return Number(m.actual_qty) > 0 ? materialActualCost(m) : materialEstimatedCost(m);
}

/** إجمالي تكلفة خامات طلب واحد محسوبة لربح الطلب. */
export function jobMaterialsCost(items: MaterialCostFields[]): number {
  return roundMoney(items.reduce((sum, item) => sum + materialProfitCost(item), 0));
}

type ProfitJob = Pick<Job, "agreed_price" | "status">;

/**
 * صافي ربح الطلب = السعر المعتمد − تكلفة الخامات (الفعلي إن وُجد وإلا المقدر).
 * يعيد null للطلبات المرفوضة أو غير المسعّرة.
 */
export function jobNetProfit(job: ProfitJob, items: MaterialCostFields[]): number | null {
  if (job.status === "rejected" || job.agreed_price === null) return null;
  return roundMoney(Number(job.agreed_price) - jobMaterialsCost(items));
}

export type CashflowSummary = {
  /** إجمالي المدفوعات المحصّلة من العملاء */
  totalIn: number;
  cashIn: number;
  bankIn: number;
  /** إجمالي المصاريف */
  expensesTotal: number;
  cashExpenses: number;
  bankExpenses: number;
  /** إجمالي المكافآت الممنوحة */
  bonusesTotal: number;
  cashBonuses: number;
  bankBonuses: number;
  /** الرواتب المسلّمة فقط */
  payrollPaidTotal: number;
  cashPayroll: number;
  bankPayroll: number;
  /** الرواتب التي لم تُسلَّم بعد (التزامات مستقبلية) */
  payrollPendingTotal: number;
  pendingPayrollCount: number;
  /** إجمالي الخارج الفعلي من الصندوق والبنك */
  cashOut: number;
  bankOut: number;
  totalOut: number;
  cashBalance: number;
  bankBalance: number;
  totalBalance: number;
  /** ربح الطلبات المعتمدة (السعر المعتمد − الخامات) */
  jobsProfit: number;
  pricedJobsCount: number;
  /** صافي الربح = ربح الطلبات − المصاريف − الرواتب المسلّمة − المكافآت */
  netProfit: number;
};

function splitByMethod<T extends { amount: number; method: FinanceMethod }>(rows: T[]): {
  total: number;
  cash: number;
  bank: number;
} {
  let total = 0;
  let cash = 0;
  let bank = 0;
  for (const row of rows) {
    const amount = Number(row.amount) || 0;
    total += amount;
    if (row.method === "cash") cash += amount;
    else bank += amount;
  }
  return { total: roundMoney(total), cash: roundMoney(cash), bank: roundMoney(bank) };
}

/** ملخص الصندوق (الكاش) والحساب البنكي والأرباح وصافي الربح. */
export function summarizeCashflow(input: {
  payments: Array<Pick<Payment, "amount" | "method">>;
  expenses: Array<Pick<Expense, "amount" | "method">>;
  bonuses: Array<Pick<EmployeeBonus, "amount" | "method">>;
  payroll: Array<Pick<PayrollEntry, "net_salary" | "method" | "status">>;
  jobs: Array<Pick<Job, "id" | "agreed_price" | "status">>;
  materials: MaterialUsage[];
}): CashflowSummary {
  const inSplit = splitByMethod(
    input.payments.map((payment) => ({
      amount: Number(payment.amount) || 0,
      method: payment.method === "cash" ? ("cash" as const) : ("bank" as const),
    })),
  );
  const expenseSplit = splitByMethod(
    input.expenses.map((expense) => ({
      amount: Number(expense.amount) || 0,
      method: expense.method,
    })),
  );
  const bonusSplit = splitByMethod(
    input.bonuses.map((bonus) => ({
      amount: Number(bonus.amount) || 0,
      method: bonus.method,
    })),
  );

  const paidPayroll = input.payroll.filter((entry) => entry.status === "paid");
  const pendingPayroll = input.payroll.filter((entry) => entry.status !== "paid");
  const paidPayrollSplit = splitByMethod(
    paidPayroll.map((entry) => ({
      amount: Number(entry.net_salary) || 0,
      method: entry.method,
    })),
  );
  const payrollPendingTotal = roundMoney(
    pendingPayroll.reduce((sum, entry) => sum + (Number(entry.net_salary) || 0), 0),
  );

  const materialsByJob = new Map<string, MaterialUsage[]>();
  for (const item of input.materials) {
    const list = materialsByJob.get(item.job_id);
    if (list) list.push(item);
    else materialsByJob.set(item.job_id, [item]);
  }

  let jobsProfit = 0;
  let pricedJobsCount = 0;
  for (const job of input.jobs) {
    const profit = jobNetProfit(job, materialsByJob.get(job.id) ?? []);
    if (profit !== null) {
      jobsProfit += profit;
      pricedJobsCount += 1;
    }
  }
  jobsProfit = roundMoney(jobsProfit);

  const cashOut = roundMoney(expenseSplit.cash + paidPayrollSplit.cash + bonusSplit.cash);
  const bankOut = roundMoney(expenseSplit.bank + paidPayrollSplit.bank + bonusSplit.bank);
  const cashBalance = roundMoney(inSplit.cash - cashOut);
  const bankBalance = roundMoney(inSplit.bank - bankOut);
  const totalOut = roundMoney(expenseSplit.total + paidPayrollSplit.total + bonusSplit.total);

  return {
    totalIn: inSplit.total,
    cashIn: inSplit.cash,
    bankIn: inSplit.bank,
    expensesTotal: expenseSplit.total,
    cashExpenses: expenseSplit.cash,
    bankExpenses: expenseSplit.bank,
    bonusesTotal: bonusSplit.total,
    cashBonuses: bonusSplit.cash,
    bankBonuses: bonusSplit.bank,
    payrollPaidTotal: paidPayrollSplit.total,
    cashPayroll: paidPayrollSplit.cash,
    bankPayroll: paidPayrollSplit.bank,
    payrollPendingTotal,
    pendingPayrollCount: pendingPayroll.length,
    cashOut,
    bankOut,
    totalOut,
    cashBalance,
    bankBalance,
    totalBalance: roundMoney(cashBalance + bankBalance),
    jobsProfit,
    pricedJobsCount,
    netProfit: roundMoney(jobsProfit - expenseSplit.total - paidPayrollSplit.total - bonusSplit.total),
  };
}

/** إجمالي المدفوع لكل طلب. */
export function paidByJob(payments: Array<Pick<Payment, "job_id" | "amount">>): Map<string, number> {
  const map = new Map<string, number>();
  for (const payment of payments) {
    map.set(payment.job_id, roundMoney((map.get(payment.job_id) ?? 0) + Number(payment.amount)));
  }
  return map;
}

/** نسبة مئوية آمنة بين 0 و100. */
export function percentOf(part: number, whole: number): number {
  if (!whole || whole <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((part / whole) * 100)));
}

/** مبلغ بالعملة مع إشارة موجبة صريحة عند الزيادة. */
export function formatSignedCurrency(value: number): string {
  const n = roundMoney(value);
  if (n > 0) return `+${formatCurrency(n)}`;
  return formatCurrency(n);
}
