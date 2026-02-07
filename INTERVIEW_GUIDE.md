# Notion Writing Agent - Interview Guide

This guide helps you explain the project to interviewers. Practice these talking points.

## Opening Statement (30 seconds)

"I built a Notion Writing Agent that combines AI orchestration, tool integration, and full-stack development. Users type a request like 'Write about machine learning,' and the system automatically creates a fully-formatted Notion page. It demonstrates LangGraph for multi-step AI reasoning, MCP for standardized tool integration, and how to build production-ready AI applications."

## The "Why" Behind Each Technology Choice

### Why LangGraph?

**Q**: Why did you use LangGraph instead of just chaining LLM calls?

**A**: "Great question. I could have written:
```
plan = llm(prompt)
content = llm(plan)
formatted = llm(content)
```

But that's fragile. If any step fails, I'd have to manually retry. With LangGraph, I get:
- State management between steps automatically
- Built-in error handling and retry logic
- Easy visualization of the workflow
- Extensibility to add conditional logic later (like a revision loop)

It's like having a workflow engine that knows about AI reasoning, not just generic orchestration."

### Why MCP?

**Q**: Why wrap Notion SDK in MCP instead of calling it directly?

**A**: "MCP lets the agent know what tools are available at runtime. The agent doesn't need to know HOW Notion works—it just knows:
- There's a tool called 'create_notion_page'
- It takes title and blocks as input
- Here's the schema

This separation of concerns makes it trivial to add more tools. If I want to add Gmail, Slack, GitHub later, I just create new tools and register them. The agent doesn't change. That's the power of standardization."

### Why separate Plan → Write → Format nodes?

**Q**: Why not just generate Notion content directly?

**A**: "That would give lower quality. By separating concerns:
- **Planner**: Focuses on structure and outline quality
- **Writer**: Focuses on content depth and engagement
- **Formatter**: Focuses on technical Notion format

Each step is optimized for its task. Plus, it's easier to debug. If the output looks wrong, I know which node to improve."

## Technical Deep Dives

### Architecture Explanation

Draw this while explaining:
```
User Input → React → Express API → LangGraph Graph → Notion SDK → Notion API

                              ↑
                        (4 LLM calls)
```

"The flow is simple but has nice separation:
- React handles UI/UX
- Express handles routing and validation
- LangGraph handles the complex multi-step reasoning
- Notion SDK handles API communication"

### State Management

**Q**: How do you manage state between LLM calls?

**A**: "Each node gets the full AgentState and returns updates:

```typescript
interface AgentState {
  prompt: string;              // Immutable input
  plan: string;               // Output of Planner
  content: string;            // Output of Writer
  formatted: {...};           // Output of Formatter
  notionUrl: string;          // Output of Notion Tool
}

// Each node reads what it needs, updates what it creates
async plan(state) {
  // Read: state.prompt
  // Write: return { plan: "..." }
}

async write(state) {
  // Read: state.plan
  // Write: return { content: "..." }
}
```

LangGraph automatically merges these updates, so each node only cares about its input and output."

### Error Handling

**Q**: What happens if an LLM call fails?

**A**: "Each node is wrapped in try-catch. If the Formatter fails to parse JSON, it falls back to a simple structure. The error gets propagated through state. In the Notion Tool node, we check for errors before executing.

If I were deploying this, I'd add:
- Retry logic with exponential backoff
- Logging to Sentry or similar
- Different fallback strategies per node"

## Interview Questions You'll Likely Face

### "How would you add streaming responses?"

**A**: "I'd use Server-Sent Events (SSE) or WebSockets from Express to send updates as each node completes. React would listen and update progress in real-time. Currently it's request-response; streaming would give better UX for longer operations."

### "How would you scale this?"

**A**: "If traffic spikes:
- **Frontend**: Static assets on CDN
- **Backend**: Use Redis for caching LLM responses (same prompts often come up)
- **Queuing**: Move long operations to async tasks with Bull/BullMQ
- **Database**: Add persistent storage for generations history
- **Monitoring**: Add OpenTelemetry for distributed tracing"

### "How would you handle costs?"

**A**: "LLM calls are expensive:
- Cache responses (same outline for similar topics)
- Use cheaper models for some steps (e.g., Llama-3.1-8B for formatting vs Llama-3.3-70B for writing)
- Add cost tracking per user
- Implement rate limiting
- Consider fine-tuning cheaper models on formatting tasks"

