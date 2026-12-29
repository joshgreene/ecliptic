// @vitest-environment edge-runtime
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import schema from "../convex/schema";
import { BASE, atMost, costOf } from "../convex/askModel";
import { ZODIACS } from "@/engine/zodiac";
import { blocks, factsIn } from "@/lib/citations";

const modules = import.meta.glob("../convex/**/*.ts");
const chart = (clientId = "c1") => ({ clientId, name: "Invented", place: "Greenwich", zone: null, offsetSource: "records" as const, tags: [], notes: "", updatedAt: 1, input: { date: "2027-01-01", time: "12:00", offset: 0, lat: 51.5, lon: 0, zodiac: ZODIACS[0], houses: "equal" as const, observer: "topocentric" as const, nodes: "true" as const } });
const ask = { clientId: "c1", facts: "[moon] Moon 36 Virgo", screen: "The chart page.", question: "What is this?" };
beforeEach(() => { vi.useFakeTimers(); vi.stubEnv("ADMINS", "boss, owner@example.com"); vi.stubEnv("ANTHROPIC_API_KEY", ""); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });
async function start() {
  const t = convexTest(schema, modules), boss = t.withIdentity({ tokenIdentifier: "boss" }), ana = t.withIdentity({ tokenIdentifier: "ana", email: "ana@example.com" }), ben = t.withIdentity({ tokenIdentifier: "ben" });
  for (const p of [ana, ben]) await p.mutation(api.charts.save, { chart: chart() });
  const allow = async (cents = 5000) => { await ana.mutation(api.ask.requestAccess, {}); const p = (await boss.query(api.admin.overview, {})).people.find((x) => x.email === "ana@example.com")!; await boss.mutation(api.admin.setPerson, { id: p.id, on: true, cents }); };
  return { t, boss, ana, ben, allow };
}
type T = Awaited<ReturnType<typeof start>>;
const spent = async (s: T) => (await s.boss.query(api.admin.overview, {})).micros;
/** Plays the part of the action, without a network. */
const reply = async (s: T, id: any, content: object[], state: "idle" | "tools" | "closed" = "idle", cost = 1000) => { const c = (await s.t.run((ctx) => ctx.db.get(id))) as any; await s.t.mutation(internal.ask.finish, { id, run: c.run, owner: c.owner, held: 0, cost, month: new Date().toISOString().slice(0, 7), content: JSON.stringify(content), state }); };

