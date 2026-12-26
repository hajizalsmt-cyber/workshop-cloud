import type { Metadata } from "next";
import { ShieldCheck } from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { getPermissionsCatalog, getRolePermissions } from "@/lib/queries";
import { PageHeader } from "@/components/ui/PageHeader";
import { InfoNote } from "@/components/ui/Feedback";
import { PermissionsManager } from "@/components/admin/PermissionsManager";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "الصلاحيات والأدوار — الإدارة" };

export default async function AdminPermissionsPage() {
  const { supabase } = await requirePermission("permissions.manage");
  const [catalog, rolePermissions] = await Promise.all([
    getPermissionsCatalog(supabase),
    getRolePermissions(supabase),
  ]);

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="إعدادات النظام"
        title="الصلاحيات والأدوار"
        description="حدّد ما يستطيع كل دور (مندوب، فني، مشرف، إدارة) القيام به. تُطبَّق الصلاحيات على الواجهة وقاعدة البيانات معاً."
        actions={
          <span className="chip">
            <ShieldCheck className="h-3.5 w-3.5 text-cream-300" />
            {catalog.length} صلاحية
          </span>
        }
      />

      <InfoNote tone="info" className="mb-6">
        <span className="block">
          ضع علامة أمام كل صلاحية تريد منحها للدور ثم اضغط «حفظ الصلاحيات». تظهر الصلاحيات الجديدة
          فوراً لجميع مستخدمي ذلك الدور دون الحاجة لتسجيل الخروج. صلاحية «إدارة الصلاحيات» تبقى
          مفعّلة دائماً لدور الإدارة حمايةً للنظام من الإغلاق الذاتي.
        </span>
      </InfoNote>

      {catalog.length === 0 ? (
        <InfoNote tone="warning">
          تعذّر تحميل كتالوج الصلاحيات من قاعدة البيانات. تأكد من تطبيق ترحيلات قاعدة البيانات.
        </InfoNote>
      ) : (
        <PermissionsManager catalog={catalog} rolePermissions={rolePermissions} />
      )}
    </div>
  );
}
