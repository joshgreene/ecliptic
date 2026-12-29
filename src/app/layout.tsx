import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Shell } from "@/components/Shell";
import "@/brand/tokens.css";
import "./app.css";

export const metadata: Metadata = { title: "Ecliptic", description: "Astrology charts and timing in any zodiac.", robots: { index: false, follow: false } };
export const viewport: Viewport = { width: "device-width", initialScale: 1 };
const theme = `try{var t=localStorage.getItem("astro.theme");if(t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;
export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{ __html: theme }} /></head><body><Shell>{children}</Shell></body></html>;
}
