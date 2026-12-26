"use client";

import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";

export function SubmitButton({
  children,
  pendingText,
  className = "btn btn-primary",
  title,
  disabled,
  onClick,
}: {
  children: React.ReactNode;
  pendingText?: string;
  className?: string;
  title?: string;
  disabled?: boolean;
  onClick?: React.MouseEventHandler<HTMLButtonElement>;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      className={className}
      disabled={pending || disabled}
      title={title}
      onClick={onClick}
    >
      {pending && <Loader2 className="h-4 w-4 animate-spin" />}
      {pending ? (pendingText ?? "جارٍ الحفظ...") : children}
    </button>
  );
}
