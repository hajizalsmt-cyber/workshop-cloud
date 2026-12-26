import { CURRENCY_LABEL } from "./constants";
import type { Job, JobStage } from "./types";

const numberFormatter = new Intl.NumberFormat("ar-SA-u-nu-latn", {
  maximumFractionDigits: 2,
});

const dateFormatter = new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", {
  year: "numeric",
  month: "short",
  day: "numeric",
});

const dateTimeFormatter = new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", {
  year: "numeric",
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export function formatNumber(value: number | string | null | undefined): string {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n)) return "0";
  return numberFormatter.format(n);
}

export function formatCurrency(value: number | string | null | undefined): string {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n)) return `0 ${CURRENCY_LABEL}`;
  return `${numberFormatter.format(n)} ${CURRENCY_LABEL}`;
}

export function toDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const d = value.length === 10 ? new Date(`${value}T12:00:00`) : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function formatDate(value: string | null | undefined): string {
  const d = toDate(value);
  return d ? dateFormatter.format(d) : "—";
}

export function formatDateTime(value: string | null | undefined): string {
  const d = toDate(value);
  return d ? dateTimeFormatter.format(d) : "—";
}

/** إزاحة توقيت الرياض الثابتة (UTC+3 بدون توقيت صيفي). */
const RIYADH_OFFSET_MS = 3 * 60 * 60 * 1000;

const ARABIC_MONTHS = [
  "يناير",
  "فبراير",
  "مارس",
  "أبريل",
  "مايو",
  "يونيو",
  "يوليو",
  "أغسطس",
  "سبتمبر",
  "أكتوبر",
  "نوفمبر",
  "ديسمبر",
];

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

/** مكوّنات التاريخ والوقت بتوقيت الرياض (يعتمد على UTC بعد إزاحة ثابتة). */
function riyadhParts(date: Date): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
} {
  const shifted = new Date(date.getTime() + RIYADH_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
  };
}

// منسّق ثابت بتوقيت UTC بعد إزاحة الرياض لتفادي اختلاف التوقيت بين الخادم والمتصفح
const riyadhDateTimeFormatter = new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", {
  timeZone: "UTC",
  year: "numeric",
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/** تنسيق تاريخ ووقت بتوقيت الرياض (لحقول timestamptz الحساسة مثل موعد الاكتمال). */
export function formatDateTimeRiyadh(value: string | null | undefined): string {
  const d = toDate(value);
  if (!d) return "—";
  return riyadhDateTimeFormatter.format(new Date(d.getTime() + RIYADH_OFFSET_MS));
}

/** تحويل قيمة timestamptz إلى قيمة حقل datetime-local بتوقيت الرياض (YYYY-MM-DDTHH:mm). */
export function riyadhDateTimeInputValue(value: string | null | undefined): string {
  const d = toDate(value);
  if (!d) return "";
  const p = riyadhParts(d);
  return `${p.year}-${pad2(p.month)}-${pad2(p.day)}T${pad2(p.hour)}:${pad2(p.minute)}`;
}

/** تفسير قيمة datetime-local (بتوقيت الرياض) وإرجاعها ISO UTC صالحاً، أو null عند الخطأ. */
export function parseRiyadhDateTimeInput(value: string | null | undefined): string | null {
  const raw = String(value ?? "").trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(raw);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59) return null;

  const utcMs = Date.UTC(year, month - 1, day, hour, minute) - RIYADH_OFFSET_MS;
  const date = new Date(utcMs);
  if (Number.isNaN(date.getTime())) return null;
  const check = riyadhParts(date);
  if (
    check.year !== year ||
    check.month !== month ||
    check.day !== day ||
    check.hour !== hour ||
    check.minute !== minute
  ) {
    return null;
  }
  return date.toISOString();
}

/**
 * القيمة الافتراضية لحقل موعد الاكتمال المتوقع (بتوقيت الرياض):
 * تاريخ التسليم إن وُجد الساعة 17:00، وإلا الغد الساعة 17:00.
 */
