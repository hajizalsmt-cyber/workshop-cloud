"use server";

import { revalidatePath } from "next/cache";
import { requireProfile } from "@/lib/auth";
import { arabicError } from "@/lib/errors";
import { optionalNumeric, optionalText, text, todayISO } from "@/lib/format";
import { roundMoney } from "@/lib/finance";
import { EXPENSE_CATEGORIES, FINANCE_METHODS } from "@/lib/constants";
import {
  hasPermission,
  PERMISSION_DENIED_MESSAGES,
  type PermissionKey,
} from "@/lib/permissions";
import type {
  ExpenseCategory,
  FinanceMethod,
  PayrollStatus,
  SerializedActionResult,
} from "@/lib/types";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PERIOD_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_AMOUNT = 9_999_999_999.99;

const EXPENSE_CATEGORY_SET: ReadonlySet<string> = new Set<string>(EXPENSE_CATEGORIES);
const FINANCE_METHOD_SET: ReadonlySet<string> = new Set<string>(FINANCE_METHODS);

function refreshApp() {
  revalidatePath("/", "layout");
}

function denied(key: PermissionKey): SerializedActionResult {
  return { ok: false, error: PERMISSION_DENIED_MESSAGES[key] };
}

function isExpenseCategory(value: string): value is ExpenseCategory {
  return EXPENSE_CATEGORY_SET.has(value);
}

function isFinanceMethod(value: string): value is FinanceMethod {
  return FINANCE_METHOD_SET.has(value);
}

