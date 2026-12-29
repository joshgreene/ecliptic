// Keeps the app working with no connection. The page sends a list of everything it used; this stores it and serves it when the network can't.
const STORE = "ecliptic-1", PAGES = ["/", "/transits", "/returns", "/people", "/compare", "/calendar", "/sky", "/map", "/library", "/settings", "/zodiacs", "/present", "/adjust", "/guide", "/admin"];
const kept = (p) => p.startsWith("/_next/static/") || p.startsWith("/fonts/");
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("message", (e) => { if (e.data?.keep) e.waitUntil(keep(e.data.keep)); });

async function keep(urls) {
  const store = await caches.open(STORE), want = new Set(urls.map((u) => new URL(u, location.origin)).filter((u) => u.origin === location.origin && (kept(u.pathname) || /^\/[\w.-]+\.(json|bin|png|webmanifest)$/.test(u.pathname))).map((u) => u.pathname + (kept(u.pathname) ? u.search : "")));
  try {
    for (const page of PAGES) {
      const r = await fetch(page, { cache: "no-cache" });
      if (!r.ok) return;
      const html = await r.clone().text();
      for (const m of html.matchAll(/\/_next\/static\/[^"'\\\s<>)]+/g)) want.add(m[0]);
      await store.put(page, r);
    }
    for (const u of want) if (!kept(u) || !(await store.match(u))) { const r = await fetch(u); if (r.ok) await store.put(u, r); }
    // Everything for this version is in, so files only older versions used can go.
    for (const r of await store.keys()) { const u = new URL(r.url), p = u.pathname + u.search; if (p.startsWith("/_next/static/") && !want.has(p)) await store.delete(r); }
  } catch { /* The connection went away. The next visit finishes the job. */ }
}
// A stored response remembers its own address, which would drop the part after "#" that the calculation worker needs. A new one has none.
const fresh = (r) => new Response(r.body, { status: r.status, statusText: r.statusText, headers: r.headers });
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  if (e.request.mode === "navigate") return e.respondWith(fetch(e.request).catch(async () => (await caches.match(PAGES.includes(u.pathname) ? u.pathname : "/")) ?? Response.error()));
  if (u.searchParams.has("_rsc") || e.request.headers.has("rsc")) return; // Offline, these fail and the browser opens the stored page instead.
  if (kept(u.pathname)) e.respondWith(caches.match(u.pathname + u.search).then((r) => r ?? fetch(e.request)).then(fresh));
  else e.respondWith(fetch(e.request).catch(async () => (await caches.match(u.pathname)) ?? Response.error()));
});
