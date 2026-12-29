import { ConvexError, v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import { chartFields } from "./model";
import { ownedChart, ownedCharts, requireOwner } from "./owned";

const DAY = 86400e3;
const strip = <T extends { _id: unknown; _creationTime: unknown; owner: unknown }>({ _id, _creationTime, owner, ...rest }: T) => rest;

export const list = query({ args: {}, handler: async (ctx) => (await ownedCharts(ctx, "live")).map(strip) });
export const deleted = query({ args: {}, handler: async (ctx) => (await ownedCharts(ctx, "deleted")).map(strip) });

export const save = mutation({
  args: { chart: v.object(chartFields) },
  handler: async (ctx, { chart }) => {
    const owner = await requireOwner(ctx);
    if (!chart.clientId || chart.clientId.length > 64) throw new ConvexError("That chart has no valid id.");
    if (chart.name.length > 200 || chart.place.length > 300) throw new ConvexError("That name or place is too long.");
    if (chart.notes.length > 100_000) throw new ConvexError("Those notes are too long to save.");
    if (chart.tags.length > 50 || chart.tags.some((t) => t.length > 60)) throw new ConvexError("There are too many tags, or one is too long.");
    if (chart.input.zodiac.segments.length > 60) throw new ConvexError("That zodiac has too many signs.");
    const old = await ownedChart(ctx, chart.clientId);
    if (!old) return void (await ctx.db.insert("charts", { ...chart, owner }));
    // Two devices can save the same chart. The later edit wins.
    if (chart.updatedAt >= old.updatedAt) await ctx.db.patch(old._id, chart);
  },
});
export const remove = mutation({
  args: { clientId: v.string() },
  handler: async (ctx, { clientId }) => { const c = await ownedChart(ctx, clientId); if (c && !c.deletedAt) await ctx.db.patch(c._id, { deletedAt: Date.now() }); },
});
export const restore = mutation({
  args: { clientId: v.string() },
  handler: async (ctx, { clientId }) => { const c = await ownedChart(ctx, clientId); if (c) await ctx.db.patch(c._id, { deletedAt: undefined }); },
});
/** Runs daily. Charts deleted more than 30 days ago are removed for good. */
export const purge = internalMutation({
  args: {},
  handler: async (ctx) => {
    const old = await ctx.db.query("charts").withIndex("by_deleted", (i) => i.gt("deletedAt", 0).lt("deletedAt", Date.now() - 30 * DAY)).take(500);
    for (const c of old) await ctx.db.delete(c._id);
  },
});
