import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  CircleDollarSign,
  ClipboardList,
  Clock,
  FileText,
  HandCoins,
  Landmark,
  ReceiptText,
  Settings,
  ShieldCheck,
  Tags,
  Users,
  Wallet,
  Wrench,
} from "lucide-react";
import { requireProfile } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import {
  getJobs,
  getMaterials,
  getPayments,
  getProfiles,
  getWorkTypes,
} from "@/lib/queries";
import { getOrgSettings, isOrgNameMissing } from "@/lib/org";
import { formatCurrency, formatDate } from "@/lib/format";
import { paidByJob, percentOf, summarizeMaterials } from "@/lib/finance";
import { JOB_STATUS_ORDER, STATUS_LABELS } from "@/lib/constants";
import { roleHome } from "@/lib/roles";
import type { JobStatus } from "@/lib/types";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatCard } from "@/components/ui/StatCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { EmptyState } from "@/components/ui/EmptyState";
import { InfoNote } from "@/components/ui/Feedback";
import { PricingQueue, type PricingQueueRow } from "@/components/admin/PricingQueue";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "نظرة عامة — الإدارة" };

const ACTIVE_STATUSES: JobStatus[] = ["new", "pricing", "approved", "in_workshop", "ready_install"];

type OnboardingStep = {
  title: string;
  done: boolean;
  hint: string;
  href: string;
  action: string;
};

