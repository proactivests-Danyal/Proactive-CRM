import { requireMe } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { aed, DEAL_STAGES, woNo } from "@/lib/types";
import { canDispatch, canEditDeals, canSeeMoney } from "@/lib/roles";
import DashboardView, {
  type ActivityRow, type Attention, type DashboardData, type MarginRow, type ProjectRow,
  type SlaRow, type StageBar, type TurnRow, type WinRow,
} from "./DashboardView";

export const dynamic = "force-dynamic";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;
const one = (v: any): Row | null => (Array.isArray(v) ? v[0] ?? null : v ?? null);
const DAY = 86_400_000;
const OPEN_STAGES = ["inquiry", "site_survey", "boq_sent", "negotiation"];
const LIVE_PROJECT = ["planned", "in_progress", "snagging", "on_hold"];

export default async function Dashboard() {
  const me = await requireMe();
  const supabase = await createClient();
  const isAdmin = me.role === "admin";
  const showMoney = canSeeMoney(me.role);

  const [win, turn, sla, margin, deals, projects, tickets, amc, variations, logs, clientCount] = await Promise.all([
    supabase.rpc("rpc_win_rate", { p_months: 6 }),
    supabase.rpc("rpc_estimator_turnaround"),
    supabase.rpc("rpc_technician_sla", { p_days: 90 }),
    isAdmin ? supabase.rpc("rpc_project_margin") : Promise.resolve({ data: null }),
    supabase.from("deals").select("id,title,stage,estimated_value,stage_changed_at,clients(name)").in("stage", OPEN_STAGES).limit(1000),
    supabase.from("projects").select("id,name,status,contract_value,end_date,clients(name),project_milestones(title,amount,status,due_date)").order("created_at", { ascending: false }).limit(200),
    supabase.from("maintenance_tickets").select("id,ticket_no,title,priority,status,resolve_due,properties(label)").neq("status", "completed").limit(500),
    supabase.from("amc_contracts").select("id,ref,end_date,clients(name)").eq("status", "active").limit(200),
    isAdmin ? supabase.from("variations").select("id,title,amount,project_id,projects(name)").eq("status", "submitted").limit(50) : Promise.resolve({ data: null }),
    supabase.from("activity_logs").select("id,text,created_at,profiles(full_name)").order("created_at", { ascending: false }).limit(7),
    supabase.from("clients").select("id", { count: "exact", head: true }),
  ]);

  const now = Date.now();
  const today = new Date(now).toISOString().slice(0, 10);

  const winRows = (win.data ?? []) as WinRow[];
  const turnRows = (turn.data ?? []) as TurnRow[];
  const slaRows = (sla.data ?? []) as SlaRow[];
  const marginRows = (margin.data ?? []) as MarginRow[];

  /* --- pipeline --- */
  const dealRows = (deals.data ?? []) as Row[];
  const stages: StageBar[] = DEAL_STAGES.filter((s) => OPEN_STAGES.includes(s.key)).map((s) => {
    const rows = dealRows.filter((r) => r.stage === s.key);
    return { key: s.key, label: s.label, deals: rows.length, value: rows.reduce((t, r) => t + Number(r.estimated_value || 0), 0) };
  });
  const openValue = stages.reduce((t, s) => t + s.value, 0);

  /* --- projects & billing --- */
  const projRows = (projects.data ?? []) as Row[];
  let toCollect = 0, toInvoice = 0;
  const live = projRows.filter((p) => LIVE_PROJECT.includes(p.status));
  const projectView: ProjectRow[] = live.slice(0, 8).map((p) => {
    const ms = (p.project_milestones ?? []) as Row[];
    const sum = (f: (m: Row) => boolean) => ms.filter(f).reduce((t, m) => t + Number(m.amount || 0), 0);
    return {
      id: p.id, name: p.name, client: one(p.clients)?.name ?? "", status: p.status, contract: Number(p.contract_value || 0),
      total: sum(() => true), billed: sum((m) => m.status === "invoiced" || m.status === "paid"), paid: sum((m) => m.status === "paid"), end: p.end_date,
    };
  });
  for (const p of live) {
    for (const m of (p.project_milestones ?? []) as Row[]) {
      if (m.status === "invoiced") toCollect += Number(m.amount || 0);
      if (m.status === "done") toInvoice += Number(m.amount || 0);
    }
  }

  /* --- attention list --- */
  const attention: (Attention & { rank: number })[] = [];
  const tix = (tickets.data ?? []) as Row[];
  let overdueTickets = 0;
  for (const t of tix) {
    const label = `${woNo(t.ticket_no)} · ${t.title}`;
    const prop = one(t.properties)?.label ?? "";
    const overdue = t.resolve_due && new Date(t.resolve_due).getTime() < now;
    if (overdue) {
      overdueTickets++;
      attention.push({ rank: 0, tone: "red", title: label, detail: `Past resolve target · ${t.priority}${prop ? " · " + prop : ""}`, href: "/dispatch" });
    } else if (t.status === "logged" && (t.priority === "emergency" || t.priority === "urgent")) {
      attention.push({ rank: 1, tone: "red", title: label, detail: `${t.priority === "emergency" ? "Emergency" : "Urgent"}, not yet assigned${prop ? " · " + prop : ""}`, href: "/dispatch" });
    }
  }
  for (const p of live) {
    for (const m of (p.project_milestones ?? []) as Row[]) {
      if (m.status === "paid" || !m.due_date) continue;
      if (m.due_date < today) {
        attention.push({ rank: m.status === "invoiced" ? 2 : 3, tone: m.status === "invoiced" ? "red" : "amber", title: `${p.name}: ${m.title}`, detail: `${m.status === "invoiced" ? "Payment overdue" : "Milestone overdue"} · ${aed(Number(m.amount))} · due ${m.due_date}`, href: `/projects/${p.id}` });
      }
    }
    for (const m of (p.project_milestones ?? []) as Row[]) {
      if (m.status === "done") attention.push({ rank: 6, tone: "blue", title: `${p.name}: ${m.title}`, detail: `Work done, ready to invoice · ${aed(Number(m.amount))}`, href: `/projects/${p.id}` });
    }
  }
  for (const d of dealRows) {
    const idle = Math.floor((now - new Date(d.stage_changed_at).getTime()) / DAY);
    if (idle >= 14) attention.push({ rank: 4, tone: "amber", title: d.title, detail: `No movement for ${idle} days · ${one(d.clients)?.name ?? ""}`, href: `/pipeline/${d.id}` });
  }
  const expiring = ((amc.data ?? []) as Row[]).filter((a) => a.end_date <= new Date(now + 30 * DAY).toISOString().slice(0, 10));
  for (const a of expiring) {
    attention.push({ rank: 5, tone: "amber", title: `AMC ${a.ref} ends ${a.end_date}`, detail: `Renewal due · ${one(a.clients)?.name ?? ""}`, href: `/amc/${a.id}` });
  }
  for (const v of (variations.data ?? []) as Row[]) {
    attention.push({ rank: 5, tone: "blue", title: `Approve variation: ${v.title}`, detail: `${one(v.projects)?.name ?? "Project"} · ${aed(Number(v.amount))}`, href: `/projects/${v.project_id}` });
  }
  attention.sort((a, b) => a.rank - b.rank);

  const activity: ActivityRow[] = ((logs.data ?? []) as Row[]).map((l) => ({
    id: l.id, text: l.text, who: one(l.profiles)?.full_name ?? "", at: l.created_at,
  }));

  const data: DashboardData = {
    role: me.role,
    firstName: me.fullName.split(/[ @]/)[0] ?? "",
    todayLabel: new Date(now).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Dubai" }),
    showMoney,
    isAdmin,
    canDispatch: canDispatch(me.role),
    canEditDeals: canEditDeals(me.role),
    counts: { clients: clientCount.count ?? 0, deals: dealRows.length + winRows.reduce((t, r) => t + Number(r.won) + Number(r.lost), 0), projects: projRows.length },
    openDeals: dealRows.length,
    openValue,
    stages,
    winRows,
    activeProjects: live.length,
    activeContract: live.reduce((t, p) => t + Number(p.contract_value || 0), 0),
    toCollect,
    toInvoice,
    openTickets: tix.length,
    overdueTickets,
    expiringAmc: expiring.length,
    attention: attention.slice(0, 8).map(({ rank: _rank, ...a }) => a),
    projects: projectView,
    activity,
    turnRows,
    slaRows,
    marginRows,
  };

  return <DashboardView d={data} now={now} />;
}
