# 🐍 Python MCP Server — Final Production-Ready Approach

**Status:** Final approach (Python everywhere - dev + prod)  
**Date:** January 29, 2026  
**Philosophy:** Same MCP server code in dev and production. No Docker complexity.

---

## 🎯 One-Line Philosophy

**Docker is for developers. Python is for users. End-users should never know either exists.**

---

## 💡 Why Python Everywhere? (Decision Made)

```
PROBLEM: Docker (dev) + Python (prod) switching

SOLUTION: Python everywhere (dev + prod)
  ✅ Same code behavior
  ✅ No environment mismatch
  ✅ Easier testing
  ✅ Simpler deployment
  ✅ User-friendly (Python is lightweight)

RESULT: Consistency wins! 🏆
```

---

## 🏗️ FINAL ARCHITECTURE

```
┌──────────────────────────────────────────────────────────────────┐
│                   NEXUS + MCP SERVER                      │
├──────────────────────────────────────────────────────────────────┤
│                                                                  │
│ DEVELOPMENT PHASE                                                │
│ ─────────────────────────────────────────────────────────────   │
│ 1. pip install duckduckgo-mcp-server                            │
│ 2. duckduckgo-mcp-server --port 3333                           │
│ 3. Start Nexus App (connects to running server)             │
│ 4. Test freely                                                   │
│                                                                  │
│ PRODUCTION PHASE                                                 │
│ ─────────────────────────────────────────────────────────────   │
│ 1. Python bundled with Electron app                             │
│ 2. Nexus App auto-spawns MCP subprocess                      │
│ 3. User clicks "Enable Web Search" → Server active             │
│ 4. Server stops → App closes                                     │
│                                                                  │
│ SAME PYTHON EXECUTABLE = IDENTICAL BEHAVIOR                      │
│                                                                  │
└──────────────────────────────────────────────────────────────────┘
```

---

## 📋 COMPLETE IMPLEMENTATION FLOW

### PHASE 1: Development Setup (Python manual)

#### Step 1.1 — Install Python MCP Server

```bash
# Terminal: One-time setup
pip install duckduckgo-mcp-server

# Verify
duckduckgo-mcp-server --help
# Shows help → Installation successful
```

#### Step 1.2 — Start MCP Server (During Development)

```bash
# Terminal 1: Keeps running
duckduckgo-mcp-server --port 3333

# Expected:
# ✅ Server listening on port 3333
# Ready for incoming requests...
```

#### Step 1.3 — Verify Running

```bash
# Terminal 2: Health check
curl http://localhost:3333/health

# Expected:
# {"status": "ok"}
```

**✅ Dev ready!** Python server running, ready for integration.

---

### PHASE 2: Backend Implementation (Integration)

#### Step 2.1 — Create MCP Types (Unchanged)

**File:** `nexus-electron/src/types/mcp.d.ts` (NEW)

```typescript
/**
 * MCP Type Definitions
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

export interface WebSearchResult {
  title: string;
  url: string;
  body: string;
  source: string;
}

export interface MCPSearchRequest {
  query: string;
  maxResults?: number;
  timeframe?: 'day' | 'week' | 'month' | 'year';
}

export interface MCPSearchResponse {
  results: WebSearchResult[];
  query: string;
  timestamp: number;
  cached: boolean;
}
```

#### Step 2.2 — Create MCPService (Unchanged)

**File:** `nexus-electron/src/services/MCPService.ts` (NEW)

```typescript
/**
 * MCPService - Manages communication with MCP servers
 * (Copy full implementation from DUCKDUCKGO_MCP_IMPLEMENTATION_GUIDE.md PHASE 1.2)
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

  async isAvailable(): Promise<boolean> {
    try {
      const response = await axios.get(`${this.ddgServerUrl}/health`, {
        timeout: 2000
      });
      console.log('✅ MCP DuckDuckGo server available');
      return response.status === 200;
    } catch (error) {
      console.warn('⚠️ MCP DuckDuckGo server unavailable');
      return false;
    }
  }

  async search(request: MCPSearchRequest): Promise<MCPSearchResponse> {
    const cacheKey = `search:${request.query}`;
    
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

      this.cacheMap.set(cacheKey, { data: searchResponse, time: Date.now() });
      console.log(`✅ Found ${results.length} results`);
      return searchResponse;
    } catch (error) {
      console.error('❌ MCP search failed:', error);
      throw new Error(`Web search failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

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

  clearCache(): void {
    this.cacheMap.clear();
    console.log('🗑️ MCP cache cleared');
  }
}

