import { GenerationError } from "../errors.js";
import { Client } from "@notionhq/client";

import { blockTypes, pageSchema, type MCPToolResponse } from "../types/index.js";

import { layout, richText } from "./layout.js";

interface MCPToolDefinition {
  name: string;
  description: string;
  inputSchema: {
    type: string;
    properties: Record<string, unknown>;
    required: string[];
  };
}

interface MCPTool {
  definition: MCPToolDefinition;
  execute: (params: unknown) => Promise<MCPToolResponse>;
}

export class NotionMCPTool implements MCPTool {
  private notionClient: Client;
  private databaseId: string;

  constructor(token: string, databaseId: string) {
    this.notionClient = new Client({ auth: token, timeoutMs: 30000, logger: () => {} });
    this.databaseId = databaseId;
  }

  definition: MCPToolDefinition = {
    name: "create_notion_page",
    description: "Creates a new Notion page with formatted content in the specified database",
    inputSchema: {
      type: "object",
      properties: {
        mode: { type: "string", enum: ["standard", "visual", "research"] },
        title: {
          type: "string",
          description: "Title of the Notion page"
        },
        blocks: {
          type: "array",
          description: "Content blocks for the page",
          minItems: 1, maxItems: 100,
          items: {
            required: ["type", "text"],
            type: "object",
            properties: {
              type: {
                type: "string",
                enum: blockTypes
              },
              text: {
                type: "string"
              }
            }
          }
        }
      },
      required: ["title", "blocks"]
    }
  };

  async execute(params: unknown): Promise<MCPToolResponse> {
    try {
      const page = pageSchema.parse(params);
      const payload = {
        parent: { database_id: this.databaseId },
        properties: { title: { title: richText(page.title) } },
        ...await layout(this.notionClient, page),
      };
      if (Buffer.byteLength(JSON.stringify(payload)) > 500000) {
        return { success: false, error: "Page exceeds request size limit" };
      }
      const response = await this.notionClient.pages.create(payload);
      return { success: true, url: `https://notion.so/${response.id.replace(/-/g, "")}` };
    } catch (error) {
      if (error instanceof GenerationError) throw error;
      const status = (error as { status?: number } | null)?.status;
      if (status === 401 || status === 403 || status === 404) {
        throw new GenerationError("Notion denied access. Check the database connection, token and Insert content permission. No page was created.");
      }
      if (status === 429) {
        throw new GenerationError("Notion is rate limiting requests. Wait a minute before retrying. No page was created.", 429);
      }
      if (status === 400) {
        throw new GenerationError("Notion rejected the page. Check the database settings and page format. No page was created.");
      }
      return { success: false, error: "Failed to create Notion page" };
    }
  }
}

// MCP Tool Registry
export class ToolRegistry {
  private tools: Map<string, MCPTool> = new Map();

  register(tool: MCPTool): void {
    this.tools.set(tool.definition.name, tool);
  }

  getToolDefinitions(): MCPToolDefinition[] {
    return Array.from(this.tools.values()).map((tool) => tool.definition);
  }

  async executeTool(
    name: string,
    params: unknown
  ): Promise<MCPToolResponse> {
    const tool = this.tools.get(name);
    if (!tool) {
      throw new Error(`Tool ${name} not found`);
    }
    return tool.execute(params);
  }
}
