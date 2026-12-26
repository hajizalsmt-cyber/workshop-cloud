import { redirect } from "next/navigation";
import { requireProfile } from "@/lib/auth";
import { roleHome } from "@/lib/roles";

export const dynamic = "force-dynamic";

export default async function DashboardIndexPage() {
  const { profile } = await requireProfile();
  redirect(roleHome(profile.role));
}
