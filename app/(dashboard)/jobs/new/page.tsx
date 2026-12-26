import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { getWorkTypes } from "@/lib/queries";
import { roleHome } from "@/lib/roles";
import { PageHeader } from "@/components/ui/PageHeader";
import { NewJobForm } from "@/components/sales/NewJobForm";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "طلب جديد" };

export default async function NewJobPage() {
  const { supabase, profile, permissions } = await requirePermission("jobs.create");
  const workTypes = await getWorkTypes(supabase);
  const canUploadSitePhotos = hasPermission(permissions, "photos.site");

  return (
    <div className="animate-fade-up">
      <div className="mb-4">
        <Link
          href={roleHome(profile.role)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-cream-200/50 transition hover:text-cream-100"
        >
          <ArrowRight className="h-3.5 w-3.5" />
          العودة إلى لوحة التحكم
        </Link>
      </div>

      <PageHeader
        eyebrow="إنشاء طلب"
        title="طلب جديد"
        description="أدخل بيانات العميل ونوع العمل والمقاسات الأولية والميزانية التقديرية. بعد الإنشاء ينتقل الطلب تلقائياً إلى التسعير ثم الاعتماد."
      />

      <div className="max-w-3xl">
        <NewJobForm workTypes={workTypes} canUploadSitePhotos={canUploadSitePhotos} />
      </div>
    </div>
  );
}
