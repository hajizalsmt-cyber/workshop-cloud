"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, BadgeCheck, Layers, UserRound, Wallet } from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/format";
import { hasPermission, type PermissionKey } from "@/lib/permissions";
import type { JobStatus } from "@/lib/types";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Modal } from "@/components/ui/Modal";
import { EmptyState } from "@/components/ui/EmptyState";
import { PricingPanel } from "@/components/jobs/PricingPanel";

export type PricingQueueRow = {
  id: string;
  jobCode: string;
  customerName: string;
  workTypeName: string;
  creatorName: string;
  budget: number | null;
  status: JobStatus;
  createdAt: string;
};

export function PricingQueue({
  rows,
  permissions,
}: {
  rows: PricingQueueRow[];
  permissions: PermissionKey[];
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = rows.find((row) => row.id === selectedId) ?? null;
  const canPrice = hasPermission(permissions, "jobs.price");
  const canReject = hasPermission(permissions, "jobs.reject");
  const actionText = canPrice ? "تسعير الطلب" : "مراجعة الطلب";

  if (rows.length === 0) {
    return (
      <EmptyState
        icon={BadgeCheck}
        title="لا توجد طلبات بانتظار التسعير"
        description="كل الطلبات الجديدة تم اعتماد عروض أسعارها. ستظهر هنا أي طلبات جديدة يرسلها المندوبون."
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
              <th>المندوب</th>
              <th>الميزانية التقديرية</th>
              <th>الحالة</th>
              <th>تاريخ الإنشاء</th>
              <th className="text-left">إجراء</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td>
                  <span dir="ltr" className="block text-[10px] font-semibold tracking-wider text-cream-300/60">
                    {row.jobCode}
                  </span>
                  <span className="mt-0.5 block max-w-[200px] truncate text-sm font-semibold text-cream-50">
                    {row.customerName}
                  </span>
                </td>
                <td>
                  <span className="block max-w-[160px] truncate text-xs text-cream-200/70">
                    {row.workTypeName}
                  </span>
                </td>
                <td>
                  <span className="flex items-center gap-1.5 text-xs text-cream-100">
                    <UserRound className="h-3.5 w-3.5 text-cream-300/60" />
                    {row.creatorName}
                  </span>
                </td>
                <td>
                  {row.budget !== null ? (
                    <span className="whitespace-nowrap text-xs font-medium text-cream-100">
                      {formatCurrency(row.budget)}
                    </span>
                  ) : (
                    <span className="text-[11px] text-cream-200/30">غير محددة</span>
                  )}
                </td>
                <td>
                  <StatusBadge status={row.status} />
                </td>
                <td>
                  <span className="whitespace-nowrap text-xs text-cream-200/60">
                    {formatDate(row.createdAt)}
                  </span>
                </td>
                <td className="text-left">
                  <button
                    type="button"
                    onClick={() => setSelectedId(row.id)}
                    className="btn btn-primary btn-sm"
                  >
                    <Wallet className="h-3.5 w-3.5" />
                    {actionText}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* بطاقات الجوال */}
      <div className="grid gap-3 md:hidden">
        {rows.map((row) => (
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

            <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-cream-200/[0.06] bg-cream-100/[0.025] px-3 py-2 text-[11px]">
              <span className="text-cream-200/40">الميزانية التقديرية</span>
              <span className="font-semibold text-cream-100">
                {row.budget !== null ? formatCurrency(row.budget) : "غير محددة"}
              </span>
            </div>

            <div className="mt-3 flex items-center justify-between gap-3">
              <span className="text-[11px] text-cream-200/40">
                {row.creatorName} · {formatDate(row.createdAt)}
              </span>
              <button
                type="button"
                onClick={() => setSelectedId(row.id)}
                className="btn btn-primary btn-sm"
              >
                <Wallet className="h-3.5 w-3.5" />
                {actionText}
              </button>
            </div>
          </article>
        ))}
      </div>

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelectedId(null)}
        title={selected ? `${actionText} ${selected.jobCode}` : actionText}
        description={
          selected ? `${selected.customerName} · ${selected.workTypeName}` : undefined
        }
        size="md"
      >
        {selected && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cream-200/[0.07] bg-ink-950/40 px-3.5 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={selected.status} />
                <span className="text-[11px] text-cream-200/45">
                  المندوب: {selected.creatorName}
                </span>
              </div>
              <Link href={`/jobs/${selected.id}`} className="btn btn-secondary btn-sm">
                فتح بطاقة الطلب
                <ArrowLeft className="h-3.5 w-3.5" />
              </Link>
            </div>
            <PricingPanel
              key={selected.id}
              jobId={selected.id}
              status={selected.status}
              agreedPrice={null}
              budget={selected.budget}
              canPrice={canPrice}
              canReject={canReject}
            />
          </div>
        )}
      </Modal>
    </>
  );
}
