import type { AppSupabaseClient } from "./supabase/server";
import type {
  AuditLog,
  EmployeeBonus,
  Expense,
  Job,
  JobDetailData,
  JobPhoto,
  JobPhotoWithUrl,
  JobStage,
  MaterialUsage,
  Payment,
  PaymentWithReceipt,
  PayrollEntry,
  PermissionDef,
  Profile,
  RolePermissionRow,
  WorkType,
} from "./types";

export async function getWorkTypes(
  supabase: AppSupabaseClient,
  options: { includeInactive?: boolean } = {},
): Promise<WorkType[]> {
  let query = supabase.from("work_types").select("*").order("created_at", { ascending: true });
  if (!options.includeInactive) query = query.eq("is_active", true);
  const { data } = await query;
  return (data ?? []) as WorkType[];
}

export async function getProfiles(supabase: AppSupabaseClient): Promise<Profile[]> {
  const { data } = await supabase.from("profiles").select("*").order("created_at", { ascending: true });
  return (data ?? []) as Profile[];
}

export async function getJobs(supabase: AppSupabaseClient): Promise<Job[]> {
  const { data } = await supabase.from("jobs").select("*").order("created_at", { ascending: false });
  return (data ?? []) as Job[];
}

export async function getStages(supabase: AppSupabaseClient): Promise<JobStage[]> {
  const { data } = await supabase.from("job_stages").select("*").order("updated_at", { ascending: true });
  return (data ?? []) as JobStage[];
}

export async function getMaterials(supabase: AppSupabaseClient): Promise<MaterialUsage[]> {
  const { data } = await supabase.from("materials_usage").select("*").order("created_at", { ascending: false });
  return (data ?? []) as MaterialUsage[];
}

export async function getPhotos(supabase: AppSupabaseClient): Promise<JobPhoto[]> {
  const { data } = await supabase.from("job_photos").select("*").order("created_at", { ascending: false });
  return (data ?? []) as JobPhoto[];
}

/** إضافة روابط موقّعة لإيصالات الدفع (صالحة ساعتين) إلى سجلات الدفعات. */
export async function attachReceiptUrls(
  supabase: AppSupabaseClient,
  payments: Payment[],
): Promise<PaymentWithReceipt[]> {
  if (payments.length === 0) return [];
  const paths = Array.from(
    new Set(
      payments
        .map((p) => p.receipt_path)
        .filter((path): path is string => typeof path === "string" && path.trim().length > 0),
    ),
  );

  const map = new Map<string, string>();
  if (paths.length > 0) {
    const { data } = await supabase.storage
      .from("payment-receipts")
      .createSignedUrls(paths, 60 * 60 * 2);
    ((data ?? []) as Array<{ path?: string | null; signedUrl?: string | null }>).forEach((item) => {
      if (item.path && item.signedUrl) map.set(item.path, item.signedUrl);
    });
  }

  return payments.map((payment) => ({
    ...payment,
    receiptUrl: payment.receipt_path ? map.get(payment.receipt_path) ?? null : null,
  }));
}

export async function getPayments(supabase: AppSupabaseClient): Promise<PaymentWithReceipt[]> {
  const { data } = await supabase.from("payments").select("*").order("created_at", { ascending: false });
  return attachReceiptUrls(supabase, (data ?? []) as Payment[]);
}

export async function getExpenses(supabase: AppSupabaseClient): Promise<Expense[]> {
  const { data } = await supabase
    .from("expenses")
    .select("*")
    .order("expense_date", { ascending: false })
    .order("created_at", { ascending: false });
  return (data ?? []) as Expense[];
}

export async function getBonuses(supabase: AppSupabaseClient): Promise<EmployeeBonus[]> {
  const { data } = await supabase
    .from("employee_bonuses")
    .select("*")
    .order("bonus_date", { ascending: false })
    .order("created_at", { ascending: false });
  return (data ?? []) as EmployeeBonus[];
}

export async function getPayroll(supabase: AppSupabaseClient): Promise<PayrollEntry[]> {
  const { data } = await supabase
    .from("payroll_entries")
    .select("*")
    .order("period", { ascending: false })
    .order("created_at", { ascending: false });
  return (data ?? []) as PayrollEntry[];
}

/** مكافآت موظف محدد (لصفحة «حساباتي»). */
export async function getMyBonuses(
  supabase: AppSupabaseClient,
  employeeId: string,
): Promise<EmployeeBonus[]> {
  const { data } = await supabase
    .from("employee_bonuses")
    .select("*")
    .eq("employee_id", employeeId)
    .order("bonus_date", { ascending: false })
    .order("created_at", { ascending: false });
  return (data ?? []) as EmployeeBonus[];
}

