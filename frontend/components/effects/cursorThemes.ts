import * as trails from "./cursorTrails";
import type { Trail } from "./cursorTrails";

export type CursorTheme = {
  id: string;
  art: string;
  size: number;
  hotspot: readonly [number, number];
  life: number;
  trail: Trail;
  motion?: "lean";
};

const INK = "#17120f";

function draw(outline: string, body: string, halo = "#fff8df") {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48"><g stroke-linejoin="round" stroke-linecap="round"><path d="${outline}" fill="${halo}" stroke="${halo}" stroke-width="7.6"/>${body}</g></svg>`;
}
const shape = (d: string, fill: string, width = 3.8, stroke = INK) => `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;
const fill = (d: string, color: string) => `<path d="${d}" fill="${color}"/>`;
const line = (d: string, color = INK, width = 3.4) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}"/>`;

const arrow = "M5 5L43 19L27 27L19 43Z";
const brush = "M5 5C16 6 24 11 25 19L43 37L37 43L19 25C11 24 6 16 5 5Z";
const hood = "M24 5C35 5 41 12 41 22C41 32 33 40 24 44C15 40 7 32 7 22C7 12 13 5 24 5Z";
const pole = "M6 5L15 44";
const flag = "M7 7C17 2 26 13 42 7L45 27C31 33 22 21 11.600 27Z";
const shirt = "M17 6C19 12 29 12 31 6L44 13L40 23L35 21V43H13V21L8 23L4 13Z";
const spark = "M24 4C26 17 31 22 44 24C31 26 26 31 24 44C22 31 17 26 4 24C17 22 22 17 24 4Z";
const gem = "M14 7H34L44 20L24 43L4 20Z";
const flame = "M22 4C25 13 39 18 39 30C39 39 32 44 24 44C16 44 9 39 9 30C9 23 14 21 15 14C18 16 20 18 20 21C23 17 24 11 22 4Z";
const speech = "M5 5L20 12H43V40H9V21Z";
const note = "M18 9L41 4V33A7.500 6.500 0 1 1 34 27V15L25 17V38A7.500 6.500 0 1 1 18 32Z";
const heart = "M6 10H12V6H20V10H28V6H36V10H42V24H36V30H30V36H18V30H12V24H6Z";
const ticket = "M5 12H43V20A4 4 0 0 0 43 28V36H5V28A4 4 0 0 0 5 20Z";
const crown = "M5 12L15 21L24 7L33 21L43 12L39 40H9Z";
const shield = "M24 4L42 10V23C42 33 34 40 24 44C14 40 6 33 6 23V10Z";
const seal = "M24 4L30 9L38 9L39 17L44 24L39 31L38 39L30 39L24 44L18 39L10 39L9 31L4 24L9 17L10 9L18 9Z";
const dial = "M5 24A19 19 0 1 0 43 24A19 19 0 1 0 5 24Z";

