// Chats with the assistant. A chat belongs to one person and one chart. Its history is only ever added to, never changed.
import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { BASE, MOST_ROUNDS, atMost } from "./askModel";
import { FIRST_CENTS, add, appSettings, refusal, spent } from "./budget";
import { guideText } from "./guide";
import { deleteChats, isAdmin, ownedAccess, ownedChart, ownedChat, ownedChats, requireOwner } from "./owned";

const MOST_TURNS = 80, MOST_SIZE = 400_000;
const draftOf = (ctx: QueryCtx | MutationCtx, chat: Id<"chats">) => ctx.db.query("drafts").withIndex("by_chat", (i) => i.eq("chat", chat)).unique();
const clear = async (ctx: MutationCtx, chat: Id<"chats">) => { const d = await draftOf(ctx, chat); if (d) await ctx.db.delete(d._id); };
const turnsOf = (ctx: QueryCtx | MutationCtx, chat: Id<"chats">) => ctx.db.query("turns").withIndex("by_chat", (i) => i.eq("chat", chat)).collect();

/** Whether this person can ask, and how much of their month is left. */
export const status = query({
  args: {},
  handler: async (ctx) => {
    const a = await ownedAccess(ctx), app = await appSettings(ctx);
    return { admin: await isAdmin(ctx), status: a?.status ?? "none" as const, on: app.aiOn, ready: !!process.env.ANTHROPIC_API_KEY, cents: a?.cents ?? 0, spent: a ? await spent(ctx, a.owner) : 0 };
  },
});
export const requestAccess = mutation({
  args: {},
  handler: async (ctx) => {
    const owner = await requireOwner(ctx), who = (await ctx.auth.getUserIdentity())!; if (await ownedAccess(ctx)) return;
    // The app's owner doesn't need to ask themselves.
    await ctx.db.insert("access", { owner, email: (who.email ?? "").slice(0, 200), name: (who.name ?? "").slice(0, 100), status: await isAdmin(ctx) ? "on" : "asked", cents: FIRST_CENTS, askedAt: Date.now() });
  },
});
export const chats = query({ args: { clientId: v.string() }, handler: async (ctx, { clientId }) => (await ownedChats(ctx, clientId)).map((c) => ({ id: c._id, title: c.title, updatedAt: c.updatedAt })) });
export const chat = query({
  args: { id: v.id("chats") },
  handler: async (ctx, { id }) => { const c = await ownedChat(ctx, id); return c && { id: c._id, clientId: c.clientId, title: c.title, state: c.state, problem: c.problem, guide: c.system.slice(c.base) }; },
});
// These two check the owner on their own rows and leave the chat alone, so a word arriving doesn't send the whole history again.
export const turns = query({ args: { id: v.id("chats") }, handler: async (ctx, { id }) => { const owner = await requireOwner(ctx); return (await turnsOf(ctx, id)).filter((t) => t.owner === owner).map((t) => ({ n: t.n, role: t.role, content: seen(t.content) })); } });
export const draft = query({ args: { id: v.id("chats") }, handler: async (ctx, { id }) => { const owner = await requireOwner(ctx), d = await draftOf(ctx, id); return d?.owner === owner ? d.text : ""; } });
/** The browser needs the words and the tool calls, not the private working in between. */
const seen = (content: string) => JSON.stringify((JSON.parse(content) as { type: string }[]).filter((b) => ["text", "tool_use", "tool_result"].includes(b.type)));

