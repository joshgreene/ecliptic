import { mutation } from "./_generated/server";
import { ownedCharts, ownedSettings } from "./owned";

/** Deletes everything we hold for the signed-in person, straight away. */
export const erase = mutation({
  args: {},
  handler: async (ctx) => {
    for (const c of await ownedCharts(ctx, "all")) await ctx.db.delete(c._id);
    const s = await ownedSettings(ctx);
    if (s) await ctx.db.delete(s._id);
  },
});
