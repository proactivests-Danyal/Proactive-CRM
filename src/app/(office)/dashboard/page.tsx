import { requireMe } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { aed } from "@/lib/types";
import { canSeeMoney } from "@/lib/roles";

interface WinRow { month: string; won: number; lost: number; win_rate: number | null }
interface TurnRow { estimator: string; deals_quoted: number; avg_days: number | null }
interface SlaRow { technician: string; completed: number; on_site_on_time: number; resolved_on_time: number; resolved_on_time_pct: number | null }
interface MarginRow { name: string; revenue: number; cost: number; margin: number; margin_pct: number | null }
interface PipeRow { stage: string; deals: number; value: number }

export default async function Dashboard() {
  const me = await requireMe();
  const supabase = await createClient();
  const [win, turn, sla, margin, pipe] = await Promise.all([
    supabase.rpc("rpc_win_rate", { p_months: 6 }),
    supabase.rpc("rpc_estimator_turnaround"),
    supabase.rpc("rpc_technician_sla", { p_days: 90 }),
    me.role === "admin" ? supabase.rpc("rpc_project_margin") : Promise.resolve({ data: null, error: null }),
    canSeeMoney(me.role) ? supabase.rpc("rpc_pipeline_summary") : Promise.resolve({ data: null, error: null }),
  ]);
  const winRows = (win.data ?? []) as WinRow[];
  const turnRows = (turn.data ?? []) as TurnRow[];
  const slaRows = (sla.data ?? []) as SlaRow[];
  const marginRows = (margin.data ?? []) as MarginRow[];
  const pipeRows = (pipe.data ?? []) as PipeRow[];
  const wonTotal = winRows.reduce((s, r) => s + Number(r.won), 0);
  const lostTotal = winRows.reduce((s, r) => s + Number(r.lost), 0);

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-semibold text-navy-800">Dashboard</h1>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="card"><p className="label">Win rate, last 6 months</p><p className="text-3xl font-semibold">{wonTotal + lostTotal ? Math.round((100 * wonTotal) / (wonTotal + lostTotal)) + "%" : "–"}</p><p className="text-xs text-slate-500">{wonTotal} won, {lostTotal} lost</p></div>
        {canSeeMoney(me.role) && (
          <div className="card"><p className="label">Open pipeline</p><p className="text-3xl font-semibold">{aed(pipeRows.reduce((s, r) => s + Number(r.value), 0))}</p><p className="text-xs text-slate-500">{pipeRows.reduce((s, r) => s + Number(r.deals), 0)} open deals</p></div>
        )}
        {me.role === "admin" && (
          <div className="card"><p className="label">Project margin</p><p className="text-3xl font-semibold">{marginRows.reduce((s, r) => s + Number(r.revenue), 0) ? Math.round((100 * marginRows.reduce((s, r) => s + Number(r.margin), 0)) / marginRows.reduce((s, r) => s + Number(r.revenue), 0)) + "%" : "–"}</p><p className="text-xs text-slate-500">All projects, approved variations included</p></div>
        )}
      </div>

      <section className="card">
        <h2 className="mb-2 font-medium">Quote win rate by month</h2>
        {winRows.length ? (
          <table className="w-full text-sm"><thead><tr className="text-left text-xs text-slate-500"><th>Month</th><th>Won</th><th>Lost</th><th>Win rate</th></tr></thead><tbody>
            {winRows.map((r) => (<tr key={r.month} className="border-t"><td>{r.month.slice(0, 7)}</td><td>{r.won}</td><td>{r.lost}</td><td>{r.win_rate ?? "–"}%</td></tr>))}
          </tbody></table>
        ) : <p className="text-sm text-slate-500">Appears once deals are marked won or lost.</p>}
      </section>

      <section className="card">
        <h2 className="mb-2 font-medium">Estimator turnaround (days from inquiry to BOQ sent)</h2>
        {turnRows.length ? (
          <table className="w-full text-sm"><thead><tr className="text-left text-xs text-slate-500"><th>Estimator</th><th>Deals quoted</th><th>Average days</th></tr></thead><tbody>
            {turnRows.map((r, i) => (<tr key={i} className="border-t"><td>{r.estimator}</td><td>{r.deals_quoted}</td><td>{r.avg_days ?? "–"}</td></tr>))}
          </tbody></table>
        ) : <p className="text-sm text-slate-500">Appears once a deal reaches BOQ sent.</p>}
      </section>

      <section className="card">
        <h2 className="mb-2 font-medium">Technician SLA, last 90 days</h2>
        {slaRows.length ? (
          <table className="w-full text-sm"><thead><tr className="text-left text-xs text-slate-500"><th>Technician</th><th>Completed</th><th>On site in time</th><th>Resolved in time</th></tr></thead><tbody>
            {slaRows.map((r, i) => (<tr key={i} className="border-t"><td>{r.technician}</td><td>{r.completed}</td><td>{r.on_site_on_time}</td><td>{r.resolved_on_time} ({r.resolved_on_time_pct ?? "–"}%)</td></tr>))}
          </tbody></table>
        ) : <p className="text-sm text-slate-500">Appears once tickets are assigned.</p>}
      </section>

      {me.role === "admin" && (
        <section className="card">
          <h2 className="mb-2 font-medium">Project margin</h2>
          {marginRows.length ? (
            <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left text-xs text-slate-500"><th>Project</th><th>Revenue</th><th>Cost</th><th>Margin</th></tr></thead><tbody>
              {marginRows.map((r, i) => (<tr key={i} className="border-t"><td>{r.name}</td><td>{aed(Number(r.revenue))}</td><td>{aed(Number(r.cost))}</td><td>{aed(Number(r.margin))} ({r.margin_pct ?? "–"}%)</td></tr>))}
            </tbody></table></div>
          ) : <p className="text-sm text-slate-500">Appears when a won deal becomes a project.</p>}
        </section>
      )}
    </div>
  );
}
