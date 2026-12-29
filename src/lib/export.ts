/** Saves a drawing as an image `size` dots wide, with a margin if asked, with its colours and font baked in so it looks the same anywhere. */
export async function savePng(svg: SVGSVGElement, name: string, size = 2000, margin = 0) {
  const copy = svg.cloneNode(true) as SVGSVGElement, from = [svg, ...svg.querySelectorAll<SVGElement>("*")], to = [copy, ...copy.querySelectorAll<SVGElement>("*")];
  const props = ["fill", "stroke", "stroke-width", "stroke-dasharray", "stroke-linecap", "stroke-linejoin", "opacity", "font-size", "font-weight", "font-family", "text-anchor", "paint-order"];
  from.forEach((el, i) => { const s = getComputedStyle(el); to[i].setAttribute("style", props.map((p) => `${p}:${s.getPropertyValue(p)}`).join(";")); });
  const face = async (w: number) => { const b = await (await fetch(`/fonts/AtkinsonNext-${w}.ttf`)).blob(); const url = await new Promise<string>((ok) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.readAsDataURL(b); }); return `@font-face{font-family:"Atkinson Hyperlegible Next";font-weight:${w};src:url(${url})}`; };
  const style = document.createElementNS("http://www.w3.org/2000/svg", "style"); style.textContent = (await Promise.all([400, 600, 700].map(face))).join(""); copy.prepend(style);
  const v = svg.viewBox.baseVal, tall = Math.round(size * v.height / v.width), edge = Math.round(size * margin);
  copy.setAttribute("width", String(size)); copy.setAttribute("height", String(tall));
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)], { type: "image/svg+xml" }));
  try {
    const img = new Image(); img.src = url; await img.decode();
    const c = document.createElement("canvas"); c.width = size + 2 * edge; c.height = tall + 2 * edge; const x = c.getContext("2d")!;
    x.fillStyle = getComputedStyle(document.body).backgroundColor; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, edge, edge, size, tall);
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/png"));
    if (!blob) throw new Error("The image could not be made.");
    download(blob, `${name}.png`);
  } finally { URL.revokeObjectURL(url); }
}
export function download(blob: Blob, name: string) {
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name.replace(/[\\/:*?"<>|]/g, " "); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
