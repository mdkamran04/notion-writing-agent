import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";
import { WritingAgent } from "../src/agent/graph.js";
import { NotionMCPTool, ToolRegistry } from "../src/mcp/notionTool.js";

const id = "a".repeat(32);
const url = "https://notion.so/" + id;
const page = { title: "Title", blocks: [{ type: "paragraph", text: "Text" }] };

test("configuration rejects malformed ports, IDs and blank secrets", () => {
  const env = { NOTION_DATABASE_ID: id, GROQ_API_KEY: "key", NOTION_TOKEN: "token" };
  assert.equal(loadConfig(env).port, 3000);
  for (const PORT of ["3000bad", "0", "8080", "65536"]) assert.throws(() => loadConfig({ ...env, PORT }));
  assert.throws(() => loadConfig({ ...env, NOTION_TOKEN: " " }));
  assert.throws(() => loadConfig({ ...env, NOTION_DATABASE_ID: "bad" }));
});

function fixture(output: string) {
  const replies = ["Outline", output];
  const tools = new ToolRegistry();
  const tool = new NotionMCPTool("fake", id);
  const writes: any[] = [];
  tool["notionClient"].pages.create = async payload => {
    writes.push(payload);
    return { id, object: "page" };
  };
  tools.register(tool);
  const graph = new WritingAgent("fake", tools, {
    invoke: async () => ({ content: replies.shift() }),
  }).buildGraph();
  return { graph, tools, writes, tool };
}

async function serve(t: test.TestContext, app: ReturnType<typeof createApp>) {
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address === "object");
  return (body = '{"prompt":"hello"}', origin = "http://localhost:8080", type = "application/json", accept = "application/json") =>
    fetch(`http://127.0.0.1:${address.port}/api/generate`, {
      method: "POST", headers: { origin, accept, "content-type": type }, body,
    });
}

test("HTTP through compiled graph writes one page with safe rich text chunks", async t => {
  const text = "a".repeat(1999) + "🚀";

  const { graph, tools, writes } = fixture("# Title\n## " + text);
  const post = await serve(t, createApp(graph, tools));
  assert.deepEqual(await (await post()).json(), { success: true, title: page.title, url });
  assert.equal(writes.length, 1);
  assert.equal(writes[0].parent.database_id, id);
  assert.deepEqual(writes[0].children[0].heading_2.rich_text.map((part: { text: { content: string } }) => part.text.content), ["a".repeat(1999), "🚀"]);
});

test("plain text, headings and bullets are formatted locally", async () => {
  const { graph, writes } = fixture("Draft\n## Steps\n- First");
  await graph.invoke({ prompt: "test" });
  assert.deepEqual(writes[0].children.map((item: {type:string}) => item.type),
    ["paragraph", "heading_2", "bulleted_list_item"]);
});

test("model limits and truncated output are reported before any write", async t => {
  const { tools, writes } = fixture("");
  const graph = new WritingAgent("fake", tools, {
    invoke: async prompt => {
      if (prompt.includes("quota")) throw Object.assign(new Error("private"), { status: 429 });
      return { content: "partial", response_metadata: { finish_reason: "length" } };
    },
  }).buildGraph();
  const post = await serve(t, createApp(graph, tools));
  const limited = await post('{"prompt":"quota"}');
  assert.equal(limited.status, 429);
  const message = await limited.text();
  assert.match(message, /Groq.*No page was created/);
  assert.doesNotMatch(message, /private/);
  assert.match(await (await post()).text(), /incomplete draft/);
  assert.equal(writes.length, 0);
});

test("Notion rejection is distinguished from uncertain write outcomes", async t => {
  const { graph, tools, tool } = fixture("Body");
  tool["notionClient"].pages.create = async () => { throw { status: 403 }; };
  const post = await serve(t, createApp(graph, tools));
  assert.match(await (await post()).text(), /Notion denied access/);
  const second = fixture("Body");
  second.tool["notionClient"].pages.create = async () => { throw new Error("timeout"); };
  const timeout = await serve(t, createApp(second.graph, second.tools));
  assert.match(await (await timeout()).text(), /Check Notion before retrying/);
});

test("invalid and oversized pages never reach Notion", async () => {
  const { tool, writes } = fixture("");
  for (const blocks of [[null], Array(101).fill(page.blocks[0]), Array(6).fill({ type: "paragraph", text: "a".repeat(100000) })]) {
    assert.equal((await tool.execute({ ...page, blocks })).success, false);
  }
  assert.equal(writes.length, 0);
});

test("bad inputs and untrusted origins never run the graph", async t => {
  let calls = 0;
  const post = await serve(t, createApp({ invoke: async () => { calls++; return {}; } }, new ToolRegistry()));
  for (const body of ["{", "null", "{}", '{"prompt":" "}', '{"prompt":4}', JSON.stringify({ prompt: "x".repeat(4001) })]) {
    assert.equal((await post(body)).status, 400);
  }
  assert.equal((await post("x".repeat(33000))).status, 413);
  assert.equal((await post(undefined, "https://other.example")).status, 403);
  assert.equal((await post(undefined, undefined, "text/plain")).status, 415);
  assert.equal(calls, 0);
});

