import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Role } from "@/lib/roles";
import { homeFor } from "@/lib/roles";

export interface Me { id: string; email: string; role: Role; fullName: string }

/** Current signed-in user with role. Redirects to /login when missing. */
export async function requireMe(allowed?: Role[]): Promise<Me> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: p } = await supabase.from("profiles").select("role, full_name, active").eq("id", user.id).single();
  if (!p || !p.active) redirect("/login?error=" + encodeURIComponent("Your account is not active. Ask an admin."));
  const role = p.role as Role;
  if (allowed && !allowed.includes(role)) redirect(homeFor(role));
  return { id: user.id, email: user.email ?? "", role, fullName: p.full_name || user.email || "" };
}
