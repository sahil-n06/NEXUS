# 🌐 Web Search Feature with MCP Implementation Roadmap

**Created:** January 22, 2026  
**Status:** Analysis & Planning Complete  
**Scope:** DuckDuckGo Web Search Integration + MCP Context Injection

---

## 📋 Executive Summary

This document outlines the complete roadmap for implementing a **Web Search feature** in NexusAI using **DuckDuckGo API** and **Model Context Protocol (MCP)** concepts to inject real-time web context into Ollama model prompts, enabling wider knowledge and more feature-rich interactions.

---

## 🏗️ Current System Architecture

### **Current Information Flow (Before Implementation)**

```
┌─────────────────────────────────────────────────────────────────────┐
│                        CURRENT SYSTEM FLOW                          │
└─────────────────────────────────────────────────────────────────────┘

1. USER INPUT LAYER
   ┌─────────────────────────────┐
   │   Frontend (React + Vite)    │
   │   - Composer Component       │
   │   - Message Input            │
   │   - File Attachments         │
   └──────────────┬──────────────┘
                  │
                  │ HTTP/IPC
                  ▼
2. CONVERSATION MANAGEMENT LAYER
   ┌─────────────────────────────────────────┐
   │   Smart Chat Service                    │
   │   - Routes to Electron IPC (Desktop)    │
   │   - Routes to REST API (Web)            │
   │   - Conversation Store (Zustand)        │
   │   - Message Store (Zustand)             │
   └──────────────┬──────────────────────────┘
                  │
          ┌───────┴──────────┐
          │                  │
          ▼                  ▼
3A. LOCAL PATH (ELECTRON)  3B. CLOUD PATH (API)
   ┌──────────────────┐      ┌──────────────────┐
   │ IPC Handlers     │      │ REST Endpoints   │
   │ - chat.handlers  │      │ - Cloud Backend  │
   │ - conversation   │      │ - Google/OpenAI  │
   │ - message        │      └──────────────────┘
   └────────┬─────────┘
            │
            ▼
4. CONTEXT WINDOW MANAGEMENT
   ┌────────────────────────────────────────────┐
   │   Context Window Service                   │
   │   - Token Counting (~4 chars = 1 token)    │
   │   - Message Compression                    │
   │   - Semantic Pruning                       │
   │   - Auto-summarization                     │
   │   - Model Context Limits: 2K-8K tokens     │
   └────────────────┬─────────────────────────┘
                    │
                    ▼
5. OLLAMA SERVICE LAYER
   ┌────────────────────────────────────────────┐
   │   Ollama Service (Local LLM)               │
   │   - HTTP: localhost:11434                  │
   │   - /api/chat/completions endpoint         │
   │   - Streaming responses                    │
   │   - Model: llama2, gemma, mistral, etc.    │
   │   - Response tokens: 256-1024              │
   └────────────────┬─────────────────────────┘
                    │
                    ▼
6. RESPONSE HANDLING
   ┌────────────────────────────────────────────┐
   │   Message Storage & Display                │
   │   - Save to SQLite (Desktop)               │
   │   - Display in UI                          │
   │   - Stream chunks to frontend              │
   └────────────────────────────────────────────┘
```

### **Key Components in Current Architecture**

| Component | Location | Responsibility |
|-----------|----------|-----------------|
| **Composer** | `nexus-frontend/src/components/chat/Composer.tsx` | User message input + attachments |
| **Chat Service** | `nexus-frontend/src/services/chatService.ts` | Unified chat interface |
| **Smart Chat** | `nexus-frontend/src/services/smartChat.service.ts` | Route to IPC or REST API |
| **Ollama Chat Service** | `nexus-frontend/src/services/ollamaChat.service.ts` | IPC communication for Ollama |
| **Context Window** | `nexus-frontend/src/services/contextWindow.service.ts` | Smart context management (359 lines) |
| **Ollama Service** | `nexus-electron/src/services/OllamaService.ts` | Local Ollama communication (670 lines) |
| **Chat Handlers** | `nexus-electron/src/ipc/chat.handlers.ts` | IPC handler for chat (216 lines) |
| **Ollama Handlers** | `nexus-electron/src/ipc/ollama.handlers.ts` | IPC handler for Ollama |

### **Current Technology Stack**