/** رواتب موظف محدد (لصفحة «حساباتي»). */
export async function getMyPayroll(
  supabase: AppSupabaseClient,
  employeeId: string,
): Promise<PayrollEntry[]> {
  const { data } = await supabase
    .from("payroll_entries")
    .select("*")
    .eq("employee_id", employeeId)
    .order("period", { ascending: false })
    .order("created_at", { ascending: false });
  return (data ?? []) as PayrollEntry[];
}

export async function getPermissionsCatalog(supabase: AppSupabaseClient): Promise<PermissionDef[]> {
  const { data } = await supabase.from("permissions").select("*").order("sort_order", { ascending: true });
  return (data ?? []) as PermissionDef[];
}

export async function getRolePermissions(supabase: AppSupabaseClient): Promise<RolePermissionRow[]> {
  const { data } = await supabase.from("role_permissions").select("*");
  return (data ?? []) as RolePermissionRow[];
}

export async function getJobDetail(
  supabase: AppSupabaseClient,
  jobId: string,
): Promise<JobDetailData | null> {
  // التحقق من صيغة UUID قبل الاستعلام
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(jobId)) {
    return null;
  }

  const { data: jobRow } = await supabase.from("jobs").select("*").eq("id", jobId).maybeSingle();
  if (!jobRow) return null;
  const job = jobRow as Job;

  const [workTypeRes, creatorRes, techRes, stagesRes, materialsRes, photosRes, paymentsRes, auditRes] =
    await Promise.all([
      supabase.from("work_types").select("*").eq("id", job.work_type_id).maybeSingle(),
      supabase.from("profiles").select("*").eq("id", job.created_by).maybeSingle(),
      job.assigned_technician_id
        ? supabase.from("profiles").select("*").eq("id", job.assigned_technician_id).maybeSingle()
        : Promise.resolve({ data: null }),
      supabase.from("job_stages").select("*").eq("job_id", jobId).order("updated_at", { ascending: true }),
      supabase.from("materials_usage").select("*").eq("job_id", jobId).order("created_at", { ascending: false }),
      supabase.from("job_photos").select("*").eq("job_id", jobId).order("created_at", { ascending: false }),
      supabase.from("payments").select("*").eq("job_id", jobId).order("created_at", { ascending: false }),
      supabase.from("audit_logs").select("*").eq("job_id", jobId).order("created_at", { ascending: false }).limit(200),
    ]);

  const rawPhotos = (photosRes.data ?? []) as JobPhoto[];
  let photos: JobPhotoWithUrl[] = rawPhotos.map((p) => ({ ...p, signedUrl: null }));

  if (rawPhotos.length > 0) {
    const paths = rawPhotos.map((p) => p.storage_path);
    const { data: signed } = await supabase.storage.from("job-photos").createSignedUrls(paths, 60 * 60 * 2);
    const urlByPath = new Map<string, string>();
    ((signed ?? []) as Array<{ path?: string | null; signedUrl?: string | null }>).forEach((item) => {
      if (item.path && item.signedUrl) urlByPath.set(item.path, item.signedUrl);
    });
    photos = rawPhotos.map((p) => ({ ...p, signedUrl: urlByPath.get(p.storage_path) ?? null }));
  }

  const payments = await attachReceiptUrls(supabase, (paymentsRes.data ?? []) as Payment[]);

  return {
    job,
    workType: (workTypeRes.data as WorkType | null) ?? null,
    creator: (creatorRes.data as Profile | null) ?? null,
    technician: (techRes.data as Profile | null) ?? null,
    stages: (stagesRes.data ?? []) as JobStage[],
    materials: (materialsRes.data ?? []) as MaterialUsage[],
    photos,
    payments,
    auditLogs: (auditRes.data ?? []) as AuditLog[],
  };
}

/** إنشاء روابط موقعة لمجموعة صور (تُستخدم في الصفحات التي تعرض عدة طلبات). */
export async function attachSignedUrls(
  supabase: AppSupabaseClient,
  photos: JobPhoto[],
): Promise<JobPhotoWithUrl[]> {
  if (photos.length === 0) return [];
  const uniquePaths = Array.from(new Set(photos.map((p) => p.storage_path)));
  const { data } = await supabase.storage.from("job-photos").createSignedUrls(uniquePaths, 60 * 60 * 2);
  const map = new Map<string, string>();
  ((data ?? []) as Array<{ path?: string | null; signedUrl?: string | null }>).forEach((item) => {
    if (item.path && item.signedUrl) map.set(item.path, item.signedUrl);
  });
  return photos.map((p) => ({ ...p, signedUrl: map.get(p.storage_path) ?? null }));
}
