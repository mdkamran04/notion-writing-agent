import { StateGraph, START, END } from "@langchain/langgraph";
import { ChatGroq } from "@langchain/groq";
import { ToolRegistry } from "../mcp/notionTool.js";

// State interface
export interface AgentState {
  prompt: string;
  plan: string;
  content: string;
  formatted: {
    title: string;
    blocks: Array<{ type: string; text: string }>;
  };
  notionUrl: string;
  error?: string;
}

export class WritingAgent {
  private llm: ChatGroq;
  private toolRegistry: ToolRegistry;

  constructor(apiKey: string, toolRegistry: ToolRegistry) {
    this.llm = new ChatGroq({
      apiKey,
      model: "llama-3.3-70b-versatile",
      temperature: 0.7,
    });
    this.toolRegistry = toolRegistry;
  }

  async plan(state: AgentState): Promise<Partial<AgentState>> {
    const prompt = `You are a content planner. Create a structured outline for: "${state.prompt}"
    
Respond with a JSON object containing:
{
  "title": "Page title",
  "sections": ["Section 1", "Section 2", ...]
}`;

    const response = await this.llm.invoke([{ role: "user", content: prompt }]);
    const plan =
      typeof response.content === "string" ? response.content : String(response.content);

    return { plan };
  }

  async write(state: AgentState): Promise<Partial<AgentState>> {
    const prompt = `Based on this plan:
${state.plan}

Write comprehensive content for each section. Make it detailed and engaging.`;

    const response = await this.llm.invoke([{ role: "user", content: prompt }]);
    const content =
      typeof response.content === "string" ? response.content : String(response.content);

    return { content };
  }

  async formatter(state: AgentState): Promise<Partial<AgentState>> {
    const prompt = `Convert this content into a Notion page structure:

${state.content}

Respond with a JSON object:
{
  "title": "Page title",
  "blocks": [
    {"type": "heading_1", "text": "..."},
    {"type": "paragraph", "text": "..."},
    ...
  ]
}`;

    const response = await this.llm.invoke([{ role: "user", content: prompt }]);
    const responseText =
      typeof response.content === "string" ? response.content : String(response.content);

    try {
      const jsonMatch = responseText.match(/\{[\s\S]*\}/);
      const formatted = jsonMatch
        ? JSON.parse(jsonMatch[0])
        : {
            title: "Generated Content",
            blocks: [{ type: "paragraph", text: state.content }],
          };

      return { formatted };
    } catch {
      return {
        formatted: {
          title: "Generated Content",
          blocks: [{ type: "paragraph", text: state.content }],
        },
      };
    }
  }

  async notionTool(state: AgentState): Promise<Partial<AgentState>> {
    try {
      const result = await this.toolRegistry.executeTool("create_notion_page", state.formatted);

      if (result.success) {
        return { notionUrl: result.url || "https://notion.so" };
      } else {
        return { error: result.error || "Failed to create Notion page" };
      }
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : "Unknown error";
      return { error: `Tool execution failed: ${errorMsg}` };
    }
  }

  buildGraph() {
    const workflow = new StateGraph<AgentState>({
      channels: {
        prompt: { value: "", reducer: (_prev, next) => next },
        plan: { value: "", reducer: (_prev, next) => next },
        content: { value: "", reducer: (_prev, next) => next },
        formatted: { value: { title: "", blocks: [] }, reducer: (_prev, next) => next },
        notionUrl: { value: "", reducer: (_prev, next) => next },
        error: { value: "", reducer: (_prev, next) => next },
      },
    });

    workflow.addNode("planner", (state) => this.plan(state));
    workflow.addNode("writer", (state) => this.write(state));
    workflow.addNode("formatter", (state) => this.formatter(state));
    workflow.addNode("notion_tool", (state) => this.notionTool(state));

    workflow.addEdge(START, "planner");
    workflow.addEdge("planner", "writer");
    workflow.addEdge("writer", "formatter");
    workflow.addEdge("formatter", "notion_tool");
    workflow.addEdge("notion_tool", END);

    return workflow.compile();
  }
}