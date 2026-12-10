import Link from "next/link";
import { notFound } from "next/navigation";
import { requireMe } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { canDispatch } from "@/lib/roles";
import { aed, woNo } from "@/lib/types";
import { SubmitButton } from "@/components/SubmitButton";
import { addAmcProperty, removeAmcProperty, saveAmc, scheduleVisit } from "../actions";
import { amcState, AMC_TONE as TONE } from "@/lib/amc";

export default async function AmcDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; ok?: string }> }) {
  const me = await requireMe();
  const { id } = await params;
  const { error, ok } = await searchParams;
  const supabase = await createClient();
  const { data: amc } = await supabase.from("amc_contracts").select("*").eq("id", id).maybeSingle();
  if (!amc) notFound();
  const edit = canDispatch(me.role);

  const [{ data: client }, { data: links }, { data: allProps }, { data: tickets }, { data: techs }] = await Promise.all([
    supabase.from("clients").select("name").eq("id", amc.client_id).maybeSingle(),
    supabase.from("amc_properties").select("property_id").eq("amc_id", id),
    supabase.from("properties").select("id,label").order("label"),
    supabase.from("maintenance_tickets").select("id,ticket_no,title,kind,status,property_id,reported_at,scheduled_for,completed_at").eq("amc_id", id).order("reported_at", { ascending: false }),
    edit ? supabase.from("profiles").select("id,full_name").eq("role", "technician").eq("active", true).order("full_name") : Promise.resolve({ data: [] }),
  ]);
  const pname = Object.fromEntries((allProps ?? []).map((p: { id: string; label: string }) => [p.id, p.label]));
  const covered = (links ?? []).map((l: { property_id: string }) => l.property_id);
  const uncovered = (allProps ?? []).filter((p: { id: string }) => !covered.includes(p.id)) as { id: string; label: string }[];
  const tix = (tickets ?? []) as { id: string; ticket_no: number; title: string; kind: string; status: string; property_id: string; reported_at: string; scheduled_for: string | null; completed_at: string | null }[];
  const technicians = (techs ?? []) as { id: string; full_name: string }[];

  const termDays = Math.max(1, Math.round((new Date(amc.end_date).getTime() - new Date(amc.start_date).getTime()) / 86400000));
  const planned = Math.round((Number(amc.visits_per_year) * termDays) / 365);
  const preventive = tix.filter((t) => t.kind === "preventive");
  const doneVisits = preventive.filter((t) => t.status === "completed").length;
  const reactive = tix.filter((t) => t.kind === "reactive").length;
  const st = amcState(amc);

  return (
    <div className="space-y-4">
      <Link href="/amc" className="text-sm text-navy-600">← AMC contracts</Link>
      <div>
        <h1 className="text-xl font-semibold text-navy-800">{amc.ref}</h1>
        <p className="text-sm text-slate-500">{client?.name} · <span className={"badge " + TONE[st.tone]}>{st.label}</span></p>
      </div>
      {error && <p className="err" role="alert">{error}</p>}
      {ok && <p className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">{ok}</p>}

      <div className="grid gap-3 sm:grid-cols-4">
        <div className="card"><p className="label">Annual fee</p><p className="text-xl font-semibold">{aed(Number(amc.annual_fee))}</p></div>
        <div className="card"><p className="label">Preventive visits done</p><p className="text-xl font-semibold">{doneVisits} of {planned}</p><p className="text-xs text-slate-500">planned over the term</p></div>
        <div className="card"><p className="label">Scheduled, not done</p><p className="text-xl font-semibold">{preventive.length - doneVisits}</p></div>
        <div className="card"><p className="label">Reactive call-outs</p><p className="text-xl font-semibold">{reactive}</p></div>
      </div>

      {edit ? (
        <form action={saveAmc} className="card grid gap-3 sm:grid-cols-6">
          <input type="hidden" name="amc_id" value={id} />
          <div><label className="label" htmlFor="status">Status</label>
            <select className="input" id="status" name="status" defaultValue={amc.status}><option value="draft">Draft</option><option value="active">Active</option><option value="expired">Expired</option><option value="cancelled">Cancelled</option></select></div>
          <div><label className="label" htmlFor="start_date">Start</label><input className="input" id="start_date" name="start_date" type="date" defaultValue={amc.start_date} required /></div>
          <div><label className="label" htmlFor="end_date">End</label><input className="input" id="end_date" name="end_date" type="date" defaultValue={amc.end_date} required /></div>
          <div><label className="label" htmlFor="visits_per_year">Visits / year</label><input className="input" id="visits_per_year" name="visits_per_year" inputMode="numeric" defaultValue={amc.visits_per_year} required /></div>
          <div><label className="label" htmlFor="annual_fee">Annual fee</label><input className="input" id="annual_fee" name="annual_fee" inputMode="decimal" defaultValue={String(Number(amc.annual_fee))} required /></div>
          <div className="flex items-end"><SubmitButton>Save</SubmitButton></div>
          <div className="sm:col-span-6"><label className="label" htmlFor="notes">Scope notes</label><input className="input" id="notes" name="notes" defaultValue={amc.notes ?? ""} /></div>
        </form>
      ) : amc.notes ? <p className="text-sm text-slate-600">{amc.notes}</p> : null}

      <section className="card space-y-2">
        <h2 className="font-medium">Properties covered</h2>
        <ul className="divide-y text-sm">
          {covered.map((pid) => (
            <li key={pid} className="flex items-center justify-between py-2"><span>{pname[pid] ?? "Property"}</span>
              {edit && <form action={removeAmcProperty}><input type="hidden" name="amc_id" value={id} /><input type="hidden" name="property_id" value={pid} /><button className="btn-ghost">Remove</button></form>}</li>
          ))}
          {!covered.length && <li className="py-2 text-slate-500">No properties yet.</li>}
        </ul>
        {edit && uncovered.length > 0 && (
          <form action={addAmcProperty} className="flex flex-wrap items-end gap-2 border-t pt-3">
            <input type="hidden" name="amc_id" value={id} />
            <div className="min-w-48 flex-1"><label className="label" htmlFor="add-prop">Add property</label><select className="input" id="add-prop" name="property_id" defaultValue=""><option value="" disabled>Choose…</option>{uncovered.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select></div>
            <SubmitButton className="btn-ghost">Add</SubmitButton>
          </form>
        )}
      </section>

      {edit && amc.status === "active" && covered.length > 0 && (
        <form action={scheduleVisit} className="card grid gap-3 sm:grid-cols-6">
          <input type="hidden" name="amc_id" value={id} />
          <h2 className="font-medium sm:col-span-6">Schedule a preventive visit</h2>
          <div className="sm:col-span-2"><label className="label" htmlFor="v-prop">Property</label><select className="input" id="v-prop" name="property_id" required defaultValue={covered[0]}>{covered.map((pid) => <option key={pid} value={pid}>{pname[pid]}</option>)}</select></div>
          <div className="sm:col-span-2"><label className="label" htmlFor="v-title">Job</label><input className="input" id="v-title" name="title" placeholder={`AMC preventive visit (${amc.ref})`} /></div>
          <div><label className="label" htmlFor="v-when">Date and time</label><input className="input" id="v-when" name="scheduled_for" type="datetime-local" /></div>
          <div><label className="label" htmlFor="v-tech">Technician</label><select className="input" id="v-tech" name="assigned_to" defaultValue=""><option value="">Unassigned</option>{technicians.map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}</select></div>
          <div><SubmitButton>Log visit</SubmitButton></div>
        </form>
      )}

      <section className="card space-y-2">
        <h2 className="font-medium">Tickets under this contract</h2>
        <ul className="divide-y text-sm">
          {tix.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span><span className="text-xs text-slate-500">{woNo(t.ticket_no)}</span> {t.title} <span className="text-slate-500">· {pname[t.property_id] ?? ""}</span></span>
              <span className="flex gap-2"><span className="badge">{t.kind}</span><span className="badge">{t.status.replace("_", " ")}</span></span>
            </li>
          ))}
          {!tix.length && <li className="py-2 text-slate-500">No tickets yet.</li>}
        </ul>
      </section>
    </div>
  );
}
