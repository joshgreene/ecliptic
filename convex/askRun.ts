"use node";
import Anthropic from "@anthropic-ai/sdk";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction } from "./_generated/server";
import { call } from "./askCall";

export const run = internalAction({
  args: { id: v.id("chats"), run: v.number(), held: v.number() },
  handler: async (ctx, { id, run, held }): Promise<void> => {
    const month = new Date().toISOString().slice(0, 7), owner: string | null = await ctx.runMutation(internal.ask.ownerOf, { id }); if (!owner) return;
    const got = await ctx.runMutation(internal.ask.begin, { id, run }), done = (x: { cost: number; content?: string; state: "idle" | "tools" | "failed" | "closed"; problem?: string }) => ctx.runMutation(internal.ask.finish, { id, run, owner, held, month, ...x });
    // Stopped before it began, so nothing was spent.
    if (!got) return void (await done({ cost: 0, state: "failed" }));
    if (!process.env.ANTHROPIC_API_KEY) return void (await done({ cost: 0, state: "failed", problem: "The assistant isn’t connected to its AI service yet." }));
    const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, timeout: 4 * 60e3, maxRetries: 1 });
    const r = await call(client, got, (live) => ctx.runMutation(internal.ask.progress, { id, run, live }));
    // When the true cost can't be known, the whole amount held back stays counted.
    await done({ cost: r.cost ?? held, state: r.state, problem: r.problem, ...(r.content ? { content: JSON.stringify(r.content) } : {}) });
  },
});
