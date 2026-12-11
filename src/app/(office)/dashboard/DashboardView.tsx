import Link from "next/link";
import { aed } from "@/lib/types";
import type { Role } from "@/lib/roles";

/* ------------------------------------------------------------------ */
/* Types: plain data in, markup out (no data fetching in this file)    */
/* ------------------------------------------------------------------ */

export interface WinRow { month: string; won: number; lost: number; win_rate: number | null }
export interface TurnRow { estimator: string; deals_quoted: number; avg_days: number | null }
export interface SlaRow { technician: string; completed: number; on_site_on_time: number; resolved_on_time: number; resolved_on_time_pct: number | null }
export interface MarginRow { name: string; revenue: number; cost: number; margin: number; margin_pct: number | null }

export interface StageBar { key: string; label: string; deals: number; value: number }
export interface Attention { tone: "red" | "amber" | "blue"; title: string; detail: string; href: string }
export interface ProjectRow { id: string; name: string; client: string; status: string; contract: number; billed: number; paid: number; total: number; end: string | null }
export interface ActivityRow { id: string; text: string; who: string; at: string }

export interface DashboardData {
  role: Role;
  firstName: string;
  todayLabel: string;
  showMoney: boolean;          // admin | estimator: pipeline values
  isAdmin: boolean;
  canDispatch: boolean;
  canEditDeals: boolean;
  counts: { clients: number; deals: number; projects: number };
  openDeals: number;
  openValue: number;
  stages: StageBar[];
  winRows: WinRow[];
  activeProjects: number;
  activeContract: number;
  toCollect: number;           // invoiced but unpaid
  toInvoice: number;           // work done, not yet invoiced
  openTickets: number;
  overdueTickets: number;
  expiringAmc: number;
  attention: Attention[];
  projects: ProjectRow[];
  activity: ActivityRow[];
  turnRows: TurnRow[];
  slaRows: SlaRow[];
  marginRows: MarginRow[];
}

/* ------------------------------------------------------------------ */
/* Small presentational helpers                                        */
/* ------------------------------------------------------------------ */

