import { mutation } from "./_generated/server";
import { ownedCharts, ownedSettings, ownedShares, requireOwner } from "./owned";

/** Deletes everything we hold for the signed-in person, straight away. */
export const erase = mutation({
  args: {},
  handler: async (ctx) => {
    for (const c of await ownedCharts(ctx, "all")) await ctx.db.delete(c._id);
    for (const l of await ownedShares(ctx)) await ctx.db.delete(l._id);
    const s = await ownedSettings(ctx);
    if (s) await ctx.db.delete(s._id);
    const owner = await requireOwner(ctx);
    for (const z of await ctx.db.query("zodiacs").withIndex("by_owner", (i) => i.eq("owner", owner)).collect()) await ctx.db.delete(z._id);
    for (const r of await ctx.db.query("reports").withIndex("by_owner", (i) => i.eq("owner", owner)).collect()) await ctx.db.delete(r._id);
  },
});
