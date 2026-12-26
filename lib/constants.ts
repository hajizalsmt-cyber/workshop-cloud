import type {
  ExpenseCategory,
  FinanceMethod,
  JobStatus,
  PaymentMethod,
  PaymentType,
  PayrollStatus,
  PhotoType,
  Role,
  StageStatus,
} from "./types";

/** العملة الافتراضية للعرض فقط — يمكن تغييرها من هنا عند الحاجة. */
export const CURRENCY_LABEL = "ر.س";

export const ROLE_LABELS: Record<Role, string> = {
  sales: "مندوب",
  technician: "فني",
  supervisor: "مشرف",
  admin: "إدارة",
};

export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  sales: "إنشاء الطلبات ومتابعة طلباته فقط",
  technician: "تنفيذ المهام المسندة ورفع الصور والخامات",
  supervisor: "مراجعة الطلبات والإسناد واعتماد الإغلاق",
  admin: "صلاحية كاملة على النظام والإعدادات والمالية",
};

export const STATUS_LABELS: Record<JobStatus, string> = {
  new: "جديد",
  pricing: "قيد التسعير",
  approved: "معتمد",
  in_workshop: "قيد التنفيذ",
  ready_install: "جاهز للإغلاق",
  completed: "مكتمل",
  rejected: "مرفوض",
};

export const STATUS_HINTS: Record<JobStatus, string> = {
  new: "طلب وارد بانتظار التسعير",
  pricing: "بانتظار اعتماد عرض السعر",
  approved: "تم اعتماد السعر وبانتظار المقاسات والإسناد",
  in_workshop: "جارٍ تنفيذه في الورشة",
  ready_install: "طلب الفني الإغلاق وبانتظار قرار المشرف",
  completed: "تم الاعتماد والإغلاق",
  rejected: "تم رفض العرض",
};

/** ترتيب مراحل سير العمل (ليس قائمة أنواع أعمال) */
export const JOB_STATUS_ORDER: JobStatus[] = [
  "new",
  "pricing",
  "approved",
  "in_workshop",
  "ready_install",
  "completed",
  "rejected",
];

export const STAGE_STATUS_LABELS: Record<StageStatus, string> = {
  pending: "بالانتظار",
  in_progress: "قيد التنفيذ",
  done: "مكتملة",
};

export const PHOTO_TYPE_LABELS: Record<PhotoType, string> = {
  site: "صورة الموقع",
  before: "قبل التنفيذ",
  after: "بعد التنفيذ",
};

export const PAYMENT_TYPE_LABELS: Record<PaymentType, string> = {
  deposit: "دفعة مقدمة",
  partial: "دفعة جزئية",
  final: "دفعة نهائية",
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: "كاش (نقداً)",
  card: "بطاقة / شبكة",
  transfer: "تحويل بنكي",
};

export const PAYMENT_METHODS: PaymentMethod[] = ["cash", "card", "transfer"];

/** طرق الصرف والاستلام الداخلية (المصاريف، الرواتب، المكافآت): كاش أو حساب بنكي. */
export const FINANCE_METHOD_LABELS: Record<FinanceMethod, string> = {
  cash: "كاش (نقداً)",
  bank: "تحويل بنكي",
};

export const FINANCE_METHODS: FinanceMethod[] = ["cash", "bank"];

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  electricity: "كهرباء",
  water: "ماء",
  internet: "إنترنت",
  rent: "إيجار",
  maintenance: "صيانة",
  supplies: "مستلزمات",
  transport: "نقل ومواصلات",
  other: "أخرى",
};

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  "electricity",
  "water",
  "internet",
  "rent",
  "maintenance",
  "supplies",
  "transport",
  "other",
];

export const PAYROLL_STATUS_LABELS: Record<PayrollStatus, string> = {
  pending: "بانتظار التسليم",
  paid: "تم التسليم",
};

export const PAYROLL_STATUSES: PayrollStatus[] = ["pending", "paid"];

export const AUDIT_ACTION_LABELS: Record<string, string> = {
  job_created: "إنشاء الطلب",
  job_updated: "تحديث بيانات الطلب",
  job_deleted: "حذف الطلب",
  stage_added: "إضافة مرحلة تنفيذ",
  stage_updated: "تحديث مرحلة تنفيذ",
  stage_deleted: "حذف مرحلة تنفيذ",
  material_recorded: "تسجيل صرف خامة",
  material_updated: "تحديث صرف خامة",
  material_deleted: "حذف صرف خامة",
  photo_uploaded: "رفع صورة",
  photo_updated: "تحديث صورة",
  photo_deleted: "حذف صورة",
  payment_recorded: "تسجيل دفعة",
  payment_updated: "تحديث دفعة",
  payment_deleted: "حذف دفعة",
  org_settings_updated: "تحديث إعدادات المؤسسة",
  work_type_added: "إضافة نوع عمل",
  work_type_updated: "تعديل نوع عمل",
  work_type_deleted: "حذف نوع عمل",
  user_role_updated: "تعديل دور مستخدم",
  user_created: "إنشاء مستخدم",
  role_permissions_updated: "تحديث صلاحيات الأدوار",
  closure_rejected: "رفض طلب الإغلاق",
  pricing_rejected: "رفض عرض السعر",
  expense_added: "إضافة مصروف",
  expense_updated: "تعديل مصروف",
  expense_deleted: "حذف مصروف",
  bonus_added: "منح مكافأة",
  bonus_updated: "تعديل مكافأة",
  bonus_deleted: "حذف مكافأة",
  payroll_added: "إضافة راتب",
  payroll_updated: "تحديث راتب",
  payroll_deleted: "حذف راتب",
};

export const DEFAULT_PAGE_SIZE = 50;
