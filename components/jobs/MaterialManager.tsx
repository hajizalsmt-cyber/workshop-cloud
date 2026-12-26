"use client";

import { useActionState, useEffect, useRef } from "react";
import { Boxes, PackagePlus, Plus, Trash2, TriangleAlert } from "lucide-react";
import { addMaterialAction, deleteMaterialAction } from "@/lib/actions/jobs";
import { formatCurrency, formatNumber } from "@/lib/format";
import type { MaterialUsage, SerializedActionResult } from "@/lib/types";
import { Feedback } from "@/components/ui/Feedback";
import { SubmitButton } from "@/components/ui/SubmitButton";

const INITIAL: SerializedActionResult = { ok: false };

function MaterialRow({
  material,
  jobId,
  canDelete,
}: {
  material: MaterialUsage;
  jobId: string;
  canDelete: boolean;
}) {
  const [state, deleteAction] = useActionState(deleteMaterialAction, INITIAL);
  const variance = Number(material.actual_qty) - Number(material.estimated_qty);
  const estimatedCost = Number(material.estimated_qty) * Number(material.cost);
  const actualCost = Number(material.actual_qty) * Number(material.cost);

  return (
    <div className="rounded-2xl border border-cream-200/[0.07] bg-ink-950/35 p-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-cream-50">{material.item_name}</p>
          <p className="mt-1 text-[11px] text-cream-200/40">
            المقدر: {formatNumber(material.estimated_qty)} {material.unit} · الفعلي:{" "}
            {formatNumber(material.actual_qty)} {material.unit} · تكلفة الوحدة:{" "}
            {formatCurrency(material.cost)}
          </p>
        </div>
        {canDelete && (
          <form action={deleteAction} className="shrink-0">
            <input type="hidden" name="material_id" value={material.id} />
            <input type="hidden" name="job_id" value={jobId} />
            <SubmitButton
              className="btn btn-ghost h-8 w-8 rounded-lg p-0 text-cream-200/35 hover:bg-danger-500/10 hover:text-danger-400"
              pendingText=""
              title="حذف السجل"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </SubmitButton>
          </form>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px]">
        {variance > 0.0001 ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-danger-400/25 bg-danger-500/10 px-2.5 py-1 font-medium text-danger-400">
            <TriangleAlert className="h-3 w-3" />
            احتياج إضافي +{formatNumber(variance)} {material.unit}
          </span>
        ) : variance < -0.0001 ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-success-400/25 bg-success-500/10 px-2.5 py-1 font-medium text-success-400">
            توفير {formatNumber(Math.abs(variance))} {material.unit}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full border border-cream-200/15 bg-cream-100/[0.04] px-2.5 py-1 font-medium text-cream-200/60">
            مطابق للتقدير
          </span>
        )}
        <span className="text-cream-200/40">
          التكلفة المقدرة {formatCurrency(estimatedCost)} · الفعلية {formatCurrency(actualCost)}
        </span>
      </div>

      <Feedback state={state} className="mt-2.5" />
    </div>
  );
}

export function MaterialManager({
  jobId,
  materials,
  canEdit,
  canDelete,
}: {
  jobId: string;
  materials: MaterialUsage[];
  canEdit: boolean;
  canDelete: boolean;
}) {
  const [state, formAction] = useActionState(addMaterialAction, INITIAL);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok && formRef.current) formRef.current.reset();
  }, [state]);

  const totalEstimated = materials.reduce(
    (sum, m) => sum + Number(m.estimated_qty) * Number(m.cost),
    0,
  );
  const totalActual = materials.reduce((sum, m) => sum + Number(m.actual_qty) * Number(m.cost), 0);

  return (
    <div className="space-y-4">
      {materials.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-cream-200/[0.12] bg-cream-100/[0.02] px-4 py-6 text-center text-xs text-cream-200/40">
          لم تُسجَّل خامات مصروفة لهذا الطلب بعد.
        </p>
      ) : (
        <div className="space-y-2.5">
          {materials.map((material) => (
            <MaterialRow
              key={material.id}
              material={material}
              jobId={jobId}
              canDelete={canDelete}
            />
          ))}
        </div>
      )}

      {canEdit && (
        <form
          ref={formRef}
          action={formAction}
          className="rounded-2xl border border-dashed border-cream-200/15 bg-cream-100/[0.02] p-3.5"
        >
          <input type="hidden" name="job_id" value={jobId} />
          <p className="mb-3 flex items-center gap-2 text-xs font-semibold text-cream-100">
            <PackagePlus className="h-3.5 w-3.5 text-cream-300" />
            تسجيل صرف خامة / نقص
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="mat_item_name" className="label">
                اسم الخامة
              </label>
              <input
                id="mat_item_name"
                name="item_name"
                required
                className="input py-2 text-xs"
                placeholder="اسم الخامة أو القطعة"
              />
            </div>
            <div>
              <label htmlFor="mat_estimated_qty" className="label">
                الكمية المقدرة
              </label>
              <input
                id="mat_estimated_qty"
                name="estimated_qty"
                type="number"
                min="0"
                step="0.01"
                required
                defaultValue="0"
                className="input py-2 text-xs"
              />
            </div>
            <div>
              <label htmlFor="mat_actual_qty" className="label">
                الكمية الفعلية المصروفة
              </label>
              <input
                id="mat_actual_qty"
                name="actual_qty"
                type="number"
                min="0"
                step="0.01"
                required
                defaultValue="0"
                className="input py-2 text-xs"
              />
            </div>
            <div>
              <label htmlFor="mat_unit" className="label">
                الوحدة
              </label>
              <input
                id="mat_unit"
                name="unit"
                required
                defaultValue="وحدة"
                className="input py-2 text-xs"
                placeholder="وحدة"
              />
            </div>
            <div>
              <label htmlFor="mat_cost" className="label">
                تكلفة الوحدة
              </label>
              <input
                id="mat_cost"
                name="cost"
                type="number"
                min="0"
                step="0.01"
                required
                defaultValue="0"
                className="input py-2 text-xs"
              />
            </div>
          </div>
          <p className="mt-2 text-[10px] leading-5 text-cream-200/35">
            إذا تجاوزت الكمية الفعلية المقدرة يُحتسب الفارق تلقائياً كاحتياج إضافي/هدر في تقارير الإدارة.
          </p>
          <Feedback state={state} className="mt-3" />
          <SubmitButton className="btn btn-secondary btn-sm mt-3" pendingText="جارٍ التسجيل...">
            <Plus className="h-3.5 w-3.5" />
            تسجيل الصرف
          </SubmitButton>
        </form>
      )}

      {materials.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cream-200/[0.07] bg-cream-100/[0.025] px-4 py-3 text-[11px]">
          <span className="flex items-center gap-2 text-cream-200/50">
            <Boxes className="h-3.5 w-3.5 text-cream-300" />
            إجمالي تكلفة الخامات: المقدرة {formatCurrency(totalEstimated)} · الفعلية{" "}
            {formatCurrency(totalActual)}
          </span>
          <span
            className={`font-semibold ${
              totalActual - totalEstimated > 0.001
                ? "text-danger-400"
                : totalActual - totalEstimated < -0.001
                  ? "text-success-400"
                  : "text-cream-200/60"
            }`}
          >
            الفارق: {formatCurrency(totalActual - totalEstimated)}
          </span>
        </div>
      )}
    </div>
  );
}