export const mcpService = new MCPService();
```

#### Step 2.3 — Update OllamaService (Unchanged)

**File:** `nexus-electron/src/services/OllamaService.ts`

Add imports:
```typescript
import { mcpService } from './MCPService';
```

Add method:
```typescript
async streamChatWithWebSearch(
  model: string,
  messages: OllamaMessage[],
  enableWebSearch: boolean = false,
  window?: BrowserWindow
): Promise<void> {
  console.log(`🚀 Starting chat with web search: ${enableWebSearch}`);

  let contextInjectedMessages = [...messages];

  if (enableWebSearch && messages.length > 0) {
    const lastMsg = messages[messages.length - 1];
    
    if (lastMsg.role === 'user') {
      try {
        const searchResults = await mcpService.search({
          query: lastMsg.content,
          maxResults: 5
        });

        const contextBlock = mcpService.formatAsContext(searchResults);

        contextInjectedMessages.splice(messages.length - 1, 0, {
          role: 'system',
          content: `📚 Current Web Context:\n\n${contextBlock}\n\nUse this context to provide accurate, up-to-date information.`
        });

        console.log('✅ Web search context injected into prompt');
      } catch (error) {
        console.error('⚠️ Web search failed, continuing without it:', error);
      }
    }
  }

  await this.streamChat(model, contextInjectedMessages, window);
}
```

#### Step 2.4 — NEW: MCP Lifecycle Manager (Auto-spawn in Production)

**File:** `nexus-electron/src/services/MCPLifecycleManager.ts` (NEW)

```typescript
/**
 * MCP Lifecycle Manager
 * 
 * DEV: User manually starts: duckduckgo-mcp-server --port 3333
 * PROD: This automatically spawns Python subprocess
 * 
 * SAME PYTHON EXECUTABLE = SAME BEHAVIOR
 */

import { spawn, ChildProcess } from 'child_process';
import axios from 'axios';

export class MCPLifecycleManager {
  private mcpProcess: ChildProcess | null = null;
  private mcpPort = 3333;
  private mcpUrl = `http://localhost:${this.mcpPort}`;
  private maxRetries = 5;
  private isManuallyDisabled = false;

  constructor() {
    console.log('✅ MCPLifecycleManager ready (production mode)');
  }

  /**
   * Start MCP server (spawns Python subprocess)
   * Called: On app startup (production only)
   * In dev: Server runs manually, this is skipped
   */
  async start(): Promise<boolean> {
    if (this.isManuallyDisabled) {
      console.log('⚠️ MCP disabled by user');
      return false;
    }

    if (this.mcpProcess) {
      console.log('ℹ️ MCP server already running');
      return await this.isHealthy();
    }

    try {
      console.log('🚀 Spawning MCP server subprocess (Python)...');

      // Spawn: duckduckgo-mcp-server --port 3333
      this.mcpProcess = spawn('duckduckgo-mcp-server', 
        ['--port', this.mcpPort.toString()],
        {
          stdio: ['ignore', 'pipe', 'pipe'],
          detached: false
        }
      );

      // Log subprocess output
      this.mcpProcess.stdout?.on('data', (data) => {
        console.log(`[MCP stdout] ${data.toString().trim()}`);
      });

      this.mcpProcess.stderr?.on('data', (data) => {
        console.warn(`[MCP stderr] ${data.toString().trim()}`);
      });

      // Wait for server to be healthy
      await this.waitForHealthy();

      console.log('✅ MCP server spawned successfully');
      return true;
    } catch (error) {
      console.error('❌ Failed to spawn MCP server:', error);
      this.mcpProcess = null;
      return false;
    }
  }

  /**
   * Check if MCP server is responsive
   */
  async isHealthy(): Promise<boolean> {
    try {
      const response = await axios.get(`${this.mcpUrl}/health`, { 
        timeout: 2000 
      });
      return response.status === 200;
    } catch {
      return false;
    }
  }

