import { Client } from "@notionhq/client";

interface NotionContent {
  title: string;
  blocks: Array<{
    type?: string;
    text: string;
  }>;
}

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
  execute: (params: unknown) => Promise<unknown>;
}

export class NotionMCPTool implements MCPTool {
  private notionClient: Client;
  private databaseId: string;

  constructor(token: string, databaseId: string) {
    this.notionClient = new Client({ auth: token });
    this.databaseId = databaseId;
  }

  definition: MCPToolDefinition = {
    name: "create_notion_page",
    description: "Creates a new Notion page with formatted content in the specified database",
    inputSchema: {
      type: "object",
      properties: {
        title: {
          type: "string",
          description: "Title of the Notion page"
        },
        blocks: {
          type: "array",
          description: "Content blocks for the page",
          items: {
            type: "object",
            properties: {
              type: {
                type: "string",
                enum: ["heading_1", "heading_2", "paragraph", "bulleted_list_item"]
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

  async execute(params: unknown): Promise<{ success: boolean; url?: string; error?: string }> {
    try {
      const { title, blocks } = params as NotionContent;

      if (!title || !blocks || !Array.isArray(blocks)) {
        throw new Error("Invalid input: title and blocks are required");
      }

      const allowedTypes = new Set([
        "heading_1",
        "heading_2",
        "paragraph",
        "bulleted_list_item",
      ]);

      // Convert blocks to Notion format
      const notionBlocks = blocks.map((block) => {
        const normalizedType = allowedTypes.has(block.type || "")
          ? (block.type as "heading_1" | "heading_2" | "paragraph" | "bulleted_list_item")
          : "paragraph";
        const text = typeof block.text === "string" ? block.text : String(block.text ?? "");
        
        const richText = [
          {
            type: "text" as const,
            text: {
              content: text,
              link: null,
            },
          },
        ];

        if (normalizedType === "heading_1") {
          return {
            object: "block" as const,
            type: "heading_1" as const,
            heading_1: { rich_text: richText },
          };
        } else if (normalizedType === "heading_2") {
          return {
            object: "block" as const,
            type: "heading_2" as const,
            heading_2: { rich_text: richText },
          };
        } else if (normalizedType === "bulleted_list_item") {
          return {
            object: "block" as const,
            type: "bulleted_list_item" as const,
            bulleted_list_item: { rich_text: richText },
          };
        } else {
          return {
            object: "block" as const,
            type: "paragraph" as const,
            paragraph: { rich_text: richText },
          };
        }
      });

      // Create page in Notion
      const response = await this.notionClient.pages.create({
        parent: { database_id: this.databaseId },
        properties: {
          title: {
            title: [
              {
                text: {
                  content: title,
                },
              },
            ],
          },
        },
        children: notionBlocks,
      });

      const pageUrl = `https://notion.so/${response.id.replace(/-/g, "")}`;

      return {
        success: true,
        url: pageUrl,
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Unknown error";
      return {
        success: false,
        error: `Failed to create Notion page: ${errorMessage}`,
      };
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
  ): Promise<{ success: boolean; url?: string; error?: string }> {
    const tool = this.tools.get(name);
    if (!tool) {
      throw new Error(`Tool ${name} not found`);
    }
    return (await tool.execute(params)) as { success: boolean; url?: string; error?: string };
  }
}