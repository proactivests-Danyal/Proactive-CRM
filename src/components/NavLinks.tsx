"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavLinks({ links }: { links: { href: string; label: string }[] }) {
  const path = usePathname() ?? "";
  return (
    <>
      {links.map((l) => {
        const on = path === l.href || path.startsWith(l.href + "/");
        return (
          <Link key={l.href} href={l.href} aria-current={on ? "page" : undefined}
            className={"shrink-0 rounded-md px-3 py-2 text-slate-200 hover:bg-navy-700 hover:text-white sm:py-1.5 " + (on ? "bg-navy-700 text-white" : "")}>
            {l.label}
          </Link>
        );
      })}
    </>
  );
}