  /**
   * Wait for server to become healthy (retry logic)
   */
  private async waitForHealthy(): Promise<void> {
    for (let i = 0; i < this.maxRetries; i++) {
      if (await this.isHealthy()) {
        console.log('📡 MCP server is healthy');
        return;
      }
      console.log(`⏳ MCP startup attempt ${i + 1}/${this.maxRetries}...`);
      await new Promise(resolve => setTimeout(resolve, 500));
    }
    throw new Error('MCP server failed to start after retries');
  }

  /**
   * Stop MCP server (kill subprocess)
   * Called: On app exit
   */
  async stop(): Promise<void> {
    if (!this.mcpProcess) {
      console.log('ℹ️ MCP server not running');
      return;
    }

    try {
      console.log('🛑 Stopping MCP server subprocess...');
      
      // Kill process group (negative PID)
      process.kill(-this.mcpProcess.pid!);

      await new Promise(resolve => setTimeout(resolve, 500));

      this.mcpProcess = null;
      console.log('✅ MCP server stopped');
    } catch (error) {
      console.error('⚠️ Error stopping MCP:', error);
      this.mcpProcess = null;
    }
  }

  /**
   * User disables web search
   */
  setDisabled(disabled: boolean): void {
    this.isManuallyDisabled = disabled;
    if (disabled && this.mcpProcess) {
      this.stop();
    }
  }

  isDisabled(): boolean {
    return this.isManuallyDisabled;
  }

  /**
   * Restart MCP server
   */
  async restart(): Promise<boolean> {
    await this.stop();
    await new Promise(resolve => setTimeout(resolve, 1000));
    return await this.start();
  }
}

// Singleton
export const mcpLifecycleManager = new MCPLifecycleManager();
```

#### Step 2.5 — Update main.ts to Auto-spawn MCP

**File:** `nexus-electron/src/main.ts`

Add import:
```typescript
import { mcpLifecycleManager } from './services/MCPLifecycleManager';
```

In `createWindow()` function, after BrowserWindow creation:
```typescript
// Auto-start MCP server on app launch (production only)
console.log('📡 Initializing MCP server...');
const mcpStarted = await mcpLifecycleManager.start();

if (mcpStarted) {
  console.log('✅ MCP server ready for web search');
} else {
  console.warn('⚠️ MCP server unavailable - web search will be disabled');
}
```

Add app exit handlers:
```typescript
// Stop MCP server when app closes
app.on('quit', async () => {
  console.log('🛑 App closing - stopping MCP server...');
  await mcpLifecycleManager.stop();
});

app.on('window-all-closed', async () => {
  console.log('🛑 All windows closed - stopping MCP server...');
  await mcpLifecycleManager.stop();
});
```

#### Step 2.6 — Add IPC Handlers for MCP Control

**File:** `nexus-electron/src/ipc/chat.handlers.ts`

Add handlers:
```typescript
ipcMain.handle('mcp:isHealthy', async () => {
  const healthy = await mcpLifecycleManager.isHealthy();
  return { success: true, data: { healthy } };
});

ipcMain.handle('mcp:setDisabled', async (event, disabled: boolean) => {
  mcpLifecycleManager.setDisabled(disabled);
  return { success: true, data: { disabled } };
});

