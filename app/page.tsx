import { redirect } from "next/navigation";
import { getSessionProfile } from "@/lib/auth";
import { roleHome } from "@/lib/roles";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const session = await getSessionProfile();
  if (!session) redirect("/login");
  redirect(roleHome(session.profile.role));
}
