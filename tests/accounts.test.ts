// @vitest-environment edge-runtime
import { convexTest } from "convex-test";
import { describe, expect, it, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import schema from "../convex/schema";
import { DEFAULT_ASPECTS } from "@/engine/aspects";
import { ZODIACS } from "@/engine/zodiac";
import { HOUSES } from "@/lib/names";

const modules = import.meta.glob("../convex/**/*.ts");
const start = () => { const t = convexTest(schema, modules); return { t, ana: t.withIdentity({ tokenIdentifier: "ana" }), ben: t.withIdentity({ tokenIdentifier: "ben" }) }; };
const chart = (clientId = "c1", name = "Invented", updatedAt = 1) => ({
  clientId, name, place: "Greenwich", zone: "Europe/London", offsetSource: "records" as const, tags: [], notes: "", updatedAt,
  input: { date: "2027-01-01", time: "12:00", offset: 0, lat: 51.5, lon: 0, zodiac: ZODIACS[0], houses: "equal" as const, observer: "topocentric" as const, nodes: "true" as const },
});
const settings = { zodiacs: [ZODIACS[0]], aspects: DEFAULT_ASPECTS, transits: { bodies: ["saturn" as const], types: ["square" as const], orb: 1 } };

describe("accounts", () => {
  it("keeps every house system and timing choice", async () => {
    const { ana } = start(), full = { ...settings, aspects: { ...settings.aspects, bodies: ["ceres" as const, "lilith" as const], stars: true }, transits: { ...settings.transits, progressed: ["moon" as const, "asc" as const], arc: ["mc" as const], moon: ["phases" as const, "eclipses" as const, "voids" as const], rings: ["progressed" as const, "arc" as const], own: [{ layer: "transit" as const, body: "saturn" as const, orbs: [{ id: "quincunx" as const, orb: 0.5 }] }, { layer: "arc" as const, orbs: [] }], setup: "s1" }, setups: [{ id: "s1", name: "Slow planets", transits: { ...settings.transits, own: [{ layer: "progressed" as const, orbs: [{ id: "trine" as const, orb: 1 }] }] } }] };
    await ana.mutation(api.settings.save, { settings: full }); expect(await ana.query(api.settings.get, {})).toEqual(full);
    await expect(ana.mutation(api.settings.save, { settings: { ...full, setups: [{ ...full.setups[0], name: "x".repeat(81) }] } })).rejects.toThrow("can’t be saved");
    await ana.mutation(api.charts.save, { chart: { ...chart("none"), input: { ...chart().input, unknownTime: true as const } } }); expect((await ana.query(api.charts.list, {}))[0].input.unknownTime).toBe(true); await ana.mutation(api.charts.remove, { clientId: "none" });
    for (const houses of Object.keys(HOUSES) as (keyof typeof HOUSES)[]) await ana.mutation(api.charts.save, { chart: { ...chart(houses), input: { ...chart().input, houses } } });
    expect((await ana.query(api.charts.list, {})).length).toBe(11);
  });
  it("turns away anyone who is not signed in, everywhere", async () => {
    const { t } = start();
    await expect(t.query(api.charts.list, {})).rejects.toThrow("Sign in");
    await expect(t.query(api.charts.deleted, {})).rejects.toThrow("Sign in");
    await expect(t.mutation(api.charts.save, { chart: chart() })).rejects.toThrow("Sign in");
    await expect(t.mutation(api.charts.remove, { clientId: "c1" })).rejects.toThrow("Sign in");
    await expect(t.mutation(api.charts.restore, { clientId: "c1" })).rejects.toThrow("Sign in");
    await expect(t.query(api.settings.get, {})).rejects.toThrow("Sign in");
    await expect(t.mutation(api.settings.save, { settings })).rejects.toThrow("Sign in");
    await expect(t.mutation(api.account.erase, {})).rejects.toThrow("Sign in");
  });
  it("keeps one account's charts and settings out of another's reach", async () => {
    const { ana, ben } = start();
    await ana.mutation(api.charts.save, { chart: chart("c1", "Ana's") }); await ana.mutation(api.settings.save, { settings });
    expect(await ben.query(api.charts.list, {})).toEqual([]); expect(await ben.query(api.settings.get, {})).toBeNull();
    // Even with the right id, Ben can't delete, change or erase Ana's chart.
    await ben.mutation(api.charts.remove, { clientId: "c1" });
    await ben.mutation(api.charts.save, { chart: chart("c1", "Ben's", 99) });
    await ben.mutation(api.account.erase, {});
    expect((await ana.query(api.charts.list, {})).map((c) => c.name)).toEqual(["Ana's"]); expect(await ana.query(api.settings.get, {})).toEqual(settings);
  });
  it("never sends the owner's identity back", async () => {
    const { ana } = start(); await ana.mutation(api.charts.save, { chart: chart() });
    expect((await ana.query(api.charts.list, {}))[0]).not.toHaveProperty("owner");
  });
  it("keeps the later edit when two devices save", async () => {
    const { ana } = start();
    await ana.mutation(api.charts.save, { chart: chart("c1", "New", 5) }); await ana.mutation(api.charts.save, { chart: chart("c1", "Old", 2) });
    const all = await ana.query(api.charts.list, {}); expect(all).toHaveLength(1); expect(all[0].name).toBe("New");
  });
  it("brings a deleted chart back, and removes it for good after 30 days", async () => {
    vi.useFakeTimers();
    try {
      const { t, ana } = start(); await ana.mutation(api.charts.save, { chart: chart() });
      await ana.mutation(api.charts.remove, { clientId: "c1" });
      expect(await ana.query(api.charts.list, {})).toHaveLength(0); expect(await ana.query(api.charts.deleted, {})).toHaveLength(1);
      await ana.mutation(api.charts.restore, { clientId: "c1" }); expect(await ana.query(api.charts.list, {})).toHaveLength(1);
      await ana.mutation(api.charts.remove, { clientId: "c1" });
      vi.advanceTimersByTime(29 * 86400e3); await t.mutation(internal.charts.purge, {}); expect(await ana.query(api.charts.deleted, {})).toHaveLength(1);
      vi.advanceTimersByTime(2 * 86400e3); await t.mutation(internal.charts.purge, {}); expect(await ana.query(api.charts.deleted, {})).toHaveLength(0);
    } finally { vi.useRealTimers(); }
  });
  it("keeps the client file, and lets it be emptied again", async () => {
    const { ana } = start(), file = { readings: [{ id: "r1", date: "2026-01-02", title: "First", notes: "Private" }], followUp: { date: "2026-02-03", what: "Call" }, events: [{ id: "e", date: "2010-05-06", what: "Moved" }], adjustedFrom: { date: "2027-01-01", time: "" } };
    await ana.mutation(api.charts.save, { chart: { ...chart(), ...file } }); expect((await ana.query(api.charts.list, {}))[0]).toMatchObject(file);
    await ana.mutation(api.charts.save, { chart: chart("c1", "Invented", 2) }); expect(await ana.query(api.charts.list, {})).toEqual([chart("c1", "Invented", 2)]);
    await expect(ana.mutation(api.charts.save, { chart: { ...chart("c1", "Invented", 3), followUp: { date: "soon", what: "" } } })).rejects.toThrow("valid date");
  });
  it("a client link shows only what was chosen, and only while it is on", async () => {
    const { t, ana, ben } = start(), token = "a".repeat(32), link = { clientId: "c1", token, title: "For you", words: "Hello", readings: ["r1", "not-there"] }, look = () => t.query(api.shares.view, { token });
    await ana.mutation(api.charts.save, { chart: { ...chart("c1", "Private label"), notes: "Secret note", tags: ["secret-tag"], readings: [{ id: "r1", date: "2026-01-02", title: "First", notes: "Chosen" }, { id: "r2", date: "2026-01-03", title: "Other", notes: "Secret reading" }], followUp: { date: "2026-02-03", what: "Secret plan" }, events: [{ id: "e", date: "2010-05-06", what: "Secret event" }] } });
    for (const f of [() => t.mutation(api.shares.save, link), () => t.mutation(api.shares.stop, { clientId: "c1" }), () => t.query(api.shares.list, {})]) await expect(f()).rejects.toThrow("Sign in");
    await expect(ben.mutation(api.shares.save, link)).rejects.toThrow("isn’t in your account"); await expect(ana.mutation(api.shares.save, { ...link, token: "short" })).rejects.toThrow("code");
    expect(await look()).toBeNull(); await ana.mutation(api.shares.save, link);
    const seen = (await look())!; expect(Object.keys(seen).sort()).toEqual(["chart", "readings", "title", "updatedAt", "words"]); expect(Object.keys(seen.chart).sort()).toEqual(["input", "offsetSource", "place", "zone"]); expect(seen.readings).toEqual([{ date: "2026-01-02", title: "First", notes: "Chosen" }]); expect(JSON.stringify(seen)).not.toMatch(/secret|private label|"ana"/i);
    // Someone else can't take over the code, see the link, or switch it off.
    await ben.mutation(api.charts.save, { chart: chart("c1", "Ben's") }); await expect(ben.mutation(api.shares.save, link)).rejects.toThrow("code"); await ben.mutation(api.shares.stop, { clientId: "c1" }); expect(await ben.query(api.shares.list, {})).toEqual([]); expect(await look()).not.toBeNull();
    // Later edits stay private until the page is updated.
    await ana.mutation(api.charts.save, { chart: chart("c1", "Changed", 9) }); expect((await look())!.readings).toHaveLength(1); await ana.mutation(api.shares.save, { ...link, words: "New" }); expect(await look()).toMatchObject({ words: "New", readings: [] });
    await ana.mutation(api.charts.remove, { clientId: "c1" }); expect(await look()).toBeNull(); await ana.mutation(api.charts.restore, { clientId: "c1" }); expect(await look()).not.toBeNull();
    await ana.mutation(api.shares.stop, { clientId: "c1" }); expect(await look()).toBeNull();
    await ana.mutation(api.shares.save, link); await ana.mutation(api.account.erase, {}); expect(await t.run((ctx) => ctx.db.query("shares").collect())).toEqual([]);
  });
  it("shows shared zodiacs to everyone, and only lets their owner change them", async () => {
    const { t, ana, ben } = start(), z = { ...ZODIACS[0], id: "z1", name: "Ana's signs" };
    await expect(t.mutation(api.zodiacs.publish, { zodiac: z, by: "" })).rejects.toThrow("Sign in");
    await expect(t.mutation(api.zodiacs.unpublish, { zodiacId: "z1" })).rejects.toThrow("Sign in");
    await ana.mutation(api.charts.save, { chart: chart("c1", "Private") });
    await ana.mutation(api.zodiacs.publish, { zodiac: z, by: "Ana" });
    const [seen] = await t.query(api.zodiacs.list, {});
    expect(seen).toMatchObject({ by: "Ana", zodiac: z, mine: false }); expect(Object.keys(seen).sort()).toEqual(["by", "hidden", "key", "mine", "updatedAt", "zodiac"]);
    // The same id from someone else makes a separate entry.
    await ben.mutation(api.zodiacs.publish, { zodiac: { ...z, name: "Ben's" }, by: "" }); await ben.mutation(api.zodiacs.unpublish, { zodiacId: "z1" });
    expect((await t.query(api.zodiacs.list, {})).map((e) => e.zodiac.name)).toEqual(["Ana's signs"]);
    await ana.mutation(api.zodiacs.publish, { zodiac: { ...z, version: 2 }, by: "" });
    expect((await ana.query(api.zodiacs.list, {})).map((e) => [e.zodiac.version, e.mine])).toEqual([[2, true]]);
    await ana.mutation(api.zodiacs.unpublish, { zodiacId: "z1" }); expect(await t.query(api.zodiacs.list, {})).toEqual([]);
  });
  it("refuses shared zodiacs that can't be drawn", async () => {
    const { ana } = start(), z = ZODIACS[0], put = (over: object) => ana.mutation(api.zodiacs.publish, { zodiac: { ...z, ...over }, by: "" });
    await expect(put({ name: " " })).rejects.toThrow("name"); await expect(put({ note: "x".repeat(501) })).rejects.toThrow("description");
    await expect(put({ segments: [...z.segments].reverse() })).rejects.toThrow("order"); await expect(put({ segments: z.segments.map((s) => ({ ...s, start: 400 })) })).rejects.toThrow("360");
    await expect(put({ fiducial: { kind: "star", star: "<b>", at: 0 } })).rejects.toThrow("star");
    for (const x of ZODIACS) await put({ ...x });
  });
  it("hides an entry after three people report it, but never the app's own", async () => {
    const { t, ana } = start(), as = (n: string) => t.withIdentity({ tokenIdentifier: n });
    await ana.mutation(api.zodiacs.publish, { zodiac: { ...ZODIACS[0], id: "bad" }, by: "" }); await t.mutation(internal.zodiacs.seed, { zodiac: { ...ZODIACS[0], id: "own" } });
    for (const e of await t.query(api.zodiacs.list, {})) { await expect(t.mutation(api.zodiacs.report, { key: e.key })).rejects.toThrow("Sign in"); for (const n of ["b", "b", "c"]) await as(n).mutation(api.zodiacs.report, { key: e.key }); }
    const left = await t.query(api.zodiacs.list, {}); expect(left).toHaveLength(2);
    for (const e of left) await as("d").mutation(api.zodiacs.report, { key: e.key });
    expect((await t.query(api.zodiacs.list, {})).map((e) => e.zodiac.id)).toEqual(["own"]); expect((await ana.query(api.zodiacs.list, {}))[0]).toMatchObject({ mine: true, hidden: true });
  });
  it("erases everything on request", async () => {
    const { t, ana } = start();
    await ana.mutation(api.charts.save, { chart: chart("a") }); await ana.mutation(api.charts.save, { chart: chart("b") }); await ana.mutation(api.charts.remove, { clientId: "b" }); await ana.mutation(api.settings.save, { settings }); await ana.mutation(api.zodiacs.publish, { zodiac: ZODIACS[0], by: "Ana" });
    await ana.mutation(api.account.erase, {});
    expect(await t.run(async (ctx) => [...await ctx.db.query("charts").collect(), ...await ctx.db.query("settings").collect(), ...await ctx.db.query("zodiacs").collect()])).toEqual([]);
  });
});
