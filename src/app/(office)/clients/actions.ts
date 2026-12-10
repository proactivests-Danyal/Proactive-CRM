"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

const back: (error?: string) => never = (error) => redirect("/clients" + (error ? "?error=" + encodeURIComponent(error) : ""));

export async function addClient(formData: FormData) {
  const supabase = await createClient();
  const name = String(formData.get("name") ?? "").trim();
  if (!name) back("Enter a name.");
  const { error } = await supabase.from("clients").insert({
    name,
    kind: String(formData.get("kind") ?? "homeowner"),
    phone: String(formData.get("phone") ?? "").trim() || null,
    email: String(formData.get("email") ?? "").trim() || null,
  });
  if (error) back(error.message);
  revalidatePath("/clients");
  back();
}

export async function addProperty(formData: FormData) {
  const supabase = await createClient();
  const label = String(formData.get("label") ?? "").trim();
  if (!label) back("Enter a property name.");
  const { data, error } = await supabase.from("properties").insert({
    label,
    type: String(formData.get("type") ?? "villa"),
    community: String(formData.get("community") ?? "").trim() || null,
    building_rules: String(formData.get("building_rules") ?? "").trim() || null,
  }).select("id").single();
  if (error || !data) back(error?.message ?? "Could not add property.");
  const owner = String(formData.get("owner_id") ?? "");
  if (owner && data) {
    const { error: pe } = await supabase.from("property_parties").insert({ property_id: data.id, client_id: owner, relation: "owner" });
    if (pe) back(pe.message);
  }
  revalidatePath("/clients");
  back();
}
