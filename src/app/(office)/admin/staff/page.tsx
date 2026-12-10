import { requireMe } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ROLE_LABEL, type Role } from "@/lib/roles";
import type { Profile } from "@/lib/types";
import { inviteStaff, updateStaff } from "./actions";
import { SubmitButton } from "@/components/SubmitButton";

export default async function StaffPage({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const me = await requireMe(["admin"]);
  const { error, ok } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("id,role,full_name,phone,active").order("full_name");
  const people = (data ?? []) as Profile[];

  let emails: Record<string, string> = {};
  let configError = "";
  try {
    const { data: list, error: le } = await createAdminClient().auth.admin.listUsers({ page: 1, perPage: 200 });
    if (le) configError = le.message;
    emails = Object.fromEntries((list?.users ?? []).map((u) => [u.id, u.email ?? ""]));
  } catch (e) {
    configError = e instanceof Error ? e.message : "Could not reach the user service.";
  }

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-semibold text-navy-800">Staff</h1>
      {error && <p className="err">{error}</p>}
      {ok && <p className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">{ok}</p>}
      {configError && <p className="err">Adding staff is not available: {configError}. Set SUPABASE_SERVICE_ROLE_KEY on the server.</p>}

      <form action={inviteStaff} className="card grid gap-3 sm:grid-cols-6">
        <div className="sm:col-span-2"><label className="label" htmlFor="full_name">Full name</label><input className="input" id="full_name" name="full_name" required /></div>
        <div className="sm:col-span-2"><label className="label" htmlFor="email">Email</label><input className="input" id="email" name="email" type="email" required /></div>
        <div><label className="label" htmlFor="phone">Phone</label><input className="input" id="phone" name="phone" /></div>
        <div><label className="label" htmlFor="role">Role</label>
          <select className="input" id="role" name="role" defaultValue="technician">{(Object.keys(ROLE_LABEL) as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</select></div>
        <div className="sm:col-span-3"><label className="label" htmlFor="password">Temporary password (min 10 characters)</label><input className="input" id="password" name="password" type="text" minLength={10} required autoComplete="off" /></div>
        <div className="flex items-end"><SubmitButton>Create account</SubmitButton></div>
      </form>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-slate-500"><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {people.map((p) => (
              <tr key={p.id} className="border-t align-middle">
                <td className="py-2">{p.full_name}</td>
                <td>{emails[p.id] ?? ""}</td>
                <td colSpan={3}>
                  <form action={updateStaff} className="flex flex-wrap items-center gap-2">
                    <input type="hidden" name="id" value={p.id} />
                    <select name="role" defaultValue={p.role} className="input w-auto py-1" disabled={p.id === me.id} aria-label={"Role for " + p.full_name}>
                      {(Object.keys(ROLE_LABEL) as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                    </select>
                    <select name="active" defaultValue={p.active ? "yes" : "no"} className="input w-auto py-1" disabled={p.id === me.id} aria-label={"Status for " + p.full_name}>
                      <option value="yes">Active</option><option value="no">Disabled</option>
                    </select>
                    {p.id !== me.id ? <SubmitButton className="btn-ghost">Save</SubmitButton> : <span className="text-xs text-slate-500">You</span>}
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
