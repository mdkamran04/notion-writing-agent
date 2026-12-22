import { Annotation, StateGraph, START, END } from "@langchain/langgraph";
import { ChatGroq } from "@langchain/groq";
import type { ToolRegistry } from "../mcp/notionTool.js";
import { pageSchema, type FormattedContent } from "../types/index.js";

const State = Annotation.Root({
  prompt: Annotation<string>(),
  plan: Annotation<string>(),
  content: Annotation<string>(),
  formatted: Annotation<FormattedContent>(),
  notionUrl: Annotation<string>(),
  error: Annotation<string>(),
});

type AgentState = typeof State.State;
type Model = { invoke(prompt: string): Promise<{ content: unknown }> };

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
    const { content } = await this.llm.invoke(prompt);
    if (typeof content !== "string" || !content.trim()) throw new Error("Empty model output");
    return content.trim();
  }

  async plan({ prompt }: AgentState) {
    return { plan: await this.generate(`Create a structured outline with a title and sections for this request:\n${prompt}`) };
  }

  async write({ prompt, plan }: AgentState) {
    return { content: await this.generate(`Write the requested page following the outline.
Request: ${prompt}
Outline: ${plan}`) };
  }

  async formatter({ content }: AgentState) {
    const output = await this.generate(`Format the following text as JSON only.
Use 1 to 100 blocks of type heading_1, heading_2, paragraph or bulleted_list_item.
Example: {"title":"Page title","blocks":[{"type":"paragraph","text":"Example text"}]}
Text: ${content}`);
    let parsed: unknown;
    try {
      parsed = JSON.parse(output.replace(/^```(?:json)?\s*|\s*```$/gi, ""));
    } catch {
      // Preserve the writer's draft when the formatter returns invalid JSON.
    }
    const result = pageSchema.safeParse(parsed);
    return { formatted: result.success ? result.data : pageSchema.parse({
      title: "Generated Content",
      blocks: [{ type: "paragraph", text: content }],
    }) };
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
