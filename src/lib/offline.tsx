"use client";
import { useEffect, useState } from "react";
import { ready } from "@/engine/client";

/** Stores the app for use with no connection, once the page and the calculation engine have both loaded. */
export function KeepOffline() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator) || !document.querySelector('link[rel="manifest"]')) return;
    (async () => {
      const reg = await navigator.serviceWorker.register("/sw.js"), engine = await ready;
      await navigator.serviceWorker.ready;
      (navigator.serviceWorker.controller ?? reg.active)?.postMessage({ keep: ["/places.json", "/sky.json", "/world.json", "/manifest.webmanifest", "/icon-192.png", ...engine, ...performance.getEntriesByType("resource").map((r) => r.name)] });
    })().catch(() => {});
  }, []);
  return null;
}
export function useOnline() {
  const [on, set] = useState(true);
  useEffect(() => { const f = () => set(navigator.onLine); f(); addEventListener("online", f); addEventListener("offline", f); return () => { removeEventListener("online", f); removeEventListener("offline", f); }; }, []);
  return on;
}
