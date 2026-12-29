// A private link to one chart. The link holds a long random code; whoever has it sees what was chosen for them and nothing else.
import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { chartOfShare, ownedChart, ownedSettings, ownedShare, ownedShares } from "./owned";

export const list = query({ args: {}, handler: async (ctx) => (await ownedShares(ctx)).map(({ clientId, token, title, words, readings, updatedAt }) => ({ clientId, token, title, words, readings: readings.map((r) => r.id), updatedAt })) });

/** Copies the chart as it is now. Nothing reaches the client until this runs again. */
export const save = mutation({
  args: { clientId: v.string(), token: v.string(), title: v.string(), words: v.string(), readings: v.array(v.string()) },
  handler: async (ctx, a) => {
    const c = await ownedChart(ctx, a.clientId);
    if (!c || c.deletedAt) throw new ConvexError("That chart isn’t in your account yet. Try again in a moment.");
    if (!/^[A-Za-z0-9_-]{32}$/.test(a.token)) throw new ConvexError("That link code isn’t valid.");
    if (!a.title.trim() || a.title.length > 200) throw new ConvexError("Give the page a name of up to 200 characters.");
    if (a.words.length > 20_000) throw new ConvexError("That message is too long.");
    const old = await ownedShare(ctx, a.clientId), taken = await ctx.db.query("shares").withIndex("by_token", (i) => i.eq("token", a.token)).unique();
    if (taken && taken._id !== old?._id) throw new ConvexError("That link code isn’t valid.");
    const row = { owner: c.owner, clientId: a.clientId, token: a.token, title: a.title.trim(), words: a.words, readings: (c.readings ?? []).filter((r) => a.readings.includes(r.id)), updatedAt: Date.now(),
      chart: { place: c.place, zone: c.zone, offsetSource: c.offsetSource, input: c.input, ...(c.adjustedFrom ? { adjustedFrom: c.adjustedFrom } : {}) }, aspects: (await ownedSettings(ctx))?.aspects };
    if (old) await ctx.db.replace(old._id, row); else await ctx.db.insert("shares", row);
  },
});
export const stop = mutation({ args: { clientId: v.string() }, handler: async (ctx, { clientId }) => { const s = await ownedShare(ctx, clientId); if (s) await ctx.db.delete(s._id); } });
/** Open to anyone holding the code. It returns only what was chosen, and never who made it. */
export const view = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const s = await ctx.db.query("shares").withIndex("by_token", (i) => i.eq("token", token)).unique(); if (!s) return null;
    const c = await chartOfShare(ctx, s); if (!c || c.deletedAt) return null;
    return { title: s.title, words: s.words, readings: s.readings.map(({ date, title, notes }) => ({ date, title, notes })), chart: s.chart, aspects: s.aspects, updatedAt: s.updatedAt };
  },
});
