import { Navbar } from "@/components/Navbar";
import { requireMe } from "@/lib/session";

export default async function OfficeLayout({ children }: { children: React.ReactNode }) {
  const me = await requireMe(["admin", "estimator", "project_manager"]);
  return (
    <>
      <Navbar role={me.role} name={me.fullName} />
      <main className="mx-auto max-w-7xl px-4 py-5">{children}</main>
    </>
  );
}
