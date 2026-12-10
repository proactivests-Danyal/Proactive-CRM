import { requireMe } from "@/lib/session";
import { ROLE_LABEL } from "@/lib/roles";
import { SubmitButton } from "@/components/SubmitButton";
import { changePassword } from "./actions";

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const me = await requireMe();
  const { error, ok } = await searchParams;
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-navy-800">Your account</h1>
        <p className="text-sm text-slate-500">{me.fullName} · {me.email} · {ROLE_LABEL[me.role]}</p>
      </div>
      {error && <p className="err" role="alert">{error}</p>}
      {ok && <p className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">{ok}</p>}
      <form action={changePassword} className="card space-y-3">
        <h2 className="font-medium">Change password</h2>
        <div><label className="label" htmlFor="current">Current password</label><input className="input" id="current" name="current" type="password" autoComplete="current-password" required /></div>
        <div><label className="label" htmlFor="next">New password (at least 10 characters)</label><input className="input" id="next" name="next" type="password" autoComplete="new-password" minLength={10} required /></div>
        <div><label className="label" htmlFor="again">New password again</label><input className="input" id="again" name="again" type="password" autoComplete="new-password" minLength={10} required /></div>
        <SubmitButton>Change password</SubmitButton>
      </form>
    </div>
  );
}
