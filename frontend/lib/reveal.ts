export const REVEAL_AT = Date.parse("2027-01-14T18:30:00+05:30");
export const CLOCK = "/clock";
export const LEGACY_CLOCK = "/doomsday";
export const TRAP = "/doom";

type Env = Record<string, string | undefined>;

const LOOPBACK = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;
const under = (path: string, base: string) => path === base || path.startsWith(`${base}/`);

export function isOpen({ now, host, env }: { now: number; host: string | null; env: Env }) {
  if (now >= REVEAL_AT) return true;
  if (env.REHEARSE_LOCK === "1") return false;
  if (env.VERCEL || env.RENDER || env.NETLIFY) return false;
  return env.NODE_ENV === "development" || LOOPBACK.test(host ?? "");
}

export function lockedRoute(path: string): "show" | "clock" | "refuse" | "trap" {
  if ([CLOCK, TRAP, "/intro", "/robots.txt", "/sitemap.xml"].includes(path) || under(path, "/admin")) return "show";
  if (path === "/" || path === LEGACY_CLOCK) return "clock";
  return under(path, "/api") ? "refuse" : "trap";
}
