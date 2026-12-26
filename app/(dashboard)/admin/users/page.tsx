import type { Metadata } from "next";
import {
  ClipboardCheck,
  ShieldCheck,
  UserRound,
  Users,
  Wrench,
} from "lucide-react";
import { requirePermission } from "@/lib/auth";
import { getProfiles } from "@/lib/queries";
import { createAdminClient } from "@/lib/supabase/admin";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatCard } from "@/components/ui/StatCard";
import { UsersManager } from "@/components/admin/UsersManager";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "المستخدمون والأدوار — الإدارة" };

export default async function AdminUsersPage() {
  const { supabase, profile } = await requirePermission("users.manage");

  const profiles = await getProfiles(supabase);

  const adminClient = createAdminClient();
  const serviceRoleAvailable = Boolean(adminClient);
  const emailByUserId: Record<string, string> = {};

  if (adminClient) {
    try {
      const { data, error } = await adminClient.auth.admin.listUsers({
        page: 1,
        perPage: 1000,
      });
      if (!error && data?.users) {
        for (const user of data.users) {
          if (user.email) emailByUserId[user.id] = user.email;
        }
      }
    } catch (error) {
      console.error("Failed to list auth users for admin page:", error);
    }
  }

  const countByRole = (role: string) => profiles.filter((person) => person.role === role).length;

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="إعدادات النظام"
        title="المستخدمون والأدوار"
        description="أضف أعضاء فريقك وحدّد دور كل مستخدم. يتحكم الدور في الصلاحيات التي تظهر له في النظام وعلى مستوى قاعدة البيانات."
        actions={
          <span className="chip">
            <Users className="h-3.5 w-3.5 text-cream-300" />
            {profiles.length} مستخدم
          </span>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-5">
        <StatCard label="إجمالي المستخدمين" value={profiles.length} icon={Users} />
        <StatCard
          label="المندوبون"
          value={countByRole("sales")}
          hint="إنشاء الطلبات ومتابعتها"
          icon={UserRound}
          tone="cream"
        />
        <StatCard
          label="الفنيون"
          value={countByRole("technician")}
          hint="تنفيذ المهام ورفع الصور"
          icon={Wrench}
        />
        <StatCard
          label="المشرفون"
          value={countByRole("supervisor")}
          hint="الإسناد واعتماد الإغلاق"
          icon={ClipboardCheck}
        />
        <StatCard
          label="الإدارة"
          value={countByRole("admin")}
          hint="صلاحية كاملة على النظام"
          icon={ShieldCheck}
        />
      </div>

      <UsersManager
        profiles={profiles}
        currentUserId={profile.id}
        emailByUserId={emailByUserId}
        serviceRoleAvailable={serviceRoleAvailable}
      />
    </div>
  );
}
