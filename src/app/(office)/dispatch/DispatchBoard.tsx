"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { TICKET_COLUMNS, woNo, type Priority, type Profile, type Property, type Ticket, type TicketStatus } from "@/lib/types";

const PRIORITY_CLASS: Record<Priority, string> = {
  emergency: "bg-red-100 text-red-700",
  urgent: "bg-amber-100 text-amber-800",
  normal: "bg-slate-100 text-slate-700",
  low: "bg-slate-50 text-slate-500",
};

function sla(t: Ticket): { text: string; late: boolean } | null {
  if (t.status === "completed") return null;
  const due = t.on_site_at ? t.resolve_due : t.response_due;
  if (!due) return null;
  const mins = Math.round((new Date(due).getTime() - Date.now()) / 60000);
  const abs = Math.abs(mins);
  const span = abs >= 1440 ? Math.floor(abs / 1440) + "d" : abs >= 60 ? Math.floor(abs / 60) + "h" : abs + "m";
  return mins < 0 ? { text: (t.on_site_at ? "Resolve" : "On-site") + " overdue " + span, late: true } : { text: (t.on_site_at ? "Resolve" : "On-site") + " in " + span, late: false };
}

export function DispatchBoard({ initialTickets, properties, technicians, canEdit }: {
  initialTickets: Ticket[];
  properties: Pick<Property, "id" | "label">[];
  technicians: Profile[];
  canEdit: boolean;
}) {
  const router = useRouter();
  const [tickets, setTickets] = useState(initialTickets);
  const [error, setError] = useState("");
  const [live, setLive] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => setTickets(initialTickets), [initialTickets]);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel("tickets-board")
      .on("postgres_changes", { event: "*", schema: "public", table: "maintenance_tickets" }, () => {
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => router.refresh(), 300);
      })
      .subscribe((s) => setLive(s === "SUBSCRIBED"));
    return () => {
      if (timer.current) clearTimeout(timer.current);
      supabase.removeChannel(channel);
    };
  }, [router]);

  const pname = Object.fromEntries(properties.map((p) => [p.id, p.label]));
  const tname = Object.fromEntries(technicians.map((t) => [t.id, t.full_name]));

  async function patch(id: string, values: { assigned_to?: string | null; status?: TicketStatus }) {
    setError("");
    const { error: e } = await createClient().from("maintenance_tickets").update(values).eq("id", id);
    if (e) setError(e.message); else router.refresh();
  }

  return (
    <div>
      <p className="mb-2 text-xs text-slate-500">{live ? "Live: technician updates appear automatically." : "Connecting to live updates…"}{canEdit ? "" : " View only."}</p>
      {error && <p className="err mb-2" role="alert">{error}</p>}
      <div className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-3 sm:mx-0 sm:snap-none sm:px-0">
        {TICKET_COLUMNS.map((col) => {
          const items = tickets.filter((t) => t.status === col.key);
          return (
            <section key={col.key} className="w-[82vw] max-w-72 shrink-0 snap-start sm:w-72 rounded-xl bg-slate-100 p-2" aria-label={col.label}>
              <h2 className="mb-2 px-1 text-sm font-medium">{col.label} <span className="text-slate-400">{items.length}</span></h2>
              <div className="space-y-2">
                {items.map((t) => {
                  const s = sla(t);
                  return (
                    <article key={t.id} className="card p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-slate-500">{woNo(t.ticket_no)}</span>
                        <span className={"badge " + PRIORITY_CLASS[t.priority]}>{t.priority}</span>
                      </div>
                      <p className="mt-1 text-sm font-medium">{t.title}</p>
                      <p className="text-xs text-slate-500">{pname[t.property_id] ?? ""}</p>
                      {t.parts_note && t.status === "parts_needed" && <p className="mt-1 text-xs text-amber-700">Parts: {t.parts_note}</p>}
                      {s && <p className={"mt-1 text-xs " + (s.late ? "font-medium text-red-600" : "text-slate-500")}>{s.text}</p>}
                      {canEdit ? (
                        <div className="mt-2 grid gap-2">
                          <select aria-label={"Assign " + woNo(t.ticket_no)} className="input py-1 text-xs" value={t.assigned_to ?? ""} onChange={(e) => patch(t.id, { assigned_to: e.target.value || null })}>
                            <option value="">Unassigned</option>
                            {technicians.map((x) => <option key={x.id} value={x.id}>{x.full_name}</option>)}
                          </select>
                          <select aria-label={"Status " + woNo(t.ticket_no)} className="input py-1 text-xs" value={t.status} onChange={(e) => patch(t.id, { status: e.target.value as TicketStatus })}>
                            {TICKET_COLUMNS.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
                          </select>
                        </div>
                      ) : (
                        <p className="mt-1 text-xs text-slate-500">{t.assigned_to ? tname[t.assigned_to] ?? "Assigned" : "Unassigned"}</p>
                      )}
                    </article>
                  );
                })}
                {!items.length && <p className="px-1 py-3 text-xs text-slate-400">Nothing here</p>}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