export default async function AdminOverviewPage() {
  const { supabase, profile, permissions } = await requireProfile();

  const canViewAll = hasPermission(permissions, "jobs.view_all");
  const canViewFinance = hasPermission(permissions, "finance.view");
  const canViewReports = hasPermission(permissions, "reports.view");
  const canManageWorkTypes = hasPermission(permissions, "work_types.manage");
  const canManageUsers = hasPermission(permissions, "users.manage");
  const canManagePermissions = hasPermission(permissions, "permissions.manage");
  const canManageSettings = hasPermission(permissions, "settings.manage");
  const canPrice = hasPermission(permissions, "jobs.price");
  const canReject = hasPermission(permissions, "jobs.reject");
  const canViewAccounts = hasPermission(permissions, "accounts.view");
  const canViewExpenses = hasPermission(permissions, "expenses.view");
  const canViewPayroll = hasPermission(permissions, "payroll.view");
  const canOpenAccounts = canViewAccounts && canViewFinance && canViewAll;

  const hasAdminAccess =
    canViewAll ||
    canViewFinance ||
    canViewReports ||
    canManageWorkTypes ||
    canManageUsers ||
    canManagePermissions ||
    canManageSettings ||
    canViewAccounts ||
    canViewExpenses ||
    canViewPayroll;
  if (!hasAdminAccess) redirect(roleHome(profile.role));

  const needWorkTypes = canViewAll || canManageWorkTypes;
  const needProfiles = canViewAll || canManageUsers;

  const [jobs, payments, materials, workTypes, profiles, org] = await Promise.all([
    canViewAll ? getJobs(supabase) : Promise.resolve([]),
    canViewFinance ? getPayments(supabase) : Promise.resolve([]),
    canViewAll ? getMaterials(supabase) : Promise.resolve([]),
    needWorkTypes ? getWorkTypes(supabase, { includeInactive: true }) : Promise.resolve([]),
    needProfiles ? getProfiles(supabase) : Promise.resolve([]),
    getOrgSettings(supabase),
  ]);

  const typeById = new Map(workTypes.map((type) => [type.id, type.name]));
  const profileById = new Map(profiles.map((person) => [person.id, person]));
  const paidMap = paidByJob(payments);

  const activeJobs = jobs.filter((job) => ACTIVE_STATUSES.includes(job.status));
  const pricingJobs = jobs
    .filter((job) => job.status === "new" || job.status === "pricing")
    .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
  const pricedJobs = jobs.filter(
    (job) => job.status !== "rejected" && job.agreed_price !== null,
  );

  const contractedTotal = pricedJobs.reduce((sum, job) => sum + Number(job.agreed_price), 0);
  const paidTotal = payments.reduce((sum, payment) => sum + Number(payment.amount), 0);
  const collectionPct = percentOf(paidTotal, contractedTotal);

  const receivables = pricedJobs
    .map((job) => {
      const paid = paidMap.get(job.id) ?? 0;
      return {
        job,
        paid,
        remaining: Math.max(Number(job.agreed_price) - paid, 0),
      };
    })
    .filter((item) => item.remaining > 0.005)
    .sort((a, b) => b.remaining - a.remaining);
  const outstandingTotal = receivables.reduce((sum, item) => sum + item.remaining, 0);

  const materialsSummary = summarizeMaterials(materials);

  const inWorkshop = jobs.filter((job) => job.status === "in_workshop").length;
  const readyInstall = jobs.filter((job) => job.status === "ready_install").length;
  const completed = jobs.filter((job) => job.status === "completed").length;

  const pricingRows: PricingQueueRow[] = pricingJobs.slice(0, 6).map((job) => ({
    id: job.id,
    jobCode: job.job_code,
    customerName: job.customer_name,
    workTypeName: typeById.get(job.work_type_id) ?? "نوع عمل غير متاح",
    creatorName: profileById.get(job.created_by)?.full_name ?? "غير معروف",
    budget: job.budget !== null ? Number(job.budget) : null,
    status: job.status,
    createdAt: job.created_at,
  }));

  const latestJobs = jobs.slice(0, 6);
  const topReceivables = receivables.slice(0, 5);

  const statusCounts = JOB_STATUS_ORDER.map((status) => ({
    status,
    count: jobs.filter((job) => job.status === status).length,
  }));
  const statusTotal = Math.max(jobs.length, 1);

  // خطوات التهيئة تظهر فقط لمن يملك صلاحية إكمالها
  const orgMissing = isOrgNameMissing(org);
  const onboardingSteps: OnboardingStep[] = [];
  if (canManageSettings) {
    onboardingSteps.push({
      title: "بيانات المؤسسة والشعار",
      done: !orgMissing,
      hint: "الاسم الرسمي، الهاتف، العنوان، الرقم الضريبي والشعار.",
      href: "/admin/settings",
      action: "استكمال البيانات",
    });
  }
  if (canManageWorkTypes) {
    onboardingSteps.push({
      title: "أنواع الأعمال",
      done: workTypes.length > 0,
      hint: "أضف أنواع الأعمال التي تقدمها مؤسستك ليتمكن المندوبون من إنشاء الطلبات.",
      href: "/admin/work-types",
      action: "إضافة أنواع الأعمال",
    });
  }
  if (canManageUsers) {
    onboardingSteps.push({
      title: "فريق العمل",
      done: profiles.some((person) => person.role !== "admin"),
      hint: "أضف المندوبين والفنيين والمشرفين وحدّد دور كل منهم.",
      href: "/admin/users",
      action: "إدارة المستخدمين",
    });
  }
  const showOnboarding = onboardingSteps.some((step) => !step.done);
  const onboardingGridClass =
    onboardingSteps.length >= 3
      ? "lg:grid-cols-3"
      : onboardingSteps.length === 2
        ? "sm:grid-cols-2"
        : "";

  const quickLinks = [
    { href: "/admin/jobs", label: "جميع الطلبات", icon: ClipboardList, visible: canViewAll },
    { href: "/admin/finance", label: "المالية والدفعات", icon: Wallet, visible: canViewFinance },
    {
      href: "/admin/accounts",
      label: "الحسابات والأرباح",
      icon: Landmark,
      visible: canOpenAccounts,
    },
    {
      href: "/admin/expenses",
      label: "المصاريف",
      icon: ReceiptText,
      visible: canViewExpenses,
    },
    {
      href: "/admin/payroll",
      label: "الرواتب والمكافآت",
      icon: HandCoins,
      visible: canViewPayroll,
    },
    {
      href: "/account",
      label: "حساباتي",
      icon: CircleDollarSign,
      visible: true,
    },
    {
      href: "/admin/reports",
      label: "التقارير والهدر",
      icon: BarChart3,
      visible: canViewReports && canViewAll && canViewFinance,
    },
    {
      href: "/admin/work-types",
      label: "أنواع الأعمال",
      icon: Tags,
      visible: canManageWorkTypes,
    },
    {
      href: "/admin/users",
      label: "المستخدمون والأدوار",
      icon: Users,
      visible: canManageUsers,
    },
    {
      href: "/admin/permissions",
      label: "الصلاحيات والأدوار",
      icon: ShieldCheck,
      visible: canManagePermissions,
    },
    {
      href: "/admin/settings",
      label: "إعدادات المؤسسة",
      icon: Settings,
      visible: canManageSettings,
    },
  ].filter((link) => link.visible);

  const showPricingSection = canViewAll && (canPrice || canReject || canViewFinance);

  const quickLinksCard =
    quickLinks.length > 0 ? (
      <section className="surface p-5">
        <h2 className="mb-3 text-sm font-semibold text-cream-50">روابط سريعة</h2>
        <div className="grid grid-cols-2 gap-2">
          {quickLinks.map((link) => {
            const Icon = link.icon;
            return (
              <Link
                key={link.href}
                href={link.href}
                className="group flex items-center gap-2.5 rounded-xl border border-cream-200/[0.07] bg-ink-950/30 px-3 py-2.5 text-xs font-medium text-cream-100 transition hover:border-cream-200/20 hover:bg-cream-100/[0.05]"
              >
                <Icon className="h-4 w-4 shrink-0 text-cream-300/70 transition group-hover:text-cream-100" />
                <span className="truncate">{link.label}</span>
              </Link>
            );
          })}
        </div>
      </section>
    ) : null;

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="مساحة الإدارة"
        title="نظرة عامة على الأعمال"
        description="متابعة شاملة للطلبات والتسعير والتحصيل واستهلاك الخامات، مع روابط سريعة لكل أدوات الإدارة المتاحة حسب صلاحياتك."
        actions={
          <span className="chip">
            <CheckCircle2 className="h-3.5 w-3.5 text-cream-300" />
            {profile.full_name}
          </span>
        }
      />

      {showOnboarding && (
        <section className="surface mb-6 border-cream-300/20 p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="eyebrow">البداية السريعة</p>
              <h2 className="mt-1.5 text-base font-semibold text-cream-50">
                أكمل تهيئة النظام لتشغيله بكامل طاقته
              </h2>
            </div>
            <span className="chip">
              {onboardingSteps.filter((step) => step.done).length} من {onboardingSteps.length} مكتمل
            </span>
          </div>
          <div className={`grid gap-3 ${onboardingGridClass}`}>
            {onboardingSteps.map((step) => (
              <div
                key={step.title}
                className={`flex flex-col rounded-2xl border p-4 ${
                  step.done
                    ? "border-success-400/20 bg-success-500/[0.05]"
                    : "border-cream-200/[0.1] bg-ink-950/40"
                }`}
              >
                <div className="flex items-start gap-2.5">
                  {step.done ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success-400" />
                  ) : (
                    <Clock className="mt-0.5 h-4 w-4 shrink-0 text-cream-300" />
                  )}
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-cream-50">{step.title}</h3>
                    <p className="mt-1 text-[11px] leading-6 text-cream-200/45">{step.hint}</p>
                  </div>
                </div>
                <div className="mt-3 flex flex-1 items-end justify-end">
                  {step.done ? (
                    <span className="text-[11px] font-medium text-success-400">مكتمل</span>
                  ) : (
                    <Link href={step.href} className="btn btn-primary btn-sm">
                      {step.action}
                      <ArrowLeft className="h-3.5 w-3.5" />
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {!canViewAll && (
        <>
          <InfoNote tone="neutral" className="mb-6">
            صلاحياتك الحالية لا تشمل عرض جميع الطلبات، لذلك لا تظهر إحصاءات الطلبات هنا. يمكنك
            الوصول إلى الأدوات المتاحة لك من خلال الروابط السريعة أدناه.
          </InfoNote>
          {quickLinksCard && <div className="max-w-xl">{quickLinksCard}</div>}
        </>
      )}

      {canViewAll && (
        <>
          <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <StatCard
              label="إجمالي الطلبات"
              value={jobs.length}
              hint={`${activeJobs.length} طلب نشط · ${completed} مكتمل`}
              icon={ClipboardList}
            />
            {canViewFinance ? (
              <>
                <StatCard
                  label="قيمة الطلبات المعتمدة"
                  value={formatCurrency(contractedTotal)}
                  hint={`${pricedJobs.length} طلب مسعّر`}
                  icon={FileText}
                  tone="cream"
                />
                <StatCard
                  label="المحصّل من الدفعات"
                  value={formatCurrency(paidTotal)}
                  hint={`نسبة التحصيل ${collectionPct}%`}
                  icon={Wallet}
                  tone="success"
                />
                <StatCard
                  label="المستحقات المتبقية"
                  value={formatCurrency(outstandingTotal)}
                  hint={`${receivables.length} طلب عليه رصيد`}
                  icon={Clock}
                  tone={outstandingTotal > 0 ? "danger" : "default"}
                />
                <StatCard
                  label="بانتظار التسعير"
                  value={pricingJobs.length}
                  hint="تحتاج اعتماد عرض السعر"
                  icon={Clock}
                  tone={pricingJobs.length > 0 ? "cream" : "default"}
                />
                <StatCard
                  label="قيد التنفيذ"
                  value={inWorkshop}
                  hint={`جاهز لقرار الإغلاق: ${readyInstall}`}
                  icon={Wrench}
                />
                <StatCard
                  label="تكلفة الخامات الفعلية"
                  value={formatCurrency(materialsSummary.actualCost)}
                  hint={`المقدرة ${formatCurrency(materialsSummary.estimatedCost)}`}
                  icon={BarChart3}
                />
                <StatCard
                  label="هدر الخامات"
                  value={formatCurrency(materialsSummary.wasteCost)}
                  hint={`${materialsSummary.wasteItemsCount} بند تجاوز التقدير`}
                  icon={BarChart3}
                  tone={materialsSummary.wasteCost > 0 ? "danger" : "success"}
                />
              </>
            ) : (
              <>
                <StatCard
                  label="بانتظار التسعير"
                  value={pricingJobs.length}
                  hint="تحتاج اعتماد عرض السعر"
                  icon={Clock}
                  tone={pricingJobs.length > 0 ? "cream" : "default"}
                />
                <StatCard
                  label="قيد التنفيذ"
                  value={inWorkshop}
                  hint={`جاهز لقرار الإغلاق: ${readyInstall}`}
                  icon={Wrench}
                />
                <StatCard
                  label="طلبات مكتملة"
                  value={completed}
                  hint="تم اعتماد إغلاقها"
                  icon={CheckCircle2}
                  tone="success"
                />
              </>
            )}
          </div>

          <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
            <div className="min-w-0 space-y-6">
              {showPricingSection && (
                <section className="surface p-5">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="section-title">
                        <Clock className="h-[18px] w-[18px] text-cream-300" />
                        بانتظار التسعير
                      </h2>
                      <p className="mt-1 text-[11px] text-cream-200/40">
                        اعتمد عروض الأسعار للطلبات الجديدة لتنتقل إلى مرحلة الإسناد والتنفيذ.
                      </p>
                    </div>
                    {canViewFinance && (
                      <Link href="/admin/finance#pricing" className="btn btn-secondary btn-sm">
                        عرض الكل ({pricingJobs.length})
                        <ArrowLeft className="h-3.5 w-3.5" />
                      </Link>
                    )}
                  </div>
                  <PricingQueue rows={pricingRows} permissions={permissions} />
                  {pricingJobs.length > pricingRows.length && (
                    <p className="mt-3 text-center text-[11px] text-cream-200/35">
                      تظهر أحدث {pricingRows.length} طلبات من أصل {pricingJobs.length}.
                      {canViewFinance ? " افتح صفحة المالية لعرض بقية الطابور." : ""}
                    </p>
                  )}
                </section>
              )}

              <section className="surface p-5">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
                  <h2 className="section-title">
                    <ClipboardList className="h-[18px] w-[18px] text-cream-300" />
                    أحدث الطلبات
                  </h2>
                  <Link href="/admin/jobs" className="btn btn-secondary btn-sm">
                    جميع الطلبات
                    <ArrowLeft className="h-3.5 w-3.5" />
                  </Link>
                </div>

                {latestJobs.length === 0 ? (
                  <EmptyState
                    icon={ClipboardList}
                    title="لا توجد طلبات بعد"
                    description="عندما ينشئ المندوبون طلبات جديدة ستظهر هنا مباشرة مع حالتها وقيمتها."
                    compact
                  />
                ) : (
                  <ul className="divide-y divide-cream-200/[0.06]">
                    {latestJobs.map((job) => {
                      const agreed =
                        job.agreed_price !== null ? Number(job.agreed_price) : null;
                      return (
                        <li key={job.id}>
                          <Link
                            href={`/jobs/${job.id}`}
                            className="group flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl px-2 py-3 transition hover:bg-cream-100/[0.03]"
                          >
                            <div className="min-w-0 flex-1 basis-[200px]">
                              <span
                                dir="ltr"
                                className="block text-[10px] font-semibold tracking-wider text-cream-300/60"
                              >
                                {job.job_code}
                              </span>
                              <p className="mt-0.5 truncate text-sm font-semibold text-cream-50">
                                {job.customer_name}
                              </p>
                              <p className="mt-0.5 truncate text-[11px] text-cream-200/40">
                                {typeById.get(job.work_type_id) ?? "نوع عمل غير متاح"} ·{" "}
                                {profileById.get(job.created_by)?.full_name ?? "غير معروف"} ·{" "}
                                {formatDate(job.created_at)}
                              </p>
                            </div>
                            <div className="text-left">
                              <p className="text-[10px] text-cream-200/35">
                                {agreed !== null ? "السعر المعتمد" : "الميزانية"}
                              </p>
                              <p className="mt-0.5 whitespace-nowrap text-xs font-semibold text-cream-100">
                                {agreed !== null
                                  ? formatCurrency(agreed)
                                  : job.budget !== null
                                    ? formatCurrency(job.budget)
                                    : "غير مسعّر"}
                              </p>
                            </div>
                            <StatusBadge status={job.status} />
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </div>

            <aside className="min-w-0 space-y-6">
              <section className="surface p-5">
                <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-cream-50">
                  <BarChart3 className="h-4 w-4 text-cream-300" />
                  توزيع الطلبات حسب الحالة
                </h2>
                <ul className="space-y-3.5">
                  {statusCounts.map(({ status, count }) => {
                    const pct = Math.round((count / statusTotal) * 100);
                    return (
                      <li key={status}>
                        <div className="mb-1.5 flex items-center justify-between gap-2">
                          <StatusBadge status={status} />
                          <span className="text-xs font-semibold text-cream-100">
                            {count}
                            <span className="mr-1.5 text-[10px] font-normal text-cream-200/35">
                              {pct}%
                            </span>
                          </span>
                        </div>
                        <ProgressBar
                          value={pct}
                          tone={
                            status === "completed"
                              ? "success"
                              : status === "rejected"
                                ? "danger"
                                : "cream"
                          }
                        />
                      </li>
                    );
                  })}
                </ul>
                <p className="mt-4 border-t border-cream-200/[0.06] pt-3 text-[11px] text-cream-200/40">
                  إجمالي الطلبات:{" "}
                  <span className="font-semibold text-cream-100">{jobs.length}</span> ·{" "}
                  {STATUS_LABELS.new}: {statusCounts.find((item) => item.status === "new")?.count ?? 0}
                </p>
              </section>

              {canViewFinance && (
                <section className="surface p-5">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <h2 className="flex items-center gap-2 text-sm font-semibold text-cream-50">
                      <Wallet className="h-4 w-4 text-cream-300" />
                      أهم المستحقات
                    </h2>
                    <Link
                      href="/admin/finance#receivables"
                      className="text-[11px] font-medium text-cream-200/55 transition hover:text-cream-50"
                    >
                      عرض الكل
                    </Link>
                  </div>

                  {topReceivables.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-cream-200/[0.12] px-4 py-5 text-center text-[11px] text-cream-200/35">
                      لا توجد مستحقات مفتوحة حالياً.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {topReceivables.map(({ job, remaining }) => (
                        <li key={job.id}>
                          <Link
                            href={`/jobs/${job.id}`}
                            className="flex items-center justify-between gap-3 rounded-xl border border-cream-200/[0.06] bg-ink-950/30 px-3.5 py-2.5 transition hover:border-cream-200/20 hover:bg-cream-100/[0.03]"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-xs font-medium text-cream-100">
                                {job.customer_name}
                              </p>
                              <p
                                dir="ltr"
                                className="mt-0.5 text-right text-[10px] text-cream-300/55"
                              >
                                {job.job_code}
                              </p>
                            </div>
                            <span className="shrink-0 text-xs font-semibold text-cream-200">
                              {formatCurrency(remaining)}
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )}

              {quickLinksCard}
            </aside>
          </div>
        </>
      )}
    </div>
  );
}
