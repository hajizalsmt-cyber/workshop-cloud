import type { LucideIcon } from "lucide-react";

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "default",
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon: LucideIcon;
  tone?: "default" | "success" | "danger" | "cream";
}) {
  const iconTone =
    tone === "success"
      ? "border-success-400/20 bg-success-500/10 text-success-400"
      : tone === "danger"
        ? "border-danger-400/20 bg-danger-500/10 text-danger-400"
        : tone === "cream"
          ? "border-cream-100/30 bg-gradient-to-br from-cream-100 to-cream-300 text-ink-950"
          : "border-cream-200/10 bg-cream-100/[0.05] text-cream-200";

  return (
    <div className="surface surface-hover p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-cream-200/50">{label}</p>
          <p className="mt-2 truncate text-2xl font-bold tracking-tight text-cream-50">{value}</p>
          {hint && <p className="mt-1.5 text-[11px] leading-5 text-cream-200/40">{hint}</p>}
        </div>
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${iconTone}`}
        >
          <Icon className="h-5 w-5" strokeWidth={1.8} />
        </span>
      </div>
    </div>
  );
}
