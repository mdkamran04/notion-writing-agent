import { GenerationError, modelFailure } from "../errors.js";
import type { Length } from "../types/index.js";

export type Model = { invoke(prompt: string): Promise<{ content: unknown; response_metadata?: Record<string, unknown> }> };

export function wordTarget(prompt: string, length: Length = "auto") {
  const count = prompt.match(/\b([1-9][\d,]*)[ -]+words?\b/i);
  if (count) return Math.min(4000, Number(count[1].replaceAll(",", "")));
  if (length === "brief" || /\b(short|brief|concise|summary|quick)\b/i.test(prompt) && length === "auto") return 250;
  if (length === "detailed" || /\b(long(er)?|detailed|comprehensive|thorough|in[- ]depth|extensive|deep dive|in detail)\b/i.test(prompt)) return 1500;
  return 750;
}

// Delay only an explicitly short quota reset. Never retry a Notion write.
async function complete(model: Model, input: string, remainingWait = 90, retries = 3): Promise<{text:string; cut:boolean}> {
  try {
    const result = await model.invoke(input);
    return { text: typeof result.content === "string" ? result.content.trim() : "",
      cut: result.response_metadata?.finish_reason === "length" };
  } catch (error) {
    const failure = error as { status?:number; headers?:Headers & Record<string,string>; message?:string };
    const headers = failure?.headers;
    const delay = headers?.get?.("retry-after") ?? headers?.["retry-after"];
    const hint = failure?.message?.match(/try again in ([0-9.]+)(ms|s)\b/i);
    const wait = Number(delay) || (hint ? Number(hint[1]) / (hint[2] === "ms" ? 1000 : 1) : 0);
    if (retries > 0 && failure?.status===429 && wait>0 && wait<=60 && wait+1<=remainingWait) {
      await new Promise(resolve=>setTimeout(resolve, (wait+1)*1000));
      return complete(model, input, remainingWait-wait-1, retries-1);
    }
    throw modelFailure(error);
  }
}

export async function outline(model:Model, input:string) {
  for (const suffix of ["", "\nKeep the outline under 60 words. Return only search fields, title and headings."]) {
    const {text,cut}=await complete(model,input+suffix);
    if (text && !cut) return text;
  }
  throw new GenerationError("Groq returned an incomplete draft outline twice. Please retry. No page was created.");
}

// A response can exhaust its token budget during reasoning or halfway through
// a paragraph. Keep complete lines only and ask for just the remaining work.
export async function draft(model: Model, input:string, target:number) {
  const parts:string[]=[];
  const count = Math.max(1,Math.ceil(target / 850));
  const size = Math.ceil(target/count);
  let part=1;
  let recoveries=0;
  let tail="";
  while(part<=count) {
    const section = count > 1 ? `Divide the outline into ${count} equal groups of sections. Write only group ${part} of ${count}, about ${size} words. Omit part labels, numbering, and editorial notes.
${part===1 ? "Start with # Title and the opening sections. Include the requested table here." : "Start with ## and continue with new sections. No repeated title, introduction, table or takeaway."}
${part===count ? "Finish the article with practical conclusions." : "Finish this section fully but reserve the conclusion for the final part."}`
      : `Aim for ${target} words unless the user specifies a different limit.`;
    const previous = parts.length ? `Already covered: ${parts.join("\n").match(/^#+ .+$/gm)?.join(" / ") ?? ""}
Last passage: ${parts.at(-1)!.slice(-450)}` : "";
    const continuation = tail ? "The response stopped mid-section. Continue immediately after the last complete passage. Complete this part without repeating anything above." : "";
    const {text,cut}=await complete(model,[input,section,previous,continuation].join("\n"));
    if (cut || !text) {
      if (++recoveries>2) throw new GenerationError("Groq stopped repeatedly while drafting. No partial page was saved. Please retry.");
      const boundary = text.lastIndexOf("\n");
      tail = boundary>0 ? text.slice(0,boundary).trim() : "";
      if (tail) parts.push(tail);
      continue;
    }
    parts.push(text);
    tail="";
    part++;
  }
  return mergeSections(parts);
}

// Keep related material together if the model revisits a heading across calls.
function mergeSections(parts: string[]) {
  const sections = new Map<string, string[]>();
  let current: string[] = [];
  sections.set("", current);
  for (const part of parts) {
    for (const raw of part.split("\n")) {
      const line = raw.trim();
      if (!line || /^[-*_]{3,}$/.test(line) || /^[*_(]*end of part\s+\d+/i.test(line)) continue;
      if (/^#+\s/.test(line)) {
        const key = line.replace(/^#+\s+(?:(?:[IVXL]+|\d+)[.)]\s+)?/i,"").toLowerCase();
        current = sections.get(key) ?? [line];
        sections.set(key,current);
      } else if (line.startsWith("|") || !current.includes(line)) {
        current.push(line);
      }
    }
  }
  return [...sections.values()].flat().join("\n");
}
