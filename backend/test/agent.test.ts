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
