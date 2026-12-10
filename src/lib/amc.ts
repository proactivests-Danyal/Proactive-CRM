export function amcState(a: { status: string; end_date: string }): { label: string; tone: "ok" | "warn" | "bad" | "plain" } {
  const today = new Date().toISOString().slice(0, 10);
  if (a.status === "active") {
    if (a.end_date < today) return { label: "Ended, not renewed", tone: "bad" };
    const days = Math.round((new Date(a.end_date).getTime() - new Date(today).getTime()) / 86400000);
    if (days <= 60) return { label: `Renews in ${days}d`, tone: "warn" };
    return { label: "Active", tone: "ok" };
  }
  return { label: a.status[0].toUpperCase() + a.status.slice(1), tone: "plain" };
}

export const AMC_TONE = { ok: "bg-green-100 text-green-800", warn: "bg-amber-100 text-amber-800", bad: "bg-red-100 text-red-700", plain: "bg-slate-100 text-slate-700" };
