# 🌐 DuckDuckGo MCP Web Search Implementation — Complete Roadmap

**Status:** Ready to Implement  
**Date:** January 29, 2026  
**Scope:** Single-doc implementation guide for NexusAI  
**Language:** Simple Hindi-English for clarity

---

## 🎯 One-Line Summary

**MCP = LLM ko controlled tareeke se internet + tools dena. DuckDuckGo MCP = search tool. Tumhara kaam = usko Nexus ke chat flow ke saath integrate karna.**

---

## 📚 MCP Samajhna — 3 Minutes Me

### MCP Kya Nahi Hai ❌
- ❌ Search engine nahi
- ❌ Internet nahi  
- ❌ Magic nahi
- ❌ Replacement nahi Ollama ke

### MCP Kya Hai ✅
**Protocol = Rules**  
**MCP = LLM ↔ Tools ko safely talk karne ke liye rules**

```
Simple Analogy:
━━━━━━━━━━━━━━━━

Ollama (LLM)                DuckDuckGo Search
     │                             │
     │   "mujhe iska answer        │
     │    do with latest news"     │
     │                             │
     └──────── MCP Protocol ───────┘
              (Bridge)
        ✅ Secured
        ✅ Typed
        ✅ Tracked
        ✅ Controlled
```

**Real-world example:**
```
User: "Latest news about React 19?"

Flow:
1. Ollama ko pta: "mujhe latest info chahiye"
2. MCP use karke search tool ko call
3. DuckDuckGo: results de
4. MCP results ko Ollama ke format me convert
5. Ollama: answer de context ke saath
6. Frontend: display + sources

Pura process CONTROLLED = MCP
```

---

## 🏗️ Tumhara Current Architecture (Recap)

```
Frontend (React)
      │
      ├─→ isElectron() check
      │
      ├─→ YES: IPC call
      │   └─→ Main Process
      │       └─→ OllamaService (localhost:11434)
      │           └─→ Response stream
      │
      └─→ NO: REST API
          └─→ Cloud Backend
              └─→ Google/OpenAI/Anthropic

State Management:
  useMessageStore (Zustand)
  useConversationStore (Zustand)
  ContextWindowService (token management)
```

### Key Services Tumhare (Jo modify karenge)

| File | Purpose | What We'll Add |
|------|---------|---------------|
| `smartChat.service.ts` | Router (IPC vs REST) | Web search toggle |
| `OllamaService.ts` | Ollama HTTP client | Search context injection |
| `contextWindow.service.ts` | Token management | MCP results tokens count |
| `chat.handlers.ts` | IPC for chat | Web search IPC handler |
| `useMessageStore.ts` | Message state | Show search sources |

---

## 🎯 IMPLEMENTATION ROADMAP — 4 MAJOR STEPS

```
┌─────────────────────────────────────────────────────────────────┐
│ STEP 1: Foundation Setup (Infrastructure)                       │
│ └─ DuckDuckGo MCP Server ko run karo + test karo               │
│    Time: 15 minutes | Status: ✅ Prerequisite                  │
├─────────────────────────────────────────────────────────────────┤
│ STEP 2: Backend Implementation (Logic Layer)                    │
│ └─ MCP types, MCPService, OllamaService update                 │
│    Time: 45 minutes | Status: 🔧 Core backend logic            │
├─────────────────────────────────────────────────────────────────┤
│ STEP 3: Frontend & IPC Integration (Connection Layer)           │
│ └─ UI toggle, stores, handlers, preload, smart chat update     │
│    Time: 50 minutes | Status: 🎨 UI + Communication           │
├─────────────────────────────────────────────────────────────────┤
│ STEP 4: Database & Testing (Persistence & Validation)          │
│ └─ Migration, repository, end-to-end testing                   │
│    Time: 25 minutes | Status: ✅ Final validation              │
└─────────────────────────────────────────────────────────────────┘

Total Time: ~2.5 hours (Cumulative: Do NOT skip steps)
```

---

## 🚀 STEP 1: Foundation Setup — Python MCP Server (10 minutes)

**Goal:** DuckDuckGo MCP server ko Python se install + run karna (dev phase)  
**Outcome:** `curl http://localhost:3333/health` → `{"status": "ok"}`  
**Philosophy:** Python everywhere (dev + prod) = No switching headache ✅

### 1️⃣ PHASE 0: Setup (Python-only approach)

#### Step 0.1 — Python MCP Server Install Karo

**ONE-TIME SETUP:**

```bash
# Terminal - Run once
pip install duckduckgo-mcp-server

# Verify installation
duckduckgo-mcp-server --help
# Expected: Help text shows
```

**Check Python installation:**
```bash
# Verify pip
pip --version
# Verify Python
python --version
# Both should show version info
```

#### Step 0.2 — Start MCP Server (During Development)

```bash
# Terminal 1: Start server manually
duckduckgo-mcp-server --port 3333

# Expected output:
# ✅ Server running on http://localhost:3333
# Ready for requests...
```

**Verify server running:**
```bash
# Terminal 2: Health check
curl http://localhost:3333/health

# Expected response:
# {"status": "ok"}
```

✅ **Once running:** DuckDuckGo MCP server ready on `http://localhost:3333` (Python-based)

