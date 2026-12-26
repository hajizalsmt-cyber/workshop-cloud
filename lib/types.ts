export type Role = "sales" | "technician" | "supervisor" | "admin";

export type JobStatus =
  | "new"
  | "pricing"
  | "approved"
  | "in_workshop"
  | "ready_install"
  | "completed"
  | "rejected";

export type PhotoType = "site" | "before" | "after";
export type PaymentType = "deposit" | "partial" | "final";
export type PaymentMethod = "cash" | "card" | "transfer";
export type StageStatus = "pending" | "in_progress" | "done";
export type FinanceMethod = "cash" | "bank";
export type ExpenseCategory =
  | "electricity"
  | "water"
  | "internet"
  | "rent"
  | "maintenance"
  | "supplies"
  | "transport"
  | "other";
export type PayrollStatus = "pending" | "paid";

export type OrgSettings = {
  id: number;
  org_name: string | null;
  logo_url: string | null;
  phone: string | null;
  address: string | null;
  tax_number: string | null;
  updated_at: string;
};

export type WorkType = {
  id: string;
  name: string;
  is_active: boolean;
  created_at: string;
};

export type Profile = {
  id: string;
  full_name: string;
  phone: string | null;
  role: Role;
  created_at: string;
};

export type Job = {
  id: string;
  job_code: string;
  customer_name: string;
  customer_phone: string;
  work_type_id: string;
  initial_dimensions: string | null;
  final_dimensions: string | null;
  budget: number | null;
  agreed_price: number | null;
  status: JobStatus;
  assigned_technician_id: string | null;
  created_by: string;
  notes: string | null;
  due_date: string | null;
  expected_completion_at: string | null;
  created_at: string;
  updated_at: string;
};

export type JobStage = {
  id: string;
  job_id: string;
  stage_name: string;
  status: StageStatus;
  updated_by: string | null;
  notes: string | null;
  updated_at: string;
};

export type MaterialUsage = {
  id: string;
  job_id: string;
  item_name: string;
  estimated_qty: number;
  actual_qty: number;
  unit: string;
  cost: number;
  recorded_by: string | null;
  created_at: string;
};

export type JobPhoto = {
  id: string;
  job_id: string;
  photo_type: PhotoType;
  storage_path: string;
  uploaded_by: string | null;
  created_at: string;
};

export type Payment = {
  id: string;
  job_id: string;
  amount: number;
  payment_type: PaymentType;
  method: PaymentMethod;
  receipt_path: string | null;
  recorded_by: string | null;
  created_at: string;
};

export type PaymentWithReceipt = Payment & {
  receiptUrl: string | null;
};

export type Expense = {
  id: string;
  title: string;
  category: ExpenseCategory;
  amount: number;
  expense_date: string;
  method: FinanceMethod;
  notes: string | null;
  created_by: string | null;
  created_at: string;
};

export type EmployeeBonus = {
  id: string;
  employee_id: string;
  amount: number;
  reason: string | null;
  method: FinanceMethod;
  bonus_date: string;
  created_by: string | null;
  created_at: string;
};

export type PayrollEntry = {
  id: string;
  employee_id: string;
  period: string;
  base_salary: number;
  deduction: number;
  deduction_note: string | null;
  net_salary: number;
  method: FinanceMethod;
  status: PayrollStatus;
  paid_at: string | null;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type PermissionDef = {
  key: string;
  label: string;
  description: string | null;
  category: string;
  sort_order: number;
  created_at: string;
};

export type RolePermissionRow = {
  role: Role;
  permission_key: string;
  allowed: boolean;
  updated_at: string;
};

export type AuditLog = {
  id: number;
  job_id: string | null;
  actor_id: string | null;
  action: string;
  details: Record<string, unknown>;
  created_at: string;
};

export type JobPhotoWithUrl = JobPhoto & {
  signedUrl: string | null;
};

export type JobDetailData = {
  job: Job;
  workType: WorkType | null;
  creator: Profile | null;
  technician: Profile | null;
  stages: JobStage[];
  materials: MaterialUsage[];
  photos: JobPhotoWithUrl[];
  payments: PaymentWithReceipt[];
  auditLogs: AuditLog[];
};

export type SerializedActionResult = {
  ok: boolean;
  message?: string;
  error?: string;
};
