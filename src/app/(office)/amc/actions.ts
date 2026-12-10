"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireMe } from "@/lib/session";

const STATUSES = ["draft", "active", "expired", "cancelled"];
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
function num(f: FormData, k: string): number | null {
  const s = str(f, k).replace(/,/g, "");
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}
const to = (path: string): ((kind: "error" | "ok", msg: string) => never) => (kind, msg) =>
  redirect(`${path}?${kind}=${encodeURIComponent(msg)}`);

export async function createAmc(f: FormData) {
  const back = to("/amc");
  await requireMe(["admin", "project_manager"]);
  const supabase = await createClient();
  const ref = str(f, "ref"), client_id = str(f, "client_id"), start = str(f, "start_date"), end = str(f, "end_date");
  const fee = num(f, "annual_fee"), visits = num(f, "visits_per_year");
  if (!ref || !client_id) back("error", "Enter a reference and choose a client.");
  if (!start || !end) back("error", "Enter the start and end dates.");
  if (end <= start) back("error", "The end date must be after the start date.");
  if (fee === null || Number.isNaN(fee) || fee < 0) back("error", "Annual fee must be a number, 0 or more.");
  if (visits === null || Number.isNaN(visits) || visits < 0 || !Number.isInteger(visits)) back("error", "Visits per year must be a whole number.");
  const { data, error } = await supabase.from("amc_contracts")
    .insert({ ref, client_id, start_date: start, end_date: end, annual_fee: fee, visits_per_year: visits, status: "draft", notes: str(f, "notes") || null })
    .select("id").single();
  if (error || !data) back("error", error?.message.includes("amc_contracts_ref_key") ? "That reference is already used." : error?.message ?? "Could not create the contract.");
  revalidatePath("/amc");
  redirect(`/amc/${data!.id}?ok=${encodeURIComponent("Contract created. Add the properties it covers.")}`);
}

async function ops(f: FormData) {
  const id = str(f, "amc_id");
  await requireMe(["admin", "project_manager"]);
  const supabase = await createClient();
  const back = to(`/amc/${id}`);
  return { id, back, supabase };
}
function done(id: string, msg: string): never {
  revalidatePath(`/amc/${id}`);
  revalidatePath("/amc");
  return to(`/amc/${id}`)("ok", msg);
}

export async function saveAmc(f: FormData) {
  const { id, back, supabase } = await ops(f);
  const status = str(f, "status");
  const start = str(f, "start_date"), end = str(f, "end_date");
  const fee = num(f, "annual_fee"), visits = num(f, "visits_per_year");
  if (!STATUSES.includes(status)) back("error", "Choose a valid status.");
  if (!start || !end || end <= start) back("error", "The end date must be after the start date.");
  if (fee === null || Number.isNaN(fee) || fee < 0) back("error", "Annual fee must be a number, 0 or more.");
  if (visits === null || Number.isNaN(visits) || visits < 0 || !Number.isInteger(visits)) back("error", "Visits per year must be a whole number.");
  const { error } = await supabase.from("amc_contracts").update({ status, start_date: start, end_date: end, annual_fee: fee, visits_per_year: visits, notes: str(f, "notes") || null }).eq("id", id);
  if (error) back("error", error.message);
  done(id, "Contract saved.");
}

export async function addAmcProperty(f: FormData) {
  const { id, back, supabase } = await ops(f);
  const property_id = str(f, "property_id");
  if (!property_id) back("error", "Choose a property.");
  const { error } = await supabase.from("amc_properties").insert({ amc_id: id, property_id });
  if (error) back("error", error.code === "23505" ? "That property is already on this contract." : error.message);
  done(id, "Property added.");
}

export async function removeAmcProperty(f: FormData) {
  const { id, back, supabase } = await ops(f);
  const { error } = await supabase.from("amc_properties").delete().eq("amc_id", id).eq("property_id", str(f, "property_id"));
  if (error) back("error", error.message);
  done(id, "Property removed.");
}

export async function scheduleVisit(f: FormData) {
  const { id, back, supabase } = await ops(f);
  const property_id = str(f, "property_id");
  if (!property_id) back("error", "Choose which property the visit is for.");
  const [{ data: amc }, { data: covered }] = await Promise.all([
    supabase.from("amc_contracts").select("ref,client_id,status").eq("id", id).maybeSingle(),
    supabase.from("amc_properties").select("property_id").eq("amc_id", id).eq("property_id", property_id).maybeSingle(),
  ]);
  if (!amc) back("error", "Contract not found.");
  if (!covered) back("error", "That property is not covered by this contract.");
  if (amc!.status !== "active") back("error", "Only an active contract can have visits scheduled.");
  const { data: client } = await supabase.from("clients").select("name,phone").eq("id", amc!.client_id).maybeSingle();
  const when = str(f, "scheduled_for");
  const { error } = await supabase.from("maintenance_tickets").insert({
    kind: "preventive",
    priority: "normal",
    title: str(f, "title") || `AMC preventive visit (${amc!.ref})`,
    property_id,
    client_id: amc!.client_id,
    amc_id: id,
    contact_name: client?.name ?? null,
    contact_phone: client?.phone ?? null,
    assigned_to: str(f, "assigned_to") || null,
    scheduled_for: when ? new Date(when).toISOString() : null,
  });
  if (error) back("error", error.message);
  done(id, "Visit logged. It is on the Dispatch board.");
}
