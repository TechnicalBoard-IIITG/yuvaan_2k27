import { NextResponse, type NextRequest } from "next/server";
import { CLOCK, isOpen, LEGACY_CLOCK, lockedRoute, REVEAL_AT, TRAP } from "@/lib/reveal";
import { adminFor, PANEL_COOKIE } from "@/lib/server/auth";

async function isStaff(request: NextRequest) {
  const token = request.cookies.get(PANEL_COOKIE)?.value;
  if (!token) return false;
  return Boolean(await adminFor(token).catch(() => null));
}

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const now = Date.now();
  const go = (to: string) => NextResponse.redirect(new URL(to, request.url), { headers: { "Cache-Control": "no-store" } });

  if (now >= REVEAL_AT) return path === CLOCK || path === LEGACY_CLOCK || path === TRAP ? go("/") : NextResponse.next();
  const route = lockedRoute(path);
  if (route === "show" || isOpen({ now, host: request.headers.get("host"), env: process.env }) || await isStaff(request)) return NextResponse.next();
  if (route === "refuse") return NextResponse.json({ success: false, message: "Yuvaan 2027 website reveals on 14 January 2027 at 6:30 PM IST." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  return go(route === "clock" ? CLOCK : TRAP);
}

export const config = {
  matcher: ["/((?!_next/static/|_next/image|.*\\.(?:ico|png|jpe?g|JPG|webp|svg|gif|hdr|glb|gltf|bin|wav|mp3|mp4|woff2?|ttf)$).*)"],
};
