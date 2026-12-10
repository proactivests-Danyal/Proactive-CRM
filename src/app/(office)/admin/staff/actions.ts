"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ROLE_LABEL, type Role } from "@/lib/roles";

const back: (kind: "error" | "ok", msg: string) => never = (kind, msg) =>
  redirect("/admin/staff?" + kind + "=" + encodeURIComponent(msg));

async function requireAdmin() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: p } = await supabase.from("profiles").select("role, active").eq("id", user.id).single();
  if (!p || !p.active || p.role !== "admin") back("error", "Only an admin can do that.");
  return { supabase, userId: user.id };
}

function parseRole(v: FormDataEntryValue | null): Role {
  const r = String(v ?? "");
  if (!(r in ROLE_LABEL)) back("error", "Choose a valid role.");
  return r as Role;
}

export async function inviteStaff(formData: FormData) {
  await requireAdmin();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const full_name = String(formData.get("full_name") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const role = parseRole(formData.get("role"));
  if (!email || !full_name) back("error", "Enter a name and an email.");
  if (password.length < 10) back("error", "The temporary password needs at least 10 characters.");

  // Role goes in app_metadata: only the service role can set it, so users cannot grant themselves a role.
  const { error } = await createAdminClient().auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { role },
    user_metadata: { full_name, phone },
  });
  if (error) back("error", error.message);
  revalidatePath("/admin/staff");
  back("ok", "Account created for " + email + ". Share the temporary password with them in person.");
}

export async function updateStaff(formData: FormData) {
  const { supabase, userId } = await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (id === userId) back("error", "You cannot change your own role or status here.");
  const role = parseRole(formData.get("role"));
  const active = String(formData.get("active")) !== "no";
  const { error } = await supabase.from("profiles").update({ role, active }).eq("id", id);
  if (error) back("error", error.message);
  revalidatePath("/admin/staff");
  back("ok", "Saved.");
}
