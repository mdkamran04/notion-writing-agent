export function loadConfig(env = process.env) {
  function required(name: string) {
    const value = env[name]?.trim();
    if (!value) throw new Error(`Set ${name} in backend/.env`);
    return value;
  }

  const port = env.PORT ?? "3000";
  if (!/^\d{1,5}$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
    throw new Error("PORT must be an integer between 1 and 65535");
  }
  if (Number(port) === 8080) throw new Error("PORT 8080 is reserved for the frontend");
  const notionDatabaseId = required("NOTION_DATABASE_ID");
  if (!/^(?:[a-f\d]{32}|[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12})$/i.test(notionDatabaseId)) {
    throw new Error("NOTION_DATABASE_ID must be a database UUID");
  }
  return {
    notionDatabaseId,
    groqApiKey: required("GROQ_API_KEY"),
    notionToken: required("NOTION_TOKEN"),
    port: Number(port),
  };
}
