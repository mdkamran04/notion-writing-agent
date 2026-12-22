import type { BlockObjectRequest as Block, Client, CreatePageParameters } from "@notionhq/client";
import type { FormattedContent, Resources } from "../types/index.js";
import { GenerationError } from "../errors.js";
import { barChart, coverArt } from "./art.js";

export function richText(text: string, sources: Resources["sources"] = []) {
  const parts = [];
  for (const piece of text.split(/(\[\d+\])/)) {
    const source = sources[Number(piece.slice(1,-1))-1];
    if (source && /^\[\d+\]$/.test(piece)) {
      parts.push(link(piece, source.url));
      continue;
    }
    for (let start=0; start<piece.length;) {
      let end = Math.min(start+2000, piece.length);
      if (end < piece.length && /[\uD800-\uDBFF]/.test(piece[end-1])) end--;
      parts.push({ type: "text" as const, text: { content: piece.slice(start,end) } });
      start = end;
    }
  }
  return parts;
}

function link(content: string, url: string) {
  return { type: "text" as const, text: { content, link: { url } } };
}

function table(rows: string[][], sources?: Resources["sources"]): Block {
  return { type:"table", table:{
    table_width: rows[0].length, has_column_header:true, has_row_header:false,
    children: rows.map(row => ({type:"table_row", table_row:{cells:row.map(cell=>richText(cell,sources))}})),
  }};
}

async function upload(client: Client, filename: string, bytes: Buffer) {
  const file = await client.fileUploads.create({ filename, content_type:"image/png" });
  const result = await client.fileUploads.send({file_upload_id:file.id,
    file:{filename,data:new Blob([new Uint8Array(bytes)],{type:"image/png"})}});
  if (result.status !== "uploaded") throw new Error("Upload incomplete");
  return { type:"file_upload" as const, file_upload:{id:file.id} };
}

export async function layout(client: Client, page: FormattedContent): Promise<Pick<CreatePageParameters,"children"|"cover"|"icon">> {
  const { mode, resources, blocks } = page;
  const sources = resources?.sources;
  const children: Block[] = blocks.map(({type,text}): Block => {
    const body = {rich_text:richText(text,sources)};
    switch(type) {
      case "heading_1": return {type,heading_1:body};
      case "heading_2": return {type,heading_2:body};
      case "paragraph": return {type,paragraph:body};
      case "bulleted_list_item": return {type,bulleted_list_item:body};
      case "quote": return {type,quote:body};
      case "to_do": return {type,to_do:{...body,checked:false}};
      case "callout": return {type,callout:{...body,icon:{type:"emoji",emoji:"💡"},color:"yellow_background"}};
    }
  });
  if (mode==="standard") return {children};
  const research = mode==="research";
  const heading = (text:string): Block => ({type:"heading_2",heading_2:{rich_text:richText(text)}});
  const divider: Block = {type:"divider",divider:{}};
  for (const entry of [...page.tables].reverse()) {
    children.splice(entry.index, 0, table(entry.rows, sources));
  }
  const photo = resources?.photo;
  if (photo) children.splice(1,0,{type:"image",image:{
    type:"external", external:{url:photo.image},caption:[link(photo.title,photo.url)],
  }});

  const chart = resources?.chart;
  let cover;
  try {
    cover = await upload(client,"draftly-cover.png",await coverArt(page.title,research));
    if (chart) {
      const graphic = await upload(client,"draftly-chart.png",await barChart(chart));
      children.push(divider,heading(chart.title),{type:"image",image:{
        ...graphic,caption:chart.attribution ? [link(chart.attribution.title,chart.attribution.url)] : richText("Source · User-supplied data"),
      }},table([[chart.attribution ? "Year" : "Label","Value"],...chart.points.map(p=>[p.label,String(p.value)])]));
    }
  } catch {
    throw new GenerationError("Notion could not upload the artwork. Check your connection and upload permissions. No page was created.");
  }
  if (sources?.length) {
    children.push(divider, heading("Sources"));
    sources.forEach(({title,url},i)=>children.push({type:"paragraph",paragraph:{
      rich_text:[link(`[${i+1}]  ${title}`,url)],
    }}));
  }
  return {children,cover,icon:{type:"emoji",emoji:research ? "🔎":"🎨"}};
}