/** تحقق من صحة تاريخ بصيغة YYYY-MM-DD (تاريخ تقويمي حقيقي). */
function isValidDateString(value: string): boolean {
  if (!DATE_RE.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return (
    !Number.isNaN(date.getTime()) &&
    date.getUTCFullYear() === y &&
    date.getUTCMonth() === m - 1 &&
    date.getUTCDate() === d
  );
}

function validAmount(value: number | null): value is number {
  return value !== null && Number.isFinite(value) && value > 0 && value <= MAX_AMOUNT;
}

// =============================================================================
// المصاريف
// =============================================================================
export async function addExpenseAction(
  _prevState: SerializedActionResult,
  formData: FormData,
): Promise<SerializedActionResult> {
  const { supabase, profile, permissions } = await requireProfile();
  if (!hasPermission(permissions, "expenses.manage")) return denied("expenses.manage");

  const title = text(formData.get("title"));
  const category = text(formData.get("category"));
  const amount = optionalNumeric(formData.get("amount"));
  const expenseDateRaw = text(formData.get("expense_date"));
  const method = text(formData.get("method"));
  const notes = optionalText(formData.get("notes"));

  if (title.length < 2) return { ok: false, error: "يرجى إدخال وصف للمصروف (حرفان على الأقل)." };
  if (title.length > 160) return { ok: false, error: "وصف المصروف طويل جداً." };
  if (!isExpenseCategory(category)) return { ok: false, error: "يرجى اختيار نوع المصروف." };
  if (!validAmount(amount)) return { ok: false, error: "يرجى إدخال مبلغ صحيح أكبر من صفر." };
  if (!isFinanceMethod(method)) return { ok: false, error: "طريقة الدفع غير صالحة." };
  const expenseDate = expenseDateRaw === "" ? todayISO() : expenseDateRaw;
  if (!isValidDateString(expenseDate)) return { ok: false, error: "تاريخ المصروف غير صالح." };

  const { data, error } = await supabase
    .from("expenses")
    .insert({
      title,
      category,
      amount: roundMoney(amount),
      expense_date: expenseDate,
      method,
      notes,
      created_by: profile.id,
    })
    .select("id");

  if (error) return { ok: false, error: arabicError(error) };
  if (!data || data.length === 0) return { ok: false, error: "تعذر حفظ المصروف. تحقق من الصلاحيات." };

  refreshApp();
  return { ok: true, message: "تمت إضافة المصروف بنجاح." };
}

export async function deleteExpenseAction(
  _prevState: SerializedActionResult,
  formData: FormData,
): Promise<SerializedActionResult> {
  const { supabase, permissions } = await requireProfile();
  if (!hasPermission(permissions, "expenses.manage")) return denied("expenses.manage");

  const id = text(formData.get("id"));
  if (!UUID_RE.test(id)) return { ok: false, error: "مصروف غير صالح." };

  const { data, error } = await supabase.from("expenses").delete().eq("id", id).select("id");
  if (error) return { ok: false, error: arabicError(error) };
  if (!data || data.length === 0)
    return { ok: false, error: "المصروف غير موجود أو لا تملك صلاحية حذفه." };

  refreshApp();
  return { ok: true, message: "تم حذف المصروف." };
}

// =============================================================================
// المكافآت
// =============================================================================
export async function addBonusAction(
  _prevState: SerializedActionResult,
  formData: FormData,
): Promise<SerializedActionResult> {
  const { supabase, profile, permissions } = await requireProfile();
  if (!hasPermission(permissions, "payroll.manage")) return denied("payroll.manage");

  const employeeId = text(formData.get("employee_id"));
  const amount = optionalNumeric(formData.get("amount"));
  const reasonRaw = optionalText(formData.get("reason"));
  const reason = reasonRaw && reasonRaw.length > 200 ? reasonRaw.slice(0, 200) : reasonRaw;
  const method = text(formData.get("method"));
  const bonusDateRaw = text(formData.get("bonus_date"));

  if (!UUID_RE.test(employeeId)) return { ok: false, error: "يرجى اختيار الموظف." };
  if (!validAmount(amount)) return { ok: false, error: "يرجى إدخال مبلغ مكافأة صحيح أكبر من صفر." };
  if (!isFinanceMethod(method)) return { ok: false, error: "طريقة الصرف غير صالحة." };
  const bonusDate = bonusDateRaw === "" ? todayISO() : bonusDateRaw;
  if (!isValidDateString(bonusDate)) return { ok: false, error: "تاريخ المكافأة غير صالح." };

  const { data: employee } = await supabase
    .from("profiles")
    .select("id")
    .eq("id", employeeId)
    .maybeSingle();
  if (!employee) return { ok: false, error: "الموظف المختار غير موجود." };

  const { data, error } = await supabase
    .from("employee_bonuses")
    .insert({
      employee_id: employeeId,
      amount: roundMoney(amount),
      reason,
      method,
      bonus_date: bonusDate,
      created_by: profile.id,
    })
    .select("id");

  if (error) return { ok: false, error: arabicError(error) };
  if (!data || data.length === 0) return { ok: false, error: "تعذر حفظ المكافأة. تحقق من الصلاحيات." };

  refreshApp();
  return { ok: true, message: "تم منح المكافأة للموظف بنجاح." };
}

export async function deleteBonusAction(
  _prevState: SerializedActionResult,
  formData: FormData,
): Promise<SerializedActionResult> {
  const { supabase, permissions } = await requireProfile();
  if (!hasPermission(permissions, "payroll.manage")) return denied("payroll.manage");

  const id = text(formData.get("id"));
  if (!UUID_RE.test(id)) return { ok: false, error: "مكافأة غير صالحة." };

  const { data, error } = await supabase
    .from("employee_bonuses")
    .delete()
    .eq("id", id)
    .select("id");
  if (error) return { ok: false, error: arabicError(error) };
  if (!data || data.length === 0)
    return { ok: false, error: "المكافأة غير موجودة أو لا تملك صلاحية حذفها." };

  refreshApp();
  return { ok: true, message: "تم حذف المكافأة." };
}

// =============================================================================
// الرواتب والخصومات وتسليمها
// =============================================================================
export async function addPayrollEntryAction(
  _prevState: SerializedActionResult,
  formData: FormData,
): Promise<SerializedActionResult> {
  const { supabase, profile, permissions } = await requireProfile();
  if (!hasPermission(permissions, "payroll.manage")) return denied("payroll.manage");

  const employeeId = text(formData.get("employee_id"));
  const period = text(formData.get("period"));
  const baseSalary = optionalNumeric(formData.get("base_salary"));
  const deductionRaw = optionalNumeric(formData.get("deduction"));
  const deduction = deductionRaw ?? 0;
  const deductionNote = optionalText(formData.get("deduction_note"));
  const method = text(formData.get("method"));
  const notes = optionalText(formData.get("notes"));

  if (!UUID_RE.test(employeeId)) return { ok: false, error: "يرجى اختيار الموظف." };
  if (!PERIOD_RE.test(period)) return { ok: false, error: "يرجى تحديد شهر الراتب (السنة والشهر)." };
  if (baseSalary === null || !Number.isFinite(baseSalary) || baseSalary < 0 || baseSalary > MAX_AMOUNT)
    return { ok: false, error: "يرجى إدخال راتب أساسي صحيح (صفر أو أكثر)." };
  if (baseSalary <= 0 && deduction <= 0)
    return { ok: false, error: "يرجى إدخال قيمة الراتب الأساسي." };
  if (!Number.isFinite(deduction) || deduction < 0)
    return { ok: false, error: "قيمة الخصم لا يمكن أن تكون سالبة." };
  if (deduction > baseSalary)
    return { ok: false, error: "قيمة الخصم لا يمكن أن تتجاوز الراتب الأساسي." };
  if (!isFinanceMethod(method)) return { ok: false, error: "طريقة الصرف غير صالحة." };

  const { data: employee } = await supabase
    .from("profiles")
    .select("id")
    .eq("id", employeeId)
    .maybeSingle();
  if (!employee) return { ok: false, error: "الموظف المختار غير موجود." };

  const { data: existing } = await supabase
    .from("payroll_entries")
    .select("id")
    .eq("employee_id", employeeId)
    .eq("period", period)
    .maybeSingle();
  if (existing) return { ok: false, error: "يوجد راتب مسجل لهذا الموظف عن الشهر المحدد مسبقاً." };

  const { data, error } = await supabase
    .from("payroll_entries")
    .insert({
      employee_id: employeeId,
      period,
      base_salary: roundMoney(baseSalary),
      deduction: roundMoney(deduction),
      deduction_note: deduction > 0 ? deductionNote : null,
      method,
      status: "pending",
      notes,
      created_by: profile.id,
    })
    .select("id");

  if (error) return { ok: false, error: arabicError(error) };
  if (!data || data.length === 0)
    return { ok: false, error: "تعذر حفظ الراتب. تحقق من الصلاحيات." };

  refreshApp();
  return { ok: true, message: "تمت إضافة الراتب بنجاح." };
}

export async function markPayrollPaidAction(
  _prevState: SerializedActionResult,
  formData: FormData,
): Promise<SerializedActionResult> {
  const { supabase, permissions } = await requireProfile();
  if (!hasPermission(permissions, "payroll.manage")) return denied("payroll.manage");

  const id = text(formData.get("id"));
  const method = text(formData.get("method"));
  if (!UUID_RE.test(id)) return { ok: false, error: "راتب غير صالح." };
  if (!isFinanceMethod(method)) return { ok: false, error: "يرجى اختيار طريقة الصرف." };

  const { data, error } = await supabase
    .from("payroll_entries")
    .update({
      status: "paid" satisfies PayrollStatus,
      paid_at: new Date().toISOString(),
      method,
    })
    .eq("id", id)
    .eq("status", "pending")
    .select("id");

  if (error) return { ok: false, error: arabicError(error) };
  if (!data || data.length === 0)
    return { ok: false, error: "الراتب غير موجود أو تم تسليمه مسبقاً." };

  refreshApp();
  return { ok: true, message: "تم تسليم الراتب وتسجيل طريقة الصرف." };
}

export async function deletePayrollEntryAction(
  _prevState: SerializedActionResult,
  formData: FormData,
): Promise<SerializedActionResult> {
  const { supabase, permissions } = await requireProfile();
  if (!hasPermission(permissions, "payroll.manage")) return denied("payroll.manage");

  const id = text(formData.get("id"));
  if (!UUID_RE.test(id)) return { ok: false, error: "راتب غير صالح." };

  const { data, error } = await supabase
    .from("payroll_entries")
    .delete()
    .eq("id", id)
    .neq("status", "paid")
    .select("id");

  if (error) return { ok: false, error: arabicError(error) };
  if (!data || data.length === 0)
    return { ok: false, error: "لا يمكن حذف راتب مسلَّم، أو أن السجل غير موجود." };

  refreshApp();
  return { ok: true, message: "تم حذف سجل الراتب." };
}
