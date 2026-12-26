import { STATUS_LABELS } from "@/lib/constants";
import type { JobStatus } from "@/lib/types";

const STATUS_STYLES: Record<JobStatus, string> = {
  new: "border-cream-200/20 bg-cream-100/[0.07] text-cream-100",
  pricing: "border-amber-300/25 bg-amber-400/10 text-amber-200",
  approved: "border-sky-300/25 bg-sky-400/10 text-sky-200",
  in_workshop: "border-cream-300/30 bg-cream-300/10 text-cream-200",
  ready_install: "border-violet-300/25 bg-violet-400/10 text-violet-200",
  completed: "border-success-400/30 bg-success-500/10 text-success-400",
  rejected: "border-danger-400/30 bg-danger-500/10 text-danger-400",
};

const DOT_STYLES: Record<JobStatus, string> = {
  new: "bg-cream-200",
  pricing: "bg-amber-300",
  approved: "bg-sky-300",
  in_workshop: "bg-cream-300",
  ready_install: "bg-violet-300",
  completed: "bg-success-400",
  rejected: "bg-danger-400",
};

export function StatusBadge({ status, className = "" }: { status: JobStatus; className?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-4 ${STATUS_STYLES[status]} ${className}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${DOT_STYLES[status]}`} />
      {STATUS_LABELS[status]}
    </span>
  );
}