async function append(ctx: MutationCtx, c: Doc<"chats">, role: "user" | "assistant", content: unknown[], patch: Partial<Doc<"chats">>) {
  const s = JSON.stringify(content); if (s.length > 900_000) throw new ConvexError("That is too much for one message.");
  await ctx.db.insert("turns", { owner: c.owner, chat: c._id, n: c.turns, role, content: s, at: Date.now() });
  await ctx.db.patch(c._id, { turns: c.turns + 1, size: c.size + s.length, updatedAt: Date.now(), ...patch });
}
/** Holds back the most the next request could cost, then sends it. */
async function go(ctx: MutationCtx, id: Id<"chats">, first: boolean) {
  const c = (await ctx.db.get(id))!, most = atMost(c.model, c.size + c.system.length + 6000), no = await refusal(ctx, await ownedAccess(ctx), most);
  if (no) throw new ConvexError(no);
  await add(ctx, c.owner, most, first ? 1 : 0); await ctx.db.patch(id, { state: "working", problem: undefined, run: c.run + 1 }); await clear(ctx, id);
  await ctx.scheduler.runAfter(0, internal.askRun.run, { id, run: c.run + 1, held: most });
  // If the answer never comes back, the chat says so and can be tried again.
  await ctx.scheduler.runAfter(11 * 60e3, internal.ask.lost, { id, run: c.run + 1 });
}
const say = (text: string) => ({ type: "text" as const, text });

export const send = mutation({
  args: { chat: v.optional(v.id("chats")), clientId: v.string(), facts: v.string(), screen: v.string(), question: v.string() },
  handler: async (ctx, a) => {
    const owner = await requireOwner(ctx), q = a.question.trim();
    if (!q || q.length > 4000) throw new ConvexError("Keep a question between 1 and 4,000 characters.");
    if (a.facts.length > 60_000 || a.screen.length > 20_000) throw new ConvexError("There is too much on the screen to send.");
    let c = a.chat ? await ownedChat(ctx, a.chat) : null;
    if (a.chat && (!c || c.clientId !== a.clientId)) throw new ConvexError("That chat isn’t here any more.");
    if (!c) {
      const chart = await ownedChart(ctx, a.clientId); if (!chart || chart.deletedAt) throw new ConvexError("Save this chart to your account first, then ask again.");
      // Everything that comes before the chat is fixed when it starts. A changed guidebook applies from the next chat.
      const id = await ctx.db.insert("chats", { owner, clientId: a.clientId, title: q.slice(0, 80), system: BASE + await guideText(ctx, a.clientId), base: BASE.length, model: (await appSettings(ctx)).model, facts: "", state: "idle", rounds: 0, turns: 0, size: 0, run: 0, updatedAt: Date.now() });
      c = (await ctx.db.get(id))!;
    }
    if (c.state === "working" || c.state === "tools") throw new ConvexError("Wait for the answer first, or stop it.");
    if (c.state === "closed" || c.turns >= MOST_TURNS || c.size > MOST_SIZE) throw new ConvexError("This chat is full. Start a new one to go on.");
    const news = a.facts !== c.facts;
    await append(ctx, c, "user", [...(news ? [say(`<chart>${c.facts ? "\nThe chart or its settings have changed. These facts replace the earlier ones." : ""}\n${a.facts}\n</chart>`)] : []), say(`<screen>\n${a.screen}\n</screen>`), say(q)], { facts: a.facts, rounds: 0 });
    await go(ctx, c._id, true); return c._id;
  },
});
/** Answers from the person's own browser to what the assistant asked for. */
export const results = mutation({
  args: { id: v.id("chats"), results: v.array(v.object({ id: v.string(), text: v.string(), failed: v.optional(v.boolean()) })) },
  handler: async (ctx, { id, results }) => {
    const c = await ownedChat(ctx, id); if (!c || c.state !== "tools") return;
    const last = (await turnsOf(ctx, id)).at(-1)!, asked = (JSON.parse(last.content) as { type: string; id?: string }[]).filter((b) => b.type === "tool_use").map((b) => b.id!);
    if (asked.length !== results.length || !asked.every((x) => results.some((r) => r.id === x))) throw new ConvexError("Those results don’t match what was asked.");
    if (results.some((r) => r.text.length > 60_000)) throw new ConvexError("That result is too long.");
    const spentUp = c.rounds + 1 >= MOST_ROUNDS;
    await append(ctx, c, "user", asked.map((x) => { const r = results.find((y) => y.id === x)!; return { type: "tool_result", tool_use_id: x, content: r.text + (spentUp ? "\nThat was the last look-up for this question. Answer now with what you have." : ""), ...(r.failed ? { is_error: true } : {}) }; }), { rounds: c.rounds + 1 });
    if (c.rounds + 1 > MOST_ROUNDS) return void (await ctx.db.patch(id, { state: "failed", problem: "That question needed too many look-ups. Try a narrower one." }));
    try { await go(ctx, id, false); } catch (e) { await ctx.db.patch(id, { state: "failed", problem: e instanceof ConvexError ? String(e.data) : "That didn’t work. Try again." }); }
  },
});
export const retry = mutation({ args: { id: v.id("chats") }, handler: async (ctx, { id }) => { const c = await ownedChat(ctx, id); if (c?.state === "failed" && c.turns) await go(ctx, id, false); } });
/** Stops waiting. What is already being written is still paid for, but not shown. */
export const stop = mutation({
  args: { id: v.id("chats") },
  handler: async (ctx, { id }) => {
    const c = await ownedChat(ctx, id); if (!c || c.state !== "working" && c.state !== "tools") return;
    if (c.state === "tools") { const last = (await turnsOf(ctx, id)).at(-1)!; await append(ctx, c, "user", (JSON.parse(last.content) as { type: string; id: string }[]).filter((b) => b.type === "tool_use").map((b) => ({ type: "tool_result", tool_use_id: b.id, content: "The person stopped this before it was looked up.", is_error: true })), { state: "failed", problem: "Stopped." }); }
    else { await ctx.db.patch(id, { state: "failed", problem: "Stopped.", run: c.run + 1 }); await clear(ctx, id); }
  },
});
export const remove = mutation({ args: { id: v.id("chats") }, handler: async (ctx, { id }) => { const c = await ownedChat(ctx, id); if (c) await deleteChats(ctx, [c]); } });

