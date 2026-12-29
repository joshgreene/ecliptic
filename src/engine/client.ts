"use client";
import { useEffect, useState } from "react";
import type { Job, Jobs } from "./worker";

type Out<J extends Job> = Jobs[J["kind"]][1];
let worker: Worker | undefined, next = 1;
let tell: (files: string[]) => void;
/** Settles once the engine is running, with the files it loaded. */
export const ready = new Promise<string[]>((ok) => { tell = ok; });
const waiting = new Map<number, { ok: (v: any) => void; no: (e: Error) => void }>();
export function run<J extends Job>(job: J): Promise<Out<J>> {
  if (!worker) {
    worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (e) => { if (e.data.files) { tell(e.data.files); return; } const w = waiting.get(e.data.id); waiting.delete(e.data.id); if (e.data.error) w?.no(new Error(e.data.error)); else w?.ok(e.data.result); };
    worker.onerror = (e) => { for (const w of waiting.values()) w.no(new Error(e.message || "The calculation engine could not start.")); waiting.clear(); worker = undefined; };
  }
  const id = next++;
  return new Promise((ok, no) => { waiting.set(id, { ok, no }); worker!.postMessage({ id, job }); });
}
/** Runs a calculation whenever its inputs change, keeping the last result on screen meanwhile. */
export function useJob<J extends Job>(job: J | null) {
  const key = job ? JSON.stringify(job) : null;
  const [state, set] = useState<{ key: string | null; data?: Out<J>; error?: string }>({ key: null });
  useEffect(() => {
    if (!key) return;
    let live = true;
    run(JSON.parse(key) as J).then((data) => live && set({ key, data }), (e: Error) => live && set({ key, error: e.message }));
    return () => { live = false; };
  }, [key]);
  return { data: state.data, error: state.error, busy: key !== state.key };
}
