import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { canAccess, homeFor, type Role } from "@/lib/roles";

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(list: { name: string; value: string; options: CookieOptions }[]) {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  const path = request.nextUrl.pathname;
  const go = (to: string, error?: string) => {
    const url = request.nextUrl.clone();
    url.pathname = to;
    url.search = error ? "?error=" + encodeURIComponent(error) : "";
    const r = NextResponse.redirect(url);
    response.cookies.getAll().forEach((c) => r.cookies.set(c));   // keep refreshed session cookies
    return r;
  };

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return path === "/login" ? response : go("/login");

  const { data: profile } = await supabase.from("profiles").select("role, active").eq("id", user.id).single();
  if (!profile || !profile.active) {
    await supabase.auth.signOut();
    return go("/login", "Your account is not active. Ask an admin.");
  }
  const role = profile.role as Role;
  if (path === "/" || path === "/login") return go(homeFor(role));
  if (!canAccess(role, path)) return go(homeFor(role));
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
