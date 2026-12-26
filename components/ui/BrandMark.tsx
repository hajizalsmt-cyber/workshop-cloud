/* eslint-disable @next/next/no-img-element */
import { Gem } from "lucide-react";
import { orgDisplayName } from "@/lib/org";
import type { OrgSettings } from "@/lib/types";

type BrandMarkProps = {
  org: OrgSettings | null;
  compact?: boolean;
  subtitle?: string;
  size?: "sm" | "md" | "lg";
};

const LOGO_SIZES: Record<"sm" | "md" | "lg", string> = {
  sm: "h-9 w-9 rounded-xl",
  md: "h-11 w-11 rounded-2xl",
  lg: "h-16 w-16 rounded-2xl",
};

export function BrandMark({ org, compact = false, subtitle, size = "md" }: BrandMarkProps) {
  const name = orgDisplayName(org);
  const hasOrgName = Boolean(org?.org_name?.trim());
  const logoUrl = org?.logo_url?.trim();

  return (
    <div className="flex min-w-0 items-center gap-3">
      {logoUrl ? (
        <span
          className={`${LOGO_SIZES[size]} flex shrink-0 items-center justify-center overflow-hidden border border-cream-200/20 bg-cream-50 shadow-glow`}
        >
          <img src={logoUrl} alt={name} className="h-full w-full object-contain p-1" />
        </span>
      ) : (
        <span
          className={`${LOGO_SIZES[size]} relative flex shrink-0 items-center justify-center overflow-hidden border border-cream-100/30 bg-gradient-to-br from-cream-100 via-cream-200 to-cream-400 text-ink-950 shadow-cream`}
        >
          {hasOrgName ? (
            <span className="text-lg font-bold leading-none">{org?.org_name?.trim().charAt(0)}</span>
          ) : (
            <Gem className="h-5 w-5" strokeWidth={1.8} />
          )}
          <span className="pointer-events-none absolute inset-0 bg-gradient-to-tl from-transparent via-white/25 to-transparent" />
        </span>
      )}

      {!compact && (
        <div className="min-w-0">
          <p className="truncate text-[15px] font-semibold leading-6 text-cream-50">{name}</p>
          {subtitle ? (
            <p className="truncate text-[11px] leading-5 text-cream-200/45">{subtitle}</p>
          ) : !hasOrgName ? (
            <p className="truncate text-[11px] leading-5 text-cream-200/40">
              بانتظار استكمال بيانات المؤسسة
            </p>
          ) : (
            <p className="truncate text-[11px] leading-5 text-cream-200/40">إدارة الورش والأعمال</p>
          )}
        </div>
      )}
    </div>
  );
}
