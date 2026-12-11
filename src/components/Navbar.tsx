import { signOut } from "@/app/login/actions";
import { NavLinks } from "./NavLinks";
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
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 px-4 pt-2 sm:flex-nowrap sm:gap-x-4 sm:py-2">
        <span className="text-sm font-semibold tracking-wide">Proactive</span>
        <span className="ml-auto hidden text-xs text-slate-300 sm:order-3 sm:ml-0 sm:inline">{name} · {ROLE_LABEL[role]}</span>
        <form action={signOut} className="ml-auto sm:order-4 sm:ml-0">
          <button type="submit" className="rounded-md border border-slate-500 px-3 py-1.5 text-sm hover:bg-navy-700">Sign out</button>
        </form>
        <nav aria-label="Main" className="-mx-4 mt-1 flex w-[calc(100%+2rem)] gap-1 overflow-x-auto px-4 pb-2 text-sm [scrollbar-width:none] sm:order-2 sm:mx-0 sm:mt-0 sm:w-auto sm:flex-1 sm:pb-0 [&::-webkit-scrollbar]:hidden">
          <NavLinks links={LINKS.filter((l) => l.roles.includes(role)).map(({ href, label }) => ({ href, label }))} />
        </nav>
      </div>
    </header>
  );
}
