import { createClient } from "@supabase/supabase-js";
import fs from "node:fs";

const env = Object.fromEntries(
  fs
    .readFileSync(".env.local", "utf8")
    .split(/\r?\n/)
    .filter((line) => line && !line.startsWith("#") && line.includes("="))
    .map((line) => {
      const idx = line.indexOf("=");
      return [line.slice(0, idx).trim(), line.slice(idx + 1).trim()];
    }),
);

const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

const { data: rp } = await supabase
  .from("role_permissions")
  .select("role, permission_key, allowed")
  .order("role")
  .order("permission_key");
const byRole = {};
for (const row of rp ?? []) {
  byRole[row.role] ??= { allowed: [], denied: [] };
  (row.allowed ? byRole[row.role].allowed : byRole[row.role].denied).push(row.permission_key);
}
console.log("role_permissions by role:");
for (const [role, v] of Object.entries(byRole)) {
  console.log(` ${role}: allowed=${v.allowed.length} denied=${v.denied.length}`);
  if (v.denied.length) console.log("   denied:", v.denied.join(", "));
}

const { data: profiles } = await supabase
  .from("profiles")
  .select("id, full_name, role, phone, created_at")
  .order("created_at");
console.log("profiles:", profiles);

const { data: jobs } = await supabase.from("jobs").select("*");
console.log("jobs:", JSON.stringify(jobs, null, 2));

const { data: payments } = await supabase.from("payments").select("*");
console.log("payments:", payments);

const { data: materials } = await supabase.from("materials_usage").select("*");
console.log("materials:", materials);

const { data: stages } = await supabase.from("job_stages").select("*");
console.log("stages:", stages);

const { data: photos } = await supabase.from("job_photos").select("id, job_id, photo_type, caption, created_at");
console.log("photos:", photos);

const { data: workTypes } = await supabase.from("work_types").select("*");
console.log("work_types:", workTypes);

const { data: audit } = await supabase
  .from("audit_logs")
  .select("id, job_id, actor_id, action, created_at")
  .order("id");
console.log("audit logs count:", audit?.length);
for (const row of audit ?? []) {
  console.log(` #${row.id} job=${row.job_id ?? "-"} action=${row.action} at=${row.created_at}`);
}

const { data: settings } = await supabase.from("org_settings").select("*");
console.log("org_settings:", settings);
