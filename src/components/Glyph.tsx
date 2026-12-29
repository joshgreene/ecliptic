import { GLYPHS, type GlyphId } from "@/brand/glyphs";
export function Glyph({ id, size = 22, label, className = "" }: { id: GlyphId; size?: number; label?: string; className?: string }) {
  return <svg className={`glyph ${className}`} width={size} height={size} viewBox="0 0 24 24" {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}><path d={GLYPHS[id]} /></svg>;
}
/** The same symbol placed inside a larger drawing. The halo keeps lines behind it from touching. */
export function GlyphAt({ id, x, y, size, halo = true }: { id: GlyphId; x: number; y: number; size: number; halo?: boolean }) {
  const t = `translate(${(x - size / 2).toFixed(1)} ${(y - size / 2).toFixed(1)}) scale(${size / 24})`;
  return <>{halo && <path className="g halo" transform={t} d={GLYPHS[id]} />}<path className="g" transform={t} d={GLYPHS[id]} /></>;
}
