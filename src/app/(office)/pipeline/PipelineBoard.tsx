"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { DEAL_STAGES, aed, type Client, type Deal, type DealStage, type Property } from "@/lib/types";

interface Props {
  initialDeals: Deal[];
  clients: Client[];
  properties: Property[];
  subtotals: Record<string, number>;
  canEdit: boolean;
  showMoney: boolean;
}

export function PipelineBoard({ initialDeals, clients, properties, subtotals, canEdit, showMoney }: Props) {
  const router = useRouter();
  const [deals, setDeals] = useState<Deal[]>(initialDeals);
  const [error, setError] = useState("");
  const [lostFor, setLostFor] = useState<{ id: string; reason: string } | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => setDeals(initialDeals), [initialDeals]);

  // Realtime: any change to deals by anyone refreshes the server data (debounced).
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel("deals-board")
      .on("postgres_changes", { event: "*", schema: "public", table: "deals" }, () => {
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => router.refresh(), 300);
      })
      .subscribe((status) => setLive(status === "SUBSCRIBED"));
    return () => {
      if (timer.current) clearTimeout(timer.current);
      supabase.removeChannel(channel);
    };
  }, [router]);

  const cname = useMemo(() => Object.fromEntries(clients.map((c) => [c.id, c.name])), [clients]);
  const pname = useMemo(() => Object.fromEntries(properties.map((p) => [p.id, p.label])), [properties]);
  const valueOf = (d: Deal) => subtotals[d.id] ?? Number(d.estimated_value);

  async function move(id: string, stage: DealStage, reason?: string) {
    setError("");
    const before = deals;
    setDeals((ds) => ds.map((d) => (d.id === id ? { ...d, stage } : d)));
    const patch: { stage: DealStage; lost_reason?: string } = { stage };
    if (stage === "lost") patch.lost_reason = reason;
    const { error: e } = await createClient().from("deals").update(patch).eq("id", id);
    if (e) { setDeals(before); setError(e.message); }
    else router.refresh();
  }

  function requestMove(id: string, stage: DealStage) {
    if (!canEdit) return;
    const d = deals.find((x) => x.id === id);
    if (!d || d.stage === stage) return;
    if (stage === "lost") setLostFor({ id, reason: "" });
    else move(id, stage);
  }

  return (
    <div>
      <p className="mb-2 text-xs text-slate-500">{live ? "Live: changes by others appear automatically." : "Connecting to live updates…"}{canEdit ? " Drag a card, or use the menu on the card." : " View only."}</p>
      {error && <p className="err mb-2" role="alert">{error}</p>}
      <div className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-3 sm:mx-0 sm:snap-none sm:px-0">
        {DEAL_STAGES.map((col) => {
          const items = deals.filter((d) => d.stage === col.key);
          return (
            <section
              key={col.key}
              className={"w-[82vw] max-w-72 shrink-0 snap-start sm:w-72 rounded-xl bg-slate-100 p-2 " + (dragId ? "outline-dashed outline-1 outline-slate-400" : "")}
              onDragOver={(e) => canEdit && e.preventDefault()}
              onDrop={() => { if (dragId) requestMove(dragId, col.key); setDragId(null); }}
              aria-label={col.label}
            >
              <header className="mb-2 flex items-center justify-between px-1">
                <h2 className="text-sm font-medium">{col.label} <span className="text-slate-400">{items.length}</span></h2>
                {showMoney && <span className="text-xs text-slate-500">{aed(items.reduce((s, d) => s + valueOf(d), 0))}</span>}
              </header>
              <div className="space-y-2">
                {items.map((d) => (
                  <article
                    key={d.id}
                    draggable={canEdit}
                    onDragStart={() => setDragId(d.id)}
                    onDragEnd={() => setDragId(null)}
                    className="card cursor-grab p-3"
                  >
                    <p className="text-sm font-medium">{d.title}</p>
                    <p className="text-xs text-slate-500">{cname[d.client_id] ?? "Client"}{d.property_id ? " · " + (pname[d.property_id] ?? "") : ""}</p>
                    {showMoney && <p className="mt-1 text-sm">{aed(valueOf(d))}</p>}
                    <Link href={`/pipeline/${d.id}/boq`} className="mt-1 inline-block text-xs text-navy-600 underline">BOQ{subtotals[d.id] !== undefined ? "" : " (none yet)"}</Link>
                    {d.stage === "lost" && d.lost_reason && <p className="mt-1 text-xs text-slate-500">Lost: {d.lost_reason}</p>}
                    {canEdit && (
                      <select aria-label={"Move " + d.title} className="input mt-2 py-1 text-xs" value={d.stage} onChange={(e) => requestMove(d.id, e.target.value as DealStage)}>
                        {DEAL_STAGES.map((s) => (<option key={s.key} value={s.key}>{s.label}</option>))}
                      </select>
                    )}
                    {lostFor?.id === d.id && (
                      <div className="mt-2 space-y-2">
                        <input className="input text-xs" placeholder="Why was it lost?" value={lostFor.reason} onChange={(e) => setLostFor({ id: d.id, reason: e.target.value })} autoFocus />
                        <div className="flex gap-2">
                          <button className="btn-ghost" disabled={!lostFor.reason.trim()} onClick={() => { move(d.id, "lost", lostFor.reason.trim()); setLostFor(null); }}>Mark lost</button>
                          <button className="btn-ghost" onClick={() => setLostFor(null)}>Cancel</button>
                        </div>
                      </div>
                    )}
                  </article>
                ))}
                {!items.length && <p className="px-1 py-3 text-xs text-slate-400">Nothing here</p>}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
