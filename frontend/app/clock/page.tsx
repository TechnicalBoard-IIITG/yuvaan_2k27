import type { Metadata } from "next";
import { Cinzel } from "next/font/google";
import { Countdown } from "./Countdown";

const cinzel = Cinzel({ preload: false, subsets: ["latin"], variable: "--font-cinzel", display: "swap" });
const title = "Yuvaan will return";
const description = "Yuvaan 2027 website reveals on 14 January 2027 at 6:30 PM IST. IIIT Guwahati.";

export const metadata: Metadata = {
  title, description,
  openGraph: { title, description, type: "website", locale: "en_IN" },
  twitter: { card: "summary_large_image", title, description },
};

export default function ClockPage() {
  return <Countdown fontClass={cinzel.variable} />;
}