test("provider errors stay private and failures count toward quota", async t => {
  const post = await serve(t, createApp({ invoke: async () => { throw Error("private"); } }, new ToolRegistry()));
  for (let i = 0; i < 10; i++) {
    const response = await post();
    assert.equal(response.status, 502);
    assert.doesNotMatch(await response.text(), /private/);
  }
  assert.equal((await post()).status, 429);
});

test("progress stream sends only milestones and a single confirmed page", async t => {
  const { graph, tools, writes } = fixture("# Guide\nPrivate draft");
  const post = await serve(t, createApp(graph, tools));
  const response = await post(undefined, undefined, undefined, "application/x-ndjson");
  assert.match(response.headers.get("content-type")!, /ndjson/);
  const events = (await response.text()).trim().split("\n").map(line => JSON.parse(line));
  assert.deepEqual(events, [
    { stage: "planning" }, { stage: "writing" }, { stage: "saving" },
    { success: true, title: "Guide", url },
  ]);
  assert.equal(writes.length, 1);
});

test("progress stream reports failures without leaking provider details", async t => {
  const { graph, tools, tool } = fixture("Body");
  tool["notionClient"].pages.create = async () => { throw { status: 403, message: "private" }; };
  const post = await serve(t, createApp(graph, tools));
  const response = await post(undefined, undefined, undefined, "application/x-ndjson");
  const last = JSON.parse((await response.text()).trim().split("\n").pop()!);
  assert.equal(last.success, false);
  assert.match(last.error, /Notion denied access/);
  assert.doesNotMatch(last.error, /private/);
});

test("invalid modes and chart data do not start the workflow", async t => {
  let calls = 0;
  const post = await serve(t, createApp({ invoke: async () => { calls++; return {}; } }, new ToolRegistry()));
  for (const input of [{mode:"video"}, {mode:"standard",chart:{}}, {mode:"visual",chart:{title:"Count",points:[{label:"A",value:2}]}}]) {
    assert.equal((await post(JSON.stringify({prompt:"Hello",...input}))).status,400);
  }
  assert.equal(calls,0);
});

const sample = {title:"Orders",points:[{label:"A",value:3},{label:"B",value:-2}]};
function richFixture(...drafts:string[]) {
  const {tools, tool, writes} = fixture("");
  const uploads: Blob[] = [];
  const client = tool["notionClient"];
  Object.assign(client.fileUploads, {
    create: async () => ({id}),
    send: async ({file}:{file:{data:Blob}}) => {
      uploads.push(file.data);
      return {status:"uploaded",id};
    },
  });
  const replies = ["TOPIC: Solar energy",...drafts];
  const agent = new WritingAgent("fake",tools,{invoke:async()=>({content:replies.shift()})},
    async (_topic,research,chart) => ({
      evidence:"[1] Solar energy: Sunlight can heat water.",
      resources:{
        sources:research ? [{title:"Solar energy", url:"https://en.wikipedia.org/wiki/Solar_energy"}] : [],
        photo:{title:"Sun",url:"https://commons.wikimedia.org/wiki/File:Sun.jpg",
          image:"https://upload.wikimedia.org/wikipedia/commons/a/a0/Sun.jpg"},
        chart,
      },
    }));
  return {graph:agent.buildGraph(),tools,writes,uploads};
}

test("Visual preserves a title below the callout, table order and exact chart data", async t=>{
  const {graph,tools,writes,uploads}=richFixture("> Key point\n# My guide\n## Compare\n| A | B | Empty |\n|---|---|---|\n| X | Y | |\n- [ ] Test");
  const post=await serve(t,createApp(graph,tools));
  const response=await post(JSON.stringify({prompt:"guide",mode:"visual",chart:sample}));
  assert.deepEqual(await response.json(),{ success:true, title:"My guide", url });
  assert.equal(writes.length,1);
  assert.equal(uploads.length,2);
  assert.equal(Buffer.from(await uploads[1].arrayBuffer()).subarray(1,4).toString(),"PNG");
  const {children,cover}=writes[0];
  assert.equal(cover.type,"file_upload");
  assert.deepEqual(children.slice(0,5).map((b:{type:string})=>b.type),["callout","image","heading_2","table","to_do"]);
  assert.equal(children[3].table.table_width,2);
  assert.equal(children.at(-1).table.children[2].table_row.cells[1][0].text.content,"-2");
});

test("Research retries unsupported comparisons once and links citations to retrieved URLs", async ()=>{
  const {graph,writes}=richFixture("# Solar\nHigher efficiency [1]", "# Solar\nSunlight heats water [1].");
  await graph.invoke({prompt:"Solar",mode:"research"});
  assert.equal(writes[0].children[0].paragraph.rich_text[1].text.link.url,"https://en.wikipedia.org/wiki/Solar_energy");
});

