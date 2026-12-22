import express, { type ErrorRequestHandler } from "express";
import type { ToolRegistry } from "./mcp/notionTool.js";

interface Generator {
  invoke(input: { prompt: string }): Promise<{
    notionUrl?: string;
    formatted?: { title: string };
    error?: string;
  }>;
}

export function createApp(graph: Generator, tools: ToolRegistry) {
  const app = express();
  app.disable("x-powered-by");
  const origins = new Set(["http://localhost:8080", "http://127.0.0.1:8080"]);
  app.use((req, res, next) => {
    const origin = req.get("origin");
    if (!["localhost", "127.0.0.1"].includes(req.hostname) ||
        (origin !== undefined && !origins.has(origin))) {
      res.status(403).json({ success: false, error: "Local requests only" });
      return;
    }
    next();
  });

  app.get("/health", (_, res) => res.json({ status: "ok" }));
  app.get("/api/tools", (_, res) => res.json({ tools: tools.getToolDefinitions() }));

  // One local user shares the provider quota across all browser tabs.
  let active = 0;
  let starts: number[] = [];
  app.post("/api/generate", express.json({ limit: "32kb", inflate: false }), async (req, res) => {
    if (!req.is("application/json")) {
      return res.status(415).json({ success: false, error: "Expected JSON" });
    }
    const prompt = req.body?.prompt;
    if (typeof prompt !== "string" || !prompt.trim() || prompt.length > 4000) {
      return res.status(400).json({ success: false, error: "Enter a prompt of 1–4000 characters." });
    }
    const now = Date.now();
    starts = starts.filter(time => time > now - 60000);
    if (active >= 2 || starts.length >= 10) {
      return res.status(429).json({ success: false, error: "Too many requests. Try again in a minute." });
    }
    starts.push(now);
    active++;
    try {
      const result = await graph.invoke({ prompt: prompt.trim() });
      if (result.error || !result.notionUrl) throw new Error("Missing page");
      res.json({ success: true, url: result.notionUrl, title: result.formatted?.title });
    } catch {
      res.status(502).json({ success: false, error: "Page creation could not be confirmed. Check Notion before retrying." });
    } finally {
      active--;
    }
  });

  const handleError: ErrorRequestHandler = (err, _req, res, _next) => {
    const status = [400, 413, 415].includes(err.status) ? err.status : 500;
    res.status(status).json({ success: false, error: "Unable to process request." });
  };
  app.use(handleError);
  return app;
}
