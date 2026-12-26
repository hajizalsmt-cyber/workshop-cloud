export function ProgressBar({
  value,
  className = "",
  tone = "cream",
}: {
  value: number;
  className?: string;
  tone?: "cream" | "success" | "danger";
}) {
  const safe = Math.max(0, Math.min(100, Math.round(value)));
  const fill =
    tone === "success"
      ? "bg-gradient-to-l from-success-500 to-success-400"
      : tone === "danger"
        ? "bg-gradient-to-l from-danger-500 to-danger-400"
        : "bg-gradient-to-l from-cream-500 to-cream-200";

  return (
    <div
      className={`h-1.5 w-full overflow-hidden rounded-full bg-cream-100/[0.07] ${className}`}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={safe}
    >
      <div
        className={`h-full rounded-full transition-all duration-500 ${fill}`}
        style={{ width: `${safe}%` }}
      />
    </div>
  );
}
