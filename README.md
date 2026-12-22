# Draftly

An AI-powered system that automatically creates Notion pages based on natural language prompts. Built with LangGraph, Groq LLMs, Notion SDK, and MCP.

## Generation modes

All three modes use the same LangGraph workflow and LangChain ChatGroq model. The planner outlines the page, the writer drafts it, the formatter builds structured blocks and the Notion tool saves them. The progress popup follows the graph's node updates.

| Mode | Output | Additional services |
| --- | --- | --- |
| Standard | Text, headings and lists | None |
| Visual | Illustrated cover, page icon, relevant photo when available, callouts, tables and checklists | Wikipedia and Wikimedia Commons |
| Research | A sourced report with inline links, references and automatic charts when data is available | Wikipedia, Wikimedia, OpenAlex and Our World in Data |

Choose **Auto length**, **Brief** or **Detailed** beside the Generate button. Auto targets roughly 750 words and recognizes requests such as “longer” or “in depth”. Brief targets 250 words and Detailed targets 1,500. Explicit word counts take priority up to a 4,000-word target. These are approximate lengths. Longer requests use multiple Groq calls within the same writer node and can take longer, especially under rate limits. The writer continues interrupted drafts and waits for short quota resets before retrying.

Research automatically looks for an annual indicator in [Our World in Data](https://ourworldindata.org/). Try “Explain how solar electricity generation changed in India from 2016 to 2024.” Draftly uses a matching country or a worldwide series, excludes unfinished years and includes up to 12 observations. Charts link to the source and show the underlying values in an editable table. If the topic, region or dates have no matching series, Draftly skips the chart. Check the indicator and citations before sharing.

In Visual, open **Add chart data** and enter a title followed by 2–12 labeled numbers. For example, the following sample draws a bar chart and adds an editable Notion table.

```text
Orders per month (sample)
January: 120
February: 175
March: 210
```

Images from Commons are linked externally with a source link. Charts and covers are rendered locally and uploaded to Notion. Chart images are snapshots, so editing a table later does not redraw its chart.

Visual and Research send a short model-selected topic to public search services. Chart inputs go to Groq and Notion. No new API keys are required. Source availability, provider quotas and Notion permissions apply. Research makes one additional writing attempt if citation or figure checks fail. Check that the cited sources support the conclusions before publishing.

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
4. Click "Generate page"
5. Get a link to your new Notion page

## Error Handling

- Missing environment variables return helpful error messages
- Network errors are caught and reported to frontend
- Invalid Notion credentials fail gracefully

## Future Enhancements

- Support syntax-highlighted code blocks
- Add revision/feedback loop
- Integrate more tools (Gmail, Slack, GitHub)
- Add database of past generations