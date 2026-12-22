import { z } from "zod";

export const modeSchema = z.enum(["standard", "visual", "research"]);
export type Mode = z.infer<typeof modeSchema>;
export const seriesSchema = z.object({
  title: z.string().trim().min(1).max(160),
  points: z.array(z.object({
    label: z.string().trim().min(1).max(40),
    value: z.number().finite().min(-1e18).max(1e18),
  })).min(2).max(12),
});
export type Series = z.infer<typeof seriesSchema>;
export const lengthSchema = z.enum(["auto","brief","detailed"]);
export type Length = z.infer<typeof lengthSchema>;
export const optionsSchema = z.object({
  mode: modeSchema.default("standard"),
  chart: seriesSchema.optional(),
  length: lengthSchema.default("auto"),
}).refine(input => input.mode !== "standard" || !input.chart);

const source = z.object({
  title: z.string().min(1).max(500),
  url: z.string().regex(/^https:\/\/(?:en\.wikipedia\.org|openalex\.org|ourworldindata\.org|commons\.wikimedia\.org)\//),
});
export const resourcesSchema = z.object({
  sources: z.array(source).max(6),
  photo: source.extend({
    image: z.string().regex(/^https:\/\/(?:upload|thumb)\.wikimedia\.org\/wikipedia\/commons\//),
  }).optional(),
  chart: seriesSchema.extend({ attribution: source.optional() }).optional(),
});
export type Resources = z.infer<typeof resourcesSchema>;
export const blockTypes = ["heading_1", "heading_2", "paragraph", "bulleted_list_item", "callout", "to_do", "quote"] as const;
export const pageSchema = z.object({
  title: z.string().trim().min(1).max(2000),
  blocks: z.array(z.object({
    type: z.enum(blockTypes),
    text: z.string().trim().min(1).max(100000),
  })).min(1).max(100),
  mode: modeSchema.default("standard"),
  tables: z.array(z.object({
    index: z.number().int().min(0).max(80),
    rows: z.array(z.array(z.string().max(500)).min(2).max(5)).min(2).max(12)
      .refine(rows => rows.every(row => row.length === rows[0].length)),
  })).max(3).default([]),
  resources: resourcesSchema.optional(),
});
export type FormattedContent = z.infer<typeof pageSchema>;
export type MCPToolResponse = { success: true; url: string } | { success: false; error: string };
