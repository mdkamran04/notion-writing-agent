import { renderAsync } from "@resvg/resvg-js";
import type { Series } from "../types/index.js";

async function png(width: number, height: number, body: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" font-family="sans-serif">${body}</svg>`;
  const rendered = await renderAsync(svg, { font: {
    loadSystemFonts: svg.includes("<text"),
    defaultFontFamily: process.platform === "darwin" ? "Helvetica" : "DejaVu Sans",
  } });
  return rendered.asPng();
}

function escape(text: string, count: number) {
  const shortened = Array.from(text).length > count ? Array.from(text).slice(0,count-1).join("") + "…" : text;
  return shortened.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
}

// Layered landscape sized for the wide, center-cropped Notion cover.
export function coverArt(title: string, research: boolean) {
  const sun = 560 + [...title].reduce((n,c) => n + c.charCodeAt(0),0) % 540;
  const colors = research ? ["#dae8f5","#d8ece0","#80b5b1","#377680","#163b53"] :
    ["#ffe2bf","#fff1c4","#f6b479","#d66d4c","#472b48"];
  const hills = colors.slice(2).map((color,i) => {
    let d = "M0 530";
    for (let x=0; x<=1600; x+=5) {
      const y = 235 + i*63 + 48*Math.sin(x/147 + i*3) + 21*Math.cos(x/78 + i*5) + 8*Math.cos(x/37);
      d += `L${x} ${Math.round(y)}`;
    }
    return `<path fill="${color}" d="${d}V530Z"/>`;
  }).join("");
  const birds = [0,1,2,3,4].map(i => `<path transform="translate(${sun-300+i*47} ${165+Math.sin(i*4)*28})" d="M-14 -4Q-4 -4 0 4Q4 -4 14 -4" stroke="${colors[4]}" stroke-width="3" fill="none"/>`).join("");
  return png(1600,510,`<defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="${colors[0]}"/><stop offset="1" stop-color="${colors[1]}"/></linearGradient></defs>
    <rect width="1600" height="510" fill="url(#sky)"/><circle cx="${sun}" cy="211" r="110" fill="#fffbed"/>
    ${birds}${hills}`);
}

export function barChart({ title, points }: Series) {
  const values = points.map(p => p.value);
  const min = Math.min(0,...values);
  const max = Math.max(0,...values);
  const scale = (v: number) => 340 + 610 * ((v-min)/((max-min) || 1));
  const zero = scale(0);
  const lines = title.match(/.{1,54}(?:\s+|$)|.{1,54}/gu) ?? [title];
  const offset = (lines.length - 1) * 42;
  const height = 185 + offset + points.length * 72;
  const bars = points.map(({label,value},i) => {
    const x = scale(value);
    const y = 150 + offset + 72*i;
    const number = value.toLocaleString("en-US", { maximumSignificantDigits: 9, notation: Math.abs(value) >= 1e8 ? "compact" : "standard" });
    return `<text x="52" y="${y+10}" font-size="25" fill="#424945">${escape(label,18)}</text>
      <rect x="340" y="${y-17}" width="610" height="34" rx="8" fill="#edefe8"/>
      <rect x="${Math.min(x,zero)}" y="${y-17}" width="${Math.abs(x-zero)}" height="34" rx="7" fill="${value<0 ? "#d06b44" : value===max ? "#18584e" : "#62a996"}"/>
      <text x="1150" text-anchor="end" y="${y+10}" font-size="24" font-weight="bold" fill="#20352f">${escape(number,15)}</text>`;
  }).join("");
  return png(1200,height,`<rect width="1200" height="${height}" rx="30" fill="#faf9f3"/>
    <rect x="52" y="47" width="9" height="36" rx="4" fill="#edac37"/>
    ${lines.map((line,i)=>`<text x="82" y="${76+42*i}" font-size="34" font-weight="bold" fill="#20352f">${escape(line.trim(),54)}</text>`).join("")}
    ${bars}<path stroke="#43645e" stroke-width="2" d="M${zero} ${120+offset}V${height-75}"/>`);
}
