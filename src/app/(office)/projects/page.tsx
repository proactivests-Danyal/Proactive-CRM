import Link from "next/link";
import { requireMe } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { aed } from "@/lib/types";

const STATUS_LABEL: Record<string, string> = { planned: "Planned", in_progress: "In progress", snagging: "Snagging", handed_over: "Handed over", on_hold: "On hold", cancelled: "Cancelled" };

export default async function ProjectsPage() {
  await requireMe();
  const supabase = await createClient();
  const [{ data: projects }, { data: clients }, { data: staff }] = await Promise.all([
    supabase.from("projects").select("id,name,client_id,status,contract_value,pm_id,start_date,end_date,created_at").order("created_at", { ascending: false }),
    supabase.from("clients").select("id,name"),
    supabase.from("profiles").select("id,full_name"),
  ]);
  const cname = Object.fromEntries((clients ?? []).map((c: { id: string; name: string }) => [c.id, c.name]));
  const sname = Object.fromEntries((staff ?? []).map((p: { id: string; full_name: string }) => [p.id, p.full_name]));
  const rows = (projects ?? []) as { id: string; name: string; client_id: string; status: string; contract_value: number; pm_id: string | null; start_date: string | null; end_date: string | null }[];

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold text-navy-800">Projects</h1>
      <p className="text-sm text-slate-500">Projects are created automatically when a deal is marked Won on the Pipeline.</p>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-slate-500"><th className="py-1">Project</th><th>Client</th><th>Status</th><th>PM</th><th>Dates</th><th className="text-right">Contract (ex VAT)</th></tr></thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id} className="border-t">
                <td className="py-2"><Link className="text-navy-600 underline" href={`/projects/${p.id}`}>{p.name}</Link></td>
                <td>{cname[p.client_id] ?? ""}</td>
                <td><span className="badge">{STATUS_LABEL[p.status] ?? p.status}</span></td>
                <td>{p.pm_id ? sname[p.pm_id] ?? "" : <span className="text-slate-400">Unassigned</span>}</td>
                <td className="whitespace-nowrap">{p.start_date ?? "–"} to {p.end_date ?? "–"}</td>
                <td className="text-right">{aed(Number(p.contract_value))}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={6} className="py-4 text-slate-500">No projects yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