ipcMain.handle('mcp:restart', async () => {
  const restarted = await mcpLifecycleManager.restart();
  return { success: true, data: { restarted } };
});
```

#### Step 2.7 — Update Preload

**File:** `nexus-electron/src/preload.ts`

Add to electronAPI:
```typescript
mcp: {
  isHealthy: () => ipcRenderer.invoke('mcp:isHealthy'),
  setDisabled: (disabled: boolean) => ipcRenderer.invoke('mcp:setDisabled', disabled),
  restart: () => ipcRenderer.invoke('mcp:restart'),
}
```

**✅ STEP 2 Complete!**

Compile:
```bash
npm run build  # in nexus-electron/
# No errors expected
```

---

### PHASE 3: Frontend Integration (Same as before)

**Copy from DUCKDUCKGO_MCP_IMPLEMENTATION_GUIDE.md STEP 3**

All frontend code remains unchanged:
- useChatStore.ts (web search state)
- Composer.tsx (🌐 Web Search button)
- MessagesPane.tsx (show sources)
- chat.handlers.ts (stream with web search)
- smartChat.service.ts (routing)

---

### PHASE 4: Database (Same as before)

**Copy from DUCKDUCKGO_MCP_IMPLEMENTATION_GUIDE.md STEP 4**

- 003_web_search.sql migration
- MessageRepository update

---

## 🔄 DEV vs PROD Behavior

```
┌─────────────────────────────────────────────────────────────┐
│ DEVELOPMENT                                                 │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│ Setup (one-time):                                          │
│ $ pip install duckduckgo-mcp-server                        │
│                                                             │
│ Start MCP (manual):                                         │
│ Terminal 1: $ duckduckgo-mcp-server --port 3333           │
│ Terminal 2: $ npm run electron:dev                         │
│                                                             │
│ Behavior:                                                   │
│ ✅ Manual control (you start/stop server)                  │
│ ✅ Logs visible in both terminals                          │
│ ✅ Easy to debug MCP issues                                │
│ ✅ Direct access to Python executable                      │
│ ✅ Same Python code as production                          │
│                                                             │
└─────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────┐
│ PRODUCTION                                                  │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│ Setup (end-user):                                          │
│ Download NexusAI.exe → Run                             │
│                                                             │
│ Start MCP (automatic):                                      │
│ App launches → MCPLifecycleManager.start()                 │
│           → Spawns Python subprocess                       │
│           → Server ready on localhost:3333                 │
│                                                             │
│ Behavior:                                                   │
│ ✅ Automatic spawn (no user action)                        │
│ ✅ Logs in app console (hidden from user)                  │
│ ✅ User toggle in Settings → Enable/disable               │
│ ✅ Auto-stop on app exit (clean)                           │
│ ✅ SAME Python code as development                         │
│                                                             │
│ User experience:                                            │
│ "Click Enable Web Search → Works instantly"                │
│ (User doesn't know Python/MCP exists)                      │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

---

## ✅ Implementation Checklist

```
PHASE 1: Development Setup
☐ pip install duckduckgo-mcp-server
☐ duckduckgo-mcp-server --port 3333 running
☐ curl http://localhost:3333/health → {"status": "ok"}

PHASE 2: Backend Implementation
☐ mcp.d.ts created
☐ MCPService.ts created
☐ OllamaService.ts updated (streamChatWithWebSearch)
☐ MCPLifecycleManager.ts created (NEW)
☐ main.ts updated (auto-spawn on startup)
☐ chat.handlers.ts updated (IPC handlers)
☐ preload.ts updated (expose API)
☐ npm run build → No errors

PHASE 3: Frontend
☐ useChatStore.ts updated
☐ Composer.tsx updated (button)
☐ MessagesPane.tsx updated (sources)
☐ smartChat.service.ts updated
☐ npm run build → No errors

PHASE 4: Database
☐ 003_web_search.sql created
☐ MessageRepository.ts updated
☐ Migration runs on startup

TESTING
☐ Dev: Manual MCP server running, app starts
☐ Prod: App auto-spawns MCP server on launch
☐ Web search works in both scenarios
☐ Button toggle works
☐ Sources display
☐ Cache works
☐ Offline fallback works
☐ App exit stops MCP cleanly
```

---

## 🎯 Summary: Why Python Everywhere Works

| Aspect | Docker + Python | Python Everywhere |
|--------|-----------------|-------------------|
| **Setup** | Docker install | pip install |
| **Switching** | ❌ Dev/Prod mismatch | ✅ Same everywhere |
| **Code** | Different runtimes | ✅ Identical |
| **User complexity** | High (Docker required) | Low (lightweight) |
| **Debugging** | Challenging | ✅ Easy |
| **Consistency** | ❌ Variable | ✅ Guaranteed |
| **Maintenance** | More complex | ✅ Simpler |

**Winner:** Python Everywhere 🏆

---

## 🚀 Next Steps

1. **Setup:** `pip install duckduckgo-mcp-server`
2. **Verify:** `duckduckgo-mcp-server --port 3333` 
3. **Code:** Implement PHASE 1 → PHASE 2 → PHASE 3 → PHASE 4
4. **Test:** 7-point test suite from DUCKDUCKGO_MCP_IMPLEMENTATION_GUIDE.md
5. **Deploy:** Bundle Python + Electron app

**Same code. Same behavior. Everywhere.** ✅

---

**Last Updated:** January 29, 2026  
**Philosophy:** Simplicity wins. One solution, two environments.