// Everything below is called only by askRun.
const mine = async (ctx: MutationCtx, id: Id<"chats">, run: number) => { const c = await ctx.db.get(id); return c && c.run === run && c.state === "working" ? c : null; };
export const begin = internalMutation({ args: { id: v.id("chats"), run: v.number() }, handler: async (ctx, { id, run }) => { const c = await mine(ctx, id, run); return c && { system: c.system, base: c.base, model: c.model, turns: (await turnsOf(ctx, id)).map(({ role, content }) => ({ role, content })) }; } });
/** Returns false when the person has stopped or deleted the chat. */
export const progress = internalMutation({ args: { id: v.id("chats"), run: v.number(), live: v.string() }, handler: async (ctx, { id, run, live }) => { const c = await mine(ctx, id, run); if (!c) return false; const d = await draftOf(ctx, id); if (d) await ctx.db.patch(d._id, { text: live }); else await ctx.db.insert("drafts", { owner: c.owner, chat: id, text: live }); return true; } });
export const finish = internalMutation({
  args: { id: v.id("chats"), run: v.number(), owner: v.string(), held: v.number(), cost: v.number(), month: v.string(), content: v.optional(v.string()), state: v.union(v.literal("idle"), v.literal("tools"), v.literal("failed"), v.literal("closed")), problem: v.optional(v.string()) },
  handler: async (ctx, a) => {
    await add(ctx, a.owner, a.cost - a.held, 0, a.month);
    const c = await mine(ctx, a.id, a.run); if (!c) return; await clear(ctx, a.id);
    if (a.content) await append(ctx, c, "assistant", JSON.parse(a.content), { state: a.state, problem: a.problem }); else await ctx.db.patch(a.id, { state: a.state, problem: a.problem });
  },
});
export const ownerOf = internalMutation({ args: { id: v.id("chats") }, handler: async (ctx, { id }) => (await ctx.db.get(id))?.owner ?? null });
export const lost = internalMutation({ args: { id: v.id("chats"), run: v.number() }, handler: async (ctx, { id, run }) => { if (await mine(ctx, id, run)) await ctx.db.patch(id, { state: "failed", problem: "The answer didn’t come back. Try again." }); } });
