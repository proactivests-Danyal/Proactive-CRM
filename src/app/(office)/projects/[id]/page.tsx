import Link from "next/link";
import { notFound } from "next/navigation";
import { requireMe } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { canDispatch } from "@/lib/roles";
import { aed } from "@/lib/types";
import { SubmitButton } from "@/components/SubmitButton";
import { addCost, addMilestone, addVariation, deleteCost, deleteMilestone, deleteVariation, saveMilestone, saveProject, setVariationStatus } from "./actions";

const PROJECT_STATUS = [["planned", "Planned"], ["in_progress", "In progress"], ["snagging", "Snagging"], ["handed_over", "Handed over"], ["on_hold", "On hold"], ["cancelled", "Cancelled"]];
const MILESTONE_STATUS = [["pending", "Pending"], ["in_progress", "In progress"], ["done", "Done"], ["invoiced", "Invoiced"], ["paid", "Paid"]];
const money2 = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

interface Milestone { id: string; title: string; pct: number; amount: number; due_date: string | null; status: string }
interface Variation { id: string; title: string; description: string | null; amount: number; status: string; created_at: string }
interface Cost { id: string; description: string; amount: number; incurred_on: string }

export default async function ProjectPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; ok?: string }> }) {
  const me = await requireMe();
  const { id } = await params;
  const { error, ok } = await searchParams;
  const supabase = await createClient();

  const { data: project } = await supabase.from("projects").select("*").eq("id", id).maybeSingle();
  if (!project) notFound();
  const ops = canDispatch(me.role);
  const isAdmin = me.role === "admin";

  const [{ data: client }, { data: prop }, { data: ms }, { data: vs }, costsRes, staffRes] = await Promise.all([
    supabase.from("clients").select("name").eq("id", project.client_id).maybeSingle(),
    project.property_id ? supabase.from("properties").select("label").eq("id", project.property_id).maybeSingle() : Promise.resolve({ data: null }),
    supabase.from("project_milestones").select("id,title,pct,amount,due_date,status").eq("project_id", id).order("created_at"),
    supabase.from("variations").select("id,title,description,amount,status,created_at").eq("project_id", id).order("created_at"),
    ops ? supabase.from("project_costs").select("id,description,amount,incurred_on").eq("project_id", id).order("incurred_on", { ascending: false }) : Promise.resolve({ data: [] }),
    ops ? supabase.from("profiles").select("id,full_name,role").in("role", ["admin", "project_manager"]).eq("active", true).order("full_name") : Promise.resolve({ data: [] }),
  ]);
  const milestones = (ms ?? []) as Milestone[];
  const variations = (vs ?? []) as Variation[];
  const costs = (costsRes.data ?? []) as Cost[];
  const staff = (staffRes.data ?? []) as { id: string; full_name: string }[];

  const contract = Number(project.contract_value);
  const approved = variations.filter((v) => v.status === "approved").reduce((s, v) => s + Number(v.amount), 0);
  const revised = contract + approved;
  const costTotal = costs.reduce((s, c) => s + Number(c.amount), 0);
  const pctTotal = milestones.reduce((s, m) => s + Number(m.pct), 0);
  const amtTotal = milestones.reduce((s, m) => s + Number(m.amount), 0);
  const invoiced = milestones.filter((m) => m.status === "invoiced" || m.status === "paid").reduce((s, m) => s + Number(m.amount), 0);
  const paid = milestones.filter((m) => m.status === "paid").reduce((s, m) => s + Number(m.amount), 0);

  const VarButtons = ({ v }: { v: Variation }) => (
    <div className="flex flex-wrap gap-1">
      {ops && v.status === "draft" && <form action={setVariationStatus}><input type="hidden" name="project_id" value={id} /><input type="hidden" name="variation_id" value={v.id} /><input type="hidden" name="to" value="submitted" /><button className="btn-ghost">Submit</button></form>}
      {isAdmin && v.status === "submitted" && <>
        <form action={setVariationStatus}><input type="hidden" name="project_id" value={id} /><input type="hidden" name="variation_id" value={v.id} /><input type="hidden" name="to" value="approved" /><button className="btn-ghost">Approve</button></form>
        <form action={setVariationStatus}><input type="hidden" name="project_id" value={id} /><input type="hidden" name="variation_id" value={v.id} /><input type="hidden" name="to" value="rejected" /><button className="btn-ghost">Reject</button></form></>}
      {ops && v.status === "rejected" && <form action={setVariationStatus}><input type="hidden" name="project_id" value={id} /><input type="hidden" name="variation_id" value={v.id} /><input type="hidden" name="to" value="draft" /><button className="btn-ghost">Reopen</button></form>}
      {ops && (v.status === "draft" || v.status === "rejected") && <form action={deleteVariation}><input type="hidden" name="project_id" value={id} /><input type="hidden" name="variation_id" value={v.id} /><button className="btn-ghost">Remove</button></form>}
    </div>
  );

  return (
    <div className="space-y-4">
      <Link href="/projects" className="text-sm text-navy-600">← Projects</Link>
      <div>
        <h1 className="text-xl font-semibold text-navy-800">{project.name}</h1>
        <p className="text-sm text-slate-500">{client?.name}{prop?.label ? " · " + prop.label : ""}</p>
      </div>
      {error && <p className="err" role="alert">{error}</p>}
      {ok && <p className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">{ok}</p>}

      <div className="grid gap-3 sm:grid-cols-4">
        <div className="card"><p className="label">Contract (ex VAT)</p><p className="text-xl font-semibold">{aed(contract)}</p></div>
        <div className="card"><p className="label">Approved variations</p><p className="text-xl font-semibold">{aed(approved)}</p></div>
        <div className="card"><p className="label">Revised contract</p><p className="text-xl font-semibold">{aed(revised)}</p></div>
        <div className="card"><p className="label">Invoiced / paid</p><p className="text-xl font-semibold">{aed(invoiced)}</p><p className="text-xs text-slate-500">{aed(paid)} paid</p></div>
      </div>
      {isAdmin && (
        <div className="card text-sm"><span className="font-medium">Margin (admin only):</span> revenue {aed(revised)}, recorded costs {aed(costTotal)}, margin {aed(revised - costTotal)}{revised ? " (" + ((100 * (revised - costTotal)) / revised).toFixed(1) + "%)" : ""}</div>
      )}

      {ops ? (
        <form action={saveProject} className="card grid gap-3 sm:grid-cols-5">
          <input type="hidden" name="project_id" value={id} />
          <div><label className="label" htmlFor="status">Status</label><select className="input" id="status" name="status" defaultValue={project.status}>{PROJECT_STATUS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
          <div><label className="label" htmlFor="pm_id">Project manager</label><select className="input" id="pm_id" name="pm_id" defaultValue={project.pm_id ?? ""}><option value="">Unassigned</option>{staff.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}</select></div>
          <div><label className="label" htmlFor="start_date">Start</label><input className="input" id="start_date" name="start_date" type="date" defaultValue={project.start_date ?? ""} /></div>
          <div><label className="label" htmlFor="end_date">End</label><input className="input" id="end_date" name="end_date" type="date" defaultValue={project.end_date ?? ""} /></div>
          <div className="flex items-end"><SubmitButton>Save</SubmitButton></div>
        </form>
      ) : (
        <p className="text-sm text-slate-500">Status: {PROJECT_STATUS.find(([k]) => k === project.status)?.[1]} · {project.start_date ?? "–"} to {project.end_date ?? "–"}</p>
      )}

      <section className="card space-y-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="font-medium">Payment milestones</h2>
          <span className={"text-xs " + (Math.abs(pctTotal - 100) > 0.01 ? "font-medium text-amber-700" : "text-slate-500")}>{pctTotal}% of contract scheduled ({aed(amtTotal)}){Math.abs(pctTotal - 100) > 0.01 ? ". Should total 100%." : ""}</span></div>
        <div className="divide-y">
          {milestones.map((m) => (
            <div key={m.id} className="grid items-end gap-2 py-2 sm:grid-cols-12">
              <div className="sm:col-span-4"><p className="text-sm font-medium">{m.title}</p><p className="text-xs text-slate-500">{Number(m.pct)}% · AED {money2(Number(m.amount))}</p></div>
              {ops ? (
                <form action={saveMilestone} className="flex flex-wrap items-end gap-2 sm:col-span-8">
                  <input type="hidden" name="project_id" value={id} /><input type="hidden" name="milestone_id" value={m.id} />
                  <select className="input w-auto" name="status" defaultValue={m.status} aria-label={"Status of " + m.title}>{MILESTONE_STATUS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
                  <input className="input w-auto" type="date" name="due_date" defaultValue={m.due_date ?? ""} aria-label={"Due date of " + m.title} />
                  <button className="btn-ghost">Save</button>
                  <button className="btn-ghost" formAction={deleteMilestone}>Remove</button>
                </form>
              ) : <p className="text-sm text-slate-500 sm:col-span-8">{MILESTONE_STATUS.find(([k]) => k === m.status)?.[1]}{m.due_date ? " · due " + m.due_date : ""}</p>}
            </div>
          ))}
          {!milestones.length && <p className="py-2 text-sm text-slate-500">No milestones.</p>}
        </div>
        {ops && (
          <form action={addMilestone} className="grid gap-2 border-t pt-3 sm:grid-cols-6">
            <input type="hidden" name="project_id" value={id} />
            <div className="sm:col-span-2"><label className="label" htmlFor="m-title">Milestone</label><input className="input" id="m-title" name="title" required /></div>
            <div><label className="label" htmlFor="m-pct">Percent</label><input className="input" id="m-pct" name="pct" inputMode="decimal" required /></div>
            <div><label className="label" htmlFor="m-amount">Amount (blank = from %)</label><input className="input" id="m-amount" name="amount" inputMode="decimal" /></div>
            <div><label className="label" htmlFor="m-due">Due</label><input className="input" id="m-due" name="due_date" type="date" /></div>
            <div className="flex items-end"><SubmitButton className="btn-ghost">Add</SubmitButton></div>
          </form>
        )}
      </section>

      <section className="card space-y-2">
        <h2 className="font-medium">Variations</h2>
        <div className="divide-y">
          {variations.map((v) => (
            <div key={v.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div><p className="text-sm font-medium">{v.title} <span className="badge ml-1">{v.status}</span></p>{v.description && <p className="text-xs text-slate-500">{v.description}</p>}</div>
              <div className="flex items-center gap-3"><span className="text-sm">{aed(Number(v.amount))}</span><VarButtons v={v} /></div>
            </div>
          ))}
          {!variations.length && <p className="py-2 text-sm text-slate-500">No variations.</p>}
        </div>
        {ops && (
          <form action={addVariation} className="grid gap-2 border-t pt-3 sm:grid-cols-6">
            <input type="hidden" name="project_id" value={id} />
            <div className="sm:col-span-2"><label className="label" htmlFor="v-title">Variation</label><input className="input" id="v-title" name="title" required /></div>
            <div className="sm:col-span-2"><label className="label" htmlFor="v-desc">Details</label><input className="input" id="v-desc" name="description" /></div>
            <div><label className="label" htmlFor="v-amount">Amount (AED)</label><input className="input" id="v-amount" name="amount" inputMode="decimal" required /></div>
            <div className="flex items-end"><SubmitButton className="btn-ghost">Add draft</SubmitButton></div>
          </form>
        )}
        <p className="text-xs text-slate-500">Only an admin can approve or reject. Approved variations change the revised contract value. Use a negative amount for an omission.</p>
      </section>

      {ops && (
        <section className="card space-y-2">
          <h2 className="font-medium">Project costs</h2>
          <div className="divide-y">
            {costs.map((c) => (
              <div key={c.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                <span>{c.incurred_on} · {c.description}</span>
                <span className="flex items-center gap-2">AED {money2(Number(c.amount))}
                  <form action={deleteCost}><input type="hidden" name="project_id" value={id} /><input type="hidden" name="cost_id" value={c.id} /><button className="btn-ghost">Remove</button></form></span>
              </div>
            ))}
            {!costs.length && <p className="py-2 text-sm text-slate-500">No costs recorded.</p>}
          </div>
          <form action={addCost} className="grid gap-2 border-t pt-3 sm:grid-cols-6">
            <input type="hidden" name="project_id" value={id} />
            <div className="sm:col-span-3"><label className="label" htmlFor="c-desc">Cost</label><input className="input" id="c-desc" name="description" required placeholder="e.g. Tiles supplier invoice 1043" /></div>
            <div><label className="label" htmlFor="c-amount">Amount (AED)</label><input className="input" id="c-amount" name="amount" inputMode="decimal" required /></div>
            <div><label className="label" htmlFor="c-date">Date</label><input className="input" id="c-date" name="incurred_on" type="date" /></div>
            <div className="flex items-end"><SubmitButton className="btn-ghost">Add</SubmitButton></div>
          </form>
        </section>
      )}
    </div>
  );
}