```
Frontend:
  - React 18.x with TypeScript
  - Vite (Build Tool)
  - Zustand (State Management)
  - TailwindCSS (Styling)
  - Axios (HTTP Client)

Backend (Electron):
  - Node.js Runtime
  - Electron 39.x
  - TypeScript
  - SQLite3 (Local Database)
  - Axios (HTTP Client)

Local LLM:
  - Ollama (localhost:11434)
  - Multiple models: llama2, gemma, mistral

Cloud APIs:
  - Google Gemini
  - OpenAI GPT
  - Anthropic Claude
```

---

## 🎯 Implementation Goals

### **Primary Goals**
1. ✅ **Real-time Web Search Integration** - Query DuckDuckGo for current information
2. ✅ **MCP Context Injection** - Format web results as MCP context blocks
3. ✅ **Ollama Knowledge Enhancement** - Inject context into system prompts
4. ✅ **Feature Rich Experience** - Provide accurate, up-to-date responses

### **Secondary Goals**
1. ✅ **Toggle Control** - Enable/disable web search per message (already UI ready)
2. ✅ **Performance** - Cache search results (5-minute TTL)
3. ✅ **User Transparency** - Show web sources in response
4. ✅ **Fallback Handling** - Work without internet gracefully

---

## 📊 New System Architecture (After Implementation)

```
┌─────────────────────────────────────────────────────────────────────┐
│                    NEW SYSTEM FLOW WITH WEB SEARCH                  │
└─────────────────────────────────────────────────────────────────────┘

1. USER INPUT LAYER
   ┌──────────────────────────────────────┐
   │   Frontend (React + Vite)            │
   │   - Composer Component               │
   │   - [MESSAGE INPUT]                  │
   │   - [🌐 WEB SEARCH TOGGLE] ← NEW     │
   │   - File Attachments                 │
   └────────────────┬─────────────────────┘
                    │
                    │ IPC/HTTP
                    ▼
2. CONVERSATION + WEB SEARCH CHECK
   ┌──────────────────────────────────────────┐
   │   Smart Chat Service                     │
   │   - Check mcpEnabled flag ← NEW          │
   │   - Route to IPC or REST API             │
   └────────────────┬──────────────────────────┘
                    │
                    ├─── IF mcpEnabled = TRUE
                    │    (WEB SEARCH PATH)
                    │    ▼
                    │  ┌────────────────────────────────────┐
                    │  │ Web Search Service ← NEW           │
                    │  │ - Extract search query             │
                    │  │ - Call DuckDuckGo API              │
                    │  │ - Parse web results                │
                    │  │ - Format as MCP context            │
                    │  │ - Cache results (5 min TTL)        │
                    │  │ - Return formatted context         │
                    │  └────────────┬───────────────────────┘
                    │               │
                    │               ▼
                    │  ┌────────────────────────────────────┐
                    │  │ MCP Context Formatter ← NEW        │
                    │  │ - Create system context block      │
                    │  │ - Add search source attribution    │
                    │  │ - Merge with conversation history  │
                    │  │ - Include web result metadata      │
                    │  └────────────┬───────────────────────┘
                    │               │
                    └───────────────┼──────────────┐
                                    │              │
                                    ▼              │
3. CONTEXT WINDOW + WEB CONTEXT      │              │
   ┌────────────────────────────────────────────┐ │
   │   Context Window Service (Enhanced)         │ │
   │   - Token Counting                         │ │
   │   - Message Compression                    │ │
   │   - WEB CONTEXT INTEGRATION ← NEW          │ │
   │   - Semantic Pruning                       │ │
   │   - Auto-summarization                     │ │
   └────────────────┬─────────────────────────┘ │
                    │                           │
                    └───────────────┬───────────┘
                                    │
                                    ▼
4. OLLAMA SERVICE LAYER (Enhanced with Web Context)
   ┌────────────────────────────────────────────┐
   │   Ollama Service (Local LLM)               │
   │   - System Prompt: Base Instructions       │
   │   + WEB CONTEXT (if available) ← NEW       │
   │   - User Message + File Context            │
   │   - Recent Conversation History            │
   │   - /api/chat/completions endpoint         │
   │   - Streaming responses                    │
   └────────────────┬─────────────────────────┘
                    │
                    ▼
5. RESPONSE HANDLING (Enhanced)
   ┌────────────────────────────────────────────┐
   │   Message Storage & Display                │
   │   - Save to SQLite                         │
   │   - Include web source links ← NEW         │
   │   - Display with context indicators ← NEW  │
   │   - Stream chunks to frontend              │
   └────────────────────────────────────────────┘
```

