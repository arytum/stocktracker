import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, readSessionToken } from "@/lib/session";

// Site-wide gate: every page and API route needs a valid session, except the
// login / create-account pages and the auth endpoints themselves.
export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const user = await readSessionToken(req.cookies.get(SESSION_COOKIE)?.value);
  const isAuthPage = pathname === "/login" || pathname === "/signup";

  if (user) {
    return isAuthPage ? NextResponse.redirect(new URL("/", req.url)) : NextResponse.next();
  }
  if (isAuthPage || pathname.startsWith("/api/auth/")) return NextResponse.next();
  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }
  const login = new URL("/login", req.url);
  if (pathname !== "/") login.searchParams.set("next", pathname + req.nextUrl.search);
  return NextResponse.redirect(login);
}

export const config = {
  // Everything except build assets and the icons / install manifest.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|apple-icon|manifest.webmanifest).*)"],
};
