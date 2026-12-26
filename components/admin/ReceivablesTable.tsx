"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, BadgeCheck, Coins, Layers } from "lucide-react";
import { formatCurrency } from "@/lib/format";
import { percentOf } from "@/lib/finance";
import { hasPermission, type PermissionKey } from "@/lib/permissions";
import type { JobStatus } from "@/lib/types";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { Modal } from "@/components/ui/Modal";
import { EmptyState } from "@/components/ui/EmptyState";
import { RecordPaymentPanel } from "@/components/jobs/RecordPaymentPanel";

export type ReceivableRow = {
  id: string;
  jobCode: string;
  customerName: string;
  workTypeName: string;
  status: JobStatus;
  agreedPrice: number;
  paid: number;
  remaining: number;
};

export function ReceivablesTable({
  rows,
  permissions,
}: {
  rows: ReceivableRow[];
  permissions: PermissionKey[];
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = rows.find((row) => row.id === selectedId) ?? null;
  const canRecordPayment = hasPermission(permissions, "finance.record_payment");

  if (rows.length === 0) {
    return (
      <EmptyState
        icon={BadgeCheck}
        title="لا توجد مستحقات مفتوحة"
        description="جميع الطلبات المسعّرة محصّلة بالكامل، أو لم يُعتمد أي سعر بعد."
        compact
      />
    );
  }

  return (
    <>
      {/* جدول سطح المكتب */}
      <div className="hidden overflow-x-auto md:block">
        <table className="table-shell">
          <thead>
            <tr>
              <th>الطلب</th>
              <th>نوع العمل</th>
              <th>الحالة</th>
              <th>المعتمد</th>
              <th className="min-w-[170px]">المدفوع</th>
              <th>المتبقي</th>
              <th className="text-left">إجراء</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const pct = percentOf(row.paid, row.agreedPrice);
              return (
                <tr key={row.id}>
                  <td>
                    <Link
                      href={`/jobs/${row.id}`}
                      dir="ltr"
                      className="block text-[10px] font-semibold tracking-wider text-cream-300/70 transition hover:text-cream-100"
                    >
                      {row.jobCode}
                    </Link>
                    <span className="mt-0.5 block max-w-[190px] truncate text-sm font-semibold text-cream-50">
                      {row.customerName}
                    </span>
                  </td>
                  <td>
                    <span className="block max-w-[150px] truncate text-xs text-cream-200/70">
                      {row.workTypeName}
                    </span>
                  </td>
                  <td>
                    <StatusBadge status={row.status} />
                  </td>
                  <td>
                    <span className="whitespace-nowrap text-xs font-semibold text-cream-100">
                      {formatCurrency(row.agreedPrice)}
                    </span>
                  </td>
                  <td>
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-semibold text-success-400">{formatCurrency(row.paid)}</span>
                      <span className="text-cream-200/35">{pct}%</span>
                    </div>
                    <ProgressBar value={pct} tone="success" className="mt-1.5" />
                  </td>
                  <td>
                    <span className="whitespace-nowrap text-xs font-semibold text-cream-200">
                      {formatCurrency(row.remaining)}
                    </span>
                  </td>
                  <td className="text-left">
                    {canRecordPayment ? (
                      <button
                        type="button"
                        onClick={() => setSelectedId(row.id)}
                        className="btn btn-primary btn-sm"
                      >
                        <Coins className="h-3.5 w-3.5" />
                        تسجيل دفعة
                      </button>
                    ) : (
                      <Link href={`/jobs/${row.id}`} className="btn btn-secondary btn-sm">
                        عرض الطلب
                        <ArrowLeft className="h-3.5 w-3.5" />
                      </Link>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* بطاقات الجوال */}
      <div className="grid gap-3 md:hidden">
        {rows.map((row) => {
          const pct = percentOf(row.paid, row.agreedPrice);
          return (
            <article
              key={row.id}
              className="rounded-2xl border border-cream-200/[0.07] bg-ink-950/35 p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <span dir="ltr" className="block text-[10px] font-semibold tracking-wider text-cream-300/60">
                    {row.jobCode}
                  </span>
                  <h3 className="mt-0.5 truncate text-sm font-semibold text-cream-50">
                    {row.customerName}
                  </h3>
                  <p className="mt-1 flex items-center gap-1.5 truncate text-[11px] text-cream-200/45">
                    <Layers className="h-3 w-3 shrink-0" />
                    {row.workTypeName}
                  </p>
                </div>
                <StatusBadge status={row.status} />
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl border border-cream-200/[0.06] bg-cream-100/[0.025] p-3 text-center text-[11px]">
                <div>
                  <p className="text-cream-200/40">المعتمد</p>
                  <p className="mt-1 truncate font-semibold text-cream-100">
                    {formatCurrency(row.agreedPrice)}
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
                    {formatCurrency(row.remaining)}
                  </p>
                </div>
              </div>

              <div className="mt-3">
                <ProgressBar value={pct} tone="success" />
              </div>

              <div className="mt-3 flex justify-end">
                {canRecordPayment ? (
                  <button
                    type="button"
                    onClick={() => setSelectedId(row.id)}
                    className="btn btn-primary btn-sm"
                  >
                    <Coins className="h-3.5 w-3.5" />
                    تسجيل دفعة
                  </button>
                ) : (
                  <Link href={`/jobs/${row.id}`} className="btn btn-secondary btn-sm">
                    عرض الطلب
                    <ArrowLeft className="h-3.5 w-3.5" />
                  </Link>
                )}
              </div>
            </article>
          );
        })}
      </div>

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelectedId(null)}
        title={selected ? `تسجيل دفعة · ${selected.jobCode}` : "تسجيل دفعة"}
        description={selected ? `${selected.customerName} · ${selected.workTypeName}` : undefined}
        size="md"
      >
        {selected && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cream-200/[0.07] bg-ink-950/40 px-3.5 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={selected.status} />
                <span className="text-[11px] text-cream-200/45">{selected.workTypeName}</span>
              </div>
              <Link href={`/jobs/${selected.id}`} className="btn btn-secondary btn-sm">
                فتح بطاقة الطلب
                <ArrowLeft className="h-3.5 w-3.5" />
              </Link>
            </div>
            <RecordPaymentPanel
              key={selected.id}
              jobId={selected.id}
              status={selected.status}
              agreedPrice={selected.agreedPrice}
              paid={selected.paid}
            />
          </div>
        )}
      </Modal>
    </>
  );
}
