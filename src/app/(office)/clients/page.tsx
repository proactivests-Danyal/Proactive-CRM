import { requireMe } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { addClient, addProperty } from "./actions";
import { SubmitButton } from "@/components/SubmitButton";
import type { Client } from "@/lib/types";

const KINDS = ["homeowner", "landlord", "commercial_tenant", "property_manager", "developer", "other"];
const PTYPES = ["villa", "apartment", "office", "retail_unit", "warehouse", "hospitality", "other"];

export default async function ClientsPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await requireMe();
  const { error } = await searchParams;
  const supabase = await createClient();
  const [clients, props, parties] = await Promise.all([
    supabase.from("clients").select("id,name,kind,phone,email").order("name"),
    supabase.from("properties").select("id,label,type,community,noc_status").order("label"),
    supabase.from("property_parties").select("property_id,client_id,relation,to_date").is("to_date", null),
  ]);
  const cname = Object.fromEntries((clients.data ?? []).map((c: Client) => [c.id, c.name]));
  const owner: Record<string, string> = {};
  (parties.data ?? []).forEach((x: { property_id: string; client_id: string; relation: string }) => { if (x.relation === "owner") owner[x.property_id] = cname[x.client_id] ?? ""; });

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-semibold text-navy-800">Clients and properties</h1>
      {error && <p className="err">{error}</p>}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card space-y-3">
          <h2 className="font-medium">Add client</h2>
          <form action={addClient} className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2"><label className="label" htmlFor="name">Name</label><input className="input" id="name" name="name" required /></div>
            <div><label className="label" htmlFor="kind">Type</label><select className="input" id="kind" name="kind">{KINDS.map((k) => <option key={k} value={k}>{k.replace("_", " ")}</option>)}</select></div>
            <div><label className="label" htmlFor="phone">Phone</label><input className="input" id="phone" name="phone" /></div>
            <div className="sm:col-span-2"><label className="label" htmlFor="email">Email</label><input className="input" id="email" name="email" type="email" /></div>
            <div><SubmitButton>Add client</SubmitButton></div>
          </form>
          <ul className="divide-y text-sm">
            {(clients.data ?? []).map((c: Client) => (<li key={c.id} className="flex justify-between py-2"><span>{c.name}</span><span className="text-slate-500">{c.phone ?? ""}</span></li>))}
            {!(clients.data ?? []).length && <li className="py-2 text-slate-500">No clients yet.</li>}
          </ul>
        </section>

        <section className="card space-y-3">
          <h2 className="font-medium">Add property</h2>
          <form action={addProperty} className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2"><label className="label" htmlFor="label">Name</label><input className="input" id="label" name="label" required placeholder="Villa 12, Arabian Ranches" /></div>
            <div><label className="label" htmlFor="ptype">Type</label><select className="input" id="ptype" name="type">{PTYPES.map((k) => <option key={k} value={k}>{k.replace("_", " ")}</option>)}</select></div>
            <div><label className="label" htmlFor="community">Community</label><input className="input" id="community" name="community" /></div>
            <div className="sm:col-span-2"><label className="label" htmlFor="owner_id">Current owner</label>
              <select className="input" id="owner_id" name="owner_id" defaultValue=""><option value="">No owner yet</option>{(clients.data ?? []).map((c: Client) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
            <div className="sm:col-span-2"><label className="label" htmlFor="building_rules">Building rules</label><input className="input" id="building_rules" name="building_rules" placeholder="Working hours, service lift, security deposit" /></div>
            <div><SubmitButton>Add property</SubmitButton></div>
          </form>
          <ul className="divide-y text-sm">
            {(props.data ?? []).map((p: { id: string; label: string; type: string; noc_status: string }) => (<li key={p.id} className="flex justify-between py-2"><span>{p.label}</span><span className="text-slate-500">{owner[p.id] ?? "No owner"} · NOC {p.noc_status.replace("_", " ")}</span></li>))}
            {!(props.data ?? []).length && <li className="py-2 text-slate-500">No properties yet.</li>}
          </ul>
        </section>
      </div>
    </div>
  );
}
