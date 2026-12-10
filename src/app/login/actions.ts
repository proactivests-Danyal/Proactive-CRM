"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { homeFor, type Role } from "@/lib/roles";

export async function signIn(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) redirect("/login?error=" + encodeURIComponent("Enter your email and password."));

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) redirect("/login?error=" + encodeURIComponent("Wrong email or password."));

  const { data: p } = await supabase.from("profiles").select("role, active").eq("id", data.user.id).single();
  if (!p || !p.active) {
    await supabase.auth.signOut();
    redirect("/login?error=" + encodeURIComponent("Your account is not active. Ask an admin."));
  }
  redirect(homeFor(p.role as Role));
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