### **Comparison: Before vs After**

```
┌────────────────────────────────────────────────────────────────────┐
│                      FEATURE COMPARISON                            │
├────────────────────────────────────────────────────────────────────┤
│ ASPECT                 │ BEFORE (NOW)      │ AFTER (PROPOSED)     │
├────────────────────────┼───────────────────┼──────────────────────┤
│ Knowledge Source       │ Training data     │ Training + Real-time │
│ Current Events         │ Limited (LLM)     │ Real-time via Search │
│ Information Freshness  │ Stale (months)    │ Latest (minutes)     │
│ Context Injection      │ Static prompts    │ Dynamic MCP blocks   │
│ Source Attribution     │ Not shown         │ Shown with links     │
│ Feature Toggle         │ N/A               │ Per-message toggle   │
│ Performance Impact     │ Fast (~2-3s)      │ Normal (~3-5s)       │
│ Offline Capability     │ Yes (100%)        │ Partial (90%)        │
│ Knowledge Breadth      │ Limited           │ Unlimited            │
│ Search Caching         │ N/A               │ 5-minute TTL         │
└────────────────────────┴───────────────────┴──────────────────────┘
```

---

## 🛣️ Implementation Roadmap (5 Phases)

### **PHASE 1: Web Search Service Foundation** (2-3 days)

**Objective:** Create DuckDuckGo integration layer

**Tasks:**
1. Create `WebSearchService.ts` in `nexus-electron/src/services/`
   - DuckDuckGo API client (via axios)
   - Query sanitization & validation
   - Response parsing (JSON format)
   - Error handling & rate limiting
   - Result caching mechanism (5 min TTL)

2. Dependencies to add to `package.json`:
   ```json
   "dependencies": {
     "ioredis": "^5.3.x",  // For caching (optional, or use in-memory Map)
     "axios": "^1.13.x"    // Already exists
   }
   ```

3. WebSearchService API:
   ```typescript
   class WebSearchService {
     search(query: string, options?: SearchOptions): Promise<WebResult[]>
     getFromCache(query: string): WebResult[] | null
     clearCache(): void
     parseSearchResults(response: DuckDuckGoResponse): WebResult[]
   }
   ```

**Key Files to Create:**
- `nexus-electron/src/services/WebSearchService.ts` (250-300 lines)

**Success Criteria:**
- ✅ DuckDuckGo API integration working
- ✅ Error handling for failed searches
- ✅ Results parsing (title, snippet, URL)
- ✅ Basic caching implemented

---

### **PHASE 2: MCP Context Formatter** (2-3 days)

**Objective:** Convert search results to MCP-compatible context blocks

**Tasks:**
1. Create `MCPContextFormatter.ts` in `nexus-electron/src/services/`
   - Format web results as structured MCP context
   - Create system prompt injection blocks
   - Metadata handling (timestamps, sources)
   - Token estimation for web content

2. MCP Context Block Structure:
   ```typescript
   interface MCPContextBlock {
     type: 'web_search_results';
     timestamp: string;
     query: string;
     results: {
       title: string;
       url: string;
       snippet: string;
       relevance: number;
     }[];
     summary: string;
     sourceCount: number;
   }
   ```

3. System Prompt Injection Template:
   ```
   [SYSTEM PROMPT]
   Base Instructions + Model Guidelines
   
   [MCP CONTEXT - WEB SEARCH]
   Recent search results for: "{query}"
   Date: {timestamp}
   
   Sources:
   1. {title} - {url}
      {snippet}
   2. {title} - {url}
      {snippet}
   ...
   
   Use above information to answer user queries.
   [END MCP CONTEXT]
   ```

**Key Files to Create:**
- `nexus-electron/src/services/MCPContextFormatter.ts` (200-250 lines)

**Success Criteria:**
- ✅ MCP context block generation
- ✅ Token-aware formatting
- ✅ Source attribution included
- ✅ Graceful fallback for large results

---

### **PHASE 3: IPC Handler Integration** (2 days)

**Objective:** Connect Web Search to Electron IPC

**Tasks:**
1. Create new IPC handler: `nexus-electron/src/ipc/webSearch.handlers.ts`
   - Register IPC listener for web search requests
   - Call WebSearchService
   - Format with MCPContextFormatter
   - Return formatted context to frontend