test("Research rejects unknown references and unsupported figures before uploads", async ()=>{
  const {graph,writes,uploads}=richFixture("# Solar\nSome claim [7]", "# Solar\nAn invented 77% [1]");
  await assert.rejects(graph.invoke({prompt:"Solar",mode:"research"}),/unsupported figures/);
  assert.equal(uploads.length,0);
  assert.equal(writes.length,0);
});

test("all modes run the original four LangGraph nodes in order", async () => {
  for (const mode of ["standard","visual","research"] as const) {
    const { graph, writes } = richFixture("# Guide\nSunlight heats water [1].");
    const updates = await graph.stream({prompt:"Solar",mode}, {streamMode:"updates"});
    const stages = [];
    for await (const update of updates) stages.push(...Object.keys(update));
    assert.deepEqual(stages, ["planner","writer","formatter","notion_tool"],mode);
    assert.equal(writes.length,1);
  }
});

test("automatic chart filters by country and range, skipping gaps and preserving zeros", async ()=>{
  const {seriesFromCsv} = await import("../src/agent/metrics.js");
  const meta = { chart:{ title:"Solar electricity", citation:"Ember" },columns:{Solar:{unit:"TWh"}} };
  const csv = "Entity,Code,Year,Solar\nWorld,OWID_WRL,2021,999\nIndia,IND,2018,10\nIndia,IND,2022,30.5\nIndia,IND,2021,\nIndia,IND,2020,0";
  const series = seriesFromCsv("solar-energy-consumption",meta,csv,{country:"IND",from:2020,to:2022});
  assert.deepEqual(series?.points,[{label:"2020",value:0},{label:"2022",value:30.5}]);
  assert.match(series!.title,/India.*TWh/);
  assert.match(series!.attribution!.title,/Ember/);
  assert.equal(seriesFromCsv("solar",meta,csv,{country:"USA"}),undefined);
  assert.equal(seriesFromCsv("solar",meta,csv,{country:"OWID_WRL"}),undefined);
});

test("writer recovers from truncation without publishing a fragment or writing twice", async ()=>{
  const {tools,writes} = fixture("");
  const messages = [
    { content:"Outline" },
    { content:"# Example\nThis sentence is complete.\nHalf a", response_metadata:{finish_reason:"length"} },
    { content:"## Details\nThe remaining content." },
  ];
  const graph = new WritingAgent("fake",tools,{invoke:async()=>messages.shift()!}).buildGraph();
  const result = await graph.invoke({prompt:"Example"});
  assert.match(result.content,/complete/);
  assert.match(result.content,/remaining/);
  assert.doesNotMatch(result.content,/Half a/);
  assert.equal(writes.length,1);
});

test("Detailed and natural length requests draft multiple sections with a single save",async ()=>{
  const {wordTarget} = await import("../src/agent/drafting.js");
  assert.equal(wordTarget("something a little longer"),1500);
  assert.equal(wordTarget("a 2,000-word guide"),2000);
  assert.equal(wordTarget("explain this","brief"),250);
  const {graph,writes}=richFixture("# Guide\nFirst topic [1].","## Examples\nSecond topic [1].");
  const result=await graph.invoke({prompt:"Solar",mode:"research",length:"detailed"});
  assert.match(result.content,/Second topic/);
  assert.equal(writes.length,1);
});

test("a long draft keeps all paragraphs and table positions within a single save",async()=>{
  const lines = Array.from({length:95},(_,i)=>"Paragraph number "+i);
  lines.splice(50,0,"| A | B |","| --- | --- |","| X | Y |");
  const {graph,writes}=richFixture("# Guide\n"+lines.join("\n"));
  await graph.invoke({prompt:"Guide",mode:"visual"});
  const blocks=writes[0].children;
  const index=blocks.findIndex((b:{type:string})=>b.type==="table");
  assert.ok(index>0 && blocks.length<=100);
  assert.match(blocks[index-1].paragraph.rich_text[0].text.content,/number 49$/);
  assert.match(blocks[index+1].paragraph.rich_text[0].text.content,/^Paragraph number 50/);
  assert.match(blocks.at(-1).paragraph.rich_text[0].text.content,/number 94$/);
});

test("research review drops ungrounded numeric sentences without shrinking the whole guide",async()=>{
  const {review}=await import("../src/agent/review.js");
  const prose="Solar panels convert light into electricity. ".repeat(25);
  const reviewed=review(prose+"The rate is 98%. More details [1].","[1] Solar",{sources:[{title:"Solar",url:"https://en.wikipedia.org/wiki/Solar_energy"}]});
  assert.ok(reviewed?.includes(prose.trim()));
  assert.ok(!reviewed?.includes("98%"));
});

test("empty truncated output is retried without partial Notion writes", async()=>{
  const {tools,writes}=fixture("");
  const cut={content:"",response_metadata:{finish_reason:"length"}};
  const replies=[cut,{content:"Outline"},cut,{content:"# Guide\nComplete text."}];
  const graph=new WritingAgent("fake",tools,{invoke:async()=>replies.shift()!}).buildGraph();
  await graph.invoke({prompt:"Guide"});
  assert.equal(writes.length,1);
  assert.equal(writes[0].children[0].paragraph.rich_text[0].text.content,"Complete text.");
});