### ✅ STEP 1 Checklist

```
☐ Docker installed (ya Python + pip installed)
☐ DuckDuckGo MCP server running on http://localhost:3333
☐ Health check passed: curl http://localhost:3333/health
☐ Terminal open, ready for Phase 2
```

**🟢 STEP 1 COMPLETE!** → Move to STEP 2

---

## 🔧 STEP 2: Backend Implementation — Logic Layer + MCP Lifecycle (60 minutes)

**Goal:** Backend me MCP support + auto-spawn Python server (production-ready)  
**Outcome:** Nexus App automatically starts/stops MCP server  
**Prerequisite:** ✅ STEP 1 complete (Python server working manually)

### 2️⃣ PHASE 1: Backend MCP Support (30 minutes)

**Goal:** Ollama service ko MCP tools use karne dena

#### 1.1 — Types + Interfaces Define Karo

**File:** `nexus-electron/src/types/mcp.d.ts` (NEW)

```typescript
/**
 * MCP Type Definitions
 * Model Context Protocol types for tools & capabilities
 */

export interface MCPTool {
  name: string;
  description: string;
  inputSchema: {
    type: string;
    properties: Record<string, any>;
    required: string[];
  };
}

export interface MCPCapability {
  name: string;      // e.g., "ddg_search", "ddg_fetch"
  enabled: boolean;
  config?: Record<string, any>;
}

export interface WebSearchResult {
  title: string;
  url: string;
  body: string;
  source: string;  // e.g., "DuckDuckGo"
}

export interface MCPSearchRequest {
  query: string;
  maxResults?: number;
  timeframe?: 'day' | 'week' | 'month' | 'year'; // Optional
}

export interface MCPSearchResponse {
  results: WebSearchResult[];
  query: string;
  timestamp: number;
  cached: boolean;
}
```

#### 1.2 — MCP Client Service Banao

**File:** `nexus-electron/src/services/MCPService.ts` (NEW)

```typescript
/**
 * MCPService - Manages communication with MCP servers
 * Currently supports: DuckDuckGo Search
 * Future: File system, Vector DB, etc.
 */

import axios from 'axios';
import { MCPSearchRequest, MCPSearchResponse, WebSearchResult } from '../types/mcp';

export class MCPService {
  private ddgServerUrl = 'http://localhost:3333';
  private cacheMap = new Map<string, {data: MCPSearchResponse, time: number}>();
  private cacheTTL = 5 * 60 * 1000; // 5 minutes

  constructor() {
    console.log('✅ MCPService initialized');
  }

  /**
   * Check if MCP server (DuckDuckGo) is available
   */
  async isAvailable(): Promise<boolean> {
    try {
      const response = await axios.get(`${this.ddgServerUrl}/health`, {
        timeout: 2000
      });
      console.log('✅ MCP DuckDuckGo server available');
      return response.status === 200;
    } catch (error) {
      console.warn('⚠️ MCP DuckDuckGo server unavailable:', error instanceof Error ? error.message : error);
      return false;
    }
  }

  /**
   * Search using DuckDuckGo via MCP
   */
  async search(request: MCPSearchRequest): Promise<MCPSearchResponse> {
    const cacheKey = `search:${request.query}`;
    
    // Check cache
    const cached = this.cacheMap.get(cacheKey);
    if (cached && Date.now() - cached.time < this.cacheTTL) {
      console.log('📦 Cache hit for:', request.query);
      return { ...cached.data, cached: true };
    }

    try {
      console.log('🔍 Searching via MCP:', request.query);
      
      const response = await axios.post(
        `${this.ddgServerUrl}/search`,
        {
          query: request.query,
          max_results: request.maxResults || 5,
          region: 'wt-wt'
        },
        { timeout: 10000 }
      );

      const results: WebSearchResult[] = response.data.results.map((r: any) => ({
        title: r.title,
        url: r.url,
        body: r.body || r.snippet || '',
        source: 'DuckDuckGo'
      }));

      const searchResponse: MCPSearchResponse = {
        results,
        query: request.query,
        timestamp: Date.now(),
        cached: false
      };

      // Cache it
      this.cacheMap.set(cacheKey, { data: searchResponse, time: Date.now() });

      console.log(`✅ Found ${results.length} results`);
      return searchResponse;
    } catch (error) {
      console.error('❌ MCP search failed:', error);
      throw new Error(`Web search failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Format search results as context for Ollama
   * Ye result ko LLM-friendly format me convert karta hai
   */
  formatAsContext(searchResponse: MCPSearchResponse): string {
    const results = searchResponse.results
      .map((r, i) => `${i + 1}. **${r.title}**\n   Source: ${r.url}\n   ${r.body.substring(0, 150)}...`)
      .join('\n\n');

    return `
📚 **Web Search Context** (from ${searchResponse.results.length} sources):

${results}

---
*Results dated: ${new Date(searchResponse.timestamp).toISOString()}*
    `.trim();
  }

  /**
   * Clear cache (called from settings)
   */
  clearCache(): void {
    this.cacheMap.clear();
    console.log('🗑️ MCP cache cleared');
  }
}

