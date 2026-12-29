// For the app's owner only. It shows who can use the assistant and what it costs, never anyone's charts, chats or guidebook.
import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { appSettings, month } from "./budget";
import { appFields } from "./model";
import { requireAdmin } from "./owned";

export const overview = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx); const m = month(), use = await ctx.db.query("spend").withIndex("by_month", (i) => i.eq("month", m)).collect(), all = use.find((u) => u.owner === "all"), months = await ctx.db.query("spend").withIndex("by_owner", (i) => i.eq("owner", "all")).collect();
    const reports = await ctx.db.query("reports").take(1000), entries = new Map<string, number>(); for (const r of reports) entries.set(r.entry, (entries.get(r.entry) ?? 0) + 1);
    return {
      app: await appSettings(ctx), ready: !!process.env.ANTHROPIC_API_KEY, month: m, micros: all?.micros ?? 0, questions: all?.questions ?? 0, months: months.map((x) => ({ month: x.month, micros: x.micros, questions: x.questions })).sort((a, b) => b.month.localeCompare(a.month)).slice(0, 12),
      people: (await ctx.db.query("access").take(1000)).map((p) => { const u = use.find((x) => x.owner === p.owner); return { id: p._id, email: p.email, name: p.name, status: p.status, cents: p.cents, micros: u?.micros ?? 0, questions: u?.questions ?? 0 }; }),
      zodiacs: (await Promise.all([...new Set(reports.map((r) => r.entry))].map((id) => ctx.db.get(id)))).flatMap((z) => z ? [{ id: z._id, name: z.zodiac.name, note: z.zodiac.note ?? "", by: z.by, hidden: z.hidden, reports: entries.get(z._id) ?? 0 }] : []),
    };
  },
});
export const setApp = mutation({
  args: appFields,
  handler: async (ctx, a) => { await requireAdmin(ctx); if (!Number.isInteger(a.ceiling) || a.ceiling < 0 || a.ceiling > 100_000) throw new ConvexError("Set a limit from $0 to $1,000."); const old = await ctx.db.query("app").first(); if (old) await ctx.db.patch(old._id, a); else await ctx.db.insert("app", a); },
});
export const setPerson = mutation({
  args: { id: v.id("access"), on: v.boolean(), cents: v.number() },
  handler: async (ctx, { id, on, cents }) => { await requireAdmin(ctx); if (!Number.isInteger(cents) || cents < 0 || cents > 100_000) throw new ConvexError("Set a limit from $0 to $1,000."); if (await ctx.db.get(id)) await ctx.db.patch(id, { status: on ? "on" : "off", cents }); },
});
/** Settles the reports on a zodiac: it goes back in the library, or stays out of it. */
export const settleZodiac = mutation({
  args: { id: v.id("zodiacs"), hidden: v.boolean() },
  handler: async (ctx, { id, hidden }) => { await requireAdmin(ctx); if (!(await ctx.db.get(id))) return; await ctx.db.patch(id, { hidden }); if (!hidden) for (const r of await ctx.db.query("reports").withIndex("by_entry", (i) => i.eq("entry", id)).collect()) await ctx.db.delete(r._id); },
});
