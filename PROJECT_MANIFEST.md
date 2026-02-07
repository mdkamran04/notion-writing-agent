# Project Manifest - Notion Writing Agent

## Project Summary

A production-ready AI-powered Notion page generator demonstrating:
- **LangGraph**: Multi-step AI orchestration
- **MCP**: Standardized tool integration
- **React + TypeScript**: Modern frontend
- **Node.js + Express**: Backend API
- **Notion SDK**: External integration


## Architecture at a Glance

```
┌──────────────────────────────────┐
│   React Frontend (Port 8080)     │
│   - User input form              │
│   - Real-time status updates     │
│   - Result display with link     │
└──────────────┬───────────────────┘
               │ HTTP POST
               ↓
┌──────────────────────────────────┐
│   Express API (Port 3000)        │
│   - Validate request             │
│   - Invoke LangGraph             │
│   - Return result                │
└──────────────┬───────────────────┘
               │
               ↓
┌──────────────────────────────────┐
│   LangGraph Agent                │
│   ├─ Planner Node               │
│   ├─ Writer Node                │
│   ├─ Formatter Node             │
│   └─ Notion Tool Node           │
└──────────────┬───────────────────┘
               │
               ↓
┌──────────────────────────────────┐
│   MCP Tool Registry              │
│   └─ NotionMCPTool              │
└──────────────┬───────────────────┘
               │
               ↓
┌──────────────────────────────────┐
│   Notion SDK Client              │
│   └─ Creates Notion page        │
└──────────────┬───────────────────┘
               │ HTTPS
               ↓
         Notion API
```

## Key Features

### 1. LangGraph Orchestration
- 4-node sequential pipeline
- State management between steps
- Error propagation
- Extensible graph structure

### 2. MCP Tool Pattern
- Standardized tool interface
- Tool registry for runtime lookup
- Schema-based tool discovery
- Easy to add more tools

### 3. Frontend Experience
- Clean, modern UI with Tailwind CSS
- Real-time loading feedback
- Error messages
- Direct links to created pages

### 4. Backend Robustness
- Environment variable validation
- Input validation
- Error handling
- Logging infrastructure

## Getting Started

### Prerequisites
- Node.js 18+
- Groq API key
- Notion account with integration token

### Quick Setup (5 minutes)
```bash
# See QUICKSTART.md for detailed steps
cd /workspace/notion-writing-agent
npm install
cd frontend && npm install
cd ../backend && npm install
cd ..

# Configure environment
cp backend/.env.example backend/.env
# Edit backend/.env with your credentials

# Run
npm run dev
```

### Access
- Frontend: http://localhost:8080
- Backend: http://localhost:3000
- Health check: http://localhost:3000/health

## Technology Stack

| Layer | Technology | Version | Why |
|-------|-----------|---------|-----|
| Frontend | React | 18.2 | Modern, component-based, large ecosystem |
| Frontend Build | Vite | 5.0 | Fast, modern build tool |
| Styling | Tailwind CSS | CDN | Utility-first, rapid development |
| Backend | Express | 4.18 | Lightweight, flexible, industry standard |
| Orchestration | LangGraph | 0.0.20 | AI workflow coordination |
| LLM | Groq | Latest | Fast, high-quality models |
| SDK | Notion SDK | 2.2 | Official, well-documented |
| Language | TypeScript | 5.3 | Type safety everywhere |

## Code Quality Metrics

- **Type Safety**: 100% TypeScript (frontend + backend)
- **Error Handling**: Try-catch at every level
- **Validation**: Input validated before processing
- **Separation**: MCP, LangGraph, Express cleanly separated
- **Documentation**: 4 guides covering all aspects


## Performance

- **Frontend**: Instant response, real-time feedback
- **Backend**: ~10-30 seconds (LLM + Notion API)
- **LLM Calls**: 3 calls (plan, write, format)
- **Notion API**: 1 call (create page)


## Extensibility

### Add a New Tool
1. Create tool class implementing MCP Tool
2. Define schema and execute method
3. Register in ToolRegistry
4. Done! Agent automatically discovers it

### Add a New Processing Step
1. Add new node to WritingAgent
2. Update AgentState interface
3. Add edge in graph
4. Done! LangGraph manages state

### Add Frontend Features
1. Update App.tsx
2. Add new state as needed
3. Update API call if needed
4. Tailwind handles styling

## Troubleshooting

### Common Issues

**"GROQ_API_KEY not configured"**
- Check backend/.env exists
- Verify key format (starts with gsk_)

**"Notion credentials not configured"**
- Check both NOTION_TOKEN and NOTION_DATABASE_ID
- Database ID is 32 characters from URL

**"Failed to create Notion page"**
- Check integration has database access
- Verify database ID is correct

**"Module not found"**
- Delete node_modules, run npm install
- Verify Node.js 18+

## Next Steps

1. **Setup**: Follow QUICKSTART.md
2. **Learn**: Read ARCHITECTURE.md
3. **Explain**: Use INTERVIEW_GUIDE.md
4. **Enhance**: Add features from "Would Add for Production"
5. **Deploy**: Use your favorite cloud platform

## Support

- Detailed logs in console output
- Check backend/.env configuration
- Verify Notion integration permissions
- Ensure frontend can reach backend on localhost:3000

## License

Open source - use as reference or starting point