export const CURSORS: Record<string, CursorTheme> = {
  "/": {
    id: "arrow", size: 28, hotspot: [4, 4], life: 820, trail: trails.halftone, motion: "lean",
    art: draw(arrow, shape(arrow, "#ffd43b")),
  },
  "/intro": {
    id: "brush", size: 28, hotspot: [4, 4], life: 900, trail: trails.brush, motion: "lean",
    art: draw(brush, shape(brush, "#ffd43b") + shape("M5 5C16 6 24 11 25 19L19 25C11 24 6 16 5 5Z", "#ff3f78")),
  },
  "/events": {
    id: "hood", size: 27, hotspot: [24, 22], life: 1100, trail: trails.web, motion: "lean",
    art: draw(hood, shape(hood, "#e0202c") + shape("M11 19L21 25C20 31 13 30 11 19ZM37 19L27 25C28 31 35 30 37 19Z", "#fffdf4", 2.6)),
  },
  "/schedule": {
    id: "flag", size: 28, hotspot: [6, 4], life: 1000, trail: trails.skid, motion: "lean",
    art: draw(flag + pole, line(pole, INK, 5) + shape(flag, "#fffdf4") + fill("M9 8C14 6 19 8 24 10L25.600 17C20 15 16 14 10.600 16ZM25.600 17C31 19.500 37 20 43.600 17L45 27C39 29.500 33 28 27.400 25Z", INK)),
  },
  "/merchandise": {
    id: "shirt", size: 27, hotspot: [24, 24], life: 1300, trail: trails.treasure, motion: "lean",
    art: draw(shirt, shape(shirt, "#f3452f") + fill("M15 25H33V32H15Z", "#ffd43b")),
  },
  "/sponsors": {
    id: "spark", size: 27, hotspot: [24, 24], life: 460, trail: trails.saber, motion: "lean",
    art: draw(spark, shape(spark, "#36b6ff"), "#e4f6ff"),
  },
  "/team": {
    id: "gem", size: 26, hotspot: [24, 24], life: 1300, trail: trails.field, motion: "lean",
    art: draw(gem, shape(gem, "#8d5be8") + fill("M15 10H33L31 19H17Z", "#c9b0ff") + fill("M17 22H31L24 37Z", "#9be15d")),
  },
  "/gallery": {
    id: "flame", size: 28, hotspot: [22, 4], life: 680, trail: trails.bloodflame, motion: "lean",
    art: draw(flame, shape(flame, "#e0202c") + fill("M25 24C27 29 32 30 32 35C32 39 28 41 24 41C20 41 16 39 16 34C16 30 20 29 21 27C23 28 25 27 25 24Z", "#ffb43b"), "#ffe3c4"),
  },
  "/contact": {
    id: "speech", size: 28, hotspot: [4, 4], life: 900, trail: trails.sunset, motion: "lean",
    art: draw(speech, shape(speech, "#ff5fa2") + line("M18 26H18.100M26 26H26.100M34 26H34.100", "#fffdf4", 5)),
  },
  "/about": {
    id: "note", size: 27, hotspot: [24, 24], life: 1000, trail: trails.equalizer, motion: "lean",
    art: draw(note, shape(note, "#ff9a3d")),
  },
  "/game-world": {
    id: "heart", size: 26, hotspot: [24, 21], life: 950, trail: trails.pixels,
    art: `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48" shape-rendering="crispEdges"><path d="${heart}" fill="#fff8df" stroke="#fff8df" stroke-width="10"/><path d="${heart}" fill="#142039" stroke="#142039" stroke-width="5"/><path d="${heart}" fill="#e0112b"/><path d="M12 12H18V18H12Z" fill="#fff8df"/></svg>`,
  },
  "/login": {
    id: "ticket", size: 28, hotspot: [24, 24], life: 900, trail: trails.sparkles, motion: "lean",
    art: draw(ticket, shape(ticket, "#ffd43b") + line("M30 17V31", "#e0112b", 3.6)),
  },
  "/account": {
    id: "crown", size: 27, hotspot: [24, 24], life: 1100, trail: trails.confetti, motion: "lean",
    art: draw(crown, shape(crown, "#2f74ea") + line("M14 33H34", "#ffd43b", 4)),
  },
  "/reset-password": {
    id: "shield", size: 27, hotspot: [24, 24], life: 1100, trail: trails.chain, motion: "lean",
    art: draw(shield, shape(shield, "#cbd1d6") + fill("M24 14A5.500 5.500 0 0 1 27 24L29 33H19L21 24A5.500 5.500 0 0 1 24 14Z", INK)),
  },
  "/verify-email": {
    id: "seal", size: 27, hotspot: [24, 24], life: 950, trail: trails.airmail, motion: "lean",
    art: draw(seal, shape(seal, "#19a463") + line("M15 24L22 31L33 18", "#fffdf4", 5)),
  },
};

const LOST: CursorTheme = {
  id: "compass", size: 27, hotspot: [24, 24], life: 800, trail: trails.glitch, motion: "lean",
  art: draw(dial, shape(dial, "#fffdf4") + fill("M34 13L28 28L20 20Z", "#e0202c") + fill("M14 35L20 20L28 28Z", INK)),
};

export const imageOf = (theme: CursorTheme) => `url("data:image/svg+xml,${encodeURIComponent(theme.art)}")`;

export function cursorFor(pathname: string): CursorTheme | null {
  if (pathname.startsWith("/admin") || pathname === "/clock" || pathname === "/doomsday" || pathname === "/doom") return null;
  return Object.hasOwn(CURSORS, pathname) ? CURSORS[pathname] : LOST;
}
