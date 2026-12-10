"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export interface BoqDoc { id: string; path: string; name: string; url: string; created_at: string; mine: boolean }

const MAX_BYTES = 25 * 1024 * 1024;
const ALLOWED = [
  "application/pdf", "text/csv", "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
];

export function BoqDocuments({ dealId, docs, canUpload, isAdmin }: { dealId: string; docs: BoqDoc[]; canUpload: boolean; isAdmin: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true); setErr(""); setMsg("");
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    let ok = 0;
    for (const file of Array.from(files)) {
      if (file.size > MAX_BYTES) { setErr(`${file.name} is larger than 25 MB.`); continue; }
      if (file.type && !ALLOWED.includes(file.type)) { setErr(`${file.name}: only PDF, Excel and CSV files are accepted.`); continue; }
      const safe = file.name.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(-80);
      const path = `${dealId}/${Date.now()}-${safe}`;
      const up = await supabase.storage.from("boq-documents").upload(path, file, { contentType: file.type || undefined });
      if (up.error) { setErr(up.error.message); continue; }
      const ins = await supabase.from("media").insert({ bucket: "boq-documents", path, deal_id: dealId, phase: "document", caption: file.name, uploaded_by: user?.id });
      if (ins.error) {
        await supabase.storage.from("boq-documents").remove([path]);   // do not leave an unlisted file behind
        setErr(ins.error.message);
        continue;
      }
      ok++;
    }
    setBusy(false);
    if (ok) { setMsg(ok + (ok === 1 ? " document uploaded." : " documents uploaded.")); router.refresh(); }
  }

  async function remove(d: BoqDoc) {
    setBusy(true); setErr(""); setMsg("");
    const supabase = createClient();
    const del = await supabase.from("media").delete().eq("id", d.id).select("id");
    if (del.error || !del.data?.length) {
      setBusy(false);
      setErr(del.error?.message ?? "Only an admin or the person who uploaded it can remove this document.");
      return;
    }
    await supabase.storage.from("boq-documents").remove([d.path]);
    setBusy(false);
    setMsg("Document removed.");
    router.refresh();
  }

  return (
    <section className="card space-y-3">
      <h2 className="font-medium">Documents</h2>
      <p className="text-xs text-slate-500">Quotation PDFs, supplier quotes and priced spreadsheets for this deal. PDF, Excel or CSV, up to 25 MB each. Only the office can open them.</p>
      {err && <p className="err" role="alert">{err}</p>}
      {msg && <p className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">{msg}</p>}
      <ul className="divide-y text-sm">
        {docs.map((d) => (
          <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span><a className="text-navy-600 underline" href={d.url} target="_blank" rel="noreferrer">{d.name}</a> <span className="text-xs text-slate-500">{d.created_at.slice(0, 10)}</span></span>
            {(isAdmin || d.mine) && <button className="btn-ghost" disabled={busy} onClick={() => remove(d)} aria-label={"Remove " + d.name}>Remove</button>}
          </li>
        ))}
        {!docs.length && <li className="py-2 text-slate-500">No documents yet.</li>}
      </ul>
      {canUpload && (
        <label className="btn cursor-pointer">
          {busy ? "Working…" : "Upload documents"}
          <input type="file" multiple className="sr-only" disabled={busy} accept=".pdf,.xlsx,.xls,.csv" onChange={(e) => { upload(e.target.files); e.target.value = ""; }} />
        </label>
      )}
    </section>
  );
}