const PROJECT_STATUS: Record<string, { label: string; cls: string }> = {
  planned: { label: "Planned", cls: "bg-slate-100 text-slate-700 ring-slate-200" },
  in_progress: { label: "In progress", cls: "bg-blue-50 text-blue-700 ring-blue-200" },
  snagging: { label: "Snagging", cls: "bg-amber-50 text-amber-800 ring-amber-200" },
  handed_over: { label: "Handed over", cls: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  on_hold: { label: "On hold", cls: "bg-orange-50 text-orange-800 ring-orange-200" },
  cancelled: { label: "Cancelled", cls: "bg-red-50 text-red-700 ring-red-200" },
};

const TONE = {
  red: { dot: "bg-red-500", chip: "bg-red-50 text-red-700 ring-red-200", label: "Urgent" },
  amber: { dot: "bg-amber-500", chip: "bg-amber-50 text-amber-800 ring-amber-200", label: "Watch" },
  blue: { dot: "bg-blue-500", chip: "bg-blue-50 text-blue-700 ring-blue-200", label: "To do" },
} as const;

function Pill({ cls, children }: { cls: string; children: React.ReactNode }) {
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${cls}`}>{children}</span>;
}

function Panel({ title, hint, action, children, className = "" }: { title: string; hint?: string; action?: { href: string; label: string }; children: React.ReactNode; className?: string }) {
  return (
    <section className={`min-w-0 rounded-xl border border-slate-200 bg-white shadow-sm ${className}`}>
      <header className="flex items-start justify-between gap-3 border-b border-slate-100 px-4 py-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-navy-800">{title}</h2>
          {hint && <p className="mt-0.5 text-xs text-slate-500">{hint}</p>}
        </div>
        {action && <Link href={action.href} className="shrink-0 text-xs font-medium text-navy-600 hover:underline">{action.label} →</Link>}
      </header>
      <div className="p-4">{children}</div>
    </section>
  );
}

function Empty({ text, cta }: { text: string; cta?: { href: string; label: string } }) {
  return (
    <div className="flex flex-col items-start gap-2 rounded-lg border border-dashed border-slate-200 bg-slate-50/60 px-4 py-5">
      <p className="text-sm text-slate-500">{text}</p>
      {cta && <Link href={cta.href} className="text-sm font-medium text-navy-600 hover:underline">{cta.label} →</Link>}
    </div>
  );
}

function Kpi({ label, value, sub, tone = "default", href }: { label: string; value: string; sub: string; tone?: "default" | "good" | "warn" | "bad"; href?: string }) {
  const accent = { default: "bg-navy-600", good: "bg-emerald-500", warn: "bg-amber-500", bad: "bg-red-500" }[tone];
  const body = (
    <div className="relative h-full overflow-hidden rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-slate-300 hover:shadow">
      <span className={`absolute inset-y-0 left-0 w-1 ${accent}`} aria-hidden />
      <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 whitespace-nowrap text-xl font-semibold tabular-nums text-navy-900 sm:text-2xl xl:text-xl 2xl:text-2xl">{value}</p>
      <p className="mt-0.5 text-xs text-slate-500">{sub}</p>
    </div>
  );
  return href ? <Link href={href} className="block">{body}</Link> : body;
}

function ago(iso: string, now: number): string {
  const m = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d < 30 ? `${d} d ago` : new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "Asia/Dubai" });
}

const monthLabel = (m: string) => new Date(m.slice(0, 7) + "-01T00:00:00Z").toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" });

/* ------------------------------------------------------------------ */
/* The dashboard                                                       */
/* ------------------------------------------------------------------ */

export default function DashboardView({ d, now }: { d: DashboardData; now: number }) {
  const wonTotal = d.winRows.reduce((s, r) => s + Number(r.won), 0);
  const lostTotal = d.winRows.reduce((s, r) => s + Number(r.lost), 0);
  const winPct = wonTotal + lostTotal ? Math.round((100 * wonTotal) / (wonTotal + lostTotal)) : null;
  const marginRev = d.marginRows.reduce((s, r) => s + Number(r.revenue), 0);
  const marginAmt = d.marginRows.reduce((s, r) => s + Number(r.margin), 0);
  const marginPct = marginRev ? Math.round((100 * marginAmt) / marginRev) : null;
  const maxStage = Math.max(1, ...d.stages.map((s) => (d.showMoney ? s.value : s.deals)));
  const maxWin = Math.max(1, ...d.winRows.map((r) => Number(r.won) + Number(r.lost)));
  const urgent = d.attention.filter((a) => a.tone === "red").length;
  const fresh = d.counts.clients === 0 && d.counts.deals === 0;

  const quick = [
    d.canEditDeals && { href: "/pipeline", label: "New deal" },
    { href: "/clients", label: "Add client" },
    d.canDispatch && { href: "/dispatch", label: "Log ticket" },
  ].filter(Boolean) as { href: string; label: string }[];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{d.todayLabel}</p>
          <h1 className="text-xl font-semibold text-navy-900">Good day{d.firstName ? `, ${d.firstName}` : ""}</h1>
          <p className="text-sm text-slate-500">
            {urgent > 0 ? `${urgent} item${urgent === 1 ? " needs" : "s need"} attention today.` : "Nothing urgent right now."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {quick.map((q, i) => (
            <Link key={q.href} href={q.href} className={i === 0 ? "btn" : "btn-ghost"}>{q.label}</Link>
          ))}
        </div>
      </div>

      {/* Getting started */}
      {fresh && (
        <div className="rounded-xl border border-navy-100 bg-navy-50 p-4">
          <h2 className="text-sm font-semibold text-navy-800">Get started in four steps</h2>
          <ol className="mt-3 grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
            {[
              { n: 1, t: "Add a client", s: "Homeowner, company or landlord.", href: "/clients" },
              { n: 2, t: "Create a deal", s: "Log the inquiry and book the survey.", href: "/pipeline" },
              { n: 3, t: "Build the BOQ", s: "Price it, send it, move the stage.", href: "/pipeline" },
              { n: 4, t: "Win it, run it", s: "A won deal becomes a project.", href: "/projects" },
            ].map((s) => (
              <li key={s.n}>
                <Link href={s.href} className="flex h-full gap-3 rounded-lg bg-white p-3 ring-1 ring-navy-100 transition hover:ring-navy-600">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-navy-800 text-xs font-semibold text-white">{s.n}</span>
                  <span><span className="block font-medium text-navy-900">{s.t}</span><span className="text-xs text-slate-500">{s.s}</span></span>
                </Link>
              </li>
            ))}
          </ol>
        </div>
      )}

      {/* KPI row */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Kpi
          label="Open pipeline"
          value={d.showMoney ? aed(d.openValue) : String(d.openDeals)}
          sub={d.showMoney ? `${d.openDeals} open deal${d.openDeals === 1 ? "" : "s"}` : "open deals"}
          href="/pipeline"
        />
        <Kpi
          label="Win rate · 6 months"
          value={winPct === null ? "–" : winPct + "%"}
          sub={`${wonTotal} won · ${lostTotal} lost`}
          tone={winPct === null ? "default" : winPct >= 40 ? "good" : "warn"}
        />
        <Kpi label="Active projects" value={String(d.activeProjects)} sub={d.activeProjects ? `${aed(d.activeContract)} contract value` : "none running"} href="/projects" />
        <Kpi
          label="To collect"
          value={aed(d.toCollect)}
          sub={d.toInvoice ? `+ ${aed(d.toInvoice)} ready to invoice` : "invoiced, not yet paid"}
          tone={d.toCollect > 0 ? "warn" : "default"}
        />
        <Kpi
          label="Open tickets"
          value={String(d.openTickets)}
          sub={d.overdueTickets ? `${d.overdueTickets} past resolve target` : "all within SLA"}
          tone={d.overdueTickets ? "bad" : "good"}
          href="/dispatch"
        />
        {d.isAdmin ? (
          <Kpi label="Project margin" value={marginPct === null ? "–" : marginPct + "%"} sub="approved variations included" tone={marginPct === null ? "default" : marginPct >= 20 ? "good" : "warn"} />
        ) : (
          <Kpi label="AMC renewals" value={String(d.expiringAmc)} sub="ending within 30 days" tone={d.expiringAmc ? "warn" : "default"} href="/amc" />
        )}
      </div>

      {/* Row: pipeline + attention */}
      <div className="grid gap-5 lg:grid-cols-5">
        <Panel
          className="lg:col-span-3"
          title="Pipeline by stage"
          hint={d.showMoney ? "Open deals, estimated value ex VAT" : "Open deals by stage"}
          action={{ href: "/pipeline", label: "Open board" }}
        >
          {d.openDeals === 0 ? (
            <Empty text="No open deals yet. Log an inquiry to start the pipeline." cta={d.canEditDeals ? { href: "/pipeline", label: "Create the first deal" } : undefined} />
          ) : (
            <ul className="space-y-3">
              {d.stages.map((s) => {
                const basis = d.showMoney ? s.value : s.deals;
                return (
                  <li key={s.key}>
                    <div className="mb-1 flex items-baseline justify-between text-sm">
                      <span className="font-medium text-slate-700">{s.label}</span>
                      <span className="tabular-nums text-slate-500">
                        {s.deals} deal{s.deals === 1 ? "" : "s"}{d.showMoney && <span className="ml-2 font-medium text-navy-900">{aed(s.value)}</span>}
                      </span>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-navy-600" style={{ width: `${basis ? Math.max(3, (100 * basis) / maxStage) : 0}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        <Panel className="lg:col-span-2" title="Needs attention" hint="Sorted by urgency">
          {d.attention.length === 0 ? (
            <Empty text="All clear. Overdue tickets, stalled deals, late payments and expiring contracts will show up here." />
          ) : (
            <ul className="-my-1 divide-y divide-slate-100">
              {d.attention.map((a, i) => (
                <li key={i}>
                  <Link href={a.href} className="flex items-start gap-3 py-2.5 hover:bg-slate-50">
                    <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${TONE[a.tone].dot}`} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-slate-800">{a.title}</span>
                      <span className="block truncate text-xs text-slate-500">{a.detail}</span>
                    </span>
                    <Pill cls={TONE[a.tone].chip}>{TONE[a.tone].label}</Pill>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      {/* Row: win rate chart + activity */}
      <div className="grid gap-5 lg:grid-cols-5">
        <Panel className="lg:col-span-3" title="Quote win rate" hint="Deals won vs lost per month, last 6 months">
          {d.winRows.length === 0 ? (
            <Empty text="Appears once deals are marked won or lost." />
          ) : (
            <div>
              <div className="flex h-40 items-end gap-3 border-b border-slate-200 px-1">
                {d.winRows.map((r) => {
                  const won = Number(r.won), lost = Number(r.lost), tot = won + lost;
                  return (
                    <div key={r.month} className="flex h-full min-w-0 flex-1 flex-col justify-end" title={`${monthLabel(r.month)}: ${won} won, ${lost} lost`}>
                      <p className="mb-1 text-center text-[11px] font-medium tabular-nums text-slate-600">{r.win_rate ?? 0}%</p>
                      <div className="flex w-full flex-col justify-end overflow-hidden rounded-t" style={{ height: `${(100 * tot) / maxWin}%`, minHeight: 6 }}>
                        <div className="bg-red-300" style={{ flexGrow: lost }} />
                        <div className="bg-navy-600" style={{ flexGrow: won }} />
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="mt-1 flex gap-3 px-1">
                {d.winRows.map((r) => <p key={r.month} className="min-w-0 flex-1 text-center text-[11px] text-slate-500">{monthLabel(r.month)}</p>)}
              </div>
              <div className="mt-3 flex gap-4 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-navy-600" /> Won</span>
                <span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-red-300" /> Lost</span>
                <span className="ml-auto">Label = win rate</span>
              </div>
            </div>
          )}
        </Panel>

        <Panel className="lg:col-span-2" title="Recent activity" hint="Latest notes and updates">
          {d.activity.length === 0 ? (
            <Empty text="Notes, stage changes and ticket updates will be listed here." />
          ) : (
            <ul className="space-y-3">
              {d.activity.map((a) => (
                <li key={a.id} className="flex gap-3">
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-navy-50 text-[11px] font-semibold text-navy-700">
                    {(a.who || "?").trim().slice(0, 1).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <p className="line-clamp-2 text-sm text-slate-700">{a.text}</p>
                    <p className="text-xs text-slate-400">{a.who || "System"} · {ago(a.at, now)}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      {/* Project health */}
      <Panel title="Project health" hint="Live projects with billing progress" action={{ href: "/projects", label: "All projects" }}>
        {d.projects.length === 0 ? (
          <Empty text="A won deal becomes a project with milestones, variations and costs." cta={{ href: "/projects", label: "Go to projects" }} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-wide text-slate-500">
                  <th className="pb-2 font-medium">Project</th>
                  <th className="pb-2 font-medium">Status</th>
                  <th className="pb-2 text-right font-medium">Contract</th>
                  <th className="pb-2 pl-4 font-medium">Billing progress</th>
                  <th className="pb-2 text-right font-medium">Due</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {d.projects.map((p) => {
                  const st = PROJECT_STATUS[p.status] ?? PROJECT_STATUS.planned;
                  const paidPct = p.total ? Math.round((100 * p.paid) / p.total) : 0;
                  const billedPct = p.total ? Math.round((100 * p.billed) / p.total) : 0;
                  return (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="py-2.5 pr-3">
                        <Link href={`/projects/${p.id}`} className="font-medium text-navy-800 hover:underline">{p.name}</Link>
                        <p className="text-xs text-slate-500">{p.client}</p>
                      </td>
                      <td className="py-2.5 pr-3"><Pill cls={st.cls}>{st.label}</Pill></td>
                      <td className="py-2.5 text-right tabular-nums">{aed(p.contract)}</td>
                      <td className="py-2.5 pl-4">
                        {p.total ? (
                          <div className="w-44">
                            <div className="relative h-2 overflow-hidden rounded-full bg-slate-100">
                              <div className="absolute inset-y-0 left-0 bg-navy-100" style={{ width: `${billedPct}%` }} />
                              <div className="absolute inset-y-0 left-0 bg-emerald-500" style={{ width: `${paidPct}%` }} />
                            </div>
                            <p className="mt-1 text-[11px] text-slate-500">{paidPct}% paid · {billedPct}% invoiced</p>
                          </div>
                        ) : <span className="text-xs text-slate-400">No milestones</span>}
                      </td>
                      <td className="py-2.5 text-right text-xs text-slate-500">{p.end ? new Date(p.end).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "2-digit", timeZone: "UTC" }) : "–"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {/* Team performance */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Estimator turnaround" hint="Average days from inquiry to BOQ sent">
          {d.turnRows.length === 0 ? <Empty text="Appears once a deal reaches BOQ sent." /> : (
            <table className="w-full text-sm">
              <thead><tr className="text-left text-[11px] uppercase tracking-wide text-slate-500"><th className="pb-2 font-medium">Estimator</th><th className="pb-2 text-right font-medium">Quoted</th><th className="pb-2 text-right font-medium">Avg days</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {d.turnRows.map((r, i) => (
                  <tr key={i}><td className="py-2">{r.estimator}</td><td className="py-2 text-right tabular-nums">{r.deals_quoted}</td>
                    <td className="py-2 text-right tabular-nums"><Pill cls={r.avg_days === null ? "bg-slate-100 text-slate-600 ring-slate-200" : Number(r.avg_days) <= 3 ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : Number(r.avg_days) <= 7 ? "bg-amber-50 text-amber-800 ring-amber-200" : "bg-red-50 text-red-700 ring-red-200"}>{r.avg_days ?? "–"}</Pill></td></tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>

        <Panel title="Technician SLA" hint="Last 90 days, completed tickets">
          {d.slaRows.length === 0 ? <Empty text="Appears once tickets are assigned and completed." /> : (
            <table className="w-full text-sm">
              <thead><tr className="text-left text-[11px] uppercase tracking-wide text-slate-500"><th className="pb-2 font-medium">Technician</th><th className="pb-2 text-right font-medium">Done</th><th className="pb-2 text-right font-medium">On site in time</th><th className="pb-2 text-right font-medium">Resolved in time</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {d.slaRows.map((r, i) => (
                  <tr key={i}><td className="py-2">{r.technician}</td><td className="py-2 text-right tabular-nums">{r.completed}</td><td className="py-2 text-right tabular-nums">{r.on_site_on_time}</td>
                    <td className="py-2 text-right tabular-nums"><Pill cls={r.resolved_on_time_pct === null ? "bg-slate-100 text-slate-600 ring-slate-200" : Number(r.resolved_on_time_pct) >= 90 ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : Number(r.resolved_on_time_pct) >= 70 ? "bg-amber-50 text-amber-800 ring-amber-200" : "bg-red-50 text-red-700 ring-red-200"}>{r.resolved_on_time_pct ?? "–"}%</Pill></td></tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>
      </div>

      {/* Admin: margin */}
      {d.isAdmin && (
        <Panel title="Project margin" hint="Revenue (contract + approved variations) minus recorded costs">
          {d.marginRows.length === 0 ? <Empty text="Appears when a won deal becomes a project." /> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead><tr className="text-left text-[11px] uppercase tracking-wide text-slate-500"><th className="pb-2 font-medium">Project</th><th className="pb-2 text-right font-medium">Revenue</th><th className="pb-2 text-right font-medium">Cost</th><th className="pb-2 text-right font-medium">Margin</th><th className="pb-2 text-right font-medium">%</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {d.marginRows.map((r, i) => (
                    <tr key={i}><td className="py-2">{r.name}</td><td className="py-2 text-right tabular-nums">{aed(Number(r.revenue))}</td><td className="py-2 text-right tabular-nums">{aed(Number(r.cost))}</td><td className="py-2 text-right font-medium tabular-nums">{aed(Number(r.margin))}</td>
                      <td className="py-2 text-right"><Pill cls={r.margin_pct === null ? "bg-slate-100 text-slate-600 ring-slate-200" : Number(r.margin_pct) >= 20 ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : Number(r.margin_pct) >= 10 ? "bg-amber-50 text-amber-800 ring-amber-200" : "bg-red-50 text-red-700 ring-red-200"}>{r.margin_pct ?? "–"}%</Pill></td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      )}
    </div>
  );
}
