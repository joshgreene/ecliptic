import { ConvexError, v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import { chartFields } from "./model";
import { deleteChats, ownedChart, ownedCharts, requireOwner } from "./owned";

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
    const day = (d: string) => /^\d{4}-\d\d-\d\d$/.test(d), file = chart.readings ?? [];
    if (file.length > 500 || new TextEncoder().encode(JSON.stringify(file)).length > 400_000) throw new ConvexError("This client’s readings are full. Move some to another chart.");
    if (!file.every((r) => day(r.date) && r.id.length <= 64 && r.title.length <= 200 && r.notes.length <= 50_000)) throw new ConvexError("A reading has no valid date, or is too long.");
    if (chart.followUp && (!day(chart.followUp.date) || chart.followUp.what.length > 300)) throw new ConvexError("That follow-up has no valid date, or is too long.");
    if (chart.events && (chart.events.length > 50 || !chart.events.every((e) => day(e.date) && e.id.length <= 64 && e.what.length <= 200))) throw new ConvexError("There are too many events, or one is too long.");
    if (chart.adjustedFrom && (chart.adjustedFrom.date.length > 10 || chart.adjustedFrom.time.length > 8)) throw new ConvexError("That birth time isn’t valid.");
    if (chart.input.zodiac.segments.length > 60) throw new ConvexError("That zodiac has too many signs.");
    const old = await ownedChart(ctx, chart.clientId);
    if (!old) return void (await ctx.db.insert("charts", { ...chart, owner }));
    // Two devices can save the same chart. The later edit wins.
    if (chart.updatedAt >= old.updatedAt) await ctx.db.patch(old._id, { readings: undefined, followUp: undefined, events: undefined, adjustedFrom: undefined, ...chart });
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
    for (const c of old) {
      for (const s of await ctx.db.query("shares").withIndex("by_owner", (i) => i.eq("owner", c.owner).eq("clientId", c.clientId)).collect()) await ctx.db.delete(s._id);
      await deleteChats(ctx, await ctx.db.query("chats").withIndex("by_owner", (i) => i.eq("owner", c.owner).eq("clientId", c.clientId)).collect());
      for (const n of await ctx.db.query("notes").withIndex("by_owner", (i) => i.eq("owner", c.owner)).collect()) if (n.clientId === c.clientId) await ctx.db.delete(n._id);
      await ctx.db.delete(c._id);
    }
  },
});
