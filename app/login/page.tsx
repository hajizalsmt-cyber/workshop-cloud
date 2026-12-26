import type { Metadata } from "next";
import { redirect } from "next/navigation";
import {
  BarChart3,
  Camera,
  ClipboardCheck,
  ShieldCheck,
  Sparkles,
  Wrench,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { getOrgSettings, orgDisplayName } from "@/lib/org";
import { getSessionProfile } from "@/lib/auth";
import { roleHome } from "@/lib/roles";
import { BrandMark } from "@/components/ui/BrandMark";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { LoginForm } from "@/components/auth/LoginForm";
import type { OrgSettings } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "تسجيل الدخول",
};

const FEATURES = [
  {
    icon: ClipboardCheck,
    title: "من الطلب حتى الإغلاق",
    text: "طلبات، مقاسات، تسعير، إسناد ومتابعة حالة في مسار واحد واضح.",
  },
  {
    icon: Wrench,
    title: "تنفيذ ميداني موثّق",
    text: "مراحل تنفيذ، صرف الخامات، وصور قبل/بعد شرط أساسي لطلب الإغلاق.",
  },
  {
    icon: BarChart3,
    title: "قرارات مالية أدق",
    text: "عروض أسعار، دفعات، مستحقات وتقارير هدر تقارن التقدير بالفعلي.",
  },
  {
    icon: ShieldCheck,
    title: "صلاحيات محكمة",
    text: "أربعة أدوار بصلاحيات دقيقة على مستوى قاعدة البيانات عبر RLS.",
  },
];

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ setup?: string; error?: string }>;
}) {
  const session = await getSessionProfile();
  if (session) redirect(roleHome(session.profile.role));

  const sp = await searchParams;
  const { configured } = getSupabaseConfig();
  const supabase = await createClient();

  let org: OrgSettings | null = null;
  if (supabase) {
    try {
      org = await getOrgSettings(supabase);
    } catch {
      org = null;
    }
  }

  const orgName = orgDisplayName(org);
  const missingProfile = sp.error === "missing_profile";

  return (
    <div className="relative min-h-screen overflow-hidden">
      <div className="pointer-events-none absolute inset-0 bg-cream-radial" />
      <div className="absolute left-4 top-4 z-20 sm:left-6 sm:top-6">
        <ThemeToggle />
      </div>
      <div className="pointer-events-none absolute -left-24 top-1/3 h-[420px] w-[420px] rounded-full bg-cream-300/[0.05] blur-3xl" />

      <div className="relative mx-auto grid min-h-screen w-full max-w-[1480px] lg:grid-cols-[1.06fr_0.94fr]">
        {/* اللوحة التعريفية — تظهر على الشاشات الكبيرة */}
        <section className="relative hidden flex-col justify-between overflow-hidden border-l border-cream-200/[0.06] p-10 lg:flex xl:p-14">
          <div className="pointer-events-none absolute inset-0 bg-grid-cream opacity-70 [mask-image:radial-gradient(ellipse_at_center,black_25%,transparent_78%)]" />
          <div className="pointer-events-none absolute -right-24 top-24 h-[420px] w-[420px] rounded-full border border-cream-200/[0.07]" />
          <div className="pointer-events-none absolute -right-10 top-40 h-[300px] w-[300px] rounded-full border border-cream-200/[0.05]" />

          <div className="relative">
            <BrandMark org={org} size="md" subtitle="منصة سحابية لإدارة الورش والمؤسسات" />
          </div>

          <div className="relative my-10 max-w-2xl">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-cream-200/15 bg-cream-100/[0.04] px-3.5 py-1.5 text-[11px] font-medium text-cream-200/70">
              <Sparkles className="h-3.5 w-3.5 text-cream-300" />
              مساحة عمل واحدة لكل الفريق
            </div>
            <h1 className="text-balance text-4xl font-bold leading-[1.35] tracking-tight text-cream-50 xl:text-[44px]">
              أدر أعمالك بوضوح،
              <br />
              <span className="bg-gradient-to-l from-cream-100 via-cream-300 to-cream-500 bg-clip-text text-transparent">
                من أول طلب حتى آخر دفعة.
              </span>
            </h1>
            <p className="mt-5 max-w-xl text-sm leading-8 text-cream-200/50">
              لوحة عربية متكاملة تربط المندوب، الفني، المشرف والإدارة في تجربة واحدة؛ ببيانات
              مؤسستك وأنواع أعمالك التي تحددها أنت.
            </p>

            <div className="mt-9 grid grid-cols-2 gap-3.5">
              {FEATURES.map((feature) => {
                const Icon = feature.icon;
                return (
                  <div
                    key={feature.title}
                    className="rounded-2xl border border-cream-200/[0.07] bg-ink-850/60 p-4 backdrop-blur-sm"
                  >
                    <span className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl border border-cream-200/10 bg-cream-100/[0.05] text-cream-200">
                      <Icon className="h-4 w-4" strokeWidth={1.8} />
                    </span>
                    <h3 className="text-sm font-semibold text-cream-100">{feature.title}</h3>
                    <p className="mt-1.5 text-[11px] leading-6 text-cream-200/40">{feature.text}</p>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="relative flex items-center gap-2 text-[11px] text-cream-200/30">
            <Camera className="h-3.5 w-3.5" />
            <span>كل صورة ومرحلة ودفعة موثّقة في سجل الطلب.</span>
          </div>
        </section>

        {/* نموذج الدخول */}
        <section className="flex items-center justify-center px-4 py-10 sm:px-8 lg:px-10">
          <div className="w-full max-w-[430px] animate-fade-up">
            <div className="mb-8 lg:hidden">
              <BrandMark org={org} size="md" subtitle="منصة سحابية لإدارة الورش والمؤسسات" />
            </div>

            {!configured ? (
              <div className="surface glass-glow p-6 sm:p-8">
                <span className="mb-5 inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-cream-200/15 bg-cream-100/[0.05] text-cream-200">
                  <ShieldCheck className="h-5 w-5" strokeWidth={1.8} />
                </span>
                <h2 className="text-xl font-bold text-cream-50">اربط المشروع بـ Supabase للبدء</h2>
                <p className="mt-2 text-sm leading-7 text-cream-200/50">
                  الواجهة جاهزة، ويلزم فقط إضافة بيانات مشروعك السحابي ثم تطبيق قاعدة البيانات
                  والحسابات التجريبية.
                </p>
                <ol className="mt-6 space-y-3 text-xs leading-6 text-cream-200/65">
                  <li className="flex gap-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-cream-200/10 text-[11px] font-bold text-cream-200">
                      1
                    </span>
                    <span>
                      انسخ <code className="rounded bg-ink-950/70 px-1.5 py-0.5 text-cream-200">.env.example</code>{" "}
                      إلى <code className="rounded bg-ink-950/70 px-1.5 py-0.5 text-cream-200">.env.local</code> وأضف
                      المفتاحين العامين.
                    </span>
                  </li>
                  <li className="flex gap-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-cream-200/10 text-[11px] font-bold text-cream-200">
                      2
                    </span>
                    <span>
                      طبّق ملفات الترحيل:{" "}
                      <code className="rounded bg-ink-950/70 px-1.5 py-0.5 text-cream-200" dir="ltr">
                        supabase link
                      </code>{" "}
                      ثم{" "}
                      <code className="rounded bg-ink-950/70 px-1.5 py-0.5 text-cream-200" dir="ltr">
                        supabase db push
                      </code>
                      .
                    </span>
                  </li>
                  <li className="flex gap-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-cream-200/10 text-[11px] font-bold text-cream-200">
                      3
                    </span>
                    <span>
                      شغّل <code className="rounded bg-ink-950/70 px-1.5 py-0.5 text-cream-200" dir="ltr">supabase/seed.sql</code>{" "}
                      لإنشاء المستخدمين الأربعة، ثم أعد تشغيل الخادم.
                    </span>
                  </li>
                </ol>
                <p className="mt-6 rounded-xl border border-cream-200/10 bg-ink-950/50 px-3.5 py-3 text-[11px] leading-6 text-cream-200/40">
                  التفاصيل الكاملة وأوامر الرفع موجودة في ملف{" "}
                  <span className="font-semibold text-cream-200/70">README.md</span>.
                </p>
              </div>
            ) : (
              <>
                <div className="mb-7">
                  <p className="eyebrow mb-2.5">تسجيل الدخول</p>
                  <h2 className="text-2xl font-bold tracking-tight text-cream-50 sm:text-[28px]">
                    مرحباً بعودتك
                  </h2>
                  <p className="mt-2 text-sm leading-7 text-cream-200/45">
                    سجّل الدخول إلى مساحة عمل <span className="font-medium text-cream-200/80">{orgName}</span>.
                  </p>
                </div>

                {missingProfile && (
                  <div className="mb-4 rounded-xl border border-amber-300/20 bg-amber-400/[0.07] px-3.5 py-3 text-xs leading-6 text-amber-100/85">
                    تعذر العثور على ملف شخصي مرتبط بحسابك. تواصل مع مدير النظام لإكمال الإعداد.
                  </div>
                )}

                <LoginForm />
              </>
            )}

            <p className="mt-7 text-center text-[11px] leading-6 text-cream-200/30">
              الحسابات تُدار من قِبل مدير النظام · جميع الصلاحيات محمية وفق دور كل مستخدم
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
