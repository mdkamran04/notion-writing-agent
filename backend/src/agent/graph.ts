import { Annotation, StateGraph, START, END } from "@langchain/langgraph";
import { ChatGroq } from "@langchain/groq";
import type { ToolRegistry } from "../mcp/notionTool.js";
import { pageSchema, type FormattedContent } from "../types/index.js";

import { GenerationError, modelFailure } from "../errors.js";

const State = Annotation.Root({
  prompt: Annotation<string>(),
  plan: Annotation<string>(),
  content: Annotation<string>(),
  formatted: Annotation<FormattedContent>(),
  notionUrl: Annotation<string>(),
  error: Annotation<string>(),
});

type AgentState = typeof State.State;
type Model = { invoke(prompt: string): Promise<{ content: unknown; response_metadata?: Record<string, unknown> }> };

export class WritingAgent {
  private llm: Model;

  constructor(apiKey: string, private toolRegistry: ToolRegistry, model?: Model) {
    this.llm = model ?? new ChatGroq({
      apiKey,
      model: "openai/gpt-oss-20b",
      temperature: 0.7,
      timeout: 60000,
      maxRetries: 0,
      maxTokens: 4096,
    });
  }

  private async generate(prompt: string) {
    const response = await this.llm.invoke(prompt).catch(error => { throw modelFailure(error); });
    const { content } = response;
    if (response.response_metadata?.finish_reason === "length" || typeof content !== "string" || !content.trim()) {
      throw new GenerationError("Groq returned an incomplete draft. Ask for a shorter page. No page was created.");
    }
    return content.trim();
  }

  async plan({ prompt }: AgentState) {
    return { plan: await this.generate(`Outline this request in under 100 words. Include a title and key points:\n${prompt}`) };
  }

  async write({ prompt, plan }: AgentState) {
    return { content: await this.generate(`Write the requested page following the outline.
Request: ${prompt}
Outline: ${plan}
Start with # Title, then use ## headings, plain paragraphs and - bullets.
Use at most 95 nonempty lines. Omit preambles, bold markup and code fences around the page.`) };
  }

  async formatter({ content }: AgentState) {
    // Convert locally so formatting never consumes another model request.
    const lines = content.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    const title = /^#\s+/.test(lines[0]) ? lines.shift()!.slice(1).trim() : "Generated Content";
    const blocks = lines.map(line => {
      const match = line.match(/^(#{1,6}|[-*+])\s+(.+)$/);
      if (!match) return { type: "paragraph", text: line };
      const [, marker, text] = match;
      const type = marker === "#" ? "heading_1" : marker.startsWith("#") ? "heading_2" : "bulleted_list_item";
      return { type, text };
    });
    const page = pageSchema.safeParse({ title, blocks });
    if (!page.success) {
      throw new GenerationError("The draft needs a title and 1–100 content blocks. Try a shorter, structured prompt. No page was created.");
    }
    return { formatted: page.data };
  }

  async notionTool({ formatted }: AgentState) {
    const result = await this.toolRegistry.executeTool("create_notion_page", formatted);
    return result.success ? { notionUrl: result.url } : { error: result.error };
  }

  buildGraph() {
    return new StateGraph(State)
      .addNode("planner", state => this.plan(state))
      .addNode("writer", state => this.write(state))
      .addNode("formatter", state => this.formatter(state))
      .addNode("notion_tool", state => this.notionTool(state))
      .addEdge(START, "planner")
      .addEdge("planner", "writer")
      .addEdge("writer", "formatter")
      .addEdge("formatter", "notion_tool")
      .addEdge("notion_tool", END)
      .compile();
  }
}