2. Register handler in `main.ts`:
   ```typescript
   import { registerWebSearchHandlers } from './ipc/webSearch.handlers';
   // In app initialization:
   registerWebSearchHandlers();
   ```

3. IPC Handler Interface:
   ```typescript
   ipcMain.handle('webSearch:search', async (event, payload) => {
     // payload: { query: string; useCache?: boolean }
     // return: { success: boolean; context: MCPContextBlock; error?: string }
   });
   ```

**Key Files to Create:**
- `nexus-electron/src/ipc/webSearch.handlers.ts` (150-200 lines)

**Key Files to Modify:**
- `nexus-electron/src/main.ts` - Add handler registration

**Success Criteria:**
- ✅ IPC communication working
- ✅ Frontend can trigger web search
- ✅ Context returned properly

--

### **PHASE 4: Frontend Integration** (2-3 days)

**Objective:** Connect UI toggle to web search feature

**Tasks:**
1. Create `webSearch.service.ts` in `nexus-frontend/src/services/`
   - Frontend web search interface
   - Call IPC for web search (already set up)
   - Format results for display
   - Error handling

2. Modify `Composer.tsx`:
   - **Already has toggle button** ✅ (line 441-450)
   - `mcpEnabled` state already exists ✅
   - Update: Pass `mcpEnabled` flag to chat service
   - Update: Show loading indicator during search
   - Update: Display sources in response

3. Modify `ollamaChat.service.ts`:
   - Accept `webContext` parameter
   - Include in messages if provided
   - Merge web context with system prompt

4. Modify `chatService.ts` / `smartChat.service.ts`:
   - Add `mcpEnabled` parameter to chat request
   - Call web search if enabled
   - Inject context before sending to Ollama

**Key Files to Create:**
- `nexus-frontend/src/services/webSearch.service.ts` (150-200 lines)

**Key Files to Modify:**
- `nexus-frontend/src/components/chat/Composer.tsx` - Pass mcpEnabled flag
- `nexus-frontend/src/services/ollamaChat.service.ts` - Accept web context
- `nexus-frontend/src/services/chatService.ts` - Trigger web search

**Success Criteria:**
- ✅ Web search toggle functional
- ✅ Search context injected into prompt
- ✅ Sources displayed in UI
- ✅ Loading states visible

---

### **PHASE 5: Testing, Optimization & Documentation** (3-4 days)

**Objective:** Ensure reliability, performance, and user experience

**Tasks:**
1. **Unit Testing**
   - Test WebSearchService search & caching
   - Test MCPContextFormatter formatting
   - Test IPC handler communication

2. **Integration Testing**
   - End-to-end: Query → Search → Context Injection → Ollama Response
   - Test with different Ollama models
   - Test with and without web search

3. **Performance Optimization**
   - Profile context injection overhead
   - Optimize token counting for web results
   - Test with slow internet
   - Measure Ollama response time impact

4. **Error Handling**
   - DuckDuckGo rate limiting
   - Network failures
   - Search with no results
   - Malformed web content

5. **User Experience**
   - Show search query in UI
   - Display source count badge
   - Add loading animation
   - Error messages

6. **Documentation**
   - API documentation
   - Usage examples
   - Configuration guide
   - Troubleshooting guide

**Success Criteria:**
- ✅ All tests passing
- ✅ Performance acceptable (<5s total response)
- ✅ Error handling robust
- ✅ User experience smooth

---

## 📂 File Structure (New & Modified)

### **New Files to Create**

```
nexus-electron/src/services/
├── WebSearchService.ts              [NEW] Web search integration
└── MCPContextFormatter.ts           [NEW] MCP context formatting

nexus-electron/src/ipc/
└── webSearch.handlers.ts            [NEW] IPC handlers for web search

nexus-frontend/src/services/
└── webSearch.service.ts             [NEW] Frontend web search interface

nexus-frontend/src/components/chat/
└── WebSearchResult.tsx              [NEW] Display web sources (optional)
```

### **Files to Modify**

