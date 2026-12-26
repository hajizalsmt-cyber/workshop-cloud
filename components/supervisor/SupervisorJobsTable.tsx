"use client";

import { useState } from "react";
import { CalendarDays, Camera, ClipboardList, UserRound } from "lucide-react";
import { formatDate } from "@/lib/format";
import type { PermissionKey } from "@/lib/permissions";
import type { Job } from "@/lib/types";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { Modal } from "@/components/ui/Modal";
import { EmptyState } from "@/components/ui/EmptyState";
import { SupervisorActionPanel, type TechnicianOption } from "@/components/jobs/SupervisorActionPanel";

export type SupervisorJobRow = {
  job: Job;
  workTypeName: string;
  technicianName: string | null;
  progress: number;
  doneStages: number;
  totalStages: number;
  beforeCount: number;
  afterCount: number;
  overdue: boolean;
};

function actionLabel(row: SupervisorJobRow): string {
  if (row.job.status === "approved") return "اعتماد وإسناد";
  if (row.job.status === "ready_install") return "قرار الإغلاق";
  if (row.job.status === "in_workshop") return "إدارة المهمة";
  return "عرض الإجراءات";
}

export function SupervisorJobsTable({
  rows,
  technicians,
  permissions,
}: {
  rows: SupervisorJobRow[];
  technicians: TechnicianOption[];
  permissions: PermissionKey[];
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = rows.find((row) => row.job.id === selectedId) ?? null;

  if (rows.length === 0) {
    return (
      <EmptyState
        icon={ClipboardList}
        title="لا توجد طلبات مطابقة"
        description="جرّب تعديل الفلاتر أو إعادة تعيينها لعرض جميع الطلبات المتاحة لك."
      />
    );
  }

  return (
    <>
      {/* جدول سطح المكتب */}
      <div className="surface hidden overflow-hidden lg:block">
        <div className="overflow-x-auto">
          <table className="table-shell">
            <thead>
              <tr>
                <th>الطلب</th>
                <th>نوع العمل</th>
                <th>الحالة</th>
                <th>الفني</th>
                <th className="min-w-[150px]">الإنجاز</th>
                <th>التسليم</th>
                <th>الصور</th>
                <th className="text-left">إجراء</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.job.id}>
                  <td>
                    <span dir="ltr" className="block text-[10px] font-semibold tracking-wider text-cream-300/60">
                      {row.job.job_code}
                    </span>
                    <span className="mt-0.5 block max-w-[190px] truncate text-sm font-semibold text-cream-50">
                      {row.job.customer_name}
                    </span>
                  </td>
                  <td>
                    <span className="block max-w-[160px] truncate text-xs text-cream-200/70">
                      {row.workTypeName}
                    </span>
                  </td>
                  <td>
                    <StatusBadge status={row.job.status} />
                  </td>
                  <td>
                    {row.technicianName ? (
                      <span className="flex items-center gap-1.5 text-xs text-cream-100">
                        <UserRound className="h-3.5 w-3.5 text-cream-300/60" />
                        {row.technicianName}
                      </span>
                    ) : (
                      <span className="text-[11px] text-cream-200/30">غير مُسند</span>
                    )}
                  </td>
                  <td>
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-semibold text-cream-100">{row.progress}%</span>
                      <span className="text-cream-200/35">
                        {row.totalStages > 0 ? `${row.doneStages}/${row.totalStages} مرحلة` : "بدون مراحل"}
                      </span>
                    </div>
                    <ProgressBar
                      value={row.progress}
                      className="mt-2"
                      tone={row.job.status === "completed" ? "success" : row.overdue ? "danger" : "cream"}
                    />
                  </td>
                  <td>
                    {row.job.due_date ? (
                      <span
                        className={`flex items-center gap-1.5 whitespace-nowrap text-xs ${
                          row.overdue ? "font-semibold text-danger-400" : "text-cream-100/80"
                        }`}
                      >
                        <CalendarDays className="h-3.5 w-3.5 opacity-60" />
                        {formatDate(row.job.due_date)}
                      </span>
                    ) : (
                      <span className="text-[11px] text-cream-200/30">غير محدد</span>
                    )}
                    {row.overdue && <span className="mt-0.5 block text-[10px] text-danger-400">متأخر</span>}
                  </td>
                  <td>
                    <span className="flex items-center gap-1.5 whitespace-nowrap text-[11px] text-cream-200/55">
                      <Camera className="h-3.5 w-3.5 text-cream-300/50" />
                      <span className={row.beforeCount > 0 ? "text-cream-100" : "text-danger-400"}>
                        {row.beforeCount}
                      </span>
                      <span className="text-cream-200/25">/</span>
                      <span className={row.afterCount > 0 ? "text-cream-100" : "text-danger-400"}>
                        {row.afterCount}
                      </span>
                    </span>
                    <span className="mt-0.5 block text-[10px] text-cream-200/30">قبل / بعد</span>
                  </td>
                  <td className="text-left">
                    <button
                      type="button"
                      onClick={() => setSelectedId(row.job.id)}
                      className={`btn btn-sm ${
                        row.job.status === "ready_install" || row.job.status === "approved"
                          ? "btn-primary"
                          : "btn-secondary"
                      }`}
                    >
                      {actionLabel(row)}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* بطاقات الجوال */}
      <div className="grid gap-4 md:grid-cols-2 lg:hidden">
        {rows.map((row) => (
          <article key={row.job.id} className="surface flex flex-col p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <span dir="ltr" className="block text-[10px] font-semibold tracking-wider text-cream-300/60">
                  {row.job.job_code}
                </span>
                <h3 className="mt-0.5 truncate text-sm font-semibold text-cream-50">
                  {row.job.customer_name}
                </h3>
                <p className="mt-1 truncate text-[11px] text-cream-200/40">{row.workTypeName}</p>
              </div>
              <StatusBadge status={row.job.status} />
            </div>

            <div className="mt-4">
              <div className="mb-2 flex items-center justify-between text-[11px]">
                <span className="text-cream-200/45">نسبة الإنجاز</span>
                <span className="font-semibold text-cream-100">{row.progress}%</span>
              </div>
              <ProgressBar
                value={row.progress}
                tone={row.job.status === "completed" ? "success" : row.overdue ? "danger" : "cream"}
              />
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2 text-[11px]">
              <div className="rounded-xl border border-cream-200/[0.06] bg-ink-950/30 px-3 py-2">
                <p className="text-cream-200/35">الفني</p>
                <p className="mt-0.5 truncate font-medium text-cream-100">
                  {row.technicianName ?? "غير مُسند"}
                </p>
              </div>
              <div className="rounded-xl border border-cream-200/[0.06] bg-ink-950/30 px-3 py-2">
                <p className="text-cream-200/35">التسليم</p>
                <p className={`mt-0.5 truncate font-medium ${row.overdue ? "text-danger-400" : "text-cream-100"}`}>
                  {row.job.due_date ? formatDate(row.job.due_date) : "غير محدد"}
                  {row.overdue ? " · متأخر" : ""}
                </p>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between gap-3 border-t border-cream-200/[0.06] pt-3.5">
              <span className="flex items-center gap-1.5 text-[11px] text-cream-200/40">
                <Camera className="h-3.5 w-3.5" />
                قبل {row.beforeCount} · بعد {row.afterCount}
              </span>
              <button
                type="button"
                onClick={() => setSelectedId(row.job.id)}
                className={`btn btn-sm ${
                  row.job.status === "ready_install" || row.job.status === "approved"
                    ? "btn-primary"
                    : "btn-secondary"
                }`}
              >
                {actionLabel(row)}
              </button>
            </div>
          </article>
        ))}
      </div>

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelectedId(null)}
        title={selected ? `إجراءات الطلب ${selected.job.job_code}` : "إجراءات الطلب"}
        description={
          selected ? `${selected.job.customer_name} · ${selected.workTypeName}` : undefined
        }
        size="md"
      >
        {selected && (
          <SupervisorActionPanel
            job={selected.job}
            technicians={technicians}
            permissions={permissions}
          />
        )}
      </Modal>
    </>
  );
}
