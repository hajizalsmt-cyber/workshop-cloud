"use client";

import { Fragment, useActionState, useEffect, useState } from "react";
import { Lock, Save } from "lucide-react";
import { saveRolePermissionsAction } from "@/lib/actions/admin";
import { ROLE_DESCRIPTIONS, ROLE_LABELS } from "@/lib/constants";
import { PERMISSION_CATEGORIES } from "@/lib/permissions";
import type {
  PermissionDef,
  Role,
  RolePermissionRow,
  SerializedActionResult,
} from "@/lib/types";
import { Feedback } from "@/components/ui/Feedback";
import { SubmitButton } from "@/components/ui/SubmitButton";

const INITIAL: SerializedActionResult = { ok: false };
const ROLE_ORDER: Role[] = ["sales", "technician", "supervisor", "admin"];
const LOCKED_ID = "admin|permissions.manage";

type PermissionGroup = {
  key: string;
  label: string;
  items: PermissionDef[];
};

function buildGroups(catalog: PermissionDef[]): PermissionGroup[] {
  const byKey = new Map(catalog.map((item) => [item.key, item]));
  const covered = new Set<string>();
  const groups: PermissionGroup[] = [];

  for (const category of PERMISSION_CATEGORIES) {
    const items: PermissionDef[] = [];
    for (const key of category.permissions) {
      const def = byKey.get(key);
      if (def) {
        items.push(def);
        covered.add(key);
      }
    }
    if (items.length > 0) {
      groups.push({ key: category.key, label: category.label, items });
    }
  }

  const others = catalog.filter((item) => !covered.has(item.key));
  if (others.length > 0) {
    groups.push({ key: "other", label: "صلاحيات أخرى", items: others });
  }

  return groups;
}

export function PermissionsManager({
  catalog,
  rolePermissions,
}: {
  catalog: PermissionDef[];
  rolePermissions: RolePermissionRow[];
}) {
  const [state, formAction] = useActionState(saveRolePermissionsAction, INITIAL);
  // React 19 يُعيد ضبط حقول النموذج بعد اكتمال الإجراء، ما قد يُخرج مربعات الاختيار
  // المحكومة عن حالة الواجهة؛ إعادة تركيب النموذج بعد كل إجراء تُزامنها مع الحالة.
  const [formVersion, setFormVersion] = useState(0);
  useEffect(() => {
    if (state !== INITIAL) setFormVersion((version) => version + 1);
  }, [state]);

  const [values, setValues] = useState<Record<string, boolean>>(() => {
    const existing = new Map<string, boolean>();
    rolePermissions.forEach((row) => existing.set(`${row.role}|${row.permission_key}`, row.allowed));

    const initial: Record<string, boolean> = {};
    for (const role of ROLE_ORDER) {
      for (const permission of catalog) {
        const id = `${role}|${permission.key}`;
        initial[id] = id === LOCKED_ID ? true : existing.get(id) ?? false;
      }
    }
    initial[LOCKED_ID] = true;
    return initial;
  });

  const groups = buildGroups(catalog);

  const toggle = (id: string) => {
    if (id === LOCKED_ID) return;
    setValues((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <form key={formVersion} action={formAction} className="space-y-5">
      <div className="surface overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-right text-xs">
            <thead>
              <tr className="border-b border-cream-200/[0.08] bg-cream-100/[0.03]">
                <th className="w-[46%] px-4 py-3.5 align-bottom text-[11px] font-semibold text-cream-200/55">
                  الصلاحية
                </th>
                {ROLE_ORDER.map((role) => (
                  <th key={role} className="px-3 py-3.5 text-center align-bottom">
                    <span className="block text-sm font-semibold text-cream-50">
                      {ROLE_LABELS[role]}
                    </span>
                    <span className="mt-1 block text-[10px] font-normal leading-5 text-cream-200/40">
                      {ROLE_DESCRIPTIONS[role]}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {groups.map((group) => (
                <Fragment key={group.key}>
                  <tr>
                    <td
                      colSpan={ROLE_ORDER.length + 1}
                      className="border-y border-cream-200/[0.06] bg-cream-100/[0.025] px-4 py-2 text-[11px] font-semibold text-cream-300"
                    >
                      {group.label}
                    </td>
                  </tr>
                  {group.items.map((permission) => (
                    <tr
                      key={permission.key}
                      className="border-b border-cream-200/[0.05] transition last:border-b-0 hover:bg-cream-100/[0.02]"
                    >
                      <td className="px-4 py-3">
                        <p className="text-[13px] font-medium text-cream-100">{permission.label}</p>
                        {permission.description && (
                          <p className="mt-1 max-w-xl text-[11px] leading-5 text-cream-200/45">
                            {permission.description}
                          </p>
                        )}
                        <code
                          dir="ltr"
                          className="mt-1.5 inline-block rounded-md bg-ink-950/50 px-1.5 py-0.5 text-[10px] text-cream-300/50"
                        >
                          {permission.key}
                        </code>
                      </td>
                      {ROLE_ORDER.map((role) => {
                        const id = `${role}|${permission.key}`;
                        const locked = id === LOCKED_ID;
                        const checked = locked ? true : values[id] ?? false;
                        const fieldName = `perm|${role}|${permission.key}`;
                        return (
                          <td key={role} className="px-3 py-3 text-center">
                            {locked ? (
                              <span className="inline-flex flex-col items-center gap-1">
                                <input type="hidden" name={fieldName} value="1" />
                                <input
                                  type="checkbox"
                                  checked
                                  disabled
                                  readOnly
                                  aria-label={`${permission.label} — ${ROLE_LABELS[role]} (مفعّلة دائماً)`}
                                  className="h-4 w-4 accent-cream-300"
                                />
                                <span
                                  className="inline-flex items-center gap-1 text-[10px] text-cream-300/70"
                                  title="لا يمكن تعطيل هذه الصلاحية عن دور الإدارة"
                                >
                                  <Lock className="h-3 w-3" />
                                  مفعّلة دائماً
                                </span>
                              </span>
                            ) : (
                              <input
                                type="checkbox"
                                name={fieldName}
                                value="1"
                                checked={checked}
                                onChange={() => toggle(id)}
                                aria-label={`${permission.label} — ${ROLE_LABELS[role]}`}
                                className="h-4 w-4 cursor-pointer accent-cream-300"
                              />
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="surface glass-glow sticky bottom-4 z-10 flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1 space-y-1.5">
          <Feedback state={state} />
          <p className="text-[11px] leading-6 text-cream-200/40">
            تُطبَّق الصلاحيات فور الحفظ على جميع مستخدمي الدور، وتُسجَّل التغييرات في سجل التدقيق.
            صلاحية «إدارة الصلاحيات» تبقى مفعّلة دائماً لدور الإدارة.
          </p>
        </div>
        <SubmitButton
          className="btn btn-primary shrink-0 px-5"
          pendingText="جارٍ حفظ الصلاحيات..."
        >
          <Save className="h-4 w-4" />
          حفظ الصلاحيات
        </SubmitButton>
      </div>
    </form>
  );
}
