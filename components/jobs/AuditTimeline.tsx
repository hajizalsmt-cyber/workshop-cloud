import { History } from "lucide-react";
import {
  AUDIT_ACTION_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_TYPE_LABELS,
  PHOTO_TYPE_LABELS,
  STAGE_STATUS_LABELS,
  STATUS_LABELS,
} from "@/lib/constants";
import { formatCurrency, formatDateTime } from "@/lib/format";
import type { AuditLog, JobStatus, Profile } from "@/lib/types";
import { EmptyState } from "@/components/ui/EmptyState";

const FIELD_LABELS: Record<string, string> = {
  job_code: "رقم الطلب",
  customer_name: "اسم العميل",
  customer_phone: "رقم الجوال",
  work_type_id: "نوع العمل",
  initial_dimensions: "المقاسات الأولية",
  final_dimensions: "المقاسات النهائية",
  budget: "الميزانية",
  agreed_price: "السعر المعتمد",
  status: "الحالة",
  assigned_technician_id: "الفني المسند",
  notes: "الملاحظات",
  due_date: "تاريخ التسليم",
  created_by: "منشئ الطلب",
};

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function describeLog(
  log: AuditLog,
  actorName: (id: string | null) => string,
): { title: string; lines: string[] } {
  const title = AUDIT_ACTION_LABELS[log.action] ?? log.action;
  const details = asRecord(log.details);
  const lines: string[] = [];

  if (log.action === "job_updated") {
    for (const [key, raw] of Object.entries(details)) {
      const change = asRecord(raw);
      if (!("from" in change) && !("to" in change)) continue;
      const label = FIELD_LABELS[key] ?? key;
      const from = formatFieldValue(key, change.from, actorName);
      const to = formatFieldValue(key, change.to, actorName);
      lines.push(`${label}: ${from} ← ${to}`);
    }
  } else if (log.action === "job_created") {
    if (details.job_code) lines.push(`رقم الطلب: ${String(details.job_code)}`);
    if (details.status) lines.push(`الحالة: ${formatFieldValue("status", details.status, actorName)}`);
  } else if (log.action === "closure_rejected" || log.action === "pricing_rejected") {
    lines.push(`السبب: ${String(details.reason ?? "غير محدد")}`);
  } else if (log.action.startsWith("stage_")) {
    if (details.stage_name) lines.push(`المرحلة: ${String(details.stage_name)}`);
    if (details.status)
      lines.push(
        `الحالة: ${STAGE_STATUS_LABELS[details.status as keyof typeof STAGE_STATUS_LABELS] ?? String(details.status)}`,
      );
    if (details.notes) lines.push(`ملاحظات: ${String(details.notes)}`);
  } else if (log.action.startsWith("material_")) {
    if (details.item_name) lines.push(`الخامة: ${String(details.item_name)}`);
    if (details.actual_qty !== undefined) {
      const unit = details.unit ? ` ${String(details.unit)}` : "";
      lines.push(
        `المقدر: ${String(details.estimated_qty ?? "0")}${unit} · الفعلي: ${String(details.actual_qty)}${unit}`,
      );
    }
    if (details.cost !== undefined)
      lines.push(`تكلفة الوحدة: ${formatCurrency(Number(details.cost))}`);
  } else if (log.action.startsWith("photo_")) {
    const type = details.photo_type as keyof typeof PHOTO_TYPE_LABELS | undefined;
    if (type) lines.push(PHOTO_TYPE_LABELS[type] ?? String(type));
  } else if (log.action.startsWith("payment_")) {
    if (details.amount !== undefined) lines.push(`المبلغ: ${formatCurrency(Number(details.amount))}`);
    const type = details.payment_type as keyof typeof PAYMENT_TYPE_LABELS | undefined;
    if (type) lines.push(`النوع: ${PAYMENT_TYPE_LABELS[type] ?? String(type)}`);
    const method = details.method as keyof typeof PAYMENT_METHOD_LABELS | undefined;
    if (method && PAYMENT_METHOD_LABELS[method]) {
      lines.push(`طريقة الدفع: ${PAYMENT_METHOD_LABELS[method]}`);
    }
    if (typeof details.has_receipt === "boolean") {
      lines.push(`إيصال الدفع: ${details.has_receipt ? "مرفق" : "غير مرفق"}`);
    }
  } else if (log.action === "job_deleted") {
    if (details.job_code) lines.push(`رقم الطلب: ${String(details.job_code)}`);
  }

  return { title, lines };
}

function formatFieldValue(
  key: string,
  value: unknown,
  actorName: (id: string | null) => string,
): string {
  if (value === null || value === undefined || value === "") return "—";
  if (key === "status") return STATUS_LABELS[value as JobStatus] ?? String(value);
  if (key === "assigned_technician_id") return actorName(String(value));
  if (key === "agreed_price" || key === "budget") return formatCurrency(Number(value));
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

export function AuditTimeline({
  logs,
  profiles,
}: {
  logs: AuditLog[];
  profiles: Profile[];
}) {
  if (logs.length === 0) {
    return <EmptyState icon={History} compact title="لا توجد أحداث مسجلة" />;
  }

  const profileById = new Map(profiles.map((p) => [p.id, p]));
  const actorName = (id: string | null) => {
    if (!id) return "النظام";
    return profileById.get(id)?.full_name ?? "مستخدم محذوف";
  };

  return (
    <ol className="relative space-y-4 pr-4">
      <span
        aria-hidden
        className="absolute bottom-2 right-[5px] top-2 w-px bg-gradient-to-b from-cream-300/35 via-cream-200/10 to-transparent"
      />
      {logs.map((log) => {
        const { title, lines } = describeLog(log, actorName);
        return (
          <li key={log.id} className="relative">
            <span
              aria-hidden
              className="absolute -right-4 top-1.5 h-[9px] w-[9px] rounded-full border-2 border-ink-850 bg-cream-300 shadow-[0_0_0_3px_rgba(222,193,147,0.1)]"
            />
            <div className="rounded-xl border border-cream-200/[0.06] bg-ink-950/30 px-3.5 py-3">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <p className="text-xs font-semibold text-cream-100">{title}</p>
                <time className="text-[10px] text-cream-200/35">{formatDateTime(log.created_at)}</time>
              </div>
              {lines.length > 0 && (
                <ul className="mt-1.5 space-y-0.5">
                  {lines.map((line, index) => (
                    <li key={index} className="text-[11px] leading-6 text-cream-200/50">
                      {line}
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-1.5 text-[10px] text-cream-200/30">بواسطة: {actorName(log.actor_id)}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
