import { NextResponse, type NextRequest } from "next/server";
import { CODE_COOKIE, PASSWORD_COOKIE } from "@/lib/cookies";
import { isPosHost, POS_HOST, SITE_HOST } from "@/lib/hosts";

const under = (path: string, roots: string[]) => roots.some((r) => path === r || path.startsWith(`${r}/`));
const STAFF = ["/pos", "/admin", "/login"];

/**
 * Sends each address to its own part of the app. This only routes: every page and action checks the sign-in itself.
 */
export function proxy(request: NextRequest) {
  const host = (request.headers.get("host") ?? "").toLowerCase();
  const { pathname, search, protocol } = request.nextUrl;

  if (isPosHost(host)) {
    if (pathname === "/") return NextResponse.redirect(`${protocol}//${host}/pos`);
    if (!under(pathname, [...STAFF, "/api"])) return NextResponse.redirect(`https://${SITE_HOST}${pathname}${search}`);
  } else if (host === SITE_HOST && under(pathname, STAFF)) {
    return NextResponse.redirect(`https://${POS_HOST}${pathname}${search}`);
  }

  const response = NextResponse.next();
  if (under(pathname, STAFF)) {
    response.headers.set("X-Frame-Options", "DENY");
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
  }
  // Going back to a till that staff are signed in to locks the dashboard, so it asks for the password again.
  const prefetch = request.headers.has("next-router-prefetch") || request.headers.get("purpose") === "prefetch";
  if (request.method === "GET" && !prefetch && under(pathname, ["/pos"]) && request.cookies.has(CODE_COOKIE) && request.cookies.has(PASSWORD_COOKIE)) {
    response.cookies.delete(PASSWORD_COOKIE);
  }
  return response;
}

export const config = { matcher: ["/((?!_next/|.*\\..*).*)"] };
