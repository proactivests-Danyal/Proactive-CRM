import Link from "next/link";
import { signOut } from "@/app/login/actions";
import { ROLE_LABEL, type Role } from "@/lib/roles";

const LINKS: { href: string; label: string; roles: Role[] }[] = [
  { href: "/dashboard", label: "Dashboard", roles: ["admin", "estimator", "project_manager"] },
  { href: "/pipeline", label: "Pipeline", roles: ["admin", "estimator", "project_manager"] },
  { href: "/projects", label: "Projects", roles: ["admin", "estimator", "project_manager"] },
  { href: "/amc", label: "AMC", roles: ["admin", "estimator", "project_manager"] },
  { href: "/dispatch", label: "Dispatch", roles: ["admin", "estimator", "project_manager"] },
  { href: "/clients", label: "Clients", roles: ["admin", "estimator", "project_manager"] },
  { href: "/admin/staff", label: "Staff", roles: ["admin"] },
  { href: "/field/tickets", label: "My tickets", roles: ["technician"] },
  { href: "/account", label: "Account", roles: ["admin", "estimator", "project_manager", "technician"] },
];

export function Navbar({ role, name }: { role: Role; name: string }) {
  return (
    <header className="sticky top-0 z-20 bg-navy-900 text-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2">
        <span className="text-sm font-semibold tracking-wide">Proactive</span>
        <nav className="flex flex-1 flex-wrap gap-1 text-sm">
          {LINKS.filter((l) => l.roles.includes(role)).map((l) => (
            <Link key={l.href} href={l.href} className="rounded-md px-3 py-1.5 text-slate-200 hover:bg-navy-700 hover:text-white">
              {l.label}
            </Link>
          ))}
        </nav>
        <span className="hidden text-xs text-slate-300 sm:inline">{name} · {ROLE_LABEL[role]}</span>
        <form action={signOut}>
          <button type="submit" className="rounded-md border border-slate-500 px-3 py-1.5 text-sm hover:bg-navy-700">Sign out</button>
        </form>
      </div>
    </header>
  );
}
