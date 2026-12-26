"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarClock,
  CalendarDays,
  ClipboardList,
  Coins,
  Layers,
  UserRound,
  Wallet,
} from "lucide-react";
import { formatCurrency, formatDate, formatDateTimeRiyadh } from "@/lib/format";
import { hasPermission, type PermissionKey } from "@/lib/permissions";
import type { Job, JobStatus } from "@/lib/types";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Modal } from "@/components/ui/Modal";
import { EmptyState } from "@/components/ui/EmptyState";
import { InfoNote } from "@/components/ui/Feedback";
import { PricingPanel } from "@/components/jobs/PricingPanel";
import {
  SupervisorActionPanel,
  type TechnicianOption,
} from "@/components/jobs/SupervisorActionPanel";
import { RecordPaymentPanel } from "@/components/jobs/RecordPaymentPanel";

export type AdminJobRow = {
  job: Job;
  workTypeName: string;
  creatorName: string;
  technicianName: string | null;
  paid: number;
  remaining: number | null;
  /** صافي ربح الطلب = السعر المعتمد − تكلفة الخامات (null لغير المسعّر/المرفوض). */
  profit: number | null;
  materialsCost: number;
  progress: number;
  overdue: boolean;
};

function actionLabel(status: JobStatus): string {
  if (status === "new" || status === "pricing") return "تسعير";
  if (status === "approved") return "إسناد";
  if (status === "ready_install") return "قرار الإغلاق";
  return "إدارة";
}

