// The guidebook: one person's own meanings, voice and method. Nothing is added unless they choose to save it.
import { ConvexError, v } from "convex/values";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { part } from "./model";
import { ownedChart, ownedNotes, requireOwner } from "./owned";

const MOST = 40_000, HEAD = { meanings: "Meanings", voice: "Voice", method: "Method", examples: "Examples of this astrologer's writing" } as const;
/** The notes that apply to one chart: the general ones, and those kept for that client. */
export async function guideText(ctx: QueryCtx | MutationCtx, clientId: string) {
  const all = (await ownedNotes(ctx)).filter((n) => !n.gone && (!n.clientId || n.clientId === clientId)); if (!all.length) return "\n\nThe guidebook is empty so far.";
  return `\n\n<guidebook>\n${(Object.keys(HEAD) as (keyof typeof HEAD)[]).map((p) => { const l = all.filter((n) => n.part === p); return l.length ? `${HEAD[p]}\n${l.map((n) => `[note-${n.number}] ${n.about ? `${n.about}: ` : ""}${n.text.replace(/\s*\n+\s*/g, " ")}${n.clientId ? " (for this client only)" : ""}`).join("\n")}\n` : ""; }).filter(Boolean).join("\n")}</guidebook>`;
}
export const list = query({ args: {}, handler: async (ctx) => (await ownedNotes(ctx)).map(({ _id, _creationTime, owner, ...n }) => ({ id: _id, ...n })) });
export const save = mutation({
  args: { id: v.optional(v.id("notes")), part, about: v.string(), text: v.string(), clientId: v.optional(v.string()) },
  handler: async (ctx, a) => {
    const owner = await requireOwner(ctx), all = await ownedNotes(ctx), about = a.about.trim(), text = a.text.trim();
    if (!text || text.length > 6000 || about.length > 120) throw new ConvexError("Keep a note under 6,000 characters, and what it’s about under 120.");
    if (a.clientId && !(await ownedChart(ctx, a.clientId))) throw new ConvexError("That chart isn’t in your account.");
    const old = a.id ? all.find((n) => n._id === a.id) : undefined; if (a.id && !old) throw new ConvexError("That note isn’t here any more.");
    if (all.filter((n) => !n.gone && n._id !== a.id).reduce((s, n) => s + n.text.length + n.about.length, 0) + text.length > MOST) throw new ConvexError("The guidebook is full. Shorten or delete something first.");
    const row = { part: a.part, about, text, clientId: a.clientId, updatedAt: Date.now(), gone: undefined };
    if (old) { await ctx.db.patch(old._id, { ...row, was: [{ part: old.part, about: old.about, text: old.text, at: old.updatedAt }, ...old.was].slice(0, 20) }); return old.number; }
    const number = Math.max(0, ...all.map((n) => n.number)) + 1; await ctx.db.insert("notes", { owner, ...row, number, was: [] }); return number;
  },
});
export const setGone = mutation({ args: { id: v.id("notes"), gone: v.boolean() }, handler: async (ctx, { id, gone }) => { const n = (await ownedNotes(ctx)).find((x) => x._id === id); if (n) await ctx.db.patch(id, { gone: gone || undefined, updatedAt: Date.now() }); } });
