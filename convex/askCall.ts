"use node";
// One request to Claude. Kept apart from Convex so it can be tested against a stand-in server.
import Anthropic from "@anthropic-ai/sdk";
import { MOST_OUT, TOOLS, costOf } from "./askModel";

type Block = Anthropic.Beta.BetaContentBlock;
export type Outcome = { cost: number | null; content?: Block[]; state: "idle" | "tools" | "failed" | "closed"; problem?: string };
/** After a second model steps in partway, the first one's private working and unfinished tool calls are left out, as the service asks. */
export const keep = (content: Block[]) => { const cut = content.findLastIndex((b) => b.type === "fallback"); return content.filter((b, i) => i >= cut || b.type === "text" || b.type === "fallback"); };

export async function call(client: Anthropic, a: { system: string; base: number; model: string; turns: { role: "user" | "assistant"; content: string }[] }, onText: (all: string) => Promise<boolean>): Promise<Outcome> {
  let heard = false;
  try {
    const guide = a.system.slice(a.base);
    const stream = client.beta.messages.stream({
      model: a.model, max_tokens: MOST_OUT, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default", output_config: { effort: "medium" }, cache_control: { type: "ephemeral" }, tools: TOOLS,
      system: [{ type: "text", text: a.system.slice(0, a.base), cache_control: { type: "ephemeral" } }, ...(guide ? [{ type: "text" as const, text: guide }] : [])],
      messages: a.turns.map((t) => ({ role: t.role, content: JSON.parse(t.content) })),
    });
    let all = "", shown = 0;
    for await (const e of stream) {
      heard = true;
      if (e.type === "content_block_start" && e.content_block.type === "text" && all) all += "\n\n";
      if (e.type === "content_block_delta" && e.delta.type === "text_delta") { all += e.delta.text; if (Date.now() - shown > 250) { shown = Date.now(); if (!(await onText(all))) { stream.abort(); return { cost: null, state: "failed", problem: "Stopped." }; } } }
    }
    const m = await stream.finalMessage(), cost = costOf(a.model, m.usage), content = keep(m.content), calls = content.some((b) => b.type === "tool_use");
    if (m.stop_reason === "refusal") return { cost, state: "closed", problem: "The AI service declined to answer that. Start a new chat to go on." };
    if (m.stop_reason === "tool_use") return calls ? { cost, content, state: "tools" } : { cost, state: "failed", problem: "That didn’t work. Try again." };
    if (calls) return { cost, state: "failed", problem: "The answer was cut short. Try again." };
    if (!content.some((b) => b.type === "text")) return { cost, state: "failed", problem: "No answer came back. Try again." };
    return { cost, content, state: "idle", ...(m.stop_reason === "max_tokens" ? { problem: "This answer reached its length limit. Ask it to go on." } : {}) };
  } catch (e) {
    // Nothing is charged when the service turns a request away before it starts to answer.
    const cost = heard ? null : 0;
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return { cost, state: "failed", problem: "The AI service didn’t accept the app’s key. The app’s owner needs to check it." };
    if (e instanceof Anthropic.RateLimitError) return { cost, state: "failed", problem: "The AI service is busy. Try again in a minute." };
    if (e instanceof Anthropic.BadRequestError) { console.error("Request refused:", e.message.slice(0, 300)); return { cost, state: "closed", problem: "This chat can’t go on. Start a new one." }; }
    if (e instanceof Anthropic.APIConnectionError) return { cost: null, state: "failed", problem: "The connection to the AI service was lost. Try again." };
    if (e instanceof Anthropic.APIError) return { cost, state: "failed", problem: "The AI service had a problem. Try again in a minute." };
    if (e instanceof SyntaxError || e instanceof Anthropic.AnthropicError) return { cost: null, state: "failed", problem: "The answer arrived damaged. Try again." };
    throw e;
  }
}
