import { z } from "zod";

export const blockTypes = ["heading_1", "heading_2", "paragraph", "bulleted_list_item"] as const;
export const pageSchema = z.object({
  title: z.string().trim().min(1).max(2000),
  blocks: z.array(z.object({
    type: z.enum(blockTypes),
    text: z.string().trim().min(1).max(100000),
  })).min(1).max(100),
});

export type FormattedContent = z.infer<typeof pageSchema>;
export type MCPToolResponse = { success: true; url: string } | { success: false; error: string };
