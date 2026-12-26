import type { Config } from "tailwindcss";

/**
 * الألوان والظلال تُقرأ من متغيرات CSS في app/globals.css
 * لتمكين التبديل بين المظهر الداكن (الافتراضي) والفاتح عبر data-theme.
 */
const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        ink: {
          950: "rgb(var(--c-ink-950) / <alpha-value>)",
          900: "rgb(var(--c-ink-900) / <alpha-value>)",
          850: "rgb(var(--c-ink-850) / <alpha-value>)",
          800: "rgb(var(--c-ink-800) / <alpha-value>)",
          750: "rgb(var(--c-ink-750) / <alpha-value>)",
          700: "rgb(var(--c-ink-700) / <alpha-value>)",
          600: "rgb(var(--c-ink-600) / <alpha-value>)",
        },
        cream: {
          50: "rgb(var(--c-cream-50) / <alpha-value>)",
          100: "rgb(var(--c-cream-100) / <alpha-value>)",
          200: "rgb(var(--c-cream-200) / <alpha-value>)",
          300: "rgb(var(--c-cream-300) / <alpha-value>)",
          400: "rgb(var(--c-cream-400) / <alpha-value>)",
          500: "rgb(var(--c-cream-500) / <alpha-value>)",
          600: "rgb(var(--c-cream-600) / <alpha-value>)",
          700: "rgb(var(--c-cream-700) / <alpha-value>)",
        },
        danger: {
          400: "rgb(var(--c-danger-400) / <alpha-value>)",
          500: "rgb(var(--c-danger-500) / <alpha-value>)",
          900: "rgb(var(--c-danger-900) / <alpha-value>)",
        },
        success: {
          400: "rgb(var(--c-success-400) / <alpha-value>)",
          500: "rgb(var(--c-success-500) / <alpha-value>)",
          900: "rgb(var(--c-success-900) / <alpha-value>)",
        },
      },
      fontFamily: {
        sans: ["IBM Plex Sans Arabic", "Segoe UI", "Tahoma", "sans-serif"],
      },
      boxShadow: {
        glow: "var(--shadow-glow)",
        card: "var(--shadow-card)",
        cream: "var(--shadow-cream)",
      },
      backgroundImage: {
        "cream-radial": "var(--bg-cream-radial)",
      },
      keyframes: {
        "fade-up": {
          "0%": { opacity: "0", transform: "translateY(8px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        shimmer: {
          "0%": { backgroundPosition: "200% 0" },
          "100%": { backgroundPosition: "-200% 0" },
        },
      },
      animation: {
        "fade-up": "fade-up 0.45s ease-out both",
        shimmer: "shimmer 2.4s linear infinite",
      },
    },
  },
  plugins: [],
};

export default config;
