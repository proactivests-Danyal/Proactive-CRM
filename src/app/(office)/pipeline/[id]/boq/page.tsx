import Link from "next/link";
import { notFound } from "next/navigation";
import { requireMe } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { canEditDeals, canSeeMoney } from "@/lib/roles";
import { DEAL_STAGES, aed } from "@/lib/types";
import { SubmitButton } from "@/components/SubmitButton";
import { addLine, deleteLine, markBoqSent, saveLine } from "./actions";
import { BoqDocuments, type BoqDoc } from "./BoqDocuments";

const VAT = 0.05;
const KINDS = ["material", "labour", "subcontract", "equipment", "other"];
const UNITS = ["nos", "sqm", "sqft", "lm", "m", "set", "ls", "day", "kg"];

interface Line { id: string; section: string; description: string; kind: string; unit: string; qty: number; unit_price: number }

const money2 = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default async function BoqPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; ok?: string }> }) {
  const me = await requireMe();
  const { id } = await params;
  const { error, ok } = await searchParams;
  const supabase = await createClient();

  const { data: deal } = await supabase.from("deals").select("id,title,stage,client_id,property_id").eq("id", id).maybeSingle();
  if (!deal) notFound();
  const [{ data: client }, { data: prop }, { data: rows }] = await Promise.all([
    supabase.from("clients").select("name").eq("id", deal.client_id).maybeSingle(),
    deal.property_id ? supabase.from("properties").select("label").eq("id", deal.property_id).maybeSingle() : Promise.resolve({ data: null }),
    supabase.from("boq_items").select("id,section,description,kind,unit,qty,unit_price").eq("deal_id", id).order("sort_order").order("created_at"),
  ]);
  const lines = (rows ?? []) as Line[];

  const showCost = canSeeMoney(me.role);
  const costOf: Record<string, number> = {};
  if (showCost && lines.length) {
    const { data: costs } = await supabase.from("boq_item_costs").select("boq_item_id,unit_cost").in("boq_item_id", lines.map((l) => l.id));
    (costs ?? []).forEach((c: { boq_item_id: string; unit_cost: number }) => { costOf[c.boq_item_id] = Number(c.unit_cost); });
  }

  const { data: mediaRows } = await supabase.from("media").select("id,path,caption,created_at,uploaded_by").eq("bucket", "boq-documents").eq("deal_id", id).order("created_at", { ascending: false });
  const docPaths = (mediaRows ?? []).map((m: { path: string }) => m.path);
  const signedDocs = docPaths.length ? await supabase.storage.from("boq-documents").createSignedUrls(docPaths, 3600) : { data: [] as { path: string | null; signedUrl: string }[] };
  const docUrl = Object.fromEntries((signedDocs.data ?? []).map((x) => [x.path ?? "", x.signedUrl]));
  const docs: BoqDoc[] = (mediaRows ?? [])
    .map((m: { id: string; path: string; caption: string | null; created_at: string; uploaded_by: string | null }) => ({ id: m.id, path: m.path, name: m.caption || m.path.split("/").pop() || "Document", url: docUrl[m.path] ?? "", created_at: m.created_at, mine: m.uploaded_by === me.id }))
    .filter((d) => d.url);

  const closed = deal.stage === "won" || deal.stage === "lost";
  const edit = canEditDeals(me.role) && !closed;
  const stageLabel = DEAL_STAGES.find((s) => s.key === deal.stage)?.label ?? deal.stage;

  const sections: string[] = [];
  lines.forEach((l) => { if (!sections.includes(l.section)) sections.push(l.section); });

  const amount = (l: Line) => Number(l.qty) * Number(l.unit_price);
  const subtotal = lines.reduce((s, l) => s + amount(l), 0);
  const vat = subtotal * VAT;
  const costTotal = lines.reduce((s, l) => s + Number(l.qty) * (costOf[l.id] ?? 0), 0);
  const costed = lines.filter((l) => costOf[l.id] !== undefined).length;
  const margin = subtotal - costTotal;

  return (
    <div className="space-y-4">
      <Link href="/pipeline" className="text-sm text-navy-600">← Pipeline</Link>
      <div>
        <h1 className="text-xl font-semibold text-navy-800">BOQ: {deal.title}</h1>
        <p className="text-sm text-slate-500">{client?.name}{prop?.label ? " · " + prop.label : ""} · <span className="badge">{stageLabel}</span></p>
      </div>
      {error && <p className="err" role="alert">{error}</p>}
      {ok && <p className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">{ok}</p>}
      {closed && <p className="rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-700">This deal is {stageLabel.toLowerCase()}, so the BOQ is locked. Raise changes as variations on the project.</p>}

      {edit && (
        <form action={addLine} className="card grid gap-3 sm:grid-cols-12">
          <input type="hidden" name="deal_id" value={id} />
          <div className="sm:col-span-3"><label className="label" htmlFor="section">Section</label>
            <input className="input" id="section" name="section" list="sections" placeholder="e.g. Kitchen" />
            <datalist id="sections">{sections.map((s) => <option key={s} value={s} />)}</datalist></div>
          <div className="sm:col-span-5"><label className="label" htmlFor="description">Description</label><input className="input" id="description" name="description" required /></div>
          <div className="sm:col-span-2"><label className="label" htmlFor="kind">Type</label><select className="input" id="kind" name="kind">{KINDS.map((k) => <option key={k} value={k}>{k}</option>)}</select></div>
          <div className="sm:col-span-2"><label className="label" htmlFor="unit">Unit</label><select className="input" id="unit" name="unit">{UNITS.map((u) => <option key={u}>{u}</option>)}</select></div>
          <div className="sm:col-span-2"><label className="label" htmlFor="qty">Quantity</label><input className="input" id="qty" name="qty" inputMode="decimal" required defaultValue="1" /></div>
          <div className="sm:col-span-2"><label className="label" htmlFor="unit_price">Rate (AED)</label><input className="input" id="unit_price" name="unit_price" inputMode="decimal" required /></div>
          {showCost && <div className="sm:col-span-2"><label className="label" htmlFor="unit_cost">Cost per unit</label><input className="input" id="unit_cost" name="unit_cost" inputMode="decimal" placeholder="Internal" /></div>}
          <div className="flex items-end sm:col-span-2"><SubmitButton>Add line</SubmitButton></div>
        </form>
      )}

      {lines.length === 0 && <p className="card text-sm text-slate-500">No lines yet.</p>}

      {sections.map((sec, si) => {
        const secLines = lines.filter((l) => l.section === sec);
        return (
          <section key={sec} className="card space-y-2">
            <div className="flex items-baseline justify-between"><h2 className="font-medium">{si + 1}. {sec}</h2><span className="text-sm text-slate-500">{aed(secLines.reduce((s, l) => s + amount(l), 0))}</span></div>
            <div className="divide-y">
              {secLines.map((l, n) => (
                edit ? (
                  <form key={l.id} action={saveLine} className="grid gap-2 py-2 sm:grid-cols-12 sm:items-end">
                    <input type="hidden" name="deal_id" value={id} /><input type="hidden" name="id" value={l.id} />
                    <input type="hidden" name="section" value={l.section} />
                    <span className="text-xs text-slate-400 sm:col-span-1">{si + 1}.{n + 1}</span>
                    <input className="input sm:col-span-4" name="description" defaultValue={l.description} aria-label="Description" required />
                    <select className="input sm:col-span-1" name="kind" defaultValue={l.kind} aria-label="Type">{KINDS.map((k) => <option key={k} value={k}>{k}</option>)}</select>
                    <select className="input sm:col-span-1" name="unit" defaultValue={l.unit} aria-label="Unit">{[...new Set([...UNITS, l.unit])].map((u) => <option key={u}>{u}</option>)}</select>
                    <input className="input sm:col-span-1" name="qty" inputMode="decimal" defaultValue={String(Number(l.qty))} aria-label="Quantity" required />
                    <input className="input sm:col-span-1" name="unit_price" inputMode="decimal" defaultValue={String(Number(l.unit_price))} aria-label="Rate" required />
                    {showCost && <input className="input sm:col-span-1" name="unit_cost" inputMode="decimal" defaultValue={costOf[l.id] !== undefined ? String(costOf[l.id]) : ""} aria-label="Cost per unit" placeholder="Cost" />}
                    <div className="flex gap-1 sm:col-span-2"><button className="btn-ghost" type="submit">Save</button><button className="btn-ghost" type="submit" formAction={deleteLine} aria-label={"Remove " + l.description}>Remove</button></div>
                  </form>
                ) : (
                  <div key={l.id} className="grid grid-cols-12 gap-2 py-2 text-sm">
                    <span className="col-span-1 text-xs text-slate-400">{si + 1}.{n + 1}</span>
                    <span className="col-span-11 sm:col-span-5">{l.description}</span>
                    <span className="col-span-4 sm:col-span-2 text-slate-500">{Number(l.qty)} {l.unit}</span>
                    <span className="col-span-4 sm:col-span-2 text-right">{money2(Number(l.unit_price))}</span>
                    <span className="col-span-4 sm:col-span-2 text-right font-medium">{money2(amount(l))}</span>
                  </div>
                )
              ))}
            </div>
          </section>
        );
      })}

      <section className="card ml-auto max-w-sm space-y-1 text-sm">
        <div className="flex justify-between"><span>Subtotal</span><span>AED {money2(subtotal)}</span></div>
        <div className="flex justify-between"><span>VAT 5%</span><span>AED {money2(vat)}</span></div>
        <div className="flex justify-between border-t pt-1 text-base font-semibold"><span>Total</span><span>AED {money2(subtotal + vat)}</span></div>
        {showCost && lines.length > 0 && (
          <p className="border-t pt-2 text-xs text-slate-500">
            Internal: cost AED {money2(costTotal)}, margin AED {money2(margin)}{subtotal ? " (" + ((100 * margin) / subtotal).toFixed(1) + "%)" : ""}
            {costed < lines.length ? `. ${lines.length - costed} of ${lines.length} lines have no cost yet, so the margin is overstated.` : "."}
          </p>
        )}
      </section>

      <BoqDocuments dealId={id} docs={docs} canUpload={canEditDeals(me.role)} isAdmin={me.role === "admin"} />

      {edit && lines.length > 0 && (deal.stage === "inquiry" || deal.stage === "site_survey") && (
        <form action={markBoqSent} className="flex justify-end"><input type="hidden" name="deal_id" value={id} /><SubmitButton>Mark BOQ as sent</SubmitButton></form>
      )}
    </div>
  );
}
