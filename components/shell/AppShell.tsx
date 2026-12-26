"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  CircleDollarSign,
  ClipboardList,
  HandCoins,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  ReceiptText,
  Settings,
  ShieldCheck,
  Tags,
  Users,
  Wallet,
  Wrench,
  X,
  type LucideIcon,
} from "lucide-react";
import type { OrgSettings, Profile } from "@/lib/types";
import { isOrgNameMissing, orgDisplayName } from "@/lib/org";
import { ROLE_LABELS } from "@/lib/constants";
import { initials } from "@/lib/format";
import { roleHome } from "@/lib/roles";
import { hasPermission, type PermissionKey } from "@/lib/permissions";
import { signOutAction } from "@/lib/actions/auth";
import { BrandMark } from "@/components/ui/BrandMark";
import { ThemeToggle } from "@/components/ui/ThemeToggle";

type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  exact?: boolean;
};

const ROLE_SPACE_ITEM: Record<Profile["role"], NavItem> = {
  sales: { href: "/sales", label: "طلباتي", icon: ClipboardList, exact: true },
  technician: { href: "/technician", label: "مهامي", icon: Wrench, exact: true },
  supervisor: { href: "/supervisor", label: "إدارة الطلبات", icon: ClipboardList, exact: true },
  admin: { href: "/admin", label: "نظرة عامة", icon: LayoutDashboard, exact: true },
};

/** بناء قائمة التنقل ديناميكياً حسب صلاحيات المستخدم الفعلية. */
function buildNavItems(role: Profile["role"], permissions: PermissionKey[]): NavItem[] {
  const items: NavItem[] = [
    ROLE_SPACE_ITEM[role],
    { href: "/account", label: "حساباتي", icon: CircleDollarSign },
  ];

  if (hasPermission(permissions, "jobs.view_all")) {
    items.push({ href: "/admin/jobs", label: "جميع الطلبات", icon: ClipboardList });
  }
  if (hasPermission(permissions, "finance.view")) {
    items.push({ href: "/admin/finance", label: "المالية والدفعات", icon: Wallet });
  }
  if (
    hasPermission(permissions, "accounts.view") &&
    hasPermission(permissions, "finance.view") &&
    hasPermission(permissions, "jobs.view_all")
  ) {
    items.push({ href: "/admin/accounts", label: "الحسابات والأرباح", icon: Landmark });
  }
  if (hasPermission(permissions, "expenses.view")) {
    items.push({ href: "/admin/expenses", label: "المصاريف", icon: ReceiptText });
  }
  if (hasPermission(permissions, "payroll.view")) {
    items.push({ href: "/admin/payroll", label: "الرواتب والمكافآت", icon: HandCoins });
  }
  if (
    hasPermission(permissions, "reports.view") &&
    hasPermission(permissions, "jobs.view_all") &&
    hasPermission(permissions, "finance.view")
  ) {
    items.push({ href: "/admin/reports", label: "التقارير والهدر", icon: BarChart3 });
  }
  if (hasPermission(permissions, "work_types.manage")) {
    items.push({ href: "/admin/work-types", label: "أنواع الأعمال", icon: Tags });
  }
  if (hasPermission(permissions, "users.manage")) {
    items.push({ href: "/admin/users", label: "المستخدمون والأدوار", icon: Users });
  }
  if (hasPermission(permissions, "permissions.manage")) {
    items.push({ href: "/admin/permissions", label: "الصلاحيات", icon: ShieldCheck });
  }
  if (hasPermission(permissions, "settings.manage")) {
    items.push({ href: "/admin/settings", label: "إعدادات المؤسسة", icon: Settings });
  }

  const seen = new Set<string>();
  return items.filter((item) => {
    if (seen.has(item.href)) return false;
    seen.add(item.href);
    return true;
  });
}

