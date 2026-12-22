import { topicChart, type Scope } from "./metrics.js";
import { z } from "zod";
import { GenerationError } from "../errors.js";
import { resourcesSchema, type Resources, type Series } from "../types/index.js";

async function request(url: string) {
  const response = await fetch(url, {
    headers: { "User-Agent": "Draftly/1.0 (local Notion writing assistant)" },
    signal: AbortSignal.timeout(8000), redirect: "error",
  });
  if (!response.ok) throw new Error("Source unavailable");
  return response.json();
}

const wikiResponse = z.object({ query: z.object({ pages: z.array(z.object({
  title: z.string(), extract: z.string().optional(), index: z.number(),
  thumbnail: z.object({source: z.string()}).optional(), pageimage: z.string().optional(),
})) }) });

async function wikipedia(topic: string) {
  const query = new URLSearchParams({
    action: "query", generator: "search", gsrsearch: topic, gsrlimit: "4",
    prop: "pageimages|extracts", exintro: "1", explaintext: "1", exlimit: "4",
    piprop: "thumbnail|name", pithumbsize: "960", pilicense: "free", pilimit: "4",
    format: "json", formatversion: "2",
  });
  const data = wikiResponse.parse(await request("https://en.wikipedia.org/w/api.php?" + query));
  return data.query.pages.sort((a,b) => a.index - b.index);
}

async function papers(topic: string) {
  const query = new URLSearchParams({ search: topic, per_page: "5",
    filter: "has_abstract:true,is_retracted:false,language:en", select: "id,title,abstract_inverted_index" });
  const data = z.object({ results: z.array(z.object({
    id: z.string().regex(/^https:\/\/openalex\.org\/W\d+$/),
    title: z.string().max(500), abstract_inverted_index: z.record(z.string(), z.array(z.number())),
  })) }).parse(await request("https://api.openalex.org/works?" + query));
  return data.results.slice(0, 2).map(work => {
    const words: string[] = [];
    for (const [word, positions] of Object.entries(work.abstract_inverted_index)) {
      for (const i of positions) if (i >= 0 && i < 140) words[i] = word;
    }
    return { title: work.title, url: work.id, extract: words.join(" ") };
  });
}

export async function collect(topic: string, research: boolean, chart?: Series, scope: Scope = { country:"OWID_WRL" }) {
  const [pages, works, automatic] = await Promise.all([
    wikipedia(topic).catch(() => []),
    research ? papers(topic).catch(() => []) : [],
    research && !chart ? topicChart(topic,scope) : undefined,
  ]);
  const records = research ? [
    ...pages.filter(p => p.extract && !p.extract.includes("may refer to:")).slice(0, 2).map(p => ({
      title: p.title, url: "https://en.wikipedia.org/wiki/" + encodeURIComponent(p.title.replaceAll(" ", "_")),
      extract: p.extract!.slice(0, 850),
    })), ...works,
  ] : [];
  if (automatic?.attribution) {
    records.push({title:automatic.attribution.title,url:automatic.attribution.url,
      extract:automatic.title + " — " + automatic.points.map(p=>p.label+" = "+p.value).join(", ")});
  }
  if (research && !records.length) {
    throw new GenerationError("No research sources were available. Try a broader public topic. No page was created.");
  }
  const picture = pages.find(p => p.pageimage && p.thumbnail && /\.(jpg|jpeg|png)$/i.test(p.pageimage)
    && /^https:\/\/(upload|thumb)\.wikimedia\.org\/wikipedia\/commons\//.test(p.thumbnail.source));
  const resources = resourcesSchema.parse({
    sources: records.map(({title,url}) => ({title,url})),
    photo: picture && {
      title: picture.title + " · Wikimedia Commons · author & license",
      url: "https://commons.wikimedia.org/wiki/File:" + encodeURIComponent(picture.pageimage!),
      image: picture.thumbnail!.source.split("?")[0],
    },
    chart: chart ?? automatic,
  });
  const evidence = records.map((record,i) => `[${i+1}] ${record.title}: ${record.extract}`).join("\n");
  return { resources, evidence };
}
