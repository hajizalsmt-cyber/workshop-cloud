"use client";

import { useActionState, useEffect, useRef } from "react";
import { Plus, Power, Save, Tags, Trash2 } from "lucide-react";
import {
  addWorkTypeAction,
  deleteWorkTypeAction,
  toggleWorkTypeAction,
  updateWorkTypeAction,
} from "@/lib/actions/admin";
import { formatDate } from "@/lib/format";
import type { SerializedActionResult, WorkType } from "@/lib/types";
import { EmptyState } from "@/components/ui/EmptyState";
import { Feedback } from "@/components/ui/Feedback";
import { SubmitButton } from "@/components/ui/SubmitButton";

const INITIAL: SerializedActionResult = { ok: false };
const EMPTY_USAGE: Record<string, number> = {};

function WorkTypeRow({
  type,
  usageCount,
}: {
  type: WorkType;
  usageCount: number;
}) {
  const [updateState, updateAction] = useActionState(updateWorkTypeAction, INITIAL);
  const [toggleState, toggleAction] = useActionState(toggleWorkTypeAction, INITIAL);
  const [deleteState, deleteAction] = useActionState(deleteWorkTypeAction, INITIAL);
  const feedback =
    [deleteState, toggleState, updateState].find((state) => state.error || state.message) ?? null;

  return (
    <li className="rounded-2xl border border-cream-200/[0.07] bg-ink-950/35 p-3.5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <form action={updateAction} className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center">
          <input type="hidden" name="id" value={type.id} />
          <label htmlFor={`work_type_name_${type.id}`} className="sr-only">
            اسم نوع العمل
          </label>
          <input
            id={`work_type_name_${type.id}`}
            name="name"
            required
            minLength={2}
            maxLength={120}
            defaultValue={type.name}
            className="input min-w-0 flex-1 py-2 text-xs sm:text-sm"
          />
          <SubmitButton
            className="btn btn-secondary btn-sm shrink-0"
            pendingText="جارٍ الحفظ..."
            title="حفظ الاسم الجديد"
          >
            <Save className="h-3.5 w-3.5" />
            حفظ الاسم
          </SubmitButton>
        </form>

        <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium leading-5 ${
              type.is_active
                ? "border-success-400/25 bg-success-500/[0.08] text-success-400"
                : "border-cream-200/[0.1] bg-cream-100/[0.03] text-cream-200/45"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                type.is_active ? "bg-success-400" : "bg-cream-200/35"
              }`}
            />
            {type.is_active ? "مفعّل" : "معطّل"}
          </span>

          <span className="chip" title="عدد الطلبات المرتبطة بهذا النوع">
            <Tags className="h-3 w-3 text-cream-300/70" />
            {usageCount > 0 ? `${usageCount} طلب` : "غير مستخدم"}
          </span>

          <form action={toggleAction}>
            <input type="hidden" name="id" value={type.id} />
            <input type="hidden" name="next_active" value={type.is_active ? "false" : "true"} />
            <SubmitButton
              className="btn btn-secondary btn-sm"
              pendingText="جارٍ التحديث..."
              title={type.is_active ? "تعطيل نوع العمل" : "تفعيل نوع العمل"}
            >
              <Power className="h-3.5 w-3.5" />
              {type.is_active ? "تعطيل" : "تفعيل"}
            </SubmitButton>
          </form>

          <form action={deleteAction}>
            <input type="hidden" name="id" value={type.id} />
            <SubmitButton
              className="btn btn-danger btn-sm"
              pendingText="جارٍ الحذف..."
              disabled={usageCount > 0}
              title={
                usageCount > 0
                  ? "لا يمكن حذف نوع عمل مرتبط بطلبات — يمكنك تعطيله بدلاً من ذلك"
                  : "حذف نوع العمل نهائياً"
              }
              onClick={(event) => {
                if (usageCount > 0) {
                  event.preventDefault();
                  return;
                }
                if (!window.confirm(`حذف نوع العمل «${type.name}» نهائياً؟ لا يمكن التراجع عن هذا الإجراء.`)) {
                  event.preventDefault();
                }
              }}
            >
              <Trash2 className="h-3.5 w-3.5" />
              حذف
            </SubmitButton>
          </form>
        </div>
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10px] text-cream-200/30">
        <span>أُضيف في {formatDate(type.created_at)}</span>
        {usageCount > 0 && (
          <span>مرتبط بطلبات سابقة؛ يمكن تعطيله لإخفائه من نموذج الطلب الجديد.</span>
        )}
      </div>

      {feedback && <Feedback state={feedback} className="mt-3" />}
    </li>
  );
}

export function WorkTypesManager({
  workTypes,
  usageByType = EMPTY_USAGE,
}: {
  workTypes: WorkType[];
  usageByType?: Record<string, number>;
}) {
  const [addState, addAction] = useActionState(addWorkTypeAction, INITIAL);
  const addFormRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (addState.ok) addFormRef.current?.reset();
  }, [addState]);

  return (
    <div className="space-y-5">
      <section className="surface glass-glow p-5">
        <h2 className="mb-1.5 flex items-center gap-2 text-sm font-semibold text-cream-50">
          <Plus className="h-4 w-4 text-cream-300" />
          إضافة نوع عمل جديد
        </h2>
        <p className="mb-4 text-[11px] leading-6 text-cream-200/45">
          أنواع الأعمال ديناميكية بالكامل وتظهر للمندوبين في نموذج إنشاء الطلب. أضف الأنواع التي
          تعمل بها مؤسستك ثم فعّلها أو عطّلها متى شئت.
        </p>
        <form ref={addFormRef} action={addAction} className="space-y-3">
          <div>
            <label htmlFor="new_work_type_name" className="label">
              اسم نوع العمل <span className="text-cream-300">*</span>
            </label>
            <input
              id="new_work_type_name"
              name="name"
              required
              minLength={2}
              maxLength={120}
              className="input"
              placeholder="أدخل اسم نوع العمل"
              autoComplete="off"
            />
            <p className="field-hint">يجب أن يكون الاسم فريداً (حرفان إلى 120 حرفاً).</p>
          </div>
          <Feedback state={addState} />
          <SubmitButton className="btn btn-primary" pendingText="جارٍ إضافة نوع العمل...">
            <Plus className="h-4 w-4" />
            إضافة نوع العمل
          </SubmitButton>
        </form>
      </section>

      <section className="surface p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="section-title">
            <Tags className="h-[18px] w-[18px] text-cream-300" />
            أنواع الأعمال الحالية
          </h2>
          <span className="chip">{workTypes.length} نوع</span>
        </div>

        {workTypes.length === 0 ? (
          <EmptyState
            icon={Tags}
            title="لم تُضف أنواع أعمال بعد"
            description="أضف أول نوع عمل من النموذج أعلاه. لن يتمكن المندوب من إنشاء طلبات جديدة قبل وجود نوع عمل مفعّل واحد على الأقل."
          />
        ) : (
          <ul className="space-y-2.5">
            {workTypes.map((type) => (
              <WorkTypeRow
                key={type.id}
                type={type}
                usageCount={usageByType[type.id] ?? 0}
              />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
