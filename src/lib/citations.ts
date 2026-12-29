// Finds the facts behind an answer. A fact is a line that starts with a code in brackets, and an answer points to it as [[code]].
export type Facts = Map<string, string>;
export const factsIn = (texts: string[]): Facts => { const out: Facts = new Map(); for (const t of texts) for (const m of t.matchAll(/^\[([a-z0-9@:-]+)\] (.+)$/gm)) out.set(m[1], m[2]); return out; };
export type Piece = { text: string } | { code: string; fact?: string };
export type Block = { kind: "p" | "li" | "h"; pieces: Piece[]; /** It makes a statement but points to nothing real. */ bare: boolean };
/** Splits an answer into paragraphs and list items, and checks every code against the facts that were really sent. */
export function blocks(answer: string, facts: Facts): Block[] {
  return answer.split(/\n+/).map((l) => l.trim()).filter(Boolean).map((l) => {
    const kind = /^#{1,4} /.test(l) ? "h" : /^([-*•]|\d+\.) /.test(l) ? "li" : "p", body = l.replace(/^(#{1,4}|[-*•]|\d+\.) /, ""), pieces: Piece[] = [];
    let at = 0; for (const m of body.matchAll(/\s*\[\[([^\[\]]{1,120})\]\]/g)) { if (m.index > at) pieces.push({ text: body.slice(at, m.index) }); const code = m[1].trim().toLowerCase(); pieces.push({ code, fact: facts.get(code) }); at = m.index + m[0].length; }
    // While an answer is still arriving, a half-written code stays out of sight.
    const rest = body.slice(at).replace(/\s*\[\[?[^\]]*\]?$/, (x) => x.trim().startsWith("[[") || x.trim() === "[" ? "" : x); if (rest) pieces.push({ text: rest });
    return { kind, pieces, bare: kind !== "h" && !body.endsWith("?") && !pieces.some((p) => "code" in p && p.fact) };
  });
}
