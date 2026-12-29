// Every read and write of personal data goes through this file.
// Convex does not check ownership by itself, so nothing else may query these tables for a user.
import { ConvexError } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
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

// The assistant.
/** The people who run the app, named in the ADMINS setting by sign-in id or confirmed email address. With no setting, nobody is. */
export async function isAdmin(ctx: QueryCtx | MutationCtx) {
  const who = await ctx.auth.getUserIdentity(), list = (process.env.ADMINS ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  return !!who && (list.includes(who.tokenIdentifier.toLowerCase()) || !!who.email && who.emailVerified === true && list.includes(who.email.toLowerCase()));
}
export async function requireAdmin(ctx: QueryCtx | MutationCtx) { const owner = await requireOwner(ctx); if (!(await isAdmin(ctx))) throw new ConvexError("Only the app’s owner can do that."); return owner; }
export async function ownedAccess(ctx: QueryCtx | MutationCtx) {
  const owner = await requireOwner(ctx);
  return ctx.db.query("access").withIndex("by_owner", (i) => i.eq("owner", owner)).unique();
}
export async function ownedChat(ctx: QueryCtx | MutationCtx, id: Id<"chats">) {
  const owner = await requireOwner(ctx), c = await ctx.db.get(id);
  return c && c.owner === owner ? c : null;
}
export async function ownedChats(ctx: QueryCtx | MutationCtx, clientId?: string) {
  const owner = await requireOwner(ctx);
  return ctx.db.query("chats").withIndex("by_owner", (i) => { const mine = i.eq("owner", owner); return clientId === undefined ? mine : mine.eq("clientId", clientId); }).order("desc").collect();
}
export async function ownedNotes(ctx: QueryCtx | MutationCtx) {
  const owner = await requireOwner(ctx);
  return ctx.db.query("notes").withIndex("by_owner", (i) => i.eq("owner", owner)).collect();
}
/** Deletes chats with everything said in them. */
export async function deleteChats(ctx: MutationCtx, chats: Doc<"chats">[]) {
  for (const c of chats) { for (const t of await ctx.db.query("turns").withIndex("by_chat", (i) => i.eq("chat", c._id)).collect()) await ctx.db.delete(t._id); for (const d of await ctx.db.query("drafts").withIndex("by_chat", (i) => i.eq("chat", c._id)).collect()) await ctx.db.delete(d._id); await ctx.db.delete(c._id); }
}
