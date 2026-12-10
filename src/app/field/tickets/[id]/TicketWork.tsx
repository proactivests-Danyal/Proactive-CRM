"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { Ticket, TicketStatus } from "@/lib/types";

type Phase = "before" | "during" | "after" | "defect";

export function TicketWork({ ticket, photos }: { ticket: Ticket; photos: { id: string; phase: string; url: string }[] }) {
  const router = useRouter();
  const [checklist, setChecklist] = useState(ticket.checklist ?? []);
  const [notes, setNotes] = useState(ticket.completion_notes ?? "");
  const [parts, setParts] = useState(ticket.parts_note ?? "");
  const [phase, setPhase] = useState<Phase>("during");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const closed = ticket.status === "completed";

  async function setStatus(status: TicketStatus) {
    setBusy(true); setErr(""); setMsg("");
    const { error } = await createClient().rpc("field_update_ticket", {
      p_ticket: ticket.id, p_status: status, p_notes: notes || null, p_parts: parts || null, p_checklist: checklist,
    });
    setBusy(false);
    if (error) setErr(error.message); else { setMsg("Saved."); router.refresh(); }
  }

  async function toggle(i: number) {
    const next = checklist.map((c, j) => (j === i ? { ...c, done: !c.done } : c));
    setChecklist(next);
    const { error } = await createClient().rpc("field_update_ticket", { p_ticket: ticket.id, p_status: ticket.status, p_checklist: next });
    if (error) setErr(error.message);
  }

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true); setErr(""); setMsg("");
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    let ok = 0;
    for (const file of Array.from(files)) {
      const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
      // site-photos/{property_id}/{ticket_id}/{file}  (storage policy checks the ticket folder)
      const path = `${ticket.property_id}/${ticket.id}/${crypto.randomUUID()}.${ext}`;
      const up = await supabase.storage.from("site-photos").upload(path, file, { contentType: file.type || "image/jpeg" });
      if (up.error) { setErr(up.error.message); continue; }
      const ins = await supabase.from("media").insert({ bucket: "site-photos", path, property_id: ticket.property_id, ticket_id: ticket.id, phase, uploaded_by: user?.id });
      if (ins.error) { setErr(ins.error.message); continue; }
      ok++;
    }
    setBusy(false);
    if (ok) { setMsg(ok + (ok === 1 ? " photo uploaded." : " photos uploaded.")); router.refresh(); }
  }

  return (
    <div className="space-y-3">
      {err && <p className="err" role="alert">{err}</p>}
      {msg && <p className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">{msg}</p>}

      {checklist.length > 0 && (
        <section className="card">
          <h2 className="mb-2 font-medium">Checklist</h2>
          <ul className="space-y-2">
            {checklist.map((c, i) => (
              <li key={i}><label className="flex items-center gap-3 text-sm"><input type="checkbox" className="h-5 w-5" checked={c.done} disabled={closed} onChange={() => toggle(i)} />{c.text}</label></li>
            ))}
          </ul>
        </section>
      )}

      <section className="card space-y-3">
        <h2 className="font-medium">Status: {ticket.status.replace("_", " ")}</h2>
        {!closed && (
          <>
            <div><label className="label" htmlFor="parts">Parts needed</label><input id="parts" className="input" value={parts} onChange={(e) => setParts(e.target.value)} placeholder="Only if you must come back with parts" /></div>
            <div><label className="label" htmlFor="notes">Work notes</label><textarea id="notes" className="input min-h-24" value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {(ticket.status === "assigned" || ticket.status === "parts_needed") && <button className="btn" disabled={busy} onClick={() => setStatus("on_site")}>I am on site</button>}
              {ticket.status === "on_site" && <button className="btn-ghost" disabled={busy || !parts.trim()} onClick={() => setStatus("parts_needed")}>Need parts</button>}
              {(ticket.status === "on_site" || ticket.status === "parts_needed") && <button className="btn" disabled={busy} onClick={() => setStatus("completed")}>Mark completed</button>}
            </div>
          </>
        )}
        {closed && ticket.completion_notes && <p className="text-sm">{ticket.completion_notes}</p>}
      </section>

      <section className="card space-y-3">
        <h2 className="font-medium">Photos</h2>
        {!closed && (
          <div className="flex flex-wrap items-end gap-2">
            <div><label className="label" htmlFor="phase">Type</label>
              <select id="phase" className="input w-auto" value={phase} onChange={(e) => setPhase(e.target.value as Phase)}>
                <option value="before">Before</option><option value="during">During</option><option value="after">After</option><option value="defect">Defect</option>
              </select></div>
            <label className="btn cursor-pointer">
              {busy ? "Uploading…" : "Take or add photos"}
              <input type="file" accept="image/*" capture="environment" multiple className="sr-only" disabled={busy} onChange={(e) => { upload(e.target.files); e.target.value = ""; }} />
            </label>
          </div>
        )}
        <div className="grid grid-cols-3 gap-2">
          {photos.map((p) => (
            <a key={p.id} href={p.url} target="_blank" rel="noreferrer" className="relative block overflow-hidden rounded-lg bg-slate-100">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.url} alt={p.phase + " photo"} className="aspect-square w-full object-cover" />
              <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1.5 text-[10px] text-white">{p.phase}</span>
            </a>
          ))}
        </div>
        {!photos.length && <p className="text-sm text-slate-500">No photos yet.</p>}
      </section>
    </div>
  );
}
