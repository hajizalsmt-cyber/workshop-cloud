/** تحويل أخطاء Supabase/PostgreSQL إلى رسائل عربية مفهومة. */
export function arabicError(error: unknown): string {
  let message = "حدث خطأ غير متوقع، حاول مرة أخرى.";
  if (typeof error === "string") {
    message = error;
  } else if (error && typeof error === "object" && "message" in error) {
    const raw = (error as { message?: unknown }).message;
    if (typeof raw === "string" && raw.trim()) message = raw;
  }

  const lower = message.toLowerCase();

  if (lower.includes("invalid login credentials")) return "البريد الإلكتروني أو كلمة المرور غير صحيحة.";
  if (lower.includes("email not confirmed")) return "البريد الإلكتروني غير مؤكد. راجع مدير النظام.";
  if (lower.includes("user already registered") || lower.includes("already been registered"))
    return "يوجد مستخدم مسجل بهذا البريد الإلكتروني.";
  if (lower.includes("password should be at least") || lower.includes("password is too short"))
    return "كلمة المرور قصيرة جداً (8 أحرف على الأقل).";
  if (lower.includes("row-level security") || lower.includes("permission denied") || lower.includes("42501"))
    return "ليس لديك صلاحية لتنفيذ هذا الإجراء.";
  if (lower.includes("duplicate key") && lower.includes("work_types"))
    return "يوجد نوع عمل بنفس الاسم مسبقاً.";
  if (lower.includes("duplicate key") && lower.includes("job_code"))
    return "تعذر توليد رقم الطلب، حاول مرة أخرى.";
  if (lower.includes("duplicate key") && lower.includes("payroll_entries"))
    return "يوجد راتب مسجل لهذا الموظف عن الشهر المحدد مسبقاً.";
  if (lower.includes("payroll_entries_deduction_within_salary") || lower.includes("deduction"))
    return "قيمة الخصم لا يمكن أن تتجاوز الراتب الأساسي.";
  if (lower.includes("violates foreign key") && lower.includes("work_type"))
    return "لا يمكن حذف نوع العمل لارتباطه بطلبات موجودة. يمكنك تعطيله بدلاً من ذلك.";
  if (lower.includes("violates foreign key"))
    return "لا يمكن تنفيذ العملية لوجود بيانات مرتبطة.";
  if (lower.includes("payload too large") || lower.includes("body exceeded") || lower.includes("too large"))
    return "حجم الملفات أكبر من الحد المسموح. قلّل عدد الصور أو حجمها.";
  if (lower.includes("mime type") || lower.includes("invalid mime"))
    return "نوع الملف غير مدعوم. المسموح: JPG أو PNG أو WEBP.";
  if (lower.includes("failed to fetch") || lower.includes("networkerror"))
    return "تعذر الاتصال بالخدمة. تحقق من الاتصال بالإنترنت.";
  if (lower.includes("violates check constraint") && lower.includes("jobs_status_check"))
    return "حالة الطلب غير صالحة.";
  if (lower.includes("violates check constraint")) return "بعض القيم المدخلة غير صالحة.";

  // الرسائل العربية الصادرة من دوال قاعدة البيانات تُعرض كما هي
  return message;
}
