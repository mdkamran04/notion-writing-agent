# Draftly

An AI-powered system that automatically creates Notion pages based on natural language prompts. Built with LangGraph, Groq LLMs, Notion SDK, and MCP.

## Local use and privacy

Run this on a trusted machine. The servers bind to 127.0.0.1 and have no user authentication. Local processes can submit requests. Keep both ports private and avoid public tunnels. The local tool registry uses an MCP-style schema without an MCP server or transport.

Every submission sends the prompt to Groq and can create a page in the configured Notion database. Share only the intended database with the integration. Avoid sensitive prompts. If the response fails, check Notion before retrying to avoid duplicates.

The API accepts JSON prompts of up to 4,000 characters, with two active generations and ten starts per minute per process. Restart both services after changing the backend port. Port 8080 is reserved for the UI.

## Verification

After installation, run `npm run build` and `npm test` from the repository root. Tests use fake provider responses and temporary loopback ports. Run `npm audit`, `npm --prefix frontend audit` and `npm --prefix backend audit` separately because each package has its own lockfile.

## Architecture

```
React Frontend (Port 8080)
         ↓
   Express API (Port 3000)
         ↓
   LangGraph Agent
   ├─ Planner Node
   ├─ Writer Node
   ├─ Formatter Node
   └─ Notion Tool Node (MCP-wrapped)
         ↓
   Notion SDK
         ↓
   Notion API
```

## Tech Stack

- **Frontend**: React 18 + TypeScript + Tailwind CSS
- **Backend**: Node.js + Express + TypeScript
- **Orchestration**: LangGraph
- **AI Model**: Groq (via LangChain Groq)
- **Integration**: Notion SDK + MCP Tool Registry
- **Database**: Notion (external)

## Setup

### Prerequisites

- Node.js 22.13+
- Groq API key
- Notion Integration token and Database ID

### Installation

1. Clone and install dependencies:
```bash
npm ci
npm --prefix frontend ci
npm --prefix backend ci
```

2. Set up environment variables:
```bash
cp backend/.env.example backend/.env
```

3. Edit `backend/.env` with your credentials:
```
GROQ_API_KEY=your_groq_api_key
NOTION_TOKEN=your_notion_integration_token
NOTION_DATABASE_ID=your_notion_database_id
```

### Getting Notion Credentials

1. Create a Notion integration:
   - Go to https://www.notion.so/my-integrations
   - Click "Create new integration"
   - Copy the "Internal Integration Token"

2. Create a database and share it:
   - Create a new database in Notion
   - Click share and select your integration
   - Copy the database ID from the URL

## Development

Start both frontend and backend:
```bash
npm run dev
```

Or run separately:
```bash
npm run dev:frontend  # Runs on port 8080
npm run dev:backend   # Runs on port 3000
```

## How It Works

1. **User Input**: User types a request in the React UI
2. **API Call**: React sends POST to `/api/generate`
3. **LangGraph Orchestration**:
   - **Planner**: Creates content outline
   - **Writer**: Writes full content
   - **Formatter**: Structures for Notion format
   - **Notion Tool**: Creates actual Notion page via MCP
4. **Response**: Backend returns Notion page URL
5. **Display**: React shows link to created page

## Project Structure

```
notion-writing-agent/
├── frontend/
│   ├── src/
│   │   ├── App.tsx          # Main React component
│   │   └── main.tsx         # Entry point
│   ├── index.html
│   ├── vite.config.ts
│   └── tsconfig.json
├── backend/
│   ├── src/
│   │   ├── index.ts         # Express server
│   │   ├── agent/
│   │   │   └── graph.ts     # LangGraph orchestration
│   │   └── mcp/
│   │       └── notionTool.ts # MCP tool wrapper
│   ├── .env.example
│   ├── tsconfig.json
│   └── package.json
└── package.json
```

## Key Components

### MCP Tool (Model Context Protocol)
Wraps the Notion SDK in a standardized interface:
- Defines tool schema and inputs
- Handles execution and error management
- Makes it easy to add more tools

### LangGraph Agent
Orchestrates multi-step AI reasoning:
- Plan → Write → Format → Execute
- State management between nodes
- Error handling and bounded provider calls

### Express API
RESTful endpoint for frontend communication:
- `/api/generate`: Main generation endpoint
- `/api/tools`: Lists available MCP tools
- `/health`: Health check

## Example Usage

1. Start the application
2. Open http://127.0.0.1:8080
3. Type: "Write a guide to building AI agents"
4. Click "Generate Notion Page"
5. Get a link to your new Notion page

## Error Handling

- Missing environment variables return helpful error messages
- Network errors are caught and reported to frontend
- Invalid Notion credentials fail gracefully

## Future Enhancements

- Add streaming responses for real-time progress
- Support multiple content formats (images, code blocks)
- Add revision/feedback loop
- Integrate more tools (Gmail, Slack, GitHub)
- Add database of past generations