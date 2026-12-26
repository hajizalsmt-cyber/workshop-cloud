"use client";

import { useActionState, useState } from "react";
import { Pencil, Save, X } from "lucide-react";
import { updateJobDetailsAction } from "@/lib/actions/jobs";
import type { Job, SerializedActionResult, WorkType } from "@/lib/types";
import { Feedback } from "@/components/ui/Feedback";
import { SubmitButton } from "@/components/ui/SubmitButton";

const INITIAL: SerializedActionResult = { ok: false };

export function EditJobPanel({ job, workTypes }: { job: Job; workTypes: WorkType[] }) {
  const [open, setOpen] = useState(false);
  const [state, formAction] = useActionState(updateJobDetailsAction, INITIAL);

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="btn btn-secondary btn-sm"
      >
        {open ? <X className="h-3.5 w-3.5" /> : <Pencil className="h-3.5 w-3.5" />}
        {open ? "إلغاء" : "تعديل البيانات"}
      </button>

      {open && (
        <form
          key={`${job.id}:${job.updated_at}`}
          action={formAction}
          className="mt-4 space-y-4 rounded-2xl border border-cream-200/[0.08] bg-ink-950/35 p-4"
          noValidate
        >
          <input type="hidden" name="job_id" value={job.id} />

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="edit_customer_name" className="label">
                اسم العميل <span className="text-cream-300">*</span>
              </label>
              <input
                id="edit_customer_name"
                name="customer_name"
                required
                defaultValue={job.customer_name}
                className="input"
                autoComplete="off"
              />
            </div>
            <div>
              <label htmlFor="edit_customer_phone" className="label">
                رقم الجوال <span className="text-cream-300">*</span>
              </label>
              <input
                id="edit_customer_phone"
                name="customer_phone"
                type="tel"
                inputMode="tel"
                dir="ltr"
                required
                defaultValue={job.customer_phone}
                className="input text-right"
                autoComplete="off"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="edit_work_type_id" className="label">
                نوع العمل <span className="text-cream-300">*</span>
              </label>
              <select
                id="edit_work_type_id"
                name="work_type_id"
                required
                defaultValue={job.work_type_id}
                className="input"
              >
                {workTypes.map((type) => {
                  const isCurrent = type.id === job.work_type_id;
                  const disabled = !type.is_active && !isCurrent;
                  return (
                    <option key={type.id} value={type.id} disabled={disabled}>
                      {type.name}
                      {!type.is_active ? " (معطّل)" : ""}
                    </option>
                  );
                })}
              </select>
            </div>
            <div>
              <label htmlFor="edit_due_date" className="label">
                تاريخ التسليم
              </label>
              <input
                id="edit_due_date"
                name="due_date"
                type="date"
                defaultValue={job.due_date ?? ""}
                className="input"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="edit_initial_dimensions" className="label">
                المقاسات الأولية <span className="text-cream-300">*</span>
              </label>
              <input
                id="edit_initial_dimensions"
                name="initial_dimensions"
                required
                defaultValue={job.initial_dimensions ?? ""}
                className="input"
              />
            </div>
            <div>
              <label htmlFor="edit_budget" className="label">
                الميزانية التقديرية
              </label>
              <input
                id="edit_budget"
                name="budget"
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                defaultValue={job.budget !== null ? String(job.budget) : ""}
                className="input"
                placeholder="اختياري"
              />
            </div>
          </div>

          <div>
            <label htmlFor="edit_notes" className="label">
              ملاحظات
            </label>
            <textarea
              id="edit_notes"
              name="notes"
              rows={3}
              defaultValue={job.notes ?? ""}
              className="input"
              placeholder="تفاصيل إضافية عن الموقع أو متطلبات العميل..."
            />
          </div>

          <p className="field-hint">
            لا يمكن تعديل السعر المعتمد أو المقاسات النهائية أو الفني المسند من هنا؛ لكل منها
            إجراء وصلاحية مستقلة.
          </p>

          <Feedback state={state} />

          <SubmitButton className="btn btn-primary" pendingText="جارٍ حفظ التعديلات...">
            <Save className="h-4 w-4" />
            حفظ التعديلات
          </SubmitButton>
        </form>
      )}
    </div>
  );
}
