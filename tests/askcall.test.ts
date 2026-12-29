// The request to Claude, against a stand-in server that speaks the same way.
import Anthropic from "@anthropic-ai/sdk";
import { createServer, type Server } from "node:http";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { call } from "../convex/askCall";

let server: Server, url = "", bodies: any[] = [], answer: { status?: number; blocks?: any[]; stop?: string; cut?: boolean } = {};
beforeAll(async () => {
  server = createServer((q, r) => { let s = ""; q.on("data", (d) => s += d); q.on("end", () => {
    bodies.push({ ...JSON.parse(s), beta: q.headers["anthropic-beta"] });
    if (answer.status) { r.writeHead(answer.status, { "content-type": "application/json" }); return r.end(JSON.stringify({ type: "error", error: { type: "x", message: "no" } })); }
    r.writeHead(200, { "content-type": "text/event-stream" }); const send = (type: string, x: object) => r.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...x })}\n\n`), usage = { input_tokens: 100, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, output_tokens: 1 };
    send("message_start", { message: { id: "m", type: "message", role: "assistant", model: "claude-opus-5-6", content: [], stop_reason: null, stop_sequence: null, usage } });
    (answer.blocks ?? []).forEach((b, index) => { send("content_block_start", { index, content_block: b.type === "text" ? { type: "text", text: "" } : b.type === "tool_use" ? { ...b, input: {} } : b }); if (b.type === "text") for (const w of b.text.split(/(?<= )/)) send("content_block_delta", { index, delta: { type: "text_delta", text: w } }); if (b.type === "tool_use") send("content_block_delta", { index, delta: { type: "input_json_delta", partial_json: JSON.stringify(b.input) } }); send("content_block_stop", { index }); });
    if (answer.cut) return r.destroy(); send("message_delta", { delta: { stop_reason: answer.stop ?? "end_turn", stop_sequence: null }, usage: { ...usage, output_tokens: 50 } }); send("message_stop", {}); r.end(); }); });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok)); url = `http://127.0.0.1:${(server.address() as any).port}`;
});
afterAll(() => { server.close(); }); beforeEach(() => { bodies = []; });
const go = (onText = async (_: string) => true) => call(new Anthropic({ apiKey: "test", baseURL: url, maxRetries: 0 }), { system: "BASE guide", base: 4, model: "claude-opus-5-6", turns: [{ role: "user", content: JSON.stringify([{ type: "text", text: "Hi" }]) }] }, onText);
it("sends a well-formed request and returns the answer with its cost", async () => {
  answer = { blocks: [{ type: "thinking", thinking: "", signature: "s" }, { type: "text", text: "Hello there" }] }; const seen: string[] = [], r = await go(async (t) => { seen.push(t); return true; });
  expect(r).toMatchObject({ state: "idle", cost: 100 * 4 + 50 * 20 }); expect(r.content!.map((b) => b.type)).toEqual(["thinking", "text"]); expect(seen[0]).toBe("Hello ");
  const b = bodies[0]; expect(b).toMatchObject({ model: "claude-opus-5-6", stream: true, fallbacks: "default", output_config: { effort: "medium" } }); expect(b.beta).toContain("server-side-fallback-2026-07-01"); expect(b.system.map((x: any) => x.text)).toEqual(["BASE", " guide"]); expect(b.tools.map((t: any) => t.name)).toEqual(["transits", "sky_on", "progressed_on", "open_chart", "suggest_rule"]); for (const k of ["temperature", "thinking", "tool_choice"]) expect(b).not.toHaveProperty(k);
});
it("hands over tool calls only when they are whole", async () => { const t = { type: "tool_use", id: "t1", name: "sky_on", input: { date: "2027-01-02" } }; answer = { blocks: [t], stop: "tool_use" }; expect(await go()).toMatchObject({ state: "tools", content: [t] }); answer = { blocks: [t], stop: "max_tokens" }; const cut = await go(); expect(cut.state).toBe("failed"); expect(cut.content).toBeUndefined(); });
it("drops the first model's private working after a second one steps in", async () => { answer = { blocks: [{ type: "thinking", thinking: "", signature: "a" }, { type: "text", text: "One" }, { type: "fallback", from: { model: "a" }, to: { model: "b" } }, { type: "text", text: "Two" }] }; expect((await go()).content!.map((b) => b.type)).toEqual(["text", "fallback", "text"]); });
it("explains what went wrong, and charges nothing when it was turned away", async () => { for (const [status, state, words] of [[401, "failed", "key"], [429, "failed", "busy"], [400, "closed", "new one"], [529, "failed", "had a problem"]] as const) { answer = { status }; expect(await go()).toMatchObject({ state, cost: 0, problem: expect.stringContaining(words) }); } });
it("counts the full amount when a reply is lost, refused or stopped", async () => { answer = { blocks: [{ type: "text", text: "Hel" }], cut: true }; expect(await go()).toMatchObject({ state: "failed", cost: null }); answer = { blocks: [], stop: "refusal" }; expect(await go()).toMatchObject({ state: "closed", cost: 1400 }); answer = { blocks: [{ type: "text", text: "Hello there you" }] }; expect(await go(async () => false)).toMatchObject({ cost: null, problem: "Stopped." }); });