```
nexus-electron/
├── src/main.ts                      [MODIFY] Register web search handlers
├── package.json                     [MODIFY] Add axios if needed

nexus-frontend/
├── src/components/chat/Composer.tsx [MODIFY] Enhanced toggle usage
├── src/services/ollamaChat.service.ts [MODIFY] Accept webContext param
├── src/services/chatService.ts      [MODIFY] Add mcpEnabled parameter
├── src/services/smartChat.service.ts [MODIFY] Trigger web search
└── package.json                     [No changes - axios exists]
```

---

## 🔄 Data Flow Examples

### **Example 1: Web Search + Ollama Flow**

```
User: "What are the latest AI developments in 2026?"
mcpEnabled: true

Step 1: Frontend sends to Smart Chat Service
  ├─ query: "What are the latest AI developments in 2026?"
  ├─ mcpEnabled: true
  └─ conversationId: "conv-123"

Step 2: Smart Chat Service calls Web Search (IPC)
  ├─ Call: window.electronAPI.webSearch.search("AI developments 2026")
  └─ Response: {
       success: true,
       context: {
         type: 'web_search_results',
         query: 'AI developments 2026',
         results: [
           {
             title: "OpenAI GPT-5 Released",
             url: "...",
             snippet: "..."
           },
           ...
         ]
       }
     }

Step 3: Format Web Context as MCP Block
  └─ System Prompt becomes:
     [BASE SYSTEM PROMPT]
     [MCP CONTEXT - WEB SEARCH]
     Recent search results for: "AI developments 2026"
     1. OpenAI GPT-5 Released - https://...
        "OpenAI released GPT-5 with..."
     [END MCP CONTEXT]

Step 4: Send to Ollama with enhanced context
  └─ messages: [
       {
         role: 'system',
         content: '[Enhanced System Prompt with MCP Context]'
       },
       {
         role: 'user',
         content: 'What are the latest AI developments in 2026?'
       }
     ]

Step 5: Ollama generates response using web context
  └─ Response: "Based on recent developments, GPT-5 was released
              with improvements in... as reported by..."

Step 6: Display response with source attribution
  └─ Show message + "📚 Sources: OpenAI blog, TechCrunch"
```

### **Example 2: Without Web Search**

```
User: "Explain quantum computing"
mcpEnabled: false

Step 1-2: Frontend sends without web search trigger
  └─ No web search API call

Step 3-4: Ollama receives only base system prompt
  └─ Uses training data knowledge only

Step 5: Generate response from training data
  └─ Faster (~2-3s instead of 3-5s)
```

---

## 🧪 Implementation Checklist

### Phase 1: Web Search Service
- [ ] Create WebSearchService.ts with DuckDuckGo client
- [ ] Implement query validation & sanitization
- [ ] Implement response parsing
- [ ] Add caching mechanism (Map or Redis)
- [ ] Add error handling & logging
- [ ] Test with sample queries

### Phase 2: MCP Context Formatter
- [ ] Create MCPContextFormatter.ts
- [ ] Design MCP context block structure
- [ ] Implement system prompt injection
- [ ] Add token estimation
- [ ] Test formatting output

### Phase 3: IPC Integration
- [ ] Create webSearch.handlers.ts
- [ ] Register handler in main.ts
- [ ] Test IPC communication
- [ ] Add error handling

### Phase 4: Frontend Integration
- [ ] Create webSearch.service.ts (frontend)
- [ ] Update Composer to use toggle
- [ ] Update ollamaChat.service.ts
- [ ] Update chatService.ts
- [ ] Test end-to-end flow
- [ ] Add UI for sources

### Phase 5: Testing & Optimization
- [ ] Unit tests for all new services
- [ ] Integration tests
- [ ] Performance profiling
- [ ] Error scenario testing
- [ ] User experience polish
- [ ] Final documentation

---

## 🔐 Security & Privacy Considerations

1. **Query Sanitization**
   - Validate search queries (no SQL injection, XSS)
   - Rate limiting (max 5 searches per minute per user)
   - Remove PII from queries before searching

2. **Cache Security**
   - Encrypt cached results
   - Associate cache with user/session
   - Clear cache on logout

3. **DuckDuckGo Privacy**
   - No tracking pixels
   - No user profiling
   - Open-source search engine
   - Respects user privacy

4. **Data Handling**
   - Search queries not logged permanently
   - Results not shared with external parties
   - Sources are public web URLs (safe)

---

## 📊 Performance Metrics (Expected)

