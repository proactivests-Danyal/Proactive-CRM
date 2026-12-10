import { Navbar } from "@/components/Navbar";
import { requireMe } from "@/lib/session";

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const me = await requireMe();
  return (
    <>
      <Navbar role={me.role} name={me.fullName} />
      <main className="mx-auto max-w-md px-4 py-6">{children}</main>
    </>
  );
}
