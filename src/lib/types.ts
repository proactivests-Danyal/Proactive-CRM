export type DealStage = "inquiry" | "site_survey" | "boq_sent" | "negotiation" | "won" | "lost";
export const DEAL_STAGES: { key: DealStage; label: string }[] = [
  { key: "inquiry", label: "Inquiry" },
  { key: "site_survey", label: "Site survey" },
  { key: "boq_sent", label: "BOQ sent" },
  { key: "negotiation", label: "Negotiation" },
  { key: "won", label: "Won" },
  { key: "lost", label: "Lost" },
];

export type TicketStatus = "logged" | "assigned" | "on_site" | "parts_needed" | "completed";
export const TICKET_COLUMNS: { key: TicketStatus; label: string }[] = [
  { key: "logged", label: "Logged" },
  { key: "assigned", label: "Assigned" },
  { key: "on_site", label: "On-site" },
  { key: "parts_needed", label: "Parts needed" },
  { key: "completed", label: "Completed" },
];

export type Priority = "emergency" | "urgent" | "normal" | "low";

export interface Deal {
  id: string;
  title: string;
  client_id: string;
  property_id: string | null;
  stage: DealStage;
  estimated_value: number;
  lost_reason: string | null;
  created_at: string;
}
export interface Client { id: string; name: string; kind: string; phone: string | null; email: string | null }
export interface Property { id: string; label: string; type: string; community: string | null; building_rules: string | null; access_notes: string | null; noc_status: string }
export interface Ticket {
  id: string;
  ticket_no: number;
  title: string;
  description: string | null;
  priority: Priority;
  status: TicketStatus;
  property_id: string;
  assigned_to: string | null;
  contact_name: string | null;
  contact_phone: string | null;
  response_due: string | null;
  resolve_due: string | null;
  on_site_at: string | null;
  completed_at: string | null;
  parts_note: string | null;
  completion_notes: string | null;
  checklist: { text: string; done: boolean }[];
  reported_at: string;
}
export interface Profile { id: string; role: import("./roles").Role; full_name: string; phone: string | null; active: boolean }

export const woNo = (n: number) => "WO-" + String(n).padStart(4, "0");
export const aed = (n: number) => "AED " + Math.round(n).toLocaleString("en-US");
