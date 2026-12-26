import type { Metadata } from "next";
import { Settings } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { getOrgSettings, isOrgSettingsEmpty } from "@/lib/org";
import { PageHeader } from "@/components/ui/PageHeader";
import { InfoNote } from "@/components/ui/Feedback";
import { SettingsForm } from "@/components/admin/SettingsForm";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "إعدادات المؤسسة — الإدارة" };

export default async function AdminSettingsPage() {
  const { supabase } = await requirePermission("settings.manage");
  const org = await getOrgSettings(supabase);
  const isEmpty = isOrgSettingsEmpty(org);

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="إعدادات النظام"
        title="إعدادات المؤسسة"
        description="أدخل بيانات مؤسستك وشعارها مرة واحدة؛ ستُستخدم تلقائياً في واجهة النظام والمستندات المطبوعة والتقارير ورسائل المشاركة."
        actions={
          <span className="chip">
            <Settings className="h-3.5 w-3.5 text-cream-300" />
            {org?.org_name?.trim() ? org.org_name.trim() : "بانتظار الإعداد"}
          </span>
        }
      />

      {isEmpty && (
        <InfoNote tone="warning" className="mb-6">
          لم تُكمل بيانات المؤسسة بعد. ابدأ بإدخال اسم المؤسسة ثم ارفع الشعار (اختياري)؛ يمكنك
          تعديل هذه البيانات في أي وقت لاحق. لا يحتوي النظام على أي اسم أو شعار افتراضي لمؤسسة
          معينة.
        </InfoNote>
      )}

      <SettingsForm org={org} />
    </div>
  );
}