describe("asking", () => {
  it("is closed to anyone who isn't signed in or hasn't been let in", async () => {
    const s = await start();
    for (const f of [() => s.t.query(api.ask.status, {}), () => s.t.mutation(api.ask.requestAccess, {}), () => s.t.query(api.ask.chats, { clientId: "c1" }), () => s.t.mutation(api.ask.send, ask), () => s.t.query(api.guide.list, {}), () => s.t.mutation(api.guide.save, { part: "voice", about: "", text: "x" }), () => s.t.query(api.admin.overview, {})]) await expect(f()).rejects.toThrow("Sign in");
    await expect(s.ana.mutation(api.ask.send, ask)).rejects.toThrow("isn’t switched on"); await s.ana.mutation(api.ask.requestAccess, {}); await expect(s.ana.mutation(api.ask.send, ask)).rejects.toThrow("isn’t switched on");
    expect(await s.t.run((ctx) => ctx.db.query("chats").collect())).toEqual([]);
  });
  it("lets only the app's owner see and change limits", async () => {
    const s = await start(), liar = s.t.withIdentity({ tokenIdentifier: "liar", email: "owner@example.com" }), real = s.t.withIdentity({ tokenIdentifier: "real", email: "Owner@example.com", emailVerified: true }); await s.allow(); const id = (await s.boss.query(api.admin.overview, {})).people[0].id;
    for (const p of [s.ana, liar]) { await expect(p.query(api.admin.overview, {})).rejects.toThrow("Only the app"); await expect(p.mutation(api.admin.setPerson, { id, on: true, cents: 99999 })).rejects.toThrow("Only the app"); await expect(p.mutation(api.admin.setApp, { aiOn: true, ceiling: 1, model: "claude-opus-5-6" })).rejects.toThrow("Only the app"); }
    await real.query(api.admin.overview, {}); vi.stubEnv("ADMINS", ""); await expect(s.boss.query(api.admin.overview, {})).rejects.toThrow("Only the app");
  });
  it("keeps chats apart, adds to them in order, and removes them with the chart", async () => {
    const s = await start(); await s.allow(); const id = await s.ana.mutation(api.ask.send, ask);
    await expect(s.ana.mutation(api.ask.send, { ...ask, chat: id })).rejects.toThrow("Wait for the answer");
    await reply(s, id, [{ type: "thinking", thinking: "private", signature: "x" }, { type: "text", text: "It is the [[moon]]." }]);
    expect(await s.ana.query(api.ask.chat, { id })).toMatchObject({ state: "idle" }); const turns = await s.ana.query(api.ask.turns, { id }); expect(turns).toHaveLength(2); expect(JSON.stringify(turns)).not.toContain("private");
    expect(await s.ben.query(api.ask.chat, { id })).toBeNull(); expect(await s.ben.query(api.ask.turns, { id })).toEqual([]); expect(await s.ben.query(api.ask.chats, { clientId: "c1" })).toEqual([]); await s.ben.mutation(api.ask.remove, { id }); await expect(s.ben.mutation(api.ask.send, { ...ask, chat: id })).rejects.toThrow("isn’t here");
    // The chart's facts go once, and again only when they change. What came before stays exactly as it was, private working included.
    await s.ana.mutation(api.ask.send, { ...ask, chat: id, question: "And?" }); const raw = await s.t.run((ctx) => ctx.db.query("turns").collect()); expect(raw[1].content).toContain("private"); expect(raw[0].content).toContain("<chart>"); expect(raw[2].content).not.toContain("<chart>");
    await reply(s, id, [{ type: "text", text: "Yes." }]); await s.ana.mutation(api.ask.send, { ...ask, chat: id, facts: "[moon] Moon 1 Libra" }); expect((await s.t.run((ctx) => ctx.db.query("turns").collect())).at(-1)!.content).toContain("replace the earlier");
    await s.ana.mutation(api.charts.remove, { clientId: "c1" }); vi.setSystemTime(Date.now() + 31 * 86400e3); await s.t.mutation(internal.charts.purge, {}); expect(await s.t.run(async (ctx) => [...await ctx.db.query("chats").collect(), ...await ctx.db.query("turns").collect()])).toEqual([]);
  });
  it("passes look-ups to the browser and takes back only what was asked for", async () => {
    const s = await start(); await s.allow(); const id = await s.ana.mutation(api.ask.send, ask); await reply(s, id, [{ type: "tool_use", id: "t1", name: "sky_on", input: { date: "2027-02-01" } }], "tools");
    await expect(s.ana.mutation(api.ask.results, { id, results: [{ id: "other", text: "x" }] })).rejects.toThrow("don’t match"); await s.ben.mutation(api.ask.results, { id, results: [{ id: "t1", text: "x" }] }); expect(await s.ana.query(api.ask.turns, { id })).toHaveLength(2);
    await s.ana.mutation(api.ask.results, { id, results: [{ id: "t1", text: "[mars] Mars 3 Leo" }] }); expect((await s.ana.query(api.ask.chat, { id }))!.state).toBe("working");
    for (let k = 0; k < 6; k++) { await reply(s, id, [{ type: "tool_use", id: `u${k}`, name: "sky_on", input: {} }], "tools"); await s.ana.mutation(api.ask.results, { id, results: [{ id: `u${k}`, text: "x" }] }); } expect(await s.ana.query(api.ask.chat, { id })).toMatchObject({ state: "failed", problem: expect.stringContaining("too many") });
  });
  it("holds back the most a question can cost, then settles to what it did", async () => {
    const s = await start(); await s.allow(); const id = await s.ana.mutation(api.ask.send, ask), held = await spent(s); expect(held).toBeGreaterThan(160_000); const c = (await s.t.run((ctx) => ctx.db.get(id)))!;
    await s.t.mutation(internal.ask.finish, { id, run: c.run, owner: "ana", held, cost: 40_000, month: new Date().toISOString().slice(0, 7), content: "[]", state: "idle" }); expect(await spent(s)).toBe(40_000); expect((await s.ana.query(api.ask.status, {})).spent).toBe(40_000);
  });
  it("stops at a person's limit, at the app's limit, and at the off switch", async () => {
    const s = await start(); await s.allow(10); await expect(s.ana.mutation(api.ask.send, ask)).rejects.toThrow("your limit"); await s.allow(); const p = (await s.boss.query(api.admin.overview, {})).people[0].id; await s.boss.mutation(api.admin.setPerson, { id: p, on: true, cents: 40 });
    // Two at once: the first one's full price is already counted when the second arrives.
    await s.ana.mutation(api.ask.send, ask); await s.ana.mutation(api.ask.send, ask); await expect(s.ana.mutation(api.ask.send, ask)).rejects.toThrow("your limit");
    await s.boss.mutation(api.admin.setPerson, { id: p, on: true, cents: 5000 }); await s.boss.mutation(api.admin.setApp, { aiOn: true, ceiling: 40, model: "claude-opus-5-6" }); await expect(s.ana.mutation(api.ask.send, ask)).rejects.toThrow("The app has reached");
    await s.boss.mutation(api.admin.setApp, { aiOn: false, ceiling: 10000, model: "claude-opus-5-6" }); await expect(s.ana.mutation(api.ask.send, ask)).rejects.toThrow("switched off"); await s.boss.mutation(api.admin.setApp, { aiOn: true, ceiling: 10000, model: "claude-sonnet-5-6" }); await s.boss.mutation(api.admin.setPerson, { id: p, on: false, cents: 5000 }); await expect(s.ana.mutation(api.ask.send, ask)).rejects.toThrow("isn’t switched on");
    // Erasing the account does not give the month back.
    const before = await spent(s); await s.ana.mutation(api.account.erase, {}); expect((await s.ana.query(api.ask.status, {})).spent).toBe(before); expect((await s.boss.query(api.admin.overview, {})).people[0]).toMatchObject({ email: "", status: "off" });
  });
  it("can be stopped, and a late answer changes nothing but the bill", async () => {
    const s = await start(); await s.allow(); const id = await s.ana.mutation(api.ask.send, ask), c = (await s.t.run((ctx) => ctx.db.get(id)))!; expect(await s.t.mutation(internal.ask.progress, { id, run: c.run, live: "Hel" })).toBe(true); expect(await s.ana.query(api.ask.draft, { id })).toBe("Hel"); expect(await s.ben.query(api.ask.draft, { id })).toBe("");
    await s.ana.mutation(api.ask.stop, { id }); expect(await s.t.mutation(internal.ask.progress, { id, run: c.run, live: "Hello" })).toBe(false); await s.t.mutation(internal.ask.finish, { id, run: c.run, owner: "ana", held: 0, cost: 5, month: new Date().toISOString().slice(0, 7), content: "[]", state: "idle" });
    expect(await s.ana.query(api.ask.chat, { id })).toMatchObject({ state: "failed", problem: "Stopped." }); expect(await s.ana.query(api.ask.turns, { id })).toHaveLength(1); await s.ana.mutation(api.ask.retry, { id }); expect((await s.ana.query(api.ask.chat, { id }))!.state).toBe("working");
  });
});
describe("the guidebook", () => {
  it("goes into new chats, keeps client notes with their client, and can be undone", async () => {
    const s = await start(); await s.allow(); await s.ana.mutation(api.charts.save, { chart: chart("c2") }); const old = await s.ana.mutation(api.ask.send, ask);
    expect(await s.ana.mutation(api.guide.save, { part: "meanings", about: "Saturn", text: "A teacher.\n\nNot a punishment." })).toBe(1); await s.ana.mutation(api.guide.save, { part: "voice", about: "", text: "Only for one", clientId: "c1" }); await s.ben.mutation(api.guide.save, { part: "voice", about: "", text: "Ben's own" });
    const guide = async (clientId: string) => (await s.ana.query(api.ask.chat, { id: await s.ana.mutation(api.ask.send, { ...ask, clientId }) }))!.guide, one = await guide("c1"), two = await guide("c2");
    expect(one).toContain("[note-1] Saturn: A teacher. Not a punishment."); expect(one).toContain("[note-2] Only for one (for this client only)"); expect(two).not.toContain("Only for one"); expect(one + two).not.toContain("Ben"); expect((await s.ana.query(api.ask.chat, { id: old }))!.guide).toContain("empty"); expect(factsIn([one]).get("note-1")).toContain("teacher");
    const n = (await s.ana.query(api.guide.list, {})).find((x) => x.number === 1)!; await s.ana.mutation(api.guide.save, { id: n.id, part: "meanings", about: "Saturn", text: "Changed" }); expect((await s.ana.query(api.guide.list, {})).find((x) => x.number === 1)).toMatchObject({ text: "Changed", was: [{ text: "A teacher.\n\nNot a punishment." }] });
    await expect(s.ben.mutation(api.guide.save, { id: n.id, part: "voice", about: "", text: "x" })).rejects.toThrow("isn’t here"); await s.ben.mutation(api.guide.setGone, { id: n.id, gone: true }); await s.ana.mutation(api.guide.setGone, { id: n.id, gone: true }); expect(await guide("c2")).toContain("empty"); await s.ana.mutation(api.guide.setGone, { id: n.id, gone: false }); expect(await guide("c2")).toContain("Changed");
    await s.ana.mutation(api.account.erase, {}); expect(await s.ana.query(api.guide.list, {})).toEqual([]);
  });
});
it("puts a reported zodiac back, or keeps it out", async () => {
  const s = await start(); await s.ana.mutation(api.zodiacs.publish, { zodiac: { ...ZODIACS[0], id: "z" }, by: "" }); const [e] = await s.t.query(api.zodiacs.list, {}); for (const n of ["x", "y", "z"]) await s.t.withIdentity({ tokenIdentifier: n }).mutation(api.zodiacs.report, { key: e.key });
  expect((await s.boss.query(api.admin.overview, {})).zodiacs).toMatchObject([{ hidden: true, reports: 3 }]); await expect(s.ana.mutation(api.admin.settleZodiac, { id: e.key, hidden: false })).rejects.toThrow("Only"); await s.boss.mutation(api.admin.settleZodiac, { id: e.key, hidden: false }); expect(await s.t.query(api.zodiacs.list, {})).toHaveLength(1); expect((await s.boss.query(api.admin.overview, {})).zodiacs).toEqual([]);
});
it("prices a reply", () => {
  expect(costOf("claude-opus-5-6", { input_tokens: 1000, output_tokens: 1000, cache_read_input_tokens: 10_000, cache_creation_input_tokens: 1000 })).toBe(4000 + 20_000 + 2000 + 5000);
  expect(costOf("claude-opus-5-6", { input_tokens: 0, output_tokens: 0, iterations: [{ type: "message", model: "claude-opus-5-6", input_tokens: 100, output_tokens: 0 }, { type: "fallback_message", model: "claude-opus-4-8", input_tokens: 100, output_tokens: 10 }] })).toBe(400 + 500 + 250); expect(atMost("claude-opus-5-6", BASE.length)).toBeLessThan(200_000);
});
it("links statements to real facts and flags the rest", () => {
  const f = factsIn(["<chart>\n[moon] Moon 36 Virgo\n[saturn-square-moon] Saturn square Moon\n</chart>"]), b = blocks("## Moon\nThe Moon is strong [[moon]][[saturn-square-moon]].\n\n- Made up [[venus]]\nNo link here.\nShall we go on?\nHalf [[mo", f);
  expect(b.map((x) => [x.kind, x.bare])).toEqual([["h", false], ["p", false], ["li", true], ["p", true], ["p", false], ["p", true]]); expect(b[1].pieces).toEqual([{ text: "The Moon is strong" }, { code: "moon", fact: "Moon 36 Virgo" }, { code: "saturn-square-moon", fact: "Saturn square Moon" }, { text: "." }]); expect(b[2].pieces).toEqual([{ text: "Made up" }, { code: "venus", fact: undefined }]); expect(b[5].pieces).toEqual([{ text: "Half" }]);
});
