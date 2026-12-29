// Every read and write of personal data goes through this file.
// Convex does not check ownership by itself, so nothing else may query these tables for a user.
import { ConvexError } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";

export async function requireOwner(ctx: QueryCtx | MutationCtx): Promise<string> {
  const who = await ctx.auth.getUserIdentity();
  if (!who) throw new ConvexError("Sign in first.");
  return who.tokenIdentifier;
}
export async function ownedCharts(ctx: QueryCtx | MutationCtx, which: "live" | "deleted" | "all") {
  const owner = await requireOwner(ctx);
  const q = ctx.db.query("charts").withIndex("by_owner", (i) => {
    const mine = i.eq("owner", owner);
    return which === "live" ? mine.eq("deletedAt", undefined) : which === "deleted" ? mine.gt("deletedAt", 0) : mine;
  });
  return q.collect();
}
/** Looks a chart up by the owner and its id together, so another person's chart is simply not found. */
export async function ownedChart(ctx: QueryCtx | MutationCtx, clientId: string) {
  const owner = await requireOwner(ctx);
  return ctx.db.query("charts").withIndex("by_owner_client", (i) => i.eq("owner", owner).eq("clientId", clientId)).unique();
}
export async function ownedSettings(ctx: QueryCtx | MutationCtx) {
  const owner = await requireOwner(ctx);
  return ctx.db.query("settings").withIndex("by_owner", (i) => i.eq("owner", owner)).unique();
}
export async function ownedShares(ctx: QueryCtx | MutationCtx) {
  const owner = await requireOwner(ctx);
  return ctx.db.query("shares").withIndex("by_owner", (i) => i.eq("owner", owner)).collect();
}
export async function ownedShare(ctx: QueryCtx | MutationCtx, clientId: string) {
  const owner = await requireOwner(ctx);
  return ctx.db.query("shares").withIndex("by_owner", (i) => i.eq("owner", owner).eq("clientId", clientId)).unique();
}
/** The chart behind a link, used only to check it hasn't been deleted. */
export const chartOfShare = (ctx: QueryCtx | MutationCtx, s: Doc<"shares">) => ctx.db.query("charts").withIndex("by_owner_client", (i) => i.eq("owner", s.owner).eq("clientId", s.clientId)).unique();