export function defaultExpectedCompletionInput(
  dueDate: string | null | undefined,
  now: Date = new Date(),
): string {
  if (dueDate && /^\d{4}-\d{2}-\d{2}$/.test(dueDate)) return `${dueDate}T17:00`;
  const p = riyadhParts(now);
  const tomorrow = new Date(Date.UTC(p.year, p.month - 1, p.day + 1));
  return `${tomorrow.getUTCFullYear()}-${pad2(tomorrow.getUTCMonth() + 1)}-${pad2(tomorrow.getUTCDate())}T17:00`;
}

/** الشهر الحالي بصيغة YYYY-MM بتوقيت الرياض. */
export function currentRiyadhMonth(now: Date = new Date()): string {
  const p = riyadhParts(now);
  return `${p.year}-${pad2(p.month)}`;
}

/** تسمية عربية لشهر بصيغة YYYY-MM (مثال: ديسمبر 2026). */
export function formatMonthLabel(period: string | null | undefined): string {
  const match = /^(\d{4})-(\d{2})$/.exec(String(period ?? "").trim());
  if (!match) return String(period ?? "—");
  const monthIndex = Number(match[2]) - 1;
  return `${ARABIC_MONTHS[monthIndex] ?? match[2]} ${match[1]}`;
}

export function todayISO(): string {
  const p = riyadhParts(new Date());
  return `${p.year}-${pad2(p.month)}-${pad2(p.day)}`;
}

export function isJobOverdue(job: Pick<Job, "due_date" | "status">): boolean {
  if (!job.due_date) return false;
  if (job.status === "completed" || job.status === "rejected") return false;
  return job.due_date < todayISO();
}

export function daysUntilDue(dueDate: string | null): number | null {
  if (!dueDate) return null;
  const due = new Date(`${dueDate}T12:00:00`).getTime();
  const today = new Date(`${todayISO()}T12:00:00`).getTime();
  return Math.round((due - today) / 86_400_000);
}

/** نسبة الإنجاز المحسوبة من مراحل التنفيذ وحالة الطلب. */
export function jobProgress(job: Pick<Job, "status">, stages: Pick<JobStage, "status">[]): number {
  if (job.status === "completed") return 100;
  if (job.status === "rejected") return 0;
  if (stages.length === 0) return job.status === "ready_install" ? 85 : 0;

  const done = stages.filter((s) => s.status === "done").length;
  const inProgress = stages.filter((s) => s.status === "in_progress").length;
  let pct = Math.round(((done + inProgress * 0.5) / stages.length) * 100);
  pct = Math.min(pct, 95);
  if (job.status === "ready_install") pct = Math.max(pct, 85);
  return pct;
}

export function sumNumbers(values: Array<number | string | null | undefined>): number {
  return values.reduce<number>((acc, v) => acc + (Number(v) || 0), 0);
}

export function jobContractedValue(job: Pick<Job, "agreed_price">): number {
  return Number(job.agreed_price ?? 0) || 0;
}

export function jobPaidAmount(payments: Array<{ job_id: string; amount: number }>, jobId: string): number {
  return sumNumbers(payments.filter((p) => p.job_id === jobId).map((p) => p.amount));
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "؟";
  if (parts.length === 1) return parts[0].slice(0, 2);
  return `${parts[0][0]}${parts[1][0]}`;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} بايت`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} ك.ب`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} م.ب`;
}

export function numeric(value: FormDataEntryValue | null | undefined, fallback = 0): number {
  if (value === null || value === undefined) return fallback;
  const n = Number(String(value).replace(/,/g, "").trim());
  return Number.isFinite(n) ? n : fallback;
}

export function optionalNumeric(value: FormDataEntryValue | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  const raw = String(value).replace(/,/g, "").trim();
  if (raw === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

export function text(value: FormDataEntryValue | null | undefined): string {
  return String(value ?? "").trim();
}

export function optionalText(value: FormDataEntryValue | null | undefined): string | null {
  const v = text(value);
  return v === "" ? null : v;
}
