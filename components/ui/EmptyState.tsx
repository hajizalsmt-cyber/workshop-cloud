import type { LucideIcon } from "lucide-react";

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  compact = false,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: React.ReactNode;
  compact?: boolean;
}) {
  return (
    <div
      className={`flex flex-col items-center justify-center rounded-2xl border border-dashed border-cream-200/[0.12] bg-cream-100/[0.02] px-5 text-center ${
        compact ? "py-7" : "py-12"
      }`}
    >
      <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-cream-200/10 bg-cream-100/[0.04] text-cream-300/70">
        <Icon className="h-5 w-5" strokeWidth={1.7} />
      </span>
      <h3 className="text-sm font-semibold text-cream-100">{title}</h3>
      {description && (
        <p className="mt-1.5 max-w-sm text-xs leading-6 text-cream-200/45">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
