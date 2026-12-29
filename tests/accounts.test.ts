// @vitest-environment edge-runtime
import { convexTest } from "convex-test";
import { describe, expect, it, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import schema from "../convex/schema";
import { DEFAULT_ASPECTS } from "@/engine/aspects";
import { ZODIACS } from "@/engine/zodiac";

const modules = import.meta.glob("../convex/**/*.ts");
const start = () => { const t = convexTest(schema, modules); return { t, ana: t.withIdentity({ tokenIdentifier: "ana" }), ben: t.withIdentity({ tokenIdentifier: "ben" }) }; };
const chart = (clientId = "c1", name = "Invented", updatedAt = 1) => ({
  clientId, name, place: "Greenwich", zone: "Europe/London", offsetSource: "records" as const, tags: [], notes: "", updatedAt,
  input: { date: "2027-01-01", time: "12:00", offset: 0, lat: 51.5, lon: 0, zodiac: ZODIACS[0], houses: "equal" as const, observer: "topocentric" as const, nodes: "true" as const },
});
const settings = { zodiacs: [ZODIACS[0]], aspects: DEFAULT_ASPECTS, transits: { bodies: ["saturn" as const], types: ["square" as const], orb: 1 } };

describe("accounts", () => {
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
  it("erases everything on request", async () => {
    const { t, ana } = start();
    await ana.mutation(api.charts.save, { chart: chart("a") }); await ana.mutation(api.charts.save, { chart: chart("b") }); await ana.mutation(api.charts.remove, { clientId: "b" }); await ana.mutation(api.settings.save, { settings });
    await ana.mutation(api.account.erase, {});
    expect(await t.run(async (ctx) => [...await ctx.db.query("charts").collect(), ...await ctx.db.query("settings").collect()])).toEqual([]);
  });
});
