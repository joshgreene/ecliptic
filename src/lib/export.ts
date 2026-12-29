/** Saves a drawing as an image, with its colours and font baked in so it looks the same anywhere. */
export async function savePng(svg: SVGSVGElement, name: string, size = 2000) {
  const copy = svg.cloneNode(true) as SVGSVGElement, from = [svg, ...svg.querySelectorAll<SVGElement>("*")], to = [copy, ...copy.querySelectorAll<SVGElement>("*")];
  const props = ["fill", "stroke", "stroke-width", "stroke-dasharray", "stroke-linecap", "stroke-linejoin", "opacity", "font-size", "font-weight", "font-family", "text-anchor", "paint-order"];
  from.forEach((el, i) => { const s = getComputedStyle(el); to[i].setAttribute("style", props.map((p) => `${p}:${s.getPropertyValue(p)}`).join(";")); });
  const face = async (w: number) => { const b = await (await fetch(`/fonts/AtkinsonNext-${w}.ttf`)).blob(); const url = await new Promise<string>((ok) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.readAsDataURL(b); }); return `@font-face{font-family:"Atkinson Hyperlegible Next";font-weight:${w};src:url(${url})}`; };
  const style = document.createElementNS("http://www.w3.org/2000/svg", "style"); style.textContent = (await Promise.all([400, 700].map(face))).join(""); copy.prepend(style);
  copy.setAttribute("width", String(size)); copy.setAttribute("height", String(size));
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)], { type: "image/svg+xml" }));
  try {
    const img = new Image(); img.src = url; await img.decode();
    const c = document.createElement("canvas"); c.width = c.height = size; const x = c.getContext("2d")!;
    x.fillStyle = getComputedStyle(document.body).backgroundColor; x.fillRect(0, 0, size, size); x.drawImage(img, 0, 0, size, size);
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/png"));
    if (!blob) throw new Error("The image could not be made.");
    download(blob, `${name}.png`);
  } finally { URL.revokeObjectURL(url); }
}
export function download(blob: Blob, name: string) {
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name.replace(/[\\/:*?"<>|]/g, " "); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
