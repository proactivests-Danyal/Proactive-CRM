import { requireMe } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { canEditDeals, canSeeMoney } from "@/lib/roles";
import type { Client, Deal, Property } from "@/lib/types";
import { PipelineBoard } from "./PipelineBoard";
import { createDeal } from "./actions";
import { SubmitButton } from "@/components/SubmitButton";

export default async function PipelinePage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const me = await requireMe();
  const { error } = await searchParams;
  const supabase = await createClient();
  const [deals, clients, props, boq] = await Promise.all([
    supabase.from("deals").select("id,title,client_id,property_id,stage,estimated_value,lost_reason,created_at").order("created_at", { ascending: false }),
    supabase.from("clients").select("id,name,kind,phone,email").order("name"),
    supabase.from("properties").select("id,label,type,community,building_rules,access_notes,noc_status").order("label"),
    supabase.from("boq_totals").select("deal_id,subtotal"),
  ]);
  const edit = canEditDeals(me.role);
  const subtotals: Record<string, number> = {};
  (boq.data ?? []).forEach((b: { deal_id: string; subtotal: number }) => { subtotals[b.deal_id] = Number(b.subtotal); });

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold text-navy-800">Fitout pipeline</h1>
      {error && <p className="err">{error}</p>}
      {edit && (
        <form action={createDeal} className="card grid gap-3 sm:grid-cols-5">
          <div className="sm:col-span-2"><label className="label" htmlFor="title">Project</label><input className="input" id="title" name="title" required placeholder="e.g. Villa 12 kitchen and majlis" /></div>
          <div><label className="label" htmlFor="client_id">Client</label>
            <select className="input" id="client_id" name="client_id" required defaultValue="">
              <option value="" disabled>Choose…</option>
              {(clients.data ?? []).map((c: Client) => (<option key={c.id} value={c.id}>{c.name}</option>))}
            </select></div>
          <div><label className="label" htmlFor="property_id">Property</label>
            <select className="input" id="property_id" name="property_id" defaultValue="">
              <option value="">Not known yet</option>
              {(props.data ?? []).map((p: Property) => (<option key={p.id} value={p.id}>{p.label}</option>))}
            </select></div>
          <div className="flex items-end"><SubmitButton>Add deal</SubmitButton></div>
        </form>
      )}
      {!(clients.data ?? []).length && edit && <p className="text-sm text-slate-500">Add a client on the Clients page first.</p>}
      <PipelineBoard
        initialDeals={(deals.data ?? []) as Deal[]}
        clients={(clients.data ?? []) as Client[]}
        properties={(props.data ?? []) as Property[]}
        subtotals={subtotals}
        canEdit={edit}
        showMoney={canSeeMoney(me.role) || me.role === "project_manager"}
      />
    </div>
  );
}
