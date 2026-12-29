// The public library of zodiacs. Anyone can read it, signed in or not. Only an entry's owner can change it.
// Charts and settings never come through here.
import { ConvexError, v, type Infer } from "convex/values";
import { internalMutation, mutation, query, type MutationCtx } from "./_generated/server";
import { zodiac as zodiacFields } from "./model";
import { requireOwner } from "./owned";

/** Entries added by the app itself. No account can have this owner, because real ones carry the sign-in address. */
const HOUSE = "ecliptic", MOST = 50, HIDE_AT = 3;
type Z = Infer<typeof zodiacFields>;

function check(z: Z, by: string) {
  const s = z.segments, starts = s.map((x) => x.start);
  if (!z.id || z.id.length > 64) throw new ConvexError("That zodiac has no valid id.");
  if (!z.name.trim() || z.name.length > 100) throw new ConvexError("Give the zodiac a name of up to 100 characters.");
  if ((z.note ?? "").length > 500) throw new ConvexError("Keep the description under 500 characters.");
  if (by.length > 60) throw new ConvexError("Keep your name under 60 characters.");
  if (!Number.isInteger(z.version) || z.version < 1) throw new ConvexError("That zodiac has no valid version.");
  if (s.length < 2 || s.length > 60 || starts.some((x) => !(x >= 0 && x < 360))) throw new ConvexError("Every sign must start from 0 up to 360.");
  // Going round the circle once means the starts step down exactly once.
  if (new Set(starts).size !== s.length || starts.filter((x, i) => starts[(i + 1) % s.length] < x).length !== 1) throw new ConvexError("The signs are out of order.");
  const f = z.fiducial;
  if (f.kind === "star" && (!/^[\w ,]{1,40}$/.test(f.star) || !Number.isFinite(f.at))) throw new ConvexError("That zodiac's star is not valid.");
  if (f.kind === "ayanamsha" && !(Number.isInteger(f.mode) && f.mode >= 0 && f.mode < 60)) throw new ConvexError("That zodiac's starting point is not valid.");
}
async function put(ctx: MutationCtx, owner: string, z: Z, by: string) {
  check(z, by);
  const row = { owner, zodiacId: z.id, by: by.trim(), zodiac: { ...z, name: z.name.trim() }, updatedAt: Date.now() };
  const old = await ctx.db.query("zodiacs").withIndex("by_owner", (i) => i.eq("owner", owner).eq("zodiacId", z.id)).unique();
  if (old) return void (await ctx.db.patch(old._id, row));
  if ((await ctx.db.query("zodiacs").withIndex("by_owner", (i) => i.eq("owner", owner)).collect()).length >= MOST) throw new ConvexError(`You can share up to ${MOST} zodiacs.`);
  await ctx.db.insert("zodiacs", { ...row, hidden: false });
}

export const list = query({
  args: {},
  handler: async (ctx) => {
    const me = (await ctx.auth.getUserIdentity())?.tokenIdentifier;
    const seen = await ctx.db.query("zodiacs").withIndex("by_hidden", (i) => i.eq("hidden", false)).order("desc").take(500);
    const mine = me ? await ctx.db.query("zodiacs").withIndex("by_owner", (i) => i.eq("owner", me)).collect() : [];
    return [...mine, ...seen.filter((r) => r.owner !== me)].map((r) => ({ key: r._id, by: r.by, zodiac: r.zodiac, updatedAt: r.updatedAt, mine: r.owner === me, hidden: r.hidden }));
  },
});
export const publish = mutation({ args: { zodiac: zodiacFields, by: v.string() }, handler: async (ctx, { zodiac, by }) => put(ctx, await requireOwner(ctx), zodiac, by) });
export const unpublish = mutation({
  args: { zodiacId: v.string() },
  handler: async (ctx, { zodiacId }) => {
    const owner = await requireOwner(ctx), r = await ctx.db.query("zodiacs").withIndex("by_owner", (i) => i.eq("owner", owner).eq("zodiacId", zodiacId)).unique();
    if (r) await ctx.db.delete(r._id);
  },
});
/** Three different people reporting an entry hides it until someone has looked at it. */
export const report = mutation({
  args: { key: v.id("zodiacs") },
  handler: async (ctx, { key }) => {
    const owner = await requireOwner(ctx), r = await ctx.db.get(key);
    if (!r || r.owner === owner) return;
    const all = await ctx.db.query("reports").withIndex("by_entry", (i) => i.eq("entry", key)).collect();
    if (all.some((x) => x.owner === owner)) return;
    await ctx.db.insert("reports", { entry: key, owner });
    if (all.length + 1 >= HIDE_AT && r.owner !== HOUSE) await ctx.db.patch(key, { hidden: true });
  },
});
/** Run by hand to add or update an entry that belongs to the app. */
export const seed = internalMutation({ args: { zodiac: zodiacFields }, handler: (ctx, { zodiac }) => put(ctx, HOUSE, zodiac, "") });