| Metric | Before | After | Impact |
|--------|--------|-------|--------|
| Response Time | 2-3s | 3-5s | +66% |
| Context Size | 400-600 tokens | 600-900 tokens | +33% |
| Model Load | Normal | Normal | None |
| Memory Usage | ~150MB | ~180MB | +20% |
| Network Calls | 0 (local) | 1 (search) | +1 |
| Cache Hit Rate | N/A | 40-60% | - |

---

## 🎓 Key Learning Points for Implementation

1. **MCP Concepts**
   - MCP is a protocol for context injection
   - Not a specific service, but a pattern
   - Used to provide models with additional information
   - System prompts are ideal for MCP context

2. **Web Search Integration**
   - DuckDuckGo is free and privacy-respecting
   - Results need parsing and formatting
   - Caching essential for performance
   - Rate limiting prevents abuse

3. **Context Injection**
   - Ollama accepts structured system prompts
   - Web context should be clearly marked
   - Token budget must account for web content
   - Source attribution increases trust

4. **Frontend-Backend Communication**
   - IPC is fast (local Electron)
   - REST API for cloud models
   - Smart routing already in place
   - Context must flow through both paths

---

## 🚀 Quick Reference: Implementation Order

```
1. CREATE WebSearchService.ts (Electron Backend)
   ↓
2. CREATE MCPContextFormatter.ts (Electron Backend)
   ↓
3. CREATE webSearch.handlers.ts (IPC Handler)
   ↓
4. UPDATE main.ts (Register handler)
   ↓
5. CREATE webSearch.service.ts (Frontend)
   ↓
6. UPDATE Composer.tsx (Use toggle)
   ↓
7. UPDATE ollamaChat.service.ts (Accept context)
   ↓
8. UPDATE chatService.ts (Trigger search)
   ↓
9. TEST & OPTIMIZE
   ↓
10. DEPLOY
```

---

## 📞 Support & Debugging

### **Common Issues & Solutions**

| Issue | Cause | Solution |
|-------|-------|----------|
| Web search not triggering | mcpEnabled not passed | Check Composer state passed to service |
| Empty search results | DuckDuckGo API error | Check API rate limiting, query validity |
| Context too large | Too many web results | Limit results to top 3-5, trim snippets |
| Ollama ignores web context | Poor formatting | Verify MCP context block structure |
| Cache not working | Cache key mismatch | Normalize queries before caching |

### **Debugging Logs to Add**

```typescript
// WebSearchService
console.log('[WebSearch] Query:', query);
console.log('[WebSearch] Cache hit:', cacheHit);
console.log('[WebSearch] Results count:', results.length);

// MCPContextFormatter
console.log('[MCP] Context block size:', tokens);
console.log('[MCP] Sources included:', sourceCount);

// ollamaChat.service
console.log('[Ollama] Web context injected:', !!webContext);
console.log('[Ollama] Total messages:', messages.length);
```

---

## 📚 Additional Resources

### **External Documentation**
- [DuckDuckGo API](https://duckduckgo.com/api)
- [Model Context Protocol Research](https://arxiv.org/)
- [Ollama Documentation](https://ollama.ai/docs)
- [Electron IPC Documentation](https://www.electronjs.org/docs/api/ipc-main)

### **Related Project Files**
- Architecture: [nexus-frontend/src/services/contextWindow.service.ts](nexus-frontend/src/services/contextWindow.service.ts)
- Chat Flow: [nexus-electron/src/services/OllamaService.ts](nexus-electron/src/services/OllamaService.ts)
- UI Component: [nexus-frontend/src/components/chat/Composer.tsx](nexus-frontend/src/components/chat/Composer.tsx)

---

## ✅ Validation Checklist (Before Implementation)

- [ ] All team members understand MCP concept
- [ ] DuckDuckGo API access confirmed
- [ ] Performance benchmarks reviewed
- [ ] Security review completed
- [ ] File structure approved
- [ ] Timeline realistic
- [ ] Dependencies identified
- [ ] Testing strategy defined

---

## 📝 Sign-Off

**Document Status:** ✅ Complete  
**Ready for Implementation:** ✅ Yes  
**Created by:** AI Assistant  
**Last Updated:** January 22, 2026  

This comprehensive roadmap provides a clear path forward for implementing Web Search with MCP context injection in NexusAI. All phases are documented with specific tasks, file locations, and success criteria.

---

**Next Step:** Begin PHASE 1 implementation of WebSearchService.ts
