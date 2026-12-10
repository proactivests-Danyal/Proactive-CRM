"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireMe } from "@/lib/session";

const PROJECT_STATUS = ["planned", "in_progress", "snagging", "handed_over", "on_hold", "cancelled"];
const MILESTONE_STATUS = ["pending", "in_progress", "done", "invoiced", "paid"];
const VARIATION_NEXT: Record<string, string[]> = {
  draft: ["submitted"],
  submitted: ["approved", "rejected", "draft"],
  approved: [],
  rejected: ["draft"],
};

function backTo(id: string): (kind: "error" | "ok", msg: string) => never {
  return (kind, msg) => redirect(`/projects/${id}?${kind}=${encodeURIComponent(msg)}`);
}
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
function num(f: FormData, k: string): number | null {
  const s = str(f, k).replace(/,/g, "");
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

async function ops(f: FormData) {
  const id = str(f, "project_id");
  const back = backTo(id);
  const me = await requireMe(["admin", "project_manager"]);
  const supabase = await createClient();
  return { id, back, me, supabase };
}
function done(id: string, msg: string): never {
  revalidatePath(`/projects/${id}`);
  revalidatePath("/projects");
  return backTo(id)("ok", msg);
}

export async function saveProject(f: FormData) {
  const { id, back, supabase } = await ops(f);
  const status = str(f, "status");
  if (!PROJECT_STATUS.includes(status)) back("error", "Choose a valid status.");
  const start = str(f, "start_date") || null, end = str(f, "end_date") || null;
  if (start && end && end < start) back("error", "The end date is before the start date.");
  const { error } = await supabase.from("projects").update({ status, pm_id: str(f, "pm_id") || null, start_date: start, end_date: end }).eq("id", id);
  if (error) back("error", error.message);
  done(id, "Project saved.");
}

export async function addMilestone(f: FormData) {
  const { id, back, supabase } = await ops(f);
  const title = str(f, "title");
  const pct = num(f, "pct");
  let amount = num(f, "amount");
  if (!title) back("error", "Enter a milestone name.");
  if (pct === null || Number.isNaN(pct) || pct < 0 || pct > 100) back("error", "Percentage must be between 0 and 100.");
  if (amount !== null && (Number.isNaN(amount) || amount < 0)) back("error", "Amount must be a number, 0 or more.");
  if (amount === null) {
    const { data: p } = await supabase.from("projects").select("contract_value").eq("id", id).single();
    amount = Math.round(Number(p?.contract_value ?? 0) * (pct as number)) / 100;
  }
  const { error } = await supabase.from("project_milestones").insert({ project_id: id, title, pct, amount, due_date: str(f, "due_date") || null });
  if (error) back("error", error.message);
  done(id, "Milestone added.");
}

export async function saveMilestone(f: FormData) {
  const { id, back, supabase } = await ops(f);
  const status = str(f, "status");
  if (!MILESTONE_STATUS.includes(status)) back("error", "Choose a valid status.");
  const { error } = await supabase.from("project_milestones").update({ status, due_date: str(f, "due_date") || null }).eq("id", str(f, "milestone_id")).eq("project_id", id);
  if (error) back("error", error.message);
  done(id, "Milestone saved.");
}

export async function deleteMilestone(f: FormData) {
  const { id, back, supabase } = await ops(f);
  const { data: m } = await supabase.from("project_milestones").select("status").eq("id", str(f, "milestone_id")).maybeSingle();
  if (m && (m.status === "invoiced" || m.status === "paid")) back("error", "An invoiced or paid milestone cannot be removed.");
  const { error } = await supabase.from("project_milestones").delete().eq("id", str(f, "milestone_id")).eq("project_id", id);
  if (error) back("error", error.message);
  done(id, "Milestone removed.");
}

export async function addVariation(f: FormData) {
  const { id, back, supabase } = await ops(f);
  const title = str(f, "title");
  const amount = num(f, "amount");
  if (!title) back("error", "Enter a title.");
  if (amount === null || Number.isNaN(amount)) back("error", "Enter the amount (negative for an omission).");
  const { error } = await supabase.from("variations").insert({ project_id: id, title, description: str(f, "description") || null, amount });
  if (error) back("error", error.message);
  done(id, "Variation added as a draft.");
}

export async function setVariationStatus(f: FormData) {
  const { id, back, me, supabase } = await ops(f);
  const to = str(f, "to");
  const { data: v } = await supabase.from("variations").select("status").eq("id", str(f, "variation_id")).eq("project_id", id).maybeSingle();
  if (!v) back("error", "Variation not found.");
  if (!(VARIATION_NEXT[v!.status] ?? []).includes(to)) back("error", `A ${v!.status} variation cannot move to ${to}.`);
  if ((to === "approved" || to === "rejected") && me.role !== "admin") back("error", "Only an admin can approve or reject a variation.");
  const { error } = await supabase.from("variations").update({ status: to }).eq("id", str(f, "variation_id")).eq("project_id", id);
  if (error) back("error", error.message);
  done(id, "Variation " + to + ".");
}

export async function deleteVariation(f: FormData) {
  const { id, back, supabase } = await ops(f);
  const { data: v } = await supabase.from("variations").select("status").eq("id", str(f, "variation_id")).maybeSingle();
  if (v && v.status !== "draft" && v.status !== "rejected") back("error", "Only a draft or rejected variation can be removed.");
  const { error } = await supabase.from("variations").delete().eq("id", str(f, "variation_id")).eq("project_id", id);
  if (error) back("error", error.message);
  done(id, "Variation removed.");
}

export async function addCost(f: FormData) {
  const { id, back, supabase } = await ops(f);
  const description = str(f, "description");
  const amount = num(f, "amount");
  if (!description) back("error", "Enter a description.");
  if (amount === null || Number.isNaN(amount) || amount < 0) back("error", "Amount must be a number, 0 or more.");
  const { error } = await supabase.from("project_costs").insert({ project_id: id, description, amount, incurred_on: str(f, "incurred_on") || new Date().toISOString().slice(0, 10) });
  if (error) back("error", error.message);
  done(id, "Cost recorded.");
}

export async function deleteCost(f: FormData) {
  const { id, back, supabase } = await ops(f);
  const { error } = await supabase.from("project_costs").delete().eq("id", str(f, "cost_id")).eq("project_id", id);
  if (error) back("error", error.message);
  done(id, "Cost removed.");
}
