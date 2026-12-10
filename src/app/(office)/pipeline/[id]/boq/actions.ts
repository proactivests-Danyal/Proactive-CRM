"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

const KINDS = ["material", "labour", "subcontract", "equipment", "other"];

function backTo(dealId: string): (kind: "error" | "ok", msg: string) => never {
  return (kind, msg) => redirect(`/pipeline/${dealId}/boq?${kind}=${encodeURIComponent(msg)}`);
}

function num(v: FormDataEntryValue | null): number | null {
  const s = String(v ?? "").trim().replace(/,/g, "");
  if (s === "") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

/** Loads the deal and refuses edits once it is won or lost (the project has already been created from it). */
async function editableDeal(dealId: string) {
  const back = backTo(dealId);
  const supabase = await createClient();
  const { data: deal } = await supabase.from("deals").select("id,stage").eq("id", dealId).maybeSingle();
  if (!deal) back("error", "Deal not found, or you do not have access.");
  if (deal && (deal.stage === "won" || deal.stage === "lost")) back("error", "This deal is closed. Its BOQ can no longer be changed.");
  return { supabase, back };
}

function readLine(formData: FormData, back: ReturnType<typeof backTo>) {
  const description = String(formData.get("description") ?? "").trim();
  const section = String(formData.get("section") ?? "").trim() || "General";
  const kind = String(formData.get("kind") ?? "material");
  const unit = String(formData.get("unit") ?? "").trim() || "nos";
  const qty = num(formData.get("qty"));
  const price = num(formData.get("unit_price"));
  const cost = num(formData.get("unit_cost"));
  if (!description) back("error", "Enter a description.");
  if (!KINDS.includes(kind)) back("error", "Choose a valid type.");
  if (qty === null || Number.isNaN(qty) || qty < 0) back("error", "Quantity must be a number, 0 or more.");
  if (price === null || Number.isNaN(price) || price < 0) back("error", "Rate must be a number, 0 or more.");
  if (cost !== null && (Number.isNaN(cost) || cost < 0)) back("error", "Cost must be a number, 0 or more.");
  return { description, section, kind, unit, qty: qty as number, unit_price: price as number, cost };
}

export async function addLine(formData: FormData) {
  const dealId = String(formData.get("deal_id") ?? "");
  const { supabase, back } = await editableDeal(dealId);
  const l = readLine(formData, back);
  const { count } = await supabase.from("boq_items").select("id", { count: "exact", head: true }).eq("deal_id", dealId);
  const { data, error } = await supabase.from("boq_items")
    .insert({ deal_id: dealId, section: l.section, description: l.description, kind: l.kind, unit: l.unit, qty: l.qty, unit_price: l.unit_price, sort_order: count ?? 0 })
    .select("id").single();
  if (error || !data) back("error", error?.message ?? "Could not add the line.");
  if (l.cost !== null && data) {
    const { error: ce } = await supabase.from("boq_item_costs").upsert({ boq_item_id: data.id, unit_cost: l.cost });
    if (ce) back("error", "Line added, but the cost was not saved: " + ce.message);
  }
  revalidatePath(`/pipeline/${dealId}/boq`);
  back("ok", "Line added.");
}

export async function saveLine(formData: FormData) {
  const dealId = String(formData.get("deal_id") ?? "");
  const id = String(formData.get("id") ?? "");
  const { supabase, back } = await editableDeal(dealId);
  const l = readLine(formData, back);
  const { error } = await supabase.from("boq_items")
    .update({ section: l.section, description: l.description, kind: l.kind, unit: l.unit, qty: l.qty, unit_price: l.unit_price })
    .eq("id", id).eq("deal_id", dealId);
  if (error) back("error", error.message);
  if (formData.has("unit_cost")) {
    if (l.cost !== null) {
      const { error: ce } = await supabase.from("boq_item_costs").upsert({ boq_item_id: id, unit_cost: l.cost });
      if (ce) back("error", ce.message);
    } else {
      await supabase.from("boq_item_costs").delete().eq("boq_item_id", id);
    }
  }
  revalidatePath(`/pipeline/${dealId}/boq`);
  back("ok", "Line saved.");
}

export async function deleteLine(formData: FormData) {
  const dealId = String(formData.get("deal_id") ?? "");
  const id = String(formData.get("id") ?? "");
  const { supabase, back } = await editableDeal(dealId);
  const { error } = await supabase.from("boq_items").delete().eq("id", id).eq("deal_id", dealId);
  if (error) back("error", error.message);
  revalidatePath(`/pipeline/${dealId}/boq`);
  back("ok", "Line removed.");
}

export async function markBoqSent(formData: FormData) {
  const dealId = String(formData.get("deal_id") ?? "");
  const { supabase, back } = await editableDeal(dealId);
  const { count } = await supabase.from("boq_items").select("id", { count: "exact", head: true }).eq("deal_id", dealId);
  if (!count) back("error", "Add at least one line before marking the BOQ as sent.");
  const { data: deal } = await supabase.from("deals").select("stage").eq("id", dealId).single();
  if (deal && (deal.stage === "inquiry" || deal.stage === "site_survey")) {
    const { error } = await supabase.from("deals").update({ stage: "boq_sent" }).eq("id", dealId);
    if (error) back("error", error.message);
  }
  revalidatePath(`/pipeline/${dealId}/boq`);
  revalidatePath("/pipeline");
  back("ok", "Deal moved to BOQ sent.");
}
