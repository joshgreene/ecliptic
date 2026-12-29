// Spending. The most a request could cost is counted before it is sent, then corrected to what it did cost, so no run of questions can slip past a limit.
import type { MutationCtx, QueryCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";

export const DEFAULTS = { aiOn: true, ceiling: 10_000, model: "claude-opus-5-6" as const };
/** What someone gets when first let in, in cents a month. */
export const FIRST_CENTS = 200;
const ALL = "all";
export const month = () => new Date().toISOString().slice(0, 7);
export async function appSettings(ctx: QueryCtx | MutationCtx) { const a = await ctx.db.query("app").first(); return a ? { aiOn: a.aiOn, ceiling: a.ceiling, model: a.model } : DEFAULTS; }
const row = (ctx: QueryCtx | MutationCtx, owner: string, m: string) => ctx.db.query("spend").withIndex("by_month", (i) => i.eq("month", m).eq("owner", owner)).unique();
export const spent = async (ctx: QueryCtx | MutationCtx, owner = ALL) => (await row(ctx, owner, month()))?.micros ?? 0;
export async function add(ctx: MutationCtx, owner: string, micros: number, questions = 0, m = month()) {
  for (const o of [owner, ALL]) { const r = await row(ctx, o, m); if (r) await ctx.db.patch(r._id, { micros: Math.max(0, r.micros + micros), questions: r.questions + questions }); else await ctx.db.insert("spend", { owner: o, month: m, micros: Math.max(0, micros), questions }); }
}
/** Why a request can't go ahead, or nothing when it can. */
export async function refusal(ctx: QueryCtx | MutationCtx, access: Doc<"access"> | null, most: number) {
  const app = await appSettings(ctx);
  if (!app.aiOn) return "The assistant is switched off at the moment.";
  if (access?.status !== "on") return "The assistant isn’t switched on for your account.";
  if (await spent(ctx, access.owner) + most > access.cents * 10_000) return "You’ve reached your limit for this month.";
  if (await spent(ctx) + most > app.ceiling * 10_000) return "The app has reached its limit for this month.";
}