// Singleton instance
export const mcpService = new MCPService();
```

#### 1.3 — OllamaService Ko Update Karo

**File:** `nexus-electron/src/services/OllamaService.ts`

```typescript
// Add at top of file after existing imports
import { mcpService } from './MCPService';

// Add this method to OllamaService class:
async streamChatWithWebSearch(
  model: string,
  messages: OllamaMessage[],
  enableWebSearch: boolean = false,
  window?: BrowserWindow
): Promise<void> {
  console.log(`🚀 Starting chat with web search: ${enableWebSearch}`);

  let contextInjectedMessages = [...messages];

  // Step 1: Check if web search enabled AND last message is user message
  if (enableWebSearch && messages.length > 0) {
    const lastMsg = messages[messages.length - 1];
    
    if (lastMsg.role === 'user') {
      try {
        // Step 2: Search web for user query
        const searchResults = await mcpService.search({
          query: lastMsg.content,
          maxResults: 5
        });

        // Step 3: Format results as context
        const contextBlock = mcpService.formatAsContext(searchResults);

        // Step 4: Inject as system context
        // Insert before user message
        contextInjectedMessages.splice(messages.length - 1, 0, {
          role: 'system',
          content: `📚 Current Web Context:\n\n${contextBlock}\n\nUse this context to provide accurate, up-to-date information.`
        });

        console.log('✅ Web search context injected into prompt');
      } catch (error) {
        console.error('⚠️ Web search failed, continuing without it:', error);
        // Continue without web search - graceful fallback
      }
    }
  }

  // Step 5: Normal Ollama call with potentially enriched context
  await this.streamChat(model, contextInjectedMessages, window);
}
```

  console.log('✅ Message with web search data saved');
  return message_id;
}
```

### ✅ STEP 2 Checklist

```
PHASE 1 — Backend Types & Services
☐ nexus-electron/src/types/mcp.d.ts created
☐ nexus-electron/src/services/MCPService.ts created
☐ OllamaService.ts updated with streamChatWithWebSearch() method
☐ Compile: npm run build (in nexus-electron/)
☐ No TypeScript errors

TEST LOCALLY (Optional):
☐ MCPService.isAvailable() returns true
☐ MCPService.search("React 19") returns results
☐ formatAsContext() produces proper output
```

**🟢 STEP 2 COMPLETE!** → Move to STEP 3

---

## 🎨 STEP 3: Frontend & IPC Integration — Connection Layer (50 minutes)

**Goal:** Frontend UI, state management, aur IPC communication setup  
**Outcome:** User ko "🌐 Web Search" toggle dikh raha hai aur काम kar raha hai  
**Prerequisite:** ✅ STEP 1 & STEP 2 complete

### 3️⃣ PHASE 2: Frontend MCP Support (20 minutes)

#### 2.1 — Web Search Toggle State

**File:** `nexus-frontend/src/stores/useChatStore.ts` (existing store, add these)

```typescript
// Add to your existing chat store state:
interface ChatState {
  // ... existing fields ...
  
  // 🟢 NEW FIELDS FOR WEB SEARCH
  enableWebSearch: boolean;  // Toggle state
  webSearchLoading: boolean; // Searching?
  webSearchSources: WebSearchSource[]; // Show sources
  
  // Actions
  setWebSearch: (enabled: boolean) => void;
  addWebSearchSources: (sources: WebSearchSource[]) => void;
  clearWebSearchSources: () => void;
}

// Add to create() call:
export const useChatStore = create<ChatState>((set, get) => ({
  // ... existing ...
  enableWebSearch: false,
  webSearchLoading: false,
  webSearchSources: [],

  setWebSearch: (enabled: boolean) => {
    set({ enableWebSearch: enabled });
    localStorage.setItem('enableWebSearch', JSON.stringify(enabled)); // Persist
  },

  addWebSearchSources: (sources: WebSearchSource[]) => {
    set(state => ({
      webSearchSources: [...state.webSearchSources, ...sources]
    }));
  },

  clearWebSearchSources: () => {
    set({ webSearchSources: [] });
  }
}));

// Type
export interface WebSearchSource {
  title: string;
  url: string;
  snippet: string;
}
```

#### 2.2 — Composer Ko Update Karo (Web Search Button)

**File:** `nexus-frontend/src/components/chat/Composer.tsx`

Add this button near send button:

```typescript
// Add to component JSX (before send button):
<button
  onClick={() => useChatStore.setWebSearch(!useChatStore.getState().enableWebSearch)}
  className={`px-3 py-2 rounded-lg transition ${
    useChatStore.getState().enableWebSearch
      ? 'bg-blue-500 text-white'
      : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
  }`}
  title="Toggle web search for this message"
>
  🌐 Web Search {useChatStore.getState().enableWebSearch ? '✓' : ''}
</button>
```

#### 2.3 — Message Ko Web Sources Dikhao

**File:** `nexus-frontend/src/components/chat/MessagesPane.tsx`

Add after message text:

