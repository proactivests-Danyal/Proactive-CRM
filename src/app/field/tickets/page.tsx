import Link from "next/link";
import { requireMe } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { woNo, type Priority, type Ticket } from "@/lib/types";

const PRIORITY_CLASS: Record<Priority, string> = {
  emergency: "bg-red-100 text-red-700", urgent: "bg-amber-100 text-amber-800", normal: "bg-slate-100 text-slate-700", low: "bg-slate-50 text-slate-500",
};

export default async function FieldTickets() {
  await requireMe(["technician"]);
  const supabase = await createClient();
  // RLS returns only tickets assigned to this technician.
  const { data } = await supabase.from("maintenance_tickets")
    .select("id,ticket_no,title,priority,status,property_id,response_due,resolve_due,on_site_at,reported_at")
    .order("status").order("reported_at", { ascending: false });
  const tickets = (data ?? []) as Pick<Ticket, "id" | "ticket_no" | "title" | "priority" | "status" | "property_id" | "response_due" | "resolve_due" | "on_site_at" | "reported_at">[];
  const { data: props } = await supabase.from("properties").select("id,label");
  const pname = Object.fromEntries((props ?? []).map((p: { id: string; label: string }) => [p.id, p.label]));
  const open = tickets.filter((t) => t.status !== "completed");
  const done = tickets.filter((t) => t.status === "completed").slice(0, 10);

  const Row = ({ t }: { t: (typeof tickets)[number] }) => {
    const due = t.on_site_at ? t.resolve_due : t.response_due;
    const late = t.status !== "completed" && due && new Date(due).getTime() < Date.now();
    return (
      <Link href={`/field/tickets/${t.id}`} className="card block active:bg-slate-50">
        <div className="flex items-center justify-between"><span className="text-xs text-slate-500">{woNo(t.ticket_no)}</span><span className={"badge " + PRIORITY_CLASS[t.priority]}>{t.priority}</span></div>
        <p className="mt-1 font-medium">{t.title}</p>
        <p className="text-sm text-slate-500">{pname[t.property_id] ?? ""}</p>
        <p className="mt-1 text-xs"><span className="badge">{t.status.replace("_", " ")}</span>{late && <span className="ml-2 font-medium text-red-600">Overdue</span>}</p>
      </Link>
    );
  };

  return (
    <div className="space-y-3">
      <h1 className="text-xl font-semibold text-navy-800">My tickets</h1>
      {open.length ? open.map((t) => <Row key={t.id} t={t} />) : <p className="card text-sm text-slate-500">No open tickets assigned to you.</p>}
      {done.length > 0 && (<><h2 className="pt-2 text-sm font-medium text-slate-500">Recently completed</h2>{done.map((t) => <Row key={t.id} t={t} />)}</>)}
    </div>
  );
}
