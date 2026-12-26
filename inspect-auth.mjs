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

const { data, error } = await supabase.auth.admin.listUsers({ perPage: 100 });
if (error) throw error;
for (const u of data.users) {
  console.log(u.id, u.email, u.created_at, u.last_sign_in_at, JSON.stringify(u.user_metadata ?? {}));
}
console.log("now:", new Date().toISOString());
const { data: files } = await supabase.storage.from("payment-receipts").list();
console.log("payment-receipts files:", files);
