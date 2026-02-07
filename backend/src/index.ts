import express, { Request, Response } from "express";
import cors from "cors";
import dotenv from "dotenv";
import { WritingAgent } from "./agent/graph.js";
import { NotionMCPTool, ToolRegistry } from "./mcp/notionTool.js";
import { loadConfig } from "./config.js";

dotenv.config();

const app = express();

// Load configuration
let config;
try {
  config = loadConfig();
} catch (error) {
  console.error('Configuration error:', error instanceof Error ? error.message : 'Unknown error');
  process.exit(1);
}

// Middleware
app.use(cors());
app.use(express.json());

// Initialize tool registry and MCP
const toolRegistry = new ToolRegistry();
const notionTool = new NotionMCPTool(config.notionToken, config.notionDatabaseId);
toolRegistry.register(notionTool);

// Initialize agent
const agent = new WritingAgent(config.groqApiKey, toolRegistry);
const graph = agent.buildGraph();

// Routes
app.get("/health", (req: Request, res: Response) => {
  res.json({ status: "ok" });
});

app.post("/api/generate", async (req: Request, res: Response) => {
  try {
    const { prompt } = req.body;

    if (!prompt || typeof prompt !== "string") {
      return res.status(400).json({ success: false, error: "Prompt is required and must be a string" });
    }

    if (prompt.trim().length === 0) {
      return res.status(400).json({ success: false, error: "Prompt cannot be empty" });
    }

    // Run the graph
    const result = await graph.invoke({
      prompt,
      plan: "",
      content: "",
      formatted: { title: "", blocks: [] },
      notionUrl: "",
    });

    if (result.error) {
      return res.status(500).json({
        success: false,
        error: result.error,
      });
    }

    res.json({
      success: true,
      url: result.notionUrl,
      title: result.formatted?.title,
    });
  } catch (error) {
    console.error("Error:", error);
    const errorMessage = error instanceof Error ? error.message : "Unknown error occurred";
    res.status(500).json({
      success: false,
      error: errorMessage,
    });
  }
});

app.get("/api/tools", (req: Request, res: Response) => {
  res.json({
    tools: toolRegistry.getToolDefinitions(),
  });
});

// Start server
app.listen(config.port, () => {
  console.log(`✓ Backend server running on port ${config.port}`);
  console.log(`✓ Health check: http://localhost:${config.port}/health`);
  console.log(`✓ Generate endpoint: POST http://localhost:${config.port}/api/generate`);
  console.log(`✓ Tools endpoint: GET http://localhost:${config.port}/api/tools`);
});