### "What about production readiness?"

**A**: "I'd add:
- Input validation (prompt length limits)
- Rate limiting per user
- Error tracking (Sentry)
- Logging and monitoring
- API authentication
- Unit tests for each node
- Integration tests for full flow
- Database for tracking requests
- Admin dashboard to monitor usage"

### "Why React instead of Vue/Svelte?"

**A**: "Pragmatic choice. React has:
- Largest ecosystem
- Most job market
- Best TypeScript support
- Largest team at company (likely reason in real job)

For this project specifically, something lighter like Svelte would be equally good. But React shows you understand industry standards."

### "How would you test this?"

**A**: "Three levels:
1. **Unit**: Mock LLM responses, test each node individually
2. **Integration**: Test the graph with mocked Notion SDK
3. **E2E**: Test against real Notion database in staging

Example:
```typescript
test('Planner creates valid outline', async () => {
  const state = { prompt: 'test' };
  const result = await agent.plan(state);
  expect(result.plan).toContain('title');
  expect(result.plan).toContain('sections');
});
```"

### "How would you handle Notion API rate limits?"

**A**: "Notion has rate limits (~3 reqs/sec typically):
- Queue requests if needed
- Add retry-after header handling
- Cache existing database structure
- Batch operations where possible
- Monitor and alert on approaching limits"

## Code Walkthroughs

When asked to explain specific parts:

### LangGraph Graph Structure

"The graph is just nodes and edges. Each node is an async function that takes state and returns partial state updates."

```typescript
workflow.addNode("planner", (state) => this.plan(state));
workflow.addNode("writer", (state) => this.write(state));
workflow.addEdge(START, "planner");
workflow.addEdge("planner", "writer");
```

### MCP Tool Pattern

"The tool follows this interface:
1. A definition (name, description, schema)
2. An execute method
3. Registry to look up tools by name

This is inspired by OpenAI's function calling API."

### Express Endpoint

"Express route is straightforward:
1. Extract prompt from request
2. Validate it
3. Invoke the LangGraph
4. Return success/error response

The complexity is in the LangGraph, not the API."

## Salary/Level Positioning

### Why This Shows You're Mid-Level+

✓ Full-stack implementation (frontend + backend)
✓ Type safety (TypeScript throughout)
✓ Separation of concerns (MCP, LangGraph, Express)
✓ Production patterns (error handling, validation)
✓ Modern stack choices (React, Express, LangGraph)
✓ Extensibility (easy to add tools)
✓ Documentation (README, architecture guide)

### What Would Make It Senior-Level

- Streaming responses
- Comprehensive testing suite
- Database for persistence
- User authentication
- Cost optimization
- Monitoring/observability
- Deployment automation
- Performance profiling
- Multi-tenant support
- API versioning

## Quick Reference Sheet

| Concept | Explanation |
|---------|-------------|
| LangGraph | Multi-step AI workflow orchestration |
| MCP | Tool registry + standardized interface |
| Planner Node | Creates structured outline |
| Writer Node | Writes full content |
| Formatter Node | Converts to Notion format |
| Notion Tool | MCP-wrapped SDK call |
| State | Shared data between nodes |
| Express | HTTP API server |
| React | Frontend UI |
| Notion SDK | Official API client |

## Practice Your Pitch

1. **Elevator Pitch** (30s): Opening statement above
2. **Architecture** (2min): Draw the flow, explain each layer
3. **Deep Dive** (5min): Pick one component (LangGraph or MCP) and explain in detail
4. **Technical Challenges** (5min): What was hard? How did you solve it?
5. **Scaling** (5min): If you had to 10x this, what would you do?

## Red Flags to Avoid

❌ "I used LangGraph because it's cool"
✓ "I used LangGraph because it manages state and retries between steps"

❌ "I don't know how it would scale"
✓ "For scale, I'd add caching, async tasks, and monitoring"

❌ "I hardcoded the Notion API calls in the node"
✓ "I wrapped them in MCP to make it extensible"

❌ "I didn't add error handling"
✓ "Each node has try-catch, and errors propagate through state"

## Final Tip

Be enthusiastic about the architecture, not the stack. Interviewers care that you:
1. Chose the right tool for the job
2. Understand the tradeoffs
3. Can explain your decisions
4. Know how to extend it
5. Have thought about production concerns

Good luck! 🚀