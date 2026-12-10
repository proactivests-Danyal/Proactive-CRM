import Link from "next/link";
import { notFound } from "next/navigation";
import { requireMe } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { woNo, type Property, type Ticket } from "@/lib/types";
import { TicketWork } from "./TicketWork";

export default async function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  await requireMe(["technician"]);
  const { id } = await params;
  const supabase = await createClient();
  const { data: t } = await supabase.from("maintenance_tickets").select("*").eq("id", id).maybeSingle();
  if (!t) notFound();
  const ticket = t as Ticket;
  const { data: p } = await supabase.from("properties").select("id,label,type,community,building_rules,access_notes,noc_status").eq("id", ticket.property_id).maybeSingle();
  const prop = p as Property | null;

  const { data: media } = await supabase.from("media").select("id,path,phase,created_at").eq("ticket_id", id).order("created_at", { ascending: false });
  const paths = (media ?? []).map((m: { path: string }) => m.path);
  const signed = paths.length ? await supabase.storage.from("site-photos").createSignedUrls(paths, 3600) : { data: [] as { path: string | null; signedUrl: string }[] };
  const urlByPath = Object.fromEntries((signed.data ?? []).map((s) => [s.path ?? "", s.signedUrl]));
  const photos = (media ?? []).map((m: { id: string; path: string; phase: string }) => ({ id: m.id, phase: m.phase, url: urlByPath[m.path] ?? "" })).filter((m) => m.url);

  return (
    <div className="space-y-3">
      <Link href="/field/tickets" className="text-sm text-navy-600">← My tickets</Link>
      <div className="card space-y-1">
        <p className="text-xs text-slate-500">{woNo(ticket.ticket_no)} · {ticket.priority}</p>
        <h1 className="text-lg font-semibold">{ticket.title}</h1>
        {ticket.description && <p className="text-sm">{ticket.description}</p>}
        <p className="pt-1 text-sm font-medium">{prop?.label}</p>
        {prop?.community && <p className="text-sm text-slate-500">{prop.community}</p>}
        {ticket.contact_name && (
          <p className="text-sm">Contact: {ticket.contact_name}{ticket.contact_phone && <> · <a className="text-navy-600 underline" href={"tel:" + ticket.contact_phone.replace(/[^+\d]/g, "")}>{ticket.contact_phone}</a></>}</p>
        )}
        {prop?.access_notes && <p className="text-sm text-slate-600">Access: {prop.access_notes}</p>}
        {prop?.building_rules && <p className="text-sm text-slate-600">Building rules: {prop.building_rules}</p>}
        {prop && prop.noc_status !== "not_required" && <p className="text-sm text-slate-600">NOC: {prop.noc_status.replace("_", " ")}</p>}
      </div>
      <TicketWork ticket={ticket} photos={photos} />
    </div>
  );
}
