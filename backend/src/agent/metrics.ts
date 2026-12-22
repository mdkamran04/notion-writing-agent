import { parse } from "csv-parse/sync";
import { z } from "zod";
import { resourcesSchema, type Resources } from "../types/index.js";

// Prefer known annual indicators for broad topics. Values and credits always
// come from the publisher, never from model output.
const indicators: [RegExp, string][] = [
  [/\bsolar\b.*\b(prices?|costs?)\b/i,"solar-pv-prices"],
  [/\bsolar\b.*\bcapacity\b/i,"installed-solar-pv-capacity"],
  [/\b(solar|photovoltaics?)\b/i,"solar-energy-consumption"],
  [/\b(wind power|wind energy|wind turbines?)\b/i,"wind-generation"],
  [/\bnuclear (power|energy|electricity)\b/i,"nuclear-energy-generation"],
  [/\brenewable(s| energy| power| electricity)\b/i,"share-electricity-renewables"],
  [/\b(electric (cars?|vehicles?)|evs?)\b/i,"electric-car-sales"],
  [/\b(carbon emissions|carbon dioxide emissions|co[₂2] emissions|greenhouse gas emissions)\b/i,"annual-co2-emissions-per-country"],
  [/\b(climate change|global warming|global temperature)\b/i,"temperature-anomaly"],
  [/\b(artificial intelligence|ai|machine learning)\b/i,"private-investment-in-artificial-intelligence"],
  [/\b(coffee|coffees)\b/i,"coffee-production-by-region"],
  [/\bdeforestation\b/i,"annual-deforestation"],
  [/\bplastics? (production|waste|pollution)\b/i,"global-plastics-production"],
  [/\b(life expectancy|longevity)\b/i,"life-expectancy"],
  [/\binternet\b/i,"share-of-individuals-using-the-internet"],
  [/\b(gdp|gross domestic product)\b/i,"gdp-per-capita-worldbank"],
  [/\bunemployment\b/i,"unemployment-rate"],
  [/\binflation\b/i,"inflation-of-consumer-prices"],
  [/\bliteracy\b/i,"literacy-rate-adults"],
  [/\b(extreme poverty|poverty)\b/i,"share-of-population-in-extreme-poverty"],
  [/\bpopulation( growth| trends?)?$/i,"population"],
];

const metadata = z.object({
  chart: z.object({ title:z.string().min(1), citation:z.string().min(1) }),
  columns: z.record(z.string(), z.object({shortUnit:z.string().nullish(), unit:z.string().nullish()})),
});

async function download(url: string, redirects = 2): Promise<string> {
  const response = await fetch(url,{signal:AbortSignal.timeout(12000),redirect:"manual"});
  if (response.status >= 300 && response.status < 400 && redirects > 0) {
    const next = new URL(response.headers.get("location") ?? "", url);
    if (next.origin === "https://ourworldindata.org" && next.pathname.startsWith("/grapher/")) {
      return download(next.href, redirects-1);
    }
  }
  if (!response.ok || !response.body) throw new Error("Dataset unavailable");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const {done,value} = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 6_000_000) {
      await reader.cancel();
      throw new Error("Dataset exceeds size limit");
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

// For topics outside the curated list, require a multi-word match in the
// public catalog. The search runs locally so no user text goes to OWID.
let catalog: Promise<string[]> | undefined;
let expires = 0;
async function findChart(topic:string) {
  const known = indicators.find(([pattern])=>pattern.test(topic));
  if (known) return known[1];
  const words = topic.toLowerCase().match(/[a-z0-9]+/g)?.filter(w=>w.length>2 && !["the","and","for","world","global","growth","trends"].includes(w)) ?? [];
  if (words.length<2) return;
  if (!catalog || Date.now()>expires) {
    expires = Date.now()+3600000;
    catalog = download("https://ourworldindata.org/sitemap.xml").then(xml =>
      Array.from(xml.matchAll(/<loc>https:\/\/ourworldindata\.org\/grapher\/([a-z0-9-]+)<\/loc>/g),m=>m[1])
    ).catch(()=>[]);
  }
  return (await catalog).filter(slug=>words.every(word=>slug.split("-").includes(word))
    && !/(?:-vs-|forecast|projection|pageview)/.test(slug)).sort((a,b)=>a.length-b.length)[0];
}

export interface Scope { country: string; from?: number; to?: number }

export function seriesFromCsv(slug:string, info:unknown, csv:string, scope:Scope): Resources["chart"] {
  const {chart,columns} = metadata.parse(info);
  const fields = Object.values(columns);
  if (!fields.length || (fields.length !== 1 && !["temperature-anomaly","gdp-per-capita-worldbank","share-of-population-in-extreme-poverty"].includes(slug))) return;
  const [header,...rows]:string[][] = parse(csv,{bom:true,skip_empty_lines:true});
  if (header?.slice(0,3).join(",") !== "Entity,Code,Year" || header.length !== 3+fields.length) return;
  const points: {label:string;value:number}[] = [];
  let entity = "";
  const currentYear = new Date().getUTCFullYear();
  for (const [name,code,year,value] of rows) {
    if (code!==scope.country || !/^\d{4}$/.test(year) || !value.trim() || !Number.isFinite(Number(value))) continue;
    if (+year >= currentYear || +year < (scope.from ?? 0) || +year > (scope.to ?? currentYear)) continue;
    entity = name;
    points.push({label:year,value:Number(value)});
  }
  points.sort((a,b)=>a.label.localeCompare(b.label));
  if (points.length < 2 || new Set(points.map(p=>p.label)).size !== points.length) return;
  const selected = points.length <= 12 ? points : scope.from ?
    Array.from({length:12},(_,i)=>points[Math.round(i*(points.length-1)/11)]) : points.slice(-10);
  const unit = fields[0].unit || fields[0].shortUnit;
  const title = slug === "private-investment-in-artificial-intelligence" ? "Private AI funding" : chart.title;
  const url = "https://ourworldindata.org/grapher/" + slug;
  return resourcesSchema.shape.chart.parse({
    title: [entity,title,unit].filter(Boolean).join(" · "),
    points:selected,
    attribution:{title:`Our World in Data · ${chart.title} · ${chart.citation}`,url},
  });
}

export async function topicChart(topic:string,scope:Scope) {
  try {
    const slug=await findChart(topic);
    if (!slug) return;
    const base="https://ourworldindata.org/grapher/"+slug;
    const [info,csv]=await Promise.all([download(base+".metadata.json"),download(base+".csv")]);
    return seriesFromCsv(slug,JSON.parse(info),csv,scope);
  } catch {
    // A missing, malformed or unavailable series should not prevent a report.
    return undefined;
  }
}