export function AdminJobsTable({
  rows,
  technicians,
  permissions,
  showFinance,
}: {
  rows: AdminJobRow[];
  technicians: TechnicianOption[];
  permissions: PermissionKey[];
  showFinance: boolean;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = rows.find((row) => row.job.id === selectedId) ?? null;

  const canPrice = hasPermission(permissions, "jobs.price");
  const canReject = hasPermission(permissions, "jobs.reject");
  const canSetup = hasPermission(permissions, "jobs.setup");
  const canDecideClosure = hasPermission(permissions, "jobs.approve_closure");
  const canRecordPayment = hasPermission(permissions, "finance.record_payment");
  const showPricingSection = canPrice || canReject;
  const showSupervisorSection = canSetup || canDecideClosure;
  const showPaymentsSection = canRecordPayment;
  const showAnyAction = showPricingSection || showSupervisorSection || showPaymentsSection;

  if (rows.length === 0) {
    return (
      <EmptyState
        icon={ClipboardList}
        title="لا توجد طلبات مطابقة"
        description="جرّب تعديل الفلاتر أو إعادة تعيينها لعرض جميع الطلبات."
      />
    );
  }

  return (
    <>
      {/* جدول سطح المكتب */}
      <div className="surface hidden overflow-hidden xl:block">
        <div className="overflow-x-auto">
          <table className="table-shell">
            <thead>
              <tr>
                <th>الطلب</th>
                <th>نوع العمل</th>
                <th>الحالة</th>
                <th>المندوب</th>
                <th>الفني</th>
                {showFinance && <th>المالية</th>}
                <th>التسليم</th>
                <th className="text-left">إجراء</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const agreed = row.job.agreed_price !== null ? Number(row.job.agreed_price) : null;
                return (
                  <tr key={row.job.id}>
                    <td>
                      <Link
                        href={`/jobs/${row.job.id}`}
                        dir="ltr"
                        className="block text-[10px] font-semibold tracking-wider text-cream-300/70 transition hover:text-cream-100"
                      >
                        {row.job.job_code}
                      </Link>
                      <span className="mt-0.5 block max-w-[190px] truncate text-sm font-semibold text-cream-50">
                        {row.job.customer_name}
                      </span>
                    </td>
                    <td>
                      <span className="block max-w-[150px] truncate text-xs text-cream-200/70">
                        {row.workTypeName}
                      </span>
                    </td>
                    <td>
                      <StatusBadge status={row.job.status} />
                    </td>
                    <td>
                      <span className="block max-w-[130px] truncate text-xs text-cream-100">
                        {row.creatorName}
                      </span>
                    </td>
                    <td>
                      {row.technicianName ? (
                        <span className="flex items-center gap-1.5 text-xs text-cream-100">
                          <UserRound className="h-3.5 w-3.5 shrink-0 text-cream-300/60" />
                          <span className="max-w-[120px] truncate">{row.technicianName}</span>
                        </span>
                      ) : (
                        <span className="text-[11px] text-cream-200/30">غير مُسند</span>
                      )}
                    </td>
                    {showFinance && (
                      <td>
                        {agreed !== null ? (
                          <div className="space-y-0.5 text-[11px]">
                            <p className="whitespace-nowrap text-cream-100">
                              <span className="text-cream-200/40">المعتمد: </span>
                              <span className="font-semibold">{formatCurrency(agreed)}</span>
                            </p>
                            <p className="whitespace-nowrap text-success-400">
                              <span className="text-cream-200/40">المدفوع: </span>
                              {formatCurrency(row.paid)}
                            </p>
                            <p className="whitespace-nowrap text-cream-200/70">
                              <span className="text-cream-200/40">المتبقي: </span>
                              {formatCurrency(row.remaining ?? 0)}
                            </p>
                            {row.profit !== null && (
                              <p
                                className={`whitespace-nowrap font-semibold ${
                                  row.profit >= 0 ? "text-success-400" : "text-danger-400"
                                }`}
                              >
                                <span className="font-normal text-cream-200/40">صافي الربح: </span>
                                {formatCurrency(row.profit)}
                              </p>
                            )}
                          </div>
                        ) : (
                          <div className="text-[11px]">
                            <span className="text-cream-200/35">غير مسعّر</span>
                            {row.job.budget !== null && (
                              <p className="mt-0.5 whitespace-nowrap text-cream-200/50">
                                الميزانية: {formatCurrency(row.job.budget)}
                              </p>
                            )}
                          </div>
                        )}
                      </td>
                    )}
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
                      {row.overdue && (
                        <span className="mt-0.5 block text-[10px] text-danger-400">متأخر</span>
                      )}
                      {row.job.expected_completion_at && (
                        <span className="mt-0.5 flex items-center gap-1 whitespace-nowrap text-[10px] text-cream-200/40">
                          <CalendarClock className="h-3 w-3 opacity-70" />
                          {formatDateTimeRiyadh(row.job.expected_completion_at)}
                        </span>
                      )}
                    </td>
                    <td className="text-left">
                      <button
                        type="button"
                        onClick={() => setSelectedId(row.job.id)}
                        className={`btn btn-sm ${
                          row.job.status === "new" ||
                          row.job.status === "pricing" ||
                          row.job.status === "approved" ||
                          row.job.status === "ready_install"
                            ? "btn-primary"
                            : "btn-secondary"
                        }`}
                      >
                        {showAnyAction ? actionLabel(row.job.status) : "عرض"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* بطاقات الشاشات المتوسطة والجوال */}
      <div className="grid gap-4 md:grid-cols-2 xl:hidden">
        {rows.map((row) => {
          const agreed = row.job.agreed_price !== null ? Number(row.job.agreed_price) : null;
          return (
            <article key={row.job.id} className="surface flex flex-col p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <Link
                    href={`/jobs/${row.job.id}`}
                    dir="ltr"
                    className="inline-block text-[10px] font-semibold tracking-wider text-cream-300/70 transition hover:text-cream-100"
                  >
                    {row.job.job_code}
                  </Link>
                  <h3 className="mt-0.5 truncate text-sm font-semibold text-cream-50">
                    {row.job.customer_name}
                  </h3>
                  <p className="mt-1 flex items-center gap-1.5 truncate text-[11px] text-cream-200/40">
                    <Layers className="h-3 w-3 shrink-0" />
                    {row.workTypeName}
                  </p>
                </div>
                <StatusBadge status={row.job.status} />
              </div>

              {showFinance && (
                <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-cream-200/[0.06] bg-ink-950/35 p-3 text-center text-[11px]">
                  <div>
                    <p className="text-cream-200/40">المعتمد</p>
                    <p className="mt-1 truncate font-semibold text-cream-100">
                      {agreed !== null ? formatCurrency(agreed) : "غير مسعّر"}
                    </p>
                  </div>
                  <div className="border-x border-cream-200/[0.06]">
                    <p className="text-cream-200/40">المدفوع</p>
                    <p className="mt-1 truncate font-semibold text-success-400">
                      {formatCurrency(row.paid)}
                    </p>
                  </div>
                  <div>
                    <p className="text-cream-200/40">المتبقي</p>
                    <p className="mt-1 truncate font-semibold text-cream-200">
                      {row.remaining !== null ? formatCurrency(row.remaining) : "—"}
                    </p>
                  </div>
                </div>
              )}

              {showFinance && row.profit !== null && (
                <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-cream-200/[0.06] bg-ink-950/35 px-3 py-2 text-[11px]">
                  <span className="text-cream-200/45">صافي ربح الطلب (بعد تكلفة الخامات)</span>
                  <span
                    className={`shrink-0 font-semibold ${
                      row.profit >= 0 ? "text-success-400" : "text-danger-400"
                    }`}
                  >
                    {formatCurrency(row.profit)}
                  </span>
                </div>
              )}

              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-cream-200/45">
                <span className="flex items-center gap-1.5">
                  <UserRound className="h-3 w-3" />
                  {row.technicianName ? `الفني: ${row.technicianName}` : "غير مُسند لفني"}
                </span>
                <span className={row.overdue ? "font-semibold text-danger-400" : undefined}>
                  {row.job.due_date
                    ? `${row.overdue ? "متأخر · " : "التسليم · "}${formatDate(row.job.due_date)}`
                    : "بدون تاريخ تسليم"}
                </span>
                {row.job.expected_completion_at && (
                  <span className="flex items-center gap-1.5">
                    <CalendarClock className="h-3 w-3" />
                    الاكتمال المتوقع: {formatDateTimeRiyadh(row.job.expected_completion_at)}
                  </span>
                )}
              </div>

              <div className="mt-4 flex items-center justify-between gap-3 border-t border-cream-200/[0.06] pt-3.5">
                <span className="truncate text-[11px] text-cream-200/35">
                  المندوب: {row.creatorName}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedId(row.job.id)}
                  className="btn btn-primary btn-sm"
                >
                  {showAnyAction ? actionLabel(row.job.status) : "عرض"}
                </button>
              </div>
            </article>
          );
        })}
      </div>

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelectedId(null)}
        title={selected ? `إدارة الطلب ${selected.job.job_code}` : "إدارة الطلب"}
        description={
          selected ? `${selected.job.customer_name} · ${selected.workTypeName}` : undefined
        }
        size="lg"
      >
        {selected && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cream-200/[0.07] bg-ink-950/40 px-3.5 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={selected.job.status} />
                <span className="text-[11px] text-cream-200/45">
                  المندوب: {selected.creatorName}
                </span>
                {selected.technicianName && (
                  <span className="text-[11px] text-cream-200/45">
                    الفني: {selected.technicianName}
                  </span>
                )}
              </div>
              <Link href={`/jobs/${selected.job.id}`} className="btn btn-secondary btn-sm">
                فتح بطاقة الطلب
                <ArrowLeft className="h-3.5 w-3.5" />
              </Link>
            </div>

            {!showAnyAction && (
              <InfoNote tone="neutral">
                ليس لديك صلاحية لتنفيذ أي إجراء على هذا الطلب. يمكنك فتح بطاقة الطلب للاطلاع على
                تفاصيله.
              </InfoNote>
            )}

            {showPricingSection && (
              <section className="rounded-2xl border border-cream-200/[0.07] bg-cream-100/[0.02] p-4">
                <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-cream-50">
                  <Wallet className="h-4 w-4 text-cream-300" />
                  التسعير والاعتماد
                </h3>
                <PricingPanel
                  key={`pricing-${selected.job.id}`}
                  jobId={selected.job.id}
                  status={selected.job.status}
                  agreedPrice={
                    selected.job.agreed_price !== null ? Number(selected.job.agreed_price) : null
                  }
                  budget={selected.job.budget !== null ? Number(selected.job.budget) : null}
                  canPrice={canPrice}
                  canReject={canReject}
                />
              </section>
            )}

            {showSupervisorSection && (
              <section className="rounded-2xl border border-cream-200/[0.07] bg-cream-100/[0.02] p-4">
                <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-cream-50">
                  <ClipboardList className="h-4 w-4 text-cream-300" />
                  الإجراءات الإشرافية
                </h3>
                <SupervisorActionPanel
                  key={`supervisor-${selected.job.id}`}
                  job={selected.job}
                  technicians={technicians}
                  permissions={permissions}
                />
              </section>
            )}

            {showPaymentsSection && (
              <section className="rounded-2xl border border-cream-200/[0.07] bg-cream-100/[0.02] p-4">
                <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-cream-50">
                  <Coins className="h-4 w-4 text-cream-300" />
                  الدفعات
                </h3>
                {showFinance ? (
                  <RecordPaymentPanel
                    key={`payment-${selected.job.id}`}
                    jobId={selected.job.id}
                    status={selected.job.status}
                    agreedPrice={
                      selected.job.agreed_price !== null ? Number(selected.job.agreed_price) : null
                    }
                    paid={selected.paid}
                  />
                ) : (
                  <InfoNote tone="warning">
                    تسجيل الدفعات يتطلب صلاحية «عرض المالية والدفعات» إضافة إلى صلاحية «تسجيل
                    الدفعات».
                  </InfoNote>
                )}
              </section>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}
