"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

const back: (error?: string) => never = (error) => redirect("/dispatch" + (error ? "?error=" + encodeURIComponent(error) : ""));

export async function createTicket(formData: FormData) {
  const supabase = await createClient();
  const title = String(formData.get("title") ?? "").trim();
  const property_id = String(formData.get("property_id") ?? "");
  if (!title || !property_id) back("Enter the problem and choose a property.");
  const { error } = await supabase.from("maintenance_tickets").insert({
    title,
    property_id,
    priority: String(formData.get("priority") ?? "normal"),
    assigned_to: String(formData.get("assigned_to") ?? "") || null,
    contact_name: String(formData.get("contact_name") ?? "").trim() || null,
    contact_phone: String(formData.get("contact_phone") ?? "").trim() || null,
  });
  if (error) back(error.message);
  revalidatePath("/dispatch");
  back();
}
