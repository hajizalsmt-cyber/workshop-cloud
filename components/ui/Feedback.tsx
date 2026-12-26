import { AlertCircle, CheckCircle2, Info } from "lucide-react";
import type { SerializedActionResult } from "@/lib/types";

export function Feedback({
  state,
  className = "",
}: {
  state: SerializedActionResult;
  className?: string;
}) {
  if (!state.error && !state.message) return null;

  if (state.error) {
    return (
      <div
        role="alert"
        className={`flex items-start gap-2.5 rounded-xl border border-danger-400/25 bg-danger-500/10 px-3.5 py-3 text-xs leading-6 text-danger-400 ${className}`}
      >
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
        <span>{state.error}</span>
      </div>
    );
  }

  return (
    <div
      role="status"
      className={`flex items-start gap-2.5 rounded-xl border border-success-400/25 bg-success-500/10 px-3.5 py-3 text-xs leading-6 text-success-400 ${className}`}
    >
      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{state.message}</span>
    </div>
  );
}

export function InfoNote({
  children,
  tone = "info",
  className = "",
}: {
  children: React.ReactNode;
  tone?: "info" | "warning" | "neutral";
  className?: string;
}) {
  const styles =
    tone === "warning"
      ? "border-amber-300/20 bg-amber-400/[0.07] text-amber-100/85"
      : tone === "neutral"
        ? "border-cream-200/10 bg-cream-100/[0.035] text-cream-200/65"
        : "border-sky-300/15 bg-sky-400/[0.06] text-sky-100/80";
  const Icon = tone === "info" ? Info : AlertCircle;
  return (
    <div
      className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-xs leading-6 ${styles} ${className}`}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
