import type { JobStatus } from "./types";

/** مفاتيح الصلاحيات المدعومة في قاعدة البيانات (تطابق عمود permissions.key). */
export const PERMISSION_KEYS = [
  "jobs.create",
  "jobs.view_own",
  "jobs.view_all",
  "jobs.edit",
  "jobs.price",
  "jobs.reject",
  "jobs.setup",
  "jobs.request_closure",
  "jobs.approve_closure",
  "stages.manage",
  "materials.manage",
  "photos.upload",
  "photos.site",
  "finance.view",
  "finance.record_payment",
  "work_types.manage",
  "settings.manage",
  "users.manage",
  "permissions.manage",
  "reports.view",
  "audit.view",
  "accounts.view",
  "expenses.view",
  "expenses.manage",
  "payroll.view",
  "payroll.manage",
] as const;

export type PermissionKey = (typeof PERMISSION_KEYS)[number];

const PERMISSION_KEY_SET: ReadonlySet<string> = new Set<string>(PERMISSION_KEYS);

export function isPermissionKey(value: unknown): value is PermissionKey {
  return typeof value === "string" && PERMISSION_KEY_SET.has(value);
}

/** تجميع الصلاحيات في مجموعات لعرضها في صفحة إدارة الصلاحيات. */
export const PERMISSION_CATEGORIES: ReadonlyArray<{
  key: string;
  label: string;
  permissions: readonly PermissionKey[];
}> = [
  {
    key: "jobs",
    label: "الطلبات وسير العمل",
    permissions: [
      "jobs.create",
      "jobs.view_own",
      "jobs.view_all",
      "jobs.edit",
      "jobs.price",
      "jobs.reject",
      "jobs.setup",
      "jobs.request_closure",
      "jobs.approve_closure",
    ],
  },
  {
    key: "field",
    label: "التنفيذ الميداني",
    permissions: ["stages.manage", "materials.manage", "photos.upload", "photos.site"],
  },
  {
    key: "finance",
    label: "المالية والدفعات",
    permissions: ["finance.view", "finance.record_payment"],
  },
  {
    key: "accounts",
    label: "المصاريف والحسابات",
    permissions: ["accounts.view", "expenses.view", "expenses.manage"],
  },
  {
    key: "payroll",
    label: "الرواتب والمكافآت",
    permissions: ["payroll.view", "payroll.manage"],
  },
  {
    key: "admin",
    label: "الإدارة والإعدادات",
    permissions: [
      "work_types.manage",
      "settings.manage",
      "users.manage",
      "permissions.manage",
      "reports.view",
      "audit.view",
    ],
  },
];

/** هل يملك المستخدم الصلاحية المطلوبة؟ */
export function hasPermission(
  permissions: readonly string[] | null | undefined,
  key: PermissionKey,
): boolean {
  return Boolean(permissions && permissions.includes(key));
}

/** هل يملك المستخدم واحدةً على الأقل من الصلاحيات المطلوبة؟ */
export function hasAnyPermission(
  permissions: readonly string[] | null | undefined,
  keys: readonly PermissionKey[],
): boolean {
  return keys.some((key) => hasPermission(permissions, key));
}

/** هل يملك المستخدم جميع الصلاحيات المطلوبة؟ */
export function hasAllPermissions(
  permissions: readonly string[] | null | undefined,
  keys: readonly PermissionKey[],
): boolean {
  return keys.every((key) => hasPermission(permissions, key));
}

/**
 * هل يستطيع المستخدم تنفيذ إجراء ميداني (مراحل/خامات/صور قبل وبعد) على الطلب؟
 * يطابق دالة قاعدة البيانات can_edit_fieldwork.
 */
export function canEditFieldwork(
  permissions: readonly string[] | null | undefined,
  key: PermissionKey,
  context: {
    status: JobStatus;
    assignedTechnicianId: string | null;
    userId: string;
  },
): boolean {
  if (!hasPermission(permissions, key)) return false;
  if (context.status !== "in_workshop" && context.status !== "ready_install") return false;
  return (
    context.assignedTechnicianId === context.userId ||
    hasPermission(permissions, "jobs.view_all")
  );
}

/** رسالة الرفض الموحّدة عند غياب الصلاحية (تُستخدم في Server Actions). */
export const PERMISSION_DENIED_MESSAGES: Record<PermissionKey, string> = {
  "jobs.create": "ليس لديك صلاحية لإنشاء طلب جديد.",
  "jobs.view_own": "ليس لديك صلاحية لعرض الطلبات الخاصة.",
  "jobs.view_all": "ليس لديك صلاحية لعرض جميع الطلبات.",
  "jobs.edit": "ليس لديك صلاحية تعديل بيانات الطلب.",
  "jobs.price": "ليس لديك صلاحية تسعير الطلبات واعتماد السعر.",
  "jobs.reject": "ليس لديك صلاحية رفض عروض الأسعار.",
  "jobs.setup": "ليس لديك صلاحية اعتماد المقاسات وإسناد الفني.",
  "jobs.request_closure": "ليس لديك صلاحية طلب إغلاق الطلب.",
  "jobs.approve_closure": "ليس لديك صلاحية اعتماد إغلاق الطلب.",
  "stages.manage": "ليس لديك صلاحية إدارة مراحل التنفيذ.",
  "materials.manage": "ليس لديك صلاحية تسجيل صرف الخامات.",
  "photos.upload": "ليس لديك صلاحية رفع صور قبل وبعد التنفيذ.",
  "photos.site": "ليس لديك صلاحية رفع صور الموقع.",
  "finance.view": "ليس لديك صلاحية عرض المالية والدفعات.",
  "finance.record_payment": "ليس لديك صلاحية تسجيل الدفعات.",
  "work_types.manage": "ليس لديك صلاحية إدارة أنواع الأعمال.",
  "settings.manage": "ليس لديك صلاحية إدارة إعدادات المؤسسة.",
  "users.manage": "ليس لديك صلاحية إدارة المستخدمين والأدوار.",
  "permissions.manage": "ليس لديك صلاحية إدارة الصلاحيات.",
  "reports.view": "ليس لديك صلاحية عرض التقارير والهدر.",
  "audit.view": "ليس لديك صلاحية عرض سجل التدقيق.",
  "accounts.view": "ليس لديك صلاحية عرض الحسابات والأرباح.",
  "expenses.view": "ليس لديك صلاحية عرض قائمة المصاريف.",
  "expenses.manage": "ليس لديك صلاحية إدارة المصاريف.",
  "payroll.view": "ليس لديك صلاحية عرض الرواتب والمكافآت.",
  "payroll.manage": "ليس لديك صلاحية إدارة الرواتب والمكافآت.",
};