```typescript
// Add this component:
const WebSearchSources = ({ sources }: { sources: WebSearchSource[] }) => {
  if (!sources.length) return null;

  return (
    <div className="mt-2 text-sm border-l-2 border-blue-300 pl-2">
      <p className="font-semibold text-blue-600">📚 Sources:</p>
      <ul className="list-disc pl-4 space-y-1">
        {sources.map((src, i) => (
          <li key={i}>
            <a
              href={src.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-500 hover:underline"
            >
              {src.title}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
};

// In render message:
{message.webSources && <WebSearchSources sources={message.webSources} />}
```

### 3️⃣ PHASE 3: IPC Integration (15 minutes)

**Goal:** Frontend → Backend web search request

#### 3.1 — IPC Handler Banao

**File:** `nexus-electron/src/ipc/chat.handlers.ts` (add this handler)

```typescript
// Add to chat handlers registration:
ipcMain.handle('chat:streamWithWebSearch', async (event, params) => {
  const {
    model,
    messages,
    enableWebSearch,
    conversationId
  } = params;

  try {
    console.log(`🌐 Chat with web search enabled: ${enableWebSearch}`);

    // Get window for streaming
    const window = BrowserWindow.fromWebContents(event.sender);

    // Call OllamaService with web search support
    await ollamaService.streamChatWithWebSearch(
      model,
      messages,
      enableWebSearch,
      window || undefined
    );

    return {
      success: true,
      data: { message: 'Chat completed' }
    };
  } catch (error) {
    console.error('❌ Chat with web search failed:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    };
  }
});
```

#### 3.2 — Preload Me Add Karo

**File:** `nexus-electron/src/preload.ts`

```typescript
// Add to electronAPI object:
chat: {
  streamWithWebSearch: (params: any) => ipcRenderer.invoke('chat:streamWithWebSearch', params),
  // ... existing methods ...
}
```

### 3️⃣ PHASE 4: Smart Chat Service Update (15 minutes)

**File:** `nexus-frontend/src/services/smartChat.service.ts`

Update `sendMessage` function:

```typescript
export async function sendMessage(
  conversationId: string,
  messageText: string,
  options?: {
    model?: string;
    enableWebSearch?: boolean; // 🟢 NEW
  }
) {
  const enableWebSearch = options?.enableWebSearch ?? false;

  if (isElectron()) {
    // Electron path with web search support
    const userId = getCurrentUserId();
    
    console.log(`📤 Sending message with web search: ${enableWebSearch}`);

    // Get current message store to build context
    const messages = useMessageStore.getState().getMessages(conversationId);
    
    // Format as Ollama messages
    const ollamaMessages = messages.map(m => ({
      role: m.sender === 'user' ? 'user' : 'assistant',
      content: m.text
    }));

    // Add current message
    ollamaMessages.push({
      role: 'user',
      content: messageText
    });

    // Call with web search support
    const result = await (window as any).electronAPI.chat.streamWithWebSearch({
      model: options?.model || 'llama2',
      messages: ollamaMessages,
      enableWebSearch,
      conversationId
    });

    if (!result.success) {
      throw new Error(result.error || 'Message send failed');
    }

    return result.data;
  } else {
    // Cloud path (keep existing)
    return await conversationService.createMessage(conversationId, {
      text: messageText,
      webSearchEnabled: enableWebSearch
    });
  }
}
```

}
```

### ✅ STEP 3 Checklist

```
PHASE 2 — Frontend State & UI
☐ useChatStore.ts updated (enableWebSearch, sources state)
☐ Composer.tsx updated (🌐 Web Search button added)
☐ MessagesPane.tsx updated (WebSearchSources component added)
☐ Compile: npm run build (in nexus-frontend/)
☐ No TypeScript errors

PHASE 3 — IPC Integration
☐ chat.handlers.ts updated (chat:streamWithWebSearch handler)
☐ preload.ts updated (electronAPI.chat.streamWithWebSearch exposed)
☐ Compile: npm run build (nexus-electron/)
☐ No errors

PHASE 4 — Smart Routing
☐ smartChat.service.ts updated (sendMessage with enableWebSearch option)
☐ All imports resolved
☐ Compile: npm run build (both frontend & backend)
☐ No errors

TEST UI (Optional):
☐ npm run electron:dev (start app)
☐ 🌐 Web Search button visible
☐ Click button → toggle works
☐ Button changes color (blue when enabled)
```

**🟢 STEP 3 COMPLETE!** → Move to STEP 4

---

## ✅ STEP 4: Database & Testing — Persistence & Validation (25 minutes)

**Goal:** Data persistence aur end-to-end testing  
**Outcome:** Full working feature, database storing search data, tests passing  
**Prerequisite:** ✅ STEP 1, 2, & 3 complete

### 4️⃣ PHASE 5: Database Support (10 minutes)

**Goal:** Message table me web search info store karo

#### 5.1 — Migration File Banao

**File:** `nexus-electron/src/database/migrations/003_web_search.sql` (NEW)

```sql
-- Web Search Support Migration
-- Adds columns to track web search in messages

ALTER TABLE messages ADD COLUMN web_search_enabled INTEGER DEFAULT 0;
-- 0 = web search not used
-- 1 = web search was enabled for this message

ALTER TABLE messages ADD COLUMN web_search_sources TEXT;
-- JSON string of web search results used
-- Format: [{"title": "...", "url": "...", "snippet": "..."}]

