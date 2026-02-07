# Notion Writing Agent - Architecture Documentation

## System Overview

This document explains how the Notion Writing Agent works from a technical perspective.

## High-Level Flow

```
┌─────────────────┐
│  User Browser   │
│  (React + TS)   │
└────────┬────────┘
         │ POST /api/generate
         │ { prompt: "..." }
         ↓
┌─────────────────┐
│  Express Server │
│  (Node.js + TS) │
└────────┬────────┘
         │ Invoke LangGraph
         ↓
┌─────────────────────────────┐
│  LangGraph State Machine    │
│                             │
│  START                      │
│    ↓                        │
│  Planner Node               │
│    ↓                        │
│  Writer Node                │
│    ↓                        │
│  Formatter Node             │
│    ↓                        │
│  Notion Tool Node (MCP)     │
│    ↓                        │
│  END                        │
└────────┬────────────────────┘
         │ MCP Tool Execution
         ↓
┌─────────────────────────────┐
│  Tool Registry              │
│  (MCP Interface)            │
└────────┬────────────────────┘
         │ Notion SDK Call
         ↓
┌─────────────────────────────┐
│  Notion SDK Client          │
│  (@notionhq/client)         │
└────────┬────────────────────┘
         │ HTTPS Request
         ↓
┌─────────────────────────────┐
│  Notion API                 │
│  (External Service)         │
└─────────────────────────────┘
```

## Component Breakdown

### 1. Frontend (React)

**File**: `frontend/src/App.tsx`

- Single component application
- State management using React hooks
- Features:
  - Text input for user prompts
  - Generate button with loading state
  - Error/success message display
  - Link to created Notion page

**API Communication**:
```typescript
POST /api/generate
Content-Type: application/json
{ "prompt": "Write about..." }

Response:
{ 
  "success": true,
  "url": "https://notion.so/...",
  "title": "Page Title"
}
```

### 2. Backend API (Express)

**File**: `backend/src/index.ts`

**Endpoints**:

1. `GET /health`
   - Health check endpoint
   - Returns: `{ status: "ok" }`

2. `POST /api/generate`
   - Main generation endpoint
   - Request: `{ prompt: string }`
   - Response: `{ success: boolean, url?: string, error?: string }`
   - Validates credentials
   - Invokes LangGraph

3. `GET /api/tools`
   - Lists available MCP tools
   - Returns tool definitions with schemas

### 3. LangGraph Agent

**File**: `backend/src/agent/graph.ts`

**Class**: `WritingAgent`

**Nodes** (Sequential Execution):

1. **Planner Node** (`plan()`)
   - Input: User prompt
   - Process: Creates JSON outline
   - Output: `{ title, sections[] }`
   - Why: Structures content before writing

2. **Writer Node** (`write()`)
   - Input: Plan from Planner
   - Process: Writes full content
   - Output: Full text/paragraphs
   - Why: Separates planning from execution

3. **Formatter Node** (`formatter()`)
   - Input: Raw content from Writer
   - Process: Converts to Notion block format
   - Output: `{ title, blocks[] }`
   - Why: Notion has specific API format

4. **Notion Tool Node** (`notionTool()`)
   - Input: Formatted content
   - Process: Calls MCP tool
   - Output: Notion page URL
   - Why: Executes external API safely

**State Structure**:
```typescript
interface AgentState {
  prompt: string;           // Original user request
  plan: string;            // Planning step output
  content: string;         // Writing step output
  formatted: {             // Formatter step output
    title: string;
    blocks: Array<{ type, text }>;
  };
  notionUrl: string;       // Final Notion page URL
  error?: string;          // Error if any step fails
}
```

**Graph Edges**:
```
START → Planner → Writer → Formatter → Notion Tool → END
```

### 4. MCP (Model Context Protocol)

**File**: `backend/src/mcp/notionTool.ts`

**Purpose**: Standardize tool integration

**Components**:

1. **NotionMCPTool** (Tool Implementation)
   - Extends MCP interface
   - Wraps Notion SDK calls
   - Defines tool schema
   - Handles execution and errors

2. **ToolRegistry** (Tool Manager)
   - Registers available tools
   - Provides tool definitions to agent
   - Routes tool calls to implementations

**Tool Definition**:
```typescript
{
  name: "create_notion_page",
  description: "Creates a new Notion page...",
  inputSchema: {
    type: "object",
    properties: {
      title: { type: "string" },
      blocks: { type: "array", ... }
    },
    required: ["title", "blocks"]
  }
}
```

