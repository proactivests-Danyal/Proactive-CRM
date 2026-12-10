import Link from "next/link";
import { requireMe } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { canDispatch } from "@/lib/roles";
import { aed } from "@/lib/types";
import { SubmitButton } from "@/components/SubmitButton";
import { createAmc } from "./actions";
import { amcState, AMC_TONE as TONE } from "@/lib/amc";

interface Amc { id: string; ref: string; client_id: string; start_date: string; end_date: string; annual_fee: number; visits_per_year: number; status: string }


export default async function AmcPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const me = await requireMe();
  const { error } = await searchParams;
  const supabase = await createClient();
  const [{ data: amcs }, { data: clients }, { data: links }] = await Promise.all([
    supabase.from("amc_contracts").select("id,ref,client_id,start_date,end_date,annual_fee,visits_per_year,status").order("end_date"),
    supabase.from("clients").select("id,name").order("name"),
    supabase.from("amc_properties").select("amc_id"),
  ]);
  const cname = Object.fromEntries((clients ?? []).map((c: { id: string; name: string }) => [c.id, c.name]));
  const nprops: Record<string, number> = {};
  (links ?? []).forEach((l: { amc_id: string }) => { nprops[l.amc_id] = (nprops[l.amc_id] ?? 0) + 1; });
  const rows = (amcs ?? []) as Amc[];
  const edit = canDispatch(me.role);
  const year = new Date().getFullYear();
  const suggested = `AMC-${year}-${String(rows.filter((r) => r.ref.startsWith(`AMC-${year}-`)).length + 1).padStart(3, "0")}`;
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold text-navy-800">AMC contracts</h1>
      {error && <p className="err">{error}</p>}
      {edit && (
        <form action={createAmc} className="card grid gap-3 sm:grid-cols-6">
          <div><label className="label" htmlFor="ref">Reference</label><input className="input" id="ref" name="ref" required defaultValue={suggested} /></div>
          <div className="sm:col-span-2"><label className="label" htmlFor="client_id">Client</label>
            <select className="input" id="client_id" name="client_id" required defaultValue=""><option value="" disabled>Choose…</option>{(clients ?? []).map((c: { id: string; name: string }) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
          <div><label className="label" htmlFor="start_date">Start</label><input className="input" id="start_date" name="start_date" type="date" required defaultValue={today} /></div>
          <div><label className="label" htmlFor="end_date">End</label><input className="input" id="end_date" name="end_date" type="date" required /></div>
          <div><label className="label" htmlFor="visits_per_year">Visits / year</label><input className="input" id="visits_per_year" name="visits_per_year" inputMode="numeric" required defaultValue="4" /></div>
          <div className="sm:col-span-2"><label className="label" htmlFor="annual_fee">Annual fee (AED, ex VAT)</label><input className="input" id="annual_fee" name="annual_fee" inputMode="decimal" required /></div>
          <div className="sm:col-span-3"><label className="label" htmlFor="notes">Scope notes</label><input className="input" id="notes" name="notes" placeholder="e.g. HVAC, plumbing, electrical; 24h emergency line" /></div>
          <div className="flex items-end"><SubmitButton>Create contract</SubmitButton></div>
        </form>
      )}
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-slate-500"><th className="py-1">Contract</th><th>Client</th><th>Term</th><th>Properties</th><th>Visits/yr</th><th className="text-right">Annual fee</th><th>Status</th></tr></thead>
          <tbody>
            {rows.map((a) => {
              const st = amcState(a);
              return (
                <tr key={a.id} className="border-t">
                  <td className="py-2"><Link className="text-navy-600 underline" href={`/amc/${a.id}`}>{a.ref}</Link></td>
                  <td>{cname[a.client_id] ?? ""}</td>
                  <td className="whitespace-nowrap">{a.start_date} to {a.end_date}</td>
                  <td>{nprops[a.id] ?? 0}</td>
                  <td>{a.visits_per_year}</td>
                  <td className="text-right">{aed(Number(a.annual_fee))}</td>
                  <td><span className={"badge " + TONE[st.tone]}>{st.label}</span></td>
                </tr>
              );
            })}
            {!rows.length && <tr><td colSpan={7} className="py-4 text-slate-500">No contracts yet.</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-slate-500">A contract shows &ldquo;Renews in N days&rdquo; for the last 60 days of its term and &ldquo;Ended, not renewed&rdquo; after the end date. Set the status to Expired or create the renewal yourself.</p>
    </div>
  );
}
