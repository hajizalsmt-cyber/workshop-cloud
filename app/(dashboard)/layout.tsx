import { requireProfile } from "@/lib/auth";
import { getOrgSettings } from "@/lib/org";
import { AppShell } from "@/components/shell/AppShell";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { supabase, profile, permissions } = await requireProfile();
  const org = await getOrgSettings(supabase);

  return (
    <AppShell profile={profile} permissions={permissions} org={org}>
      {children}
    </AppShell>
  );
}
