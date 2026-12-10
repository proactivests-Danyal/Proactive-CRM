"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function createDeal(formData: FormData) {
  const supabase = await createClient();
  const title = String(formData.get("title") ?? "").trim();
  const client_id = String(formData.get("client_id") ?? "");
  const property_id = String(formData.get("property_id") ?? "") || null;
  if (!title || !client_id) redirect("/pipeline?error=" + encodeURIComponent("Enter a project name and choose a client."));
  const { error } = await supabase.from("deals").insert({ title, client_id, property_id });
  if (error) redirect("/pipeline?error=" + encodeURIComponent(error.message));
  revalidatePath("/pipeline");
  redirect("/pipeline");
}
