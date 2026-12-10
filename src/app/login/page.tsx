import { signIn } from "./actions";
import { SubmitButton } from "@/components/SubmitButton";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <main className="flex min-h-screen items-center justify-center bg-navy-900 px-4">
      <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl sm:p-8">
        <p className="text-xs font-medium uppercase tracking-widest text-slate-500">Proactive Renovations &amp; Fitouts</p>
        <h1 className="mt-1 text-2xl font-semibold text-navy-800">Sign in</h1>
        {error && <p className="err mt-4" role="alert">{error}</p>}
        <form action={signIn} className="mt-5 space-y-4">
          <div>
            <label className="label" htmlFor="email">Email</label>
            <input className="input" id="email" name="email" type="email" autoComplete="username" required />
          </div>
          <div>
            <label className="label" htmlFor="password">Password</label>
            <input className="input" id="password" name="password" type="password" autoComplete="current-password" required />
          </div>
          <SubmitButton className="btn w-full">Sign in</SubmitButton>
        </form>
        <p className="mt-5 text-xs text-slate-500">Accounts are created by an administrator. There is no self-registration.</p>
      </div>
    </main>
  );
}
