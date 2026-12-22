import type { Resources, Series } from "../types/index.js";

const words = (value: string) => value.trim().split(/\s+/).length;
const numbers = (value: string) => value.replace(/(?<=\d)[,\u202f](?=\d{3}\b)/g, "")
  .match(/\d+(?:\.\d+)?/g) ?? [];

// This checks numeric presence and reference IDs, not semantic entailment.
export function review(draft: string, evidence: string, resources: Resources, chart?: Series) {
  const facts = evidence.replace(/^\[\d+\]/gm, "") + " " + JSON.stringify(chart ?? {});
  const allowed = new Set(numbers(facts));
  const ranking = /\b(?:cheaper|costlier|more efficient|less efficient|(?:lower|higher) (?:initial |thermal |upfront )?(?:costs?|efficiency))\b/gi;
  const normalized = draft.replace(/\[(\d+(?:,\s*\d+)+)\]/g, (_, group:string) =>
    group.split(/,\s*/).map(n => "[" + n + "]").join(""));
  const references = [...normalized.matchAll(/\[(\d+)\]/g)];
  if (!references.length) return;
  function supported(text:string) {
    if ([...text.matchAll(/\[(\d+)\]/g)].some(([,n])=>!resources.sources[Number(n)-1])) return false;
    const plain = text.replace(/\[\d+\]/g,"").replace(/^(?:#+\s+)?\d+[.)]\s+/,"");
    return numbers(plain).every(n => allowed.has(n)) &&
      (plain.match(ranking) ?? []).every(term => facts.toLowerCase().includes(term.toLowerCase()));
  }

  const kept: string[] = [];
  let removed = false;
  for (const raw of normalized.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    if (supported(line)) {
      kept.push(line);
      continue;
    }
    removed = true;
    // Omit a rejected row as a unit so columns never shift.
    if (line.startsWith("|")) continue;
    if (line.startsWith("# ")) return;
    if (line.startsWith("##")) continue;
    const sentences = line.split(/(?<=[.!?])\s+/);
    const rest = sentences.filter(supported).join(" ");
    if (rest && /\p{L}/u.test(rest)) kept.push(rest);
  }
  const content = kept.filter((line,i) => !/^##+ /.test(line) ||
    (kept[i+1] && !/^##+ /.test(kept[i+1]))).join("\n");
  if (!/\[\d+\]/.test(content) || !content.split("\n").every(supported)) return;
  if (removed && (words(content)<100 || words(content)<words(draft)*0.65)) return;
  return content;
}
