// A stand-in for the assistant and its server, so its screens can be tried and tested with no key and no cost. The answers are canned.
import { useSyncExternalStore } from "react";
import type { Assistant, ChatId, ChatState, Note, Overview, Status, Turn } from "../src/lib/assistant";
export type { Assistant, ChatId, ChatState, Note, Overview, Status, Turn } from "../src/lib/assistant";
type Chat = ChatState & { updatedAt: number; turns: Turn[]; draft: string; run: number };
let chats: Chat[] = [], notes: Note[] = [], version = 0; const heard = new Set<() => void>();
let status: Status = { admin: true, status: "none", on: true, ready: true, cents: 5000, spent: 1_240_000 };
let overview: Overview = { app: { aiOn: true, ceiling: 10_000, model: "claude-opus-5-6" }, ready: true, month: "2027-01", micros: 1_240_000, questions: 14, months: [{ month: "2027-01", micros: 1_240_000, questions: 14 }, { month: "2026-12", micros: 310_000, questions: 3 }], people: [{ id: "p1" as any, email: "one@example.com", name: "Invented Person", status: "on", cents: 5000, micros: 1_240_000, questions: 14 }, { id: "p2" as any, email: "two@example.com", name: "", status: "asked", cents: 200, micros: 0, questions: 0 }], zodiacs: [{ id: "z1" as any, name: "Odd zodiac", note: "An invented example.", by: "Somebody", hidden: true, reports: 3 }] };
const tell = () => { version++; heard.forEach((f) => f()); }, use = () => useSyncExternalStore((f) => { heard.add(f); return () => heard.delete(f); }, () => version);
const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms)), find = (id?: string) => chats.find((c) => c.id === id), put = (c: Chat, x: Partial<Chat>) => { chats = chats.map((y) => y.id === c.id ? { ...y, ...x, updatedAt: Date.now() } : y); tell(); };
const add = (id: string, role: "user" | "assistant", content: object[], x: Partial<Chat> = {}) => { const c = find(id)!; put(c, { turns: [...c.turns, { n: c.turns.length, role, content: JSON.stringify(content) }], ...x }); };
async function answer(id: string) {
  const c = find(id)!, run = c.run + 1; put(c, { state: "working", problem: undefined, draft: "", run }); await wait(350);
  const last = JSON.parse(find(id)!.turns.at(-1)!.content) as { type: string; text?: string; content?: string }[], back = last.filter((p) => p.type === "tool_result").map((p) => p.content!), q = last.at(-1)?.text ?? "", live = () => find(id)?.run === run && find(id)?.state === "working";
  const call = (name: string, input: object) => live() && add(id, "assistant", [{ type: "tool_use", id: `t${Date.now()}`, name, input }], { state: "tools" });
  if (/three months|coming/i.test(q)) return call("transits", { from: "2027-01-01", to: "2027-03-31" });
  if (/compare with (\w+)/i.test(q)) return call("open_chart", { who: /compare with (\w+)/i.exec(q)![1], why: "You asked how the two charts meet." });
  if (/I (prefer|read)/i.test(q)) return call("suggest_rule", { part: "meanings", about: "Saturn", rule: "Read Saturn as a patient teacher, not a punishment.", ...(notes.some((n) => !n.gone) ? { replaces: `note-${notes.find((n) => !n.gone)!.number}` } : {}) });
  if (/^fail/i.test(q)) return put(find(id)!, { state: "failed", problem: "The AI service is busy. Try again in a minute." });
  const codes = back.join("\n").match(/^\[([^\]]+)\]/gm)?.slice(0, 2).map((x) => `[${x}]`).join("") ?? "";
  const words = back.length ? `Here is what came back ${codes}.\n\nThis is a stand-in answer, so it says nothing about the meaning.` : "**In short**, this stand-in answer points at the Moon [[moon]] and at the Sun’s sign [[sun]].\n\n- The first point rests on the lunar nodes [[node]]\n- The second has a made-up source [[venus-in-nowhere]]\n\nThis line is general astrology.";
  for (let k = 12; k < words.length && live(); k += 24) { put(find(id)!, { draft: words.slice(0, k) }); await wait(25); }
  if (live()) add(id, "assistant", [{ type: "text", text: words }], { state: "idle", draft: "" });
}
const assistant = (): Assistant => ({
  status, requestAccess: async () => { status = { ...status, status: "on" }; tell(); },
  send: async (a) => {
    const id = (a.chat ?? `c${chats.length + 1}`) as ChatId; if (!a.chat) chats = [{ id, clientId: a.clientId, title: a.question.slice(0, 80), state: "idle", problem: undefined, guide: notes.filter((n) => !n.gone).map((n) => `[note-${n.number}] ${n.about}: ${n.text}`).join("\n"), turns: [], draft: "", run: 0, updatedAt: Date.now() }, ...chats];
    add(id, "user", [{ type: "text", text: `<chart>\n${a.facts}\n</chart>` }, { type: "text", text: `<screen>\n${a.screen}\n</screen>` }, { type: "text", text: a.question }]); void answer(id); return id;
  },
  results: async ({ id, results }) => { add(id, "user", results.map((r) => ({ type: "tool_result", tool_use_id: r.id, content: r.text, is_error: r.failed }))); void answer(id); },
  retry: async (id) => { void answer(id); }, stop: async (id) => put(find(id)!, { state: "failed", problem: "Stopped.", draft: "" }), remove: async (id) => { chats = chats.filter((c) => c.id !== id); tell(); },
});
export function useAssistant() { use(); return assistant(); }
export function useChats(clientId?: string) { use(); return chats.filter((c) => c.clientId === clientId).map(({ id, title, updatedAt }) => ({ id, title, updatedAt })); }
export function useChat(id?: ChatId) { use(); const c = find(id); return { chat: id ? c ?? null : undefined, turns: c?.turns, draft: c?.draft ?? "" }; }
export function useGuide() { use(); return { notes, save: async (a: any) => { const o = notes.find((n) => n.id === a.id), number = o?.number ?? notes.length + 1, n = { ...a, id: o?.id ?? `n${number}`, number, updatedAt: Date.now(), was: o ? [{ part: o.part, about: o.about, text: o.text, at: o.updatedAt }, ...o.was] : [] } as Note; notes = [...notes.filter((x) => x.id !== n.id), n].sort((x, y) => x.number - y.number); tell(); return number; }, setGone: async (id: string, gone: boolean) => { notes = notes.map((n) => n.id === id ? { ...n, gone: gone || undefined } : n); tell(); } }; }
export function useAdmin(on: boolean) { use(); return { overview: on ? overview : undefined, setApp: async (app: any) => { overview = { ...overview, app }; tell(); }, setPerson: async ({ id, on, cents }: any) => { overview = { ...overview, people: overview.people.map((p) => p.id === id ? { ...p, status: on ? "on" : "off", cents } : p) }; tell(); }, settle: async ({ id }: any) => { overview = { ...overview, zodiacs: overview.zodiacs.filter((z) => z.id !== id) }; tell(); } }; }