-- Add index for faster queries
CREATE INDEX IF NOT EXISTS idx_web_search_enabled 
ON messages(conversation_id, web_search_enabled);
```

#### 5.2 — Repository Update

**File:** `nexus-electron/src/database/repositories/MessageRepository.ts`

Update create() method to accept web search data:

```typescript
create(message: Omit<Message, 'message_id' | 'created_at' | 'updated_at'> & {
  web_search_enabled?: boolean;
  web_search_sources?: any[];
}): string {
  const message_id = uuidv4();
  const now = Date.now();

  const webSearchSources = message.web_search_sources 
    ? JSON.stringify(message.web_search_sources)
    : null;

  this.db.prepare(`
    INSERT INTO messages (
      message_id, conversation_id, user_id, sender, text, 
      model, status, web_search_enabled, web_search_sources,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    message_id,
    message.conversation_id,
    message.user_id,
    message.sender,
    message.text,
    message.model,
    message.status,
    message.web_search_enabled ? 1 : 0,
    webSearchSources,
    now,
    now
  );

  console.log('✅ Message with web search data saved');
  return message_id;
}
```

### 4️⃣ PHASE 6: Testing & Validation (15 minutes)

**Comprehensive End-to-End Testing**
☐ Type checking

PHASE 4: Smart Chat
☐ smartChat.service.ts update karo
☐ Options parameter handle karo
☐ Test: send message with enableWebSearch=true

PHASE 5: Database
☐ 003_web_search.sql create karo
☐ MessageRepository.ts update karo
☐ Migration auto-runs on startup

TESTING
☐ Frontend: Click "🌐 Web Search" button
☐ Send: "Latest React news"
☐ Check: Response includes web context
☐ Verify: Sources displayed
☐ Database: web_search_sources saved
☐ Cache: Second search is faster
☐ Offline: Works without internet (graceful fallback)
```

---

## 🧪 TESTING VALIDATION FLOW

### Full End-to-End Test

**Perform these tests in order:**

#### Test 1️⃣: Backend MCP Server (5 min)
```bash
# Terminal 1: Verify server running
curl http://localhost:3333/health
# Expected: 200 OK + {"status": "ok"}

# Terminal 2: Test search endpoint
curl -X POST http://localhost:3333/search \
  -H "Content-Type: application/json" \
  -d '{"query": "React 19", "max_results": 5}'
# Expected: List of search results
```

#### Test 2️⃣: Application Launch (5 min)
```bash
# Terminal 3: Start NexusAI
npm run electron:dev
# Wait for app to load...
```

#### Test 3️⃣: UI Controls (5 min)
1. ✅ App opened successfully
2. ✅ "🌐 Web Search" button visible in composer
3. ✅ Button is GRAY (disabled by default)
4. ✅ Click button → Button turns BLUE (enabled)
5. ✅ Click again → Button turns GRAY (disabled)

#### Test 4️⃣: Full Message Flow with Web Search (10 min)
```
1. Click "🌐 Web Search" (turns blue)
2. Type message: "Tell me about latest React 19 features"
3. Click Send
4. Wait for response (should take 3-5 seconds, not instant)
5. ✅ Response includes web context (📚 Web Search Context section)
6. ✅ Sources appear at bottom with titles + URLs
7. ✅ Click source link → Opens in browser
8. ✅ Message saved to conversation
```

#### Test 5️⃣: Cache Test (3 min)
```
1. Send SAME message again: "Tell me about latest React 19 features"
2. Response should be INSTANT (cache hit)
3. Check console: Should show "📦 Cache hit"
```

#### Test 6️⃣: Offline Fallback (3 min)
```
1. Stop Docker: Press Ctrl+C in DuckDuckGo terminal
2. Click "🌐 Web Search" (still enabled)
3. Send message: "Hello there"
4. ✅ Should work WITHOUT web search
5. Response appears without sources
6. ✅ No crash, graceful fallback
```

#### Test 7️⃣: Database Persistence (2 min)
```sql
-- In SQLite explorer, check messages table:
SELECT web_search_enabled, web_search_sources 
FROM messages 
WHERE web_search_enabled = 1 
LIMIT 1;

-- Expected:
-- web_search_enabled: 1
-- web_search_sources: [{"title": "...", "url": "..."}]
```

### ✅ STEP 4 Checklist

```
PHASE 5 — Database
☐ 003_web_search.sql created in migrations folder
☐ MessageRepository.ts updated with web_search fields
☐ Migration runs on startup (no manual action needed)

PHASE 6 — Full Testing
☐ Test 1: MCP Server health check ✅
☐ Test 2: App launches ✅
☐ Test 3: UI buttons work ✅
☐ Test 4: Full message with web search works ✅
☐ Test 5: Cache works (2nd message faster) ✅
☐ Test 6: Offline fallback works ✅
☐ Test 7: Database stores data ✅
```

**🟢 STEP 4 COMPLETE!** → ALL DONE! 🎉

---

## 📊 Progress Tracking Dashboard

```
STEP 1: Foundation Setup ..................... [████████████] 100% ✅
  └─ DuckDuckGo MCP server running
     Est Time: 15 min | Status: COMPLETE

STEP 2: Backend Implementation ............... [                ] 0% ⏳
  └─ MCPService + OllamaService ready
     Est Time: 45 min | Status: READY TO START

STEP 3: Frontend & IPC Integration .......... [                ] 0% ⏳
  └─ UI + Handlers + Smart routing
     Est Time: 50 min | Status: BLOCKED (waiting STEP 2)

STEP 4: Database & Testing .................. [                ] 0% ⏳
  └─ Migration + Validation tests
     Est Time: 25 min | Status: BLOCKED (waiting STEP 3)

═══════════════════════════════════════════════════════════════════════
Total Progress: ████░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░ ~25% (1/4 done)
Cumulative Time: 15 min of ~135 min
═══════════════════════════════════════════════════════════════════════
```

---

## 🚀 What To Do Next

### 👉 IMMEDIATE NEXT STEP: STEP 2 Backend Implementation

**What you need to do:**
1. Open terminal in `nexus-electron/` folder
2. Create 2 new files + Update 1 existing file
3. Run compilation check
4. Move to STEP 3

**Files to work on (in order):**
```
📝 1. nexus-electron/src/types/mcp.d.ts (CREATE NEW)
   └─ Copy all TypeScript interfaces from Phase 1.1 section
   
📝 2. nexus-electron/src/services/MCPService.ts (CREATE NEW)
   └─ Copy entire service class from Phase 1.2 section
   
📝 3. nexus-electron/src/services/OllamaService.ts (UPDATE EXISTING)
   └─ Add imports + new method (streamChatWithWebSearch) from Phase 1.3
```

**When you finish STEP 2:**
```bash
# In nexus-electron folder:
npm run build

# Expected: No TypeScript errors
# If errors: Fix them, they will be type mismatches
# If success: Continue to STEP 3
```

**Time estimate:** 45 minutes ⏱️

---

## 💡 Quick Reference: Where Are We?

```
╔═══════════════════════════════════════════════════════════════════╗
║ YOU ARE HERE: Finished STEP 1 ✅                                  ║
║                                                                   ║
║ NEXT: Begin STEP 2 (Backend Implementation)                       ║
║       • Open: nexus-electron/src/                             ║
║       • Files: types/mcp.d.ts, services/MCPService.ts, etc.      ║
║       • Time: 45 minutes                                          ║
║       • Difficulty: Medium (copy-paste + understand logic)        ║
║                                                                   ║
║ THEN: STEP 3 (Frontend) → 50 minutes                              ║
║ THEN: STEP 4 (Testing) → 25 minutes                               ║
║                                                                   ║
║ TOTAL REMAINING: ~120 minutes (2 hours)                           ║
╚═══════════════════════════════════════════════════════════════════╝
```

---

## ⚡ Performance Tips

### Caching Strategy
```typescript
// DuckDuckGo results cache: 5 minutes
// Same search within 5min = instant response
// Clear cache: Settings → Clear web search cache
```

### Token Budget
```
Web search context ≈ 200-500 tokens
  - Keep max_results: 5 (not 10+)
  - Results automatically trimmed
  - Ollama model decides usage

Safe limits:
  ✅ llama2 (4K context): Safe with search
  ✅ gemma (8K context): Safe with multiple searches
  ✅ mistral (8K context): Safe with search
```

### Fallback Strategy
```
If DuckDuckGo MCP unavailable:
  ✅ MCPService.isAvailable() returns false
  ✅ Chat continues without web search
  ✅ User sees: "Web search unavailable"
  ✅ No crash, graceful degradation
```

---

## 🔒 Security & Privacy

### Control Points
✅ **User Controls**
- Toggle: Enable/disable per message
- Cache: Clear search history anytime
- Scope: Only user-typed queries searched (auto-protect)

✅ **Rate Limiting**
- DuckDuckGo: 5 results max per search
- Cache: 5-minute TTL (no spam)
- Frequency: User-initiated only (not automatic)

✅ **Data Flow**
- Local-first: Desktop uses Electron
- No sync: Search data stays local
- Privacy: No tracking beyond DuckDuckGo

### What DuckDuckGo Sees
- Only search query text
- Not conversation history
- Not user identity (Electron mode)
- Not model responses

---

## 🚨 Common Issues & Fixes

### Issue 1: "Web search unavailable"
**Cause:** DuckDuckGo MCP server not running  
**Fix:**
```bash
# Check if running
netstat -an | findstr 3333

# If not, start it
docker run -p 3333:3333 mcp/server/duckduckgo
# Or: uv run duckduckgo-mcp-server
```

### Issue 2: Slow response with web search enabled
**Cause:** Slow internet, MCP taking time  
**Fix:**
- Cache hit: Repeat same search
- Disable for sensitive queries
- Check: curl http://localhost:3333/health

### Issue 3: Sources not showing
**Cause:** Store not updating or UI not rendering  
**Fix:**
```typescript
// Check console for errors
console.log('Web sources:', useChatStore.getState().webSearchSources);
// Verify MessagesPane rendering WebSearchSources component
```

### Issue 4: Database migration failed
**Cause:** Already has column (upgrading)  
**Fix:**
```sql
-- Check if column exists
PRAGMA table_info(messages);
-- If web_search_enabled exists, migration already ran
```

---

## 🎯 MASTER SUMMARY — Full Implementation Path

```
┌───────────────────────────────────────────────────────────────────┐
│ 4-STEP IMPLEMENTATION ROADMAP                                     │
├───────────────────────────────────────────────────────────────────┤
│                                                                   │
│ STEP 1: Foundation ...................... 15 min ✅ DONE         │
│   └─ Start Docker DuckDuckGo MCP server                          │
│   └─ Health check: curl localhost:3333/health                   │
│   └─ Files: 0 | Changes: 0                                       │
│                                                                   │
│ STEP 2: Backend Logic ................... 45 min ⏳ NEXT         │
│   └─ Create MCPService.ts                                        │
│   └─ Create mcp.d.ts types                                       │
│   └─ Update OllamaService.ts                                     │
│   └─ Files: 3 | Changes: Add 1 method                           │
│                                                                   │
│ STEP 3: Frontend + IPC .................. 50 min ⏳ THEN         │
│   └─ Update 5 frontend files                                     │
│   └─ Add web search button + toggle                             │
│   └─ Create IPC handlers                                         │
│   └─ Update smart chat routing                                   │
│   └─ Files: 5 | Changes: UI + Handlers                          │
│                                                                   │
│ STEP 4: Database + Testing ............. 25 min ⏳ FINAL        │
│   └─ Create SQL migration file                                   │
│   └─ Update MessageRepository                                    │
│   └─ Run 7 comprehensive tests                                   │
│   └─ Files: 2 | Changes: Schema + Tests                         │
│                                                                   │
├───────────────────────────────────────────────────────────────────┤
│ TOTAL: 135 minutes | Files touched: 10 | No breaking changes     │
└───────────────────────────────────────────────────────────────────┘
```

### Quick Links to Each Step

| Step | Section | Duration | Status | Start Here |
|------|---------|----------|--------|-----------|
| 1 | Foundation Setup | 15 min | ✅ Done | Already Done |
| 2 | Backend Logic | 45 min | ⏳ Next | Phase 1.1 (Types) |
| 3 | Frontend + IPC | 50 min | ⏳ Then | Phase 2.1 (Store) |
| 4 | Database & Tests | 25 min | ⏳ Final | Phase 5.1 (Migration) |

---

## 📋 Full Implementation Checklist (All 4 Steps)

```
═══ STEP 1: Foundation Setup (✅ COMPLETE) ═══

✅ Docker installed
✅ DuckDuckGo MCP server running (port 3333)
✅ Health check passed

═══ STEP 2: Backend Implementation (⏳ DO THIS NEXT) ═══

PHASE 1.1: Create Types
☐ File: nexus-electron/src/types/mcp.d.ts (NEW)
  ├─ MCPTool interface
  ├─ MCPCapability interface
  ├─ WebSearchResult interface
  ├─ MCPSearchRequest interface
  └─ MCPSearchResponse interface
☐ Compile: npm run build → No errors

PHASE 1.2: Create MCPService
☐ File: nexus-electron/src/services/MCPService.ts (NEW)
  ├─ MCPService class
  ├─ isAvailable() method
  ├─ search() method with caching
  ├─ formatAsContext() method
  └─ clearCache() method
☐ Compile: npm run build → No errors

PHASE 1.3: Update OllamaService
☐ File: nexus-electron/src/services/OllamaService.ts (UPDATE)
  ├─ Import MCPService
  └─ Add streamChatWithWebSearch() method
☐ Compile: npm run build → No errors

═══ STEP 3: Frontend & IPC Integration (⏳ AFTER STEP 2) ═══

PHASE 2.1: Update Chat Store
☐ File: nexus-frontend/src/stores/useChatStore.ts (UPDATE)
  ├─ Add enableWebSearch state
  ├─ Add webSearchSources state
  ├─ Add setWebSearch() action
  └─ Add addWebSearchSources() action
☐ Compile: npm run build → No errors

PHASE 2.2: Update Composer
☐ File: nexus-frontend/src/components/chat/Composer.tsx (UPDATE)
  └─ Add 🌐 Web Search toggle button
☐ Compile: npm run build → No errors

PHASE 2.3: Update MessagesPane
☐ File: nexus-frontend/src/components/chat/MessagesPane.tsx (UPDATE)
  ├─ Add WebSearchSources component
  └─ Render sources in messages
☐ Compile: npm run build → No errors

PHASE 3.1: Create IPC Handler
☐ File: nexus-electron/src/ipc/chat.handlers.ts (UPDATE)
  └─ Add chat:streamWithWebSearch handler
☐ Compile: npm run build → No errors

PHASE 3.2: Update Preload
☐ File: nexus-electron/src/preload.ts (UPDATE)
  └─ Expose electronAPI.chat.streamWithWebSearch()
☐ Compile: npm run build → No errors

PHASE 4: Update Smart Chat
☐ File: nexus-frontend/src/services/smartChat.service.ts (UPDATE)
  ├─ Update sendMessage() signature
  ├─ Add enableWebSearch parameter
  └─ Pass to IPC handler
☐ Compile: npm run build → No errors

═══ STEP 4: Database & Testing (⏳ AFTER STEP 3) ═══

PHASE 5.1: Create Migration
☐ File: nexus-electron/src/database/migrations/003_web_search.sql (NEW)
  ├─ ALTER messages ADD web_search_enabled
  ├─ ALTER messages ADD web_search_sources
  └─ CREATE INDEX on web_search_enabled
☐ Migration runs on next app startup

PHASE 5.2: Update Repository
☐ File: nexus-electron/src/database/repositories/MessageRepository.ts (UPDATE)
  └─ Update create() method to handle web_search fields
☐ Compile: npm run build → No errors

PHASE 6: Run Tests
☐ Test 1: MCP Server Health Check ✓
☐ Test 2: App Launch ✓
☐ Test 3: UI Controls (Button toggle) ✓
☐ Test 4: Full Message Flow with Web Search ✓
☐ Test 5: Cache Test (2nd message faster) ✓
☐ Test 6: Offline Fallback (works without internet) ✓
☐ Test 7: Database Persistence (data saved) ✓

═══ FINAL: ALL STEPS COMPLETE ✅ ═══

🎉 Web Search Feature Ready for Production!
```

---

## 📈 Future Enhancements (Phase 6+)

```
🟠 PHASE 6: Advanced Features
  ☐ Domain filtering (only .edu, .gov, etc.)
  ☐ Local search cache MCP (no internet needed)
  ☐ Citation formatting (APA, MLA)
  ☐ Search analytics (most searched terms)
  ☐ Source credibility scoring

🔴 PHASE 7: Cloud Integration
  ☐ Sync search history to cloud
  ☐ Collaborative search results
  ☐ Team-wide search cache
  ☐ Advanced analytics dashboard

🟡 PHASE 8: Intelligence
  ☐ Auto-detect when web search needed
  ☐ Smart result filtering (remove spam)
  ☐ Source ranking (credibility-based)
  ☐ Multi-language search support
```

---

## 📚 File Summary (Complete Checklist)

| Phase | File | Status | Details |
|-------|------|--------|---------|
| 0 | Docker/MCP Server | ✅ Setup | Run externally |
| 1 | nexus-electron/src/types/mcp.d.ts | ✏️ Create | Types only |
| 1 | nexus-electron/src/services/MCPService.ts | ✏️ Create | Search logic |
| 1 | nexus-electron/src/services/OllamaService.ts | 📝 Update | Add method |
| 2 | nexus-frontend/src/stores/useChatStore.ts | 📝 Update | Add state |
| 2 | nexus-frontend/src/components/chat/Composer.tsx | 📝 Update | Add button |
| 2 | nexus-frontend/src/components/chat/MessagesPane.tsx | 📝 Update | Add sources |
| 3 | nexus-electron/src/ipc/chat.handlers.ts | 📝 Update | Add handler |
| 3 | nexus-electron/src/preload.ts | 📝 Update | Expose API |
| 4 | nexus-frontend/src/services/smartChat.service.ts | 📝 Update | Add option |
| 5 | nexus-electron/src/database/migrations/003_web_search.sql | ✏️ Create | Schema |
| 5 | nexus-electron/src/database/repositories/MessageRepository.ts | 📝 Update | Add columns |

**Legend:** ✏️ = Create New | 📝 = Update Existing | ✅ = Setup External

---

## 🎓 Learning Path (Already Done By You)

✅ **Architecture:** You know Electron → React → Ollama flow  
✅ **Smart Routing:** isElectron() check, IPC patterns  
✅ **State Management:** Zustand stores, persistence  
✅ **IPC Communication:** Handlers, preload, responses  
✅ **Database:** Repositories, migrations, SQLite  

🆕 **New Concepts:**
- MCP Protocol = Just a bridge (not scary)
- DuckDuckGo MCP = Pre-built search tool
- Context Injection = Add web results to Ollama prompt
- Graceful Fallback = Works even if search fails

---

## ✅ Final Validation

**Once done, test this flow:**

```
1. Start Docker: docker run -p 3333:3333 mcp/server/duckduckgo
2. Open NexusAI app
3. Click "🌐 Web Search" toggle (turns blue)
4. Type: "Tell me about MCP protocol"
5. Send message
6. Response should include:
   - Web search context from DuckDuckGo
   - Ollama processing with web info
   - Sources list at bottom
   - Timestamp of search

7. Try offline:
   - Stop Docker
   - Click "🌐 Web Search" (still shows toggle)
   - Send message
   - Should work WITHOUT web search (graceful fallback)

✅ All working = Implementation complete!
```

---

## 🎯 Why This Approach Works

| Aspect | Why It's Good |
|--------|--------------|
| **Single MCP server** | No complex infrastructure |
| **Docker-based** | Easy to start/stop, isolated |
| **Cache 5-minute** | Balance between fresh + performance |
| **Graceful fallback** | Never crashes due to offline |
| **User control** | Toggle per message, not forced |
| **Existing patterns** | Uses your smart routing, IPC, stores |
| **Easy to disable** | Just don't enable web search |
| **Future-proof** | Can add more MCP tools later |

---

**Ready to start? Begin with PHASE 0 (Docker setup), then follow the checklist!**

**Questions?** Check the relevant phase section, code examples have actual file paths and line-by-line implementation.
