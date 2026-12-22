# Quick Start Guide

Get Draftly running in 5 minutes.

## Prerequisites
- Node.js 22.13+
- Groq API key (get from https://console.groq.com/keys)
- Notion account

## Step 1: Get Notion Credentials (2 min)

1. Create a Notion Integration:
   - Go to https://www.notion.so/my-integrations
   - Click "Create new integration"
   - Name it "Draftly" or use your existing connection
   - Copy the "Internal Integration Token" (save this!)

2. Create a Notion Database:
   - In Notion, create a new database (any name)
   - Share it with your integration:
     - Click Share
     - Select your integration from the list
   - Get the Database ID from the URL:
     - URL: `https://www.notion.so/0123456789abcdef0123456789abcdef?v=xyz`
     - ID: `0123456789abcdef0123456789abcdef` (32 characters)

## Step 2: Setup Environment (1 min)

```bash
# From the repository root
cp backend/.env.example backend/.env
```

Edit `backend/.env`:
```
GROQ_API_KEY=gsk_your-key-here
NOTION_TOKEN=secret_your-token-here
NOTION_DATABASE_ID=0123456789abcdef0123456789abcdef
```

## Step 3: Install & Run (2 min)

```bash
# Install all dependencies
npm ci
npm --prefix frontend ci
npm --prefix backend ci

# Start both frontend and backend
npm run dev
```

You should see:
```
Frontend running on http://127.0.0.1:8080
Backend running on http://127.0.0.1:3000
```

## Step 4: Test It

1. Open http://127.0.0.1:8080
2. Type: "Write a guide to AI agents"
3. Click "Generate Notion Page"
4. Wait 10-30 seconds (LLM calls take time)
5. Click the link to see your created Notion page!

## Troubleshooting

### "GROQ_API_KEY not configured"
- Check backend/.env has your key
- Keys should start with `gsk_`
- No spaces around the `=`

### "Notion credentials not configured"
- Verify both NOTION_TOKEN and NOTION_DATABASE_ID are set
- Database ID is 32 characters

### "Failed to create Notion page"
- Check your integration has access to the database
- Database ID might be wrong (copy from URL)

### "Module not found" errors
- Delete node_modules folders
- Run npm ci again
- Make sure you're using Node 22.13+

## File Structure Reminder

```
notion-writing-agent/
├── frontend/              # React UI
│   └── src/App.tsx       # Main component
├── backend/              # Express API + LangGraph
│   ├── src/index.ts      # Server
│   ├── src/agent/        # LangGraph orchestration
│   └── src/mcp/          # MCP tools
├── ARCHITECTURE.md       # How it works
├── INTERVIEW_GUIDE.md    # Explain to interviewers
└── README.md            # Full documentation
```

## Next Steps

- Read ARCHITECTURE.md to understand how it works
- Read INTERVIEW_GUIDE.md to prepare explanations
- Try different prompts to see quality variations
- Run `npm test` to verify the workflow with mocked providers

## Running Separately

If you want to run frontend and backend in different terminals:

Terminal 1:
```bash
cd frontend
npm run dev
```

Terminal 2:
```bash
cd backend
npm run dev
```

## Production Notes

This is a development setup. For production:
- Add authentication
- Use environment variables properly
- Add per-user quotas
- Set up logging
- Deploy frontend to CDN
- Deploy backend to cloud (AWS, Heroku, etc.)

## Getting Help

1. Check console output for error messages
2. Verify credentials in backend/.env
3. Make sure Notion database is shared with integration
4. Check that frontend can reach backend (should be automatic)