**Why MCP?**
- Standardizes tool definitions
- Agent knows available tools at runtime
- Easy to add more tools (Gmail, Slack, etc.)
- Separates concerns: agent doesn't know Notion SDK

### 5. Notion SDK Integration

**File**: `backend/src/mcp/notionTool.ts` (execute method)

**Usage**:
```typescript
const client = new Client({ auth: notionToken });
const response = await client.pages.create({
  parent: { database_id: databaseId },
  properties: { title: { title: [...] } },
  children: blocks
});
```

**Notion API Flow**:
1. Creates page in specified database
2. Adds title property
3. Adds content blocks as children
4. Returns page URL

## Error Handling

### Frontend Level
- Catches network errors
- Displays error messages to user
- Retains user input on error

### Backend Level
- Validates environment variables
- Validates request payload
- Catches LangGraph errors
- Returns helpful error messages

### Agent Level
- Each node wraps try-catch
- Propagates errors via state
- Skips remaining nodes on error

## Data Flow Example

```
User Input:
"Write a guide to AI agents"

    ↓

Express receives POST /api/generate
{
  prompt: "Write a guide to AI agents"
}

    ↓

Planner (LLM):
"Plan this content"
→ Output:
{
  title: "AI Agents Guide",
  sections: ["What is an AI Agent", "Types", "Tools", ...]
}

    ↓

Writer (LLM):
"Write based on this plan"
→ Output:
"An AI agent is a software program that..."

    ↓

Formatter (LLM):
"Convert to Notion format"
→ Output:
{
  title: "AI Agents Guide",
  blocks: [
    { type: "heading_1", text: "What is an AI Agent?" },
    { type: "paragraph", text: "An AI agent is..." },
    ...
  ]
}

    ↓

Notion Tool (MCP):
"Create this in Notion"
→ Notion SDK creates page
→ Output:
{
  success: true,
  url: "https://notion.so/AI-Agents-Guide-abc123"
}

    ↓

Express returns to React:
{
  success: true,
  url: "https://notion.so/AI-Agents-Guide-abc123",
  title: "AI Agents Guide"
}

    ↓

React displays success message with link
```

## Technology Choices

| Layer | Tech | Why |
|-------|------|-----|
| Frontend | React 18 | Modern, component-based, large ecosystem |
| Frontend Styling | Tailwind CDN | Fast iteration, utility-first approach |
| Backend Framework | Express | Lightweight, flexible, widely used |
| Orchestration | LangGraph | Multi-step reasoning, state management, production-ready |
| LLM | Groq | Fast, high-quality models via LangChain |
| SDK | @notionhq/client | Official, well-documented |
| Tool Protocol | MCP | Emerging standard, extensible |
| External DB | Notion | Popular, built-in rich text support |

## Performance Considerations

1. **LLM Calls**: Each node makes 1 LLM call (3 calls total before Notion)
   - Latency: ~5-10 seconds typically
   - Could optimize with parallel nodes (not sequential)

2. **Notion API**: Single page creation call
   - Latency: ~1-2 seconds typically

3. **Network**: Multiplexed over 3 external APIs
   - No caching implemented (could add later)

## Security Considerations

1. **API Keys**: Stored in .env (not in code/repo)
2. **CORS**: Configured to allow frontend domain
3. **Validation**: Request payloads validated before processing
4. **Error Messages**: Don't leak sensitive info to client
5. **Tool Registry**: Whitelist pattern for tool access

## Extensibility

### Adding a New Tool

1. Create tool class implementing MCPTool
2. Define schema and execute method
3. Register in ToolRegistry
4. Add node in LangGraph
5. Connect edges appropriately

Example:
```typescript
class GmailMCPTool implements MCPTool {
  definition = {
    name: "send_email",
    description: "Send email via Gmail",
    inputSchema: { ... }
  };
  
  async execute(params) {
    // Send email logic
  }
}

// Register
toolRegistry.register(new GmailMCPTool());
```

### Adding Processing Steps

1. Add new node in WritingAgent
2. Add edge to workflow
3. Update AgentState interface
4. LangGraph automatically manages state

## Testing Strategy

1. **Frontend**: Test React components with React Testing Library
2. **Backend**: Test Express routes with supertest
3. **Agent**: Test LangGraph nodes with mock LLM responses
4. **Integration**: Test full flow with test Notion database

## Deployment

1. **Frontend**: Build → Static assets → CDN/S3
2. **Backend**: Build → Docker → Deploy to cloud (AWS, GCP, etc.)
3. **Environment**: Configure via environment variables
4. **Database**: External Notion workspace (no deployment needed)