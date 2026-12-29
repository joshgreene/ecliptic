import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { settingsFields } from "./model";
import { ownedSettings, requireOwner } from "./owned";

export const get = query({
  args: {},
  handler: async (ctx) => { const s = await ownedSettings(ctx); return s ? { zodiacs: s.zodiacs, ...(s.newCharts ? { newCharts: s.newCharts } : {}), aspects: s.aspects, transits: s.transits, ...(s.setups ? { setups: s.setups } : {}) } : null; },
});
export const save = mutation({
  args: { settings: v.object(settingsFields) },
  handler: async (ctx, { settings }) => {
    const owner = await requireOwner(ctx);
    if (settings.zodiacs.length > 100 || settings.zodiacs.some((z) => z.segments.length > 60)) throw new ConvexError("That is too many zodiacs to save.");
    const sets = [{ name: "", transits: settings.transits }, ...(settings.setups ?? [])];
    if (sets.length > 101 || sets.some((s) => s.name.length > 80 || (s.transits.own ?? []).length > 80 || (s.transits.own ?? []).some((o) => o.orbs.length > 9 || o.orbs.some((q) => !(q.orb > 0 && q.orb <= 15))))) throw new ConvexError("Those transit setups can’t be saved.");
    const old = await ownedSettings(ctx);
    if (old) await ctx.db.patch(old._id, settings); else await ctx.db.insert("settings", { ...settings, owner });
  },
});
