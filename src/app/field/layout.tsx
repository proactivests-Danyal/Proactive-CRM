import { Navbar } from "@/components/Navbar";
import { requireMe } from "@/lib/session";

export default async function FieldLayout({ children }: { children: React.ReactNode }) {
  const me = await requireMe(["technician"]);
  return (
    <>
      <Navbar role={me.role} name={me.fullName} />
      <main className="mx-auto max-w-2xl px-4 py-4">{children}</main>
    </>
  );
}
