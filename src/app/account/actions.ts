"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const back = (kind: "error" | "ok", msg: string): never => redirect(`/account?${kind}=${encodeURIComponent(msg)}`);

export async function changePassword(formData: FormData) {
  const current = String(formData.get("current") ?? "");
  const next = String(formData.get("next") ?? "");
  const again = String(formData.get("again") ?? "");
  if (next.length < 10) back("error", "The new password needs at least 10 characters.");
  if (next !== again) back("error", "The two new passwords do not match.");
  if (next === current) back("error", "Choose a password different from the current one.");

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.email) redirect("/login");
  // Confirm the current password first, so a borrowed open session cannot change it.
  const check = await supabase.auth.signInWithPassword({ email: user.email, password: current });
  if (check.error) back("error", "The current password is not correct.");
  const { error } = await supabase.auth.updateUser({ password: next });
  if (error) back("error", error.message);
  back("ok", "Password changed.");
}