function isActive(pathname: string, item: NavItem): boolean {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

function SidebarContent({
  profile,
  permissions,
  org,
  pathname,
  onNavigate,
}: {
  profile: Profile;
  permissions: PermissionKey[];
  org: OrgSettings | null;
  pathname: string;
  onNavigate?: () => void;
}) {
  const items = buildNavItems(profile.role, permissions);
  const orgMissing = isOrgNameMissing(org);
  const canManageSettings = hasPermission(permissions, "settings.manage");
  const canCreateJob = hasPermission(permissions, "jobs.create");

  return (
    <div className="flex h-full flex-col">
      <div className="px-5 pb-5 pt-6">
        <Link href={roleHome(profile.role)} onClick={onNavigate} className="block">
          <BrandMark org={org} size="md" />
        </Link>
        {canManageSettings && orgMissing && (
          <Link
            href="/admin/settings"
            onClick={onNavigate}
            className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-cream-300/20 bg-cream-200/[0.06] px-3 py-2 text-[11px] font-medium text-cream-200 transition hover:bg-cream-200/[0.1]"
          >
            <span>أكمل بيانات مؤسستك</span>
            <span aria-hidden>←</span>
          </Link>
        )}
      </div>

      {canCreateJob && (
        <div className="px-4 pb-2">
          <Link
            href="/jobs/new"
            onClick={onNavigate}
            className="btn btn-primary w-full justify-between px-4"
          >
            <span className="flex items-center gap-2">
              <Plus className="h-4 w-4" />
              طلب جديد
            </span>
            <span className="rounded-md bg-ink-950/10 px-1.5 py-0.5 text-[10px] font-semibold">
              جديد
            </span>
          </Link>
        </div>
      )}

      <div className="mt-4 flex-1 overflow-y-auto px-4 pb-4">
        <p className="mb-2 px-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-cream-200/30">
          القائمة الرئيسية
        </p>
        <nav className="space-y-1">
          {items.map((item) => {
            const active = isActive(pathname, item);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  active
                    ? "border border-cream-200/[0.12] bg-cream-100/[0.08] text-cream-50 shadow-[inset_3px_0_0_0_rgb(var(--c-cream-300))]"
                    : "border border-transparent text-cream-200/55 hover:bg-cream-100/[0.04] hover:text-cream-100"
                }`}
              >
                <Icon
                  className={`h-[18px] w-[18px] shrink-0 transition ${
                    active ? "text-cream-200" : "text-cream-200/40 group-hover:text-cream-200/70"
                  }`}
                  strokeWidth={1.8}
                />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-cream-200/[0.07] p-4">
        <div className="flex items-center gap-3 rounded-2xl border border-cream-200/[0.07] bg-cream-100/[0.025] p-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-cream-200 to-cream-400 text-sm font-bold text-ink-950">
            {initials(profile.full_name || "مستخدم")}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-cream-100">{profile.full_name}</p>
            <p className="text-[11px] text-cream-200/45">{ROLE_LABELS[profile.role]}</p>
          </div>
          <form action={signOutAction}>
            <button
              type="submit"
              title="تسجيل الخروج"
              aria-label="تسجيل الخروج"
              className="flex h-9 w-9 items-center justify-center rounded-xl text-cream-200/45 transition hover:bg-danger-500/10 hover:text-danger-400"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </form>
        </div>
        <p className="mt-3 px-1 text-center text-[10px] leading-5 text-cream-200/25">
          {orgDisplayName(org)} · نسخة سحابية آمنة
        </p>
      </div>
    </div>
  );
}

export function AppShell({
  profile,
  permissions,
  org,
  children,
}: {
  profile: Profile;
  permissions: PermissionKey[];
  org: OrgSettings | null;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const orgMissing = isOrgNameMissing(org);
  const canManageSettings = hasPermission(permissions, "settings.manage");

  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!drawerOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDrawerOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", onKey);
    };
  }, [drawerOpen]);

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[272px_minmax(0,1fr)]">
      {/* الشريط الجانبي — سطح المكتب */}
      <aside className="no-print sticky top-0 hidden h-screen border-l border-cream-200/[0.07] bg-ink-900/75 backdrop-blur-xl lg:flex lg:flex-col">
        <SidebarContent
          profile={profile}
          permissions={permissions}
          org={org}
          pathname={pathname}
        />
      </aside>

      <div className="min-w-0">
        {/* الشريط العلوي */}
        <header className="no-print sticky top-0 z-30 border-b border-cream-200/[0.07] bg-ink-950/80 backdrop-blur-xl">
          <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3 lg:hidden">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="btn btn-secondary btn-icon h-10 w-10 shrink-0"
                aria-label="فتح القائمة"
              >
                <Menu className="h-[18px] w-[18px]" />
              </button>
              <Link href={roleHome(profile.role)} className="min-w-0">
                <BrandMark org={org} size="sm" />
              </Link>
            </div>

            <div className="hidden min-w-0 lg:block">
              <p className="text-[11px] text-cream-200/35">مساحة العمل</p>
              <p className="truncate text-sm font-semibold text-cream-100">
                {profile.role === "admin"
                  ? "لوحة الإدارة"
                  : profile.role === "supervisor"
                    ? "لوحة الإشراف"
                    : profile.role === "technician"
                      ? "لوحة الفني"
                      : "لوحة المندوب"}
              </p>
            </div>

            <div className="flex items-center gap-2.5">
              {canManageSettings && orgMissing && (
                <Link
                  href="/admin/settings"
                  className="hidden items-center gap-1.5 rounded-full border border-cream-300/20 bg-cream-200/[0.06] px-3 py-1.5 text-[11px] font-medium text-cream-200 transition hover:bg-cream-200/[0.1] sm:inline-flex lg:hidden xl:inline-flex"
                >
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-cream-300" />
                  استكمال بيانات المؤسسة
                </Link>
              )}
              <ThemeToggle />
              <Link
                href={roleHome(profile.role)}
                className="hidden items-center gap-2.5 rounded-full border border-cream-200/[0.08] bg-cream-100/[0.03] py-1.5 pl-3.5 pr-1.5 transition hover:border-cream-200/20 sm:flex"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-cream-200 to-cream-400 text-xs font-bold text-ink-950">
                  {initials(profile.full_name || "مستخدم")}
                </span>
                <span className="max-w-[140px] truncate text-xs font-medium text-cream-100">
                  {profile.full_name}
                </span>
              </Link>
              <span className="rounded-full border border-cream-200/10 bg-cream-100/[0.04] px-2.5 py-1 text-[11px] font-medium text-cream-200/70 lg:hidden">
                {ROLE_LABELS[profile.role]}
              </span>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] px-4 pb-16 pt-5 sm:px-6 sm:pt-7 lg:px-8 lg:pb-20">
          {children}
        </main>
      </div>

      {/* درج التنقل — الجوال */}
      {drawerOpen && (
        <div className="no-print fixed inset-0 z-[90] lg:hidden" dir="rtl">
          <button
            type="button"
            aria-label="إغلاق القائمة"
            onClick={() => setDrawerOpen(false)}
            className="absolute inset-0 cursor-default bg-black/75 backdrop-blur-sm"
          />
          <aside className="absolute inset-y-0 right-0 w-[86%] max-w-[320px] border-l border-cream-200/10 bg-ink-900 shadow-2xl animate-fade-up">
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="إغلاق"
              className="absolute left-3 top-5 z-10 flex h-9 w-9 items-center justify-center rounded-xl text-cream-200/60 hover:bg-cream-100/[0.06]"
            >
              <X className="h-4 w-4" />
            </button>
            <SidebarContent
              profile={profile}
              permissions={permissions}
              org={org}
              pathname={pathname}
              onNavigate={() => setDrawerOpen(false)}
            />
          </aside>
        </div>
      )}
    </div>
  );
}
