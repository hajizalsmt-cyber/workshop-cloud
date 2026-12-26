"use client";

import { Moon, Sun } from "lucide-react";

/** مفتاح تخزين اختيار المظهر في المتصفح (يقرأه السكربت المبكر في app/layout.tsx). */
export const THEME_STORAGE_KEY = "workshop-theme";

/**
 * زر تبديل المظهر بين الداكن (الافتراضي) والفاتح.
 * الأيقونة الظاهرة تُحدَّد عبر CSS حسب data-theme على عنصر html بدون حالة React
 * (لتفادي اختلاف الخادم والمتصفح). الألوان نفسها متغيرات CSS في app/globals.css.
 */
export function ThemeToggle({ className = "" }: { className?: string }) {
  const toggleTheme = () => {
    const root = document.documentElement;
    const next = root.getAttribute("data-theme") === "light" ? "dark" : "light";
    root.setAttribute("data-theme", next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // التخزين المحلي غير متاح — يبقى التبديل فعالاً لهذه الجلسة فقط
    }
  };

  return (
    <button
      type="button"
      onClick={toggleTheme}
      title="تبديل المظهر الفاتح / الداكن"
      aria-label="تبديل المظهر الفاتح / الداكن"
      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cream-200/10 bg-cream-100/[0.04] text-cream-200/70 transition hover:border-cream-200/25 hover:bg-cream-100/[0.08] hover:text-cream-50 ${className}`}
    >
      <Sun className="theme-sun h-[18px] w-[18px]" strokeWidth={1.8} />
      <Moon className="theme-moon hidden h-[18px] w-[18px]" strokeWidth={1.8} />
    </button>
  );
}
