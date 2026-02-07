export interface GenerateRequest {
  prompt: string;
}

export interface GenerateResponse {
  success: boolean;
  url?: string;
  title?: string;
  error?: string;
}

export interface NotionBlock {
  type: 'heading_1' | 'heading_2' | 'paragraph' | 'bulleted_list_item';
  text: string;
}

export interface FormattedContent {
  title: string;
  blocks: NotionBlock[];
}

export interface MCPToolResponse {
  success: boolean;
  url?: string;
  error?: string;
}