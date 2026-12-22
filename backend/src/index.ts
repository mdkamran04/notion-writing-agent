import "dotenv/config";
import { WritingAgent } from "./agent/graph.js";
import { NotionMCPTool, ToolRegistry } from "./mcp/notionTool.js";
import { loadConfig } from "./config.js";
import { createApp } from "./app.js";

const config = loadConfig();
const tools = new ToolRegistry();
tools.register(new NotionMCPTool(config.notionToken, config.notionDatabaseId));
const graph = new WritingAgent(config.groqApiKey, tools).buildGraph();

createApp(graph, tools).listen(config.port, "127.0.0.1", () => {
  console.log(`Backend listening on http://127.0.0.1:${config.port}`);
});
