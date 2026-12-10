import { requireMe } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { canDispatch } from "@/lib/roles";
import type { Profile, Property, Ticket } from "@/lib/types";
import { DispatchBoard } from "./DispatchBoard";
import { createTicket } from "./actions";
import { SubmitButton } from "@/components/SubmitButton";

export default async function DispatchPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const me = await requireMe();
  const { error } = await searchParams;
  const supabase = await createClient();
  const [tickets, props, techs] = await Promise.all([
    supabase.from("maintenance_tickets").select("id,ticket_no,title,description,priority,status,property_id,assigned_to,contact_name,contact_phone,response_due,resolve_due,on_site_at,completed_at,parts_note,completion_notes,checklist,reported_at").order("reported_at", { ascending: false }).limit(300),
    supabase.from("properties").select("id,label").order("label"),
    supabase.from("profiles").select("id,full_name,role,phone,active").eq("role", "technician").eq("active", true).order("full_name"),
  ]);
  const edit = canDispatch(me.role);
  const properties = (props.data ?? []) as Pick<Property, "id" | "label">[];
  const technicians = (techs.data ?? []) as Profile[];

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold text-navy-800">Maintenance dispatch</h1>
      {error && <p className="err">{error}</p>}
      {edit && (
        <form action={createTicket} className="card grid gap-3 sm:grid-cols-6">
          <div className="sm:col-span-2"><label className="label" htmlFor="title">Problem</label><input className="input" id="title" name="title" required placeholder="e.g. Kitchen tap leaking" /></div>
          <div><label className="label" htmlFor="property_id">Property</label>
            <select className="input" id="property_id" name="property_id" required defaultValue=""><option value="" disabled>Choose…</option>{properties.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select></div>
          <div><label className="label" htmlFor="priority">Priority</label>
            <select className="input" id="priority" name="priority" defaultValue="normal"><option value="emergency">Emergency</option><option value="urgent">Urgent</option><option value="normal">Normal</option><option value="low">Low</option></select></div>
          <div><label className="label" htmlFor="assigned_to">Assign to</label>
            <select className="input" id="assigned_to" name="assigned_to" defaultValue=""><option value="">Unassigned</option>{technicians.map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}</select></div>
          <div className="flex items-end"><SubmitButton>Log ticket</SubmitButton></div>
          <div className="sm:col-span-3"><label className="label" htmlFor="contact_name">Site contact</label><input className="input" id="contact_name" name="contact_name" /></div>
          <div className="sm:col-span-3"><label className="label" htmlFor="contact_phone">Contact phone</label><input className="input" id="contact_phone" name="contact_phone" /></div>
        </form>
      )}
      <DispatchBoard
        initialTickets={(tickets.data ?? []) as Ticket[]}
        properties={properties}
        technicians={technicians}
        canEdit={edit}
      />
    </div>
  );
}
