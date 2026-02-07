export interface Config {
  groqApiKey: string;
  notionToken: string;
  notionDatabaseId: string;
  port: number;
  debug: boolean;
}

export function loadConfig(): Config {
  const groqApiKey = process.env.GROQ_API_KEY;
  const notionToken = process.env.NOTION_TOKEN;
  const notionDatabaseId = process.env.NOTION_DATABASE_ID;

  if (!groqApiKey) {
    throw new Error(
      'GROQ_API_KEY environment variable is not set. Please set it in .env file.'
    );
  }

  if (!notionToken) {
    throw new Error(
      'NOTION_TOKEN environment variable is not set. Please set it in .env file.'
    );
  }

  if (!notionDatabaseId) {
    throw new Error(
      'NOTION_DATABASE_ID environment variable is not set. Please set it in .env file.'
    );
  }

  return {
    groqApiKey,
    notionToken,
    notionDatabaseId,
    port: parseInt(process.env.PORT || '3000', 10),
    debug: process.env.DEBUG === 'true',
  };
}