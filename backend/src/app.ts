import { optionsSchema, type Mode, type Series, type Length } from "./types/index.js";
import express, { type ErrorRequestHandler } from "express";
import type { ToolRegistry } from "./mcp/notionTool.js";

import { GenerationError } from "./errors.js";

interface Generation {
  notionUrl?: string;
  formatted?: { title: string };
  error?: string;
}

interface Generator {
  invoke(input: { prompt: string; mode: Mode; length: Length; chart?: Series }): Promise<Generation>;
  stream?(input: { prompt: string; mode: Mode; length: Length; chart?: Series }, options: { streamMode: "updates" }):
    Promise<AsyncIterable<{ planner?: unknown; formatter?: Generation; notion_tool?: Generation }>>;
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
    const options = optionsSchema.safeParse(req.body);
    if (!options.success) {
      return res.status(400).json({ success: false, error: "Choose a valid mode and provide 2–12 labeled chart values." });
    }
    const now = Date.now();
    starts = starts.filter(time => time > now - 60000);
    if (active >= 2 || starts.length >= 10) {
      return res.status(429).json({ success: false, error: "Too many requests. Try again in a minute." });
    }
    starts.push(now);
    active++;
    const streaming = req.get("accept") === "application/x-ndjson" && !!graph.stream;
    function progress(stage: string) {
      if (!res.destroyed) res.write(JSON.stringify({ stage }) + "\n");
    }
    function finish(status: number, body: object) {
      if (res.destroyed) return;
      if (res.headersSent) res.end(JSON.stringify(body) + "\n");
      else res.status(status).json(body);
    }

    try {
      const input = { prompt: prompt.trim(), ...options.data };
      let result: Generation = {};
      if (streaming && graph.stream) {
        res.set("Content-Type", "application/x-ndjson").set("Cache-Control", "no-store, no-transform");
        progress("planning");
        // Send only milestones. Prompts, outlines and drafts stay on the server.
        for await (const update of await graph.stream(input, { streamMode: "updates" })) {
          if (update.planner) progress("writing");
          if (update.formatter) {
            result.formatted = update.formatter.formatted;
            progress("saving");
          }
          if (update.notion_tool) Object.assign(result, update.notion_tool);
        }
      } else {
        result = await graph.invoke(input);
      }
      if (result.error || !result.notionUrl) throw new Error("Missing page");
      finish(200, { success: true, url: result.notionUrl, title: result.formatted?.title });
    } catch (error) {
      if (error instanceof GenerationError) {
        return finish(error.status, { success: false, error: error.message });
      }
      finish(502, { success: false, error: "Page creation could not be confirmed. Check Notion before retrying." });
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
