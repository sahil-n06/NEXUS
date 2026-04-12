# NexusAI — Ollama → node-llama-cpp Migration Guide
> Complete reference: architecture, data-flow diagrams, changed files, and design decisions.

---

## Table of Contents
1. [Why We Migrated](#1-why-we-migrated)
2. [High-Level Architecture — Before vs After](#2-high-level-architecture--before-vs-after)
3. [Component Map](#3-component-map)
4. [Phase-by-Phase Breakdown](#4-phase-by-phase-breakdown)
5. [Data-Flow Diagrams](#5-data-flow-diagrams)
   - 5.1 Chat Inference Flow
   - 5.2 Model Pull / Download Flow
   - 5.3 Runtime Selection & Soft Fallback
6. [File Inventory — Every Changed File](#6-file-inventory--every-changed-file)
7. [IPC Channel Reference](#7-ipc-channel-reference)
8. [Key Design Decisions](#8-key-design-decisions)
9. [Dependency Graph](#9-dependency-graph)
10. [Potential Gotchas & Operational Notes](#10-potential-gotchas--operational-notes)

---

## 1. Why We Migrated

| Concern | Ollama (Old) | node-llama-cpp (New) |
|---|---|---|
| External dependency | Requires Ollama CLI installed + daemon running | None — pure Node.js |
| Distribution | User must install Ollama separately | Ships inside Electron app |
| Model format | Ollama's own image format | Industry-standard GGUF |
| Startup latency | Spawn CLI to check availability | File-system scan only |
| Offline reliability | Needs local HTTP service on port 11434 | Fully file-based, no ports |
| Token streaming | HTTP chunked-transfer | Worker-thread callbacks |

Ollama remains **registered and available as a soft fallback** — if no GGUF model files exist yet, the runtime manager silently re-routes to Ollama so nothing breaks for existing users.

---

## 2. High-Level Architecture — Before vs After

### BEFORE — Ollama-only

```
Renderer (React)
      │ ipcRenderer.invoke('ollama:chat', …)
      ▼
Preload (preload.ts)
      │ exposes electronAPI.ollama.*
      ▼
Main Process — ollama.handlers.ts
      │ direct calls
      ▼
OllamaService.ts (HTTP + child_process)
      │ HTTP POST http://localhost:11434/api/chat
      ▼
Ollama Daemon (external process)
```

### AFTER — node-llama-cpp default, Ollama fallback

```
Renderer (React)
      │ electronAPI.ollama.*   (same IPC surface — no breaking changes)
      ▼
Preload (preload.ts)
      │
      ▼
Main Process — ollama.handlers.ts
      │ runtimeManager.*()
      ▼
RuntimeManager  ─────────────────────────────────┐
      │ activeRuntimeId = 'llama-cpp'             │ soft fallback if
      │                                           │ no GGUF models found
      ▼                                           ▼
LlamaCppRuntime                            OllamaRuntime
      │                                           │
      │ WorkerBridge.loadModel()            HTTP + CLI (unchanged)
      │ WorkerBridge.chat()                       │
      ▼                                           ▼
inference.worker.ts (worker_threads)       Ollama Daemon
      │
  node-llama-cpp
  getLlama() → loadModel() → createContext()
  LlamaChatSession.prompt() → onTextChunk stream
      │
      └─ mainWindow.webContents.send('ollama:stream:<channelId>', chunk)
```

---

## 3. Component Map

```
nexus-electron/src/
├── services/
│   ├── ai-runtime/
│   │   ├── IAIRuntime.ts          ← interface + PullModelInput type
│   │   ├── RuntimeManager.ts      ← singleton, switches runtimes, soft fallback
│   │   ├── OllamaRuntime.ts       ← Ollama HTTP adapter (unchanged logic)
│   │   ├── LlamaCppRuntime.ts     ← NEW: GGUF runtime via WorkerBridge
│   │   ├── WorkerBridge.ts        ← NEW: main-process worker lifecycle manager
│   │   └── workerProtocol.ts      ← NEW: typed command/event contracts
│   └── ModelScanner.ts            ← NEW: GGUF file scanner & download helper
│
├── workers/
│   └── inference.worker.ts        ← NEW: runs node-llama-cpp in worker thread
│
├── ipc/
│   ├── ollama.handlers.ts         ← all routes now go through runtimeManager
│   └── onboarding.handlers.ts     ← migrated to modelScanner.scan()
│
├── types/
│   └── node-llama-cpp.d.ts        ← NEW: ambient module declaration
│
└── preload.ts                     ← extended: pullModel(payload), getRuntime, setRuntime

nexus-frontend/src/
├── services/
│   ├── ollamaChat.service.ts      ← pullOllamaModel now accepts optional url
│   └── models.ts                  ← AvailableModel.gguf_url?, Electron IPC routing
│
└── components/chat/
    ├── model-selector.tsx          ← passes gguf_url on pull
    └── settings-dialog.tsx         ← Inference Engine toggle UI
```

---

## 4. Phase-by-Phase Breakdown

### Phase 1 — Abstract the Runtime Interface ✅
**Goal:** Break direct Ollama coupling; define a swappable `IAIRuntime` interface.

Created:
- `IAIRuntime.ts` — defines `checkAvailability()`, `listModels()`, `chatStream()`, `generateStream()`, `pullModel()`, `deleteModel()`, `dispose()`
- `OllamaRuntime.ts` — wraps existing `OllamaService` and `ollamaService` singleton
- `RuntimeManager.ts` — singleton, all IPC handlers route through it

---

### Phase 2 — Worker Infrastructure ✅
**Goal:** Set up the node.js `worker_threads` communication layer so node-llama-cpp can run off the main thread.

Created:
- `workerProtocol.ts` — typed commands (`load`, `chat`, `abort`, `unload`, `health`) and events (`ready`, `result`, `chunk`, `done`, `error`)
- `WorkerBridge.ts` — spawns/restarts worker, maps requests to response promises, routes streaming chunks via per-channel listener sets, 120 s timeout default
- `inference.worker.ts` (stub) — skeleton responder

Added:
- `dispose(): Promise<void>` to `IAIRuntime` interface
- `setActiveRuntime()` with dispose-on-switch in `RuntimeManager`

---

### Phase 3 — Real node-llama-cpp Inference ✅
**Goal:** Wire actual AI inference into the worker and provide GGUF model management.

Created:
- `ModelScanner.ts` — scans `<userData>/models/`, resolves model by name/basename/absolute path, directory-traversal guard on delete, HTTP/HTTPS streaming download with progress events, infers model family/params/quantization from filename
- `LlamaCppRuntime.ts` — implements `IAIRuntime`, uses `WorkerBridge`, resolves model path via `ModelScanner`, streams tokens to `ollama:stream:<channelId>`
- `src/types/node-llama-cpp.d.ts` — ambient module declaration

Updated `inference.worker.ts`:
- Real `node-llama-cpp` import (`getLlama`, `loadModel`, `createContext`, `LlamaChatSession`)
- Per-request memory headroom check (requires 1.2× model file size free)
- Stores `LlamaChatSessionCtor` class reference; creates fresh session per `handleChat()` call (avoids context accumulation)
- Abort support: `abortedChannels` set checked inside `onTextChunk`

---

### Phase 4 — Switch Default, IPC Routing, Fallback ✅
**Goal:** Make llama-cpp the default runtime, update all IPC paths through `RuntimeManager`, ensure Ollama users don't break.

Changes:
- `RuntimeManager` default: `activeRuntimeId = 'llama-cpp'`
- Added `getRuntimeForOperation()` — checks llama-cpp availability; if no models, checks Ollama; silently switches `activeRuntimeId`
- `onboarding.handlers.ts` — replaced Ollama CLI/HTTP check with `modelScanner.scan()`; response shape preserved
- `ollama.handlers.ts` — all routes go through `runtimeManager`; pull accepts `string | {modelName, url?}`; error events broadcast on pull channel

---

### Phase 5 — Frontend Wiring & Runtime Toggle UI ✅ (This Session)
**Goal:** Complete the end-to-end flow so the frontend can pass GGUF URLs and users can switch engines.

- **`RuntimeManager.getActiveRuntimeId()`** — new public getter
- **`ollama:getRuntime` IPC** — returns `{ runtimeId }` for UI state initialisation
- **`ollama:setRuntime` IPC** — calls `runtimeManager.setActiveRuntime()`, disposes previous engine cleanly
- **`preload.ts`** — `pullModel(payload)` now accepts `string | {modelName, url?}`; exposes `getRuntime()` and `setRuntime()`
- **`ollamaChat.service.ts`** — `pullOllamaModel(name, onProgress?, url?)` passes structured payload to IPC
- **`models.ts`** — `AvailableModel.gguf_url?` field; `pullModelWithProgress` detects Electron and routes through IPC with URL; web SSE path unchanged
- **`model-selector.tsx`** — looks up `model.gguf_url` from catalog and passes to `pullModelWithProgress`
- **`settings-dialog.tsx`** — Inference Engine section: `Switch` toggle between `llama-cpp` and `ollama`, loads current state on mount, calls `setRuntime` on change

---

## 5. Data-Flow Diagrams

### 5.1 Chat Inference Flow

```
User types message → ChatInput.tsx
         │
         ▼
ollamaChat.service.ts → sendOllamaChat()
         │
         │  ipcRenderer.invoke('ollama:chat', payload)
         ▼
preload.ts  →  ollama.chat(payload)
         │
         │  ipcMain.handle('ollama:chat', …)
         ▼
ollama.handlers.ts
         │
         │  runtimeManager.chatStream() / streamChatWithWebSearch()
         ▼
RuntimeManager.getRuntimeForOperation()
         │
         ├─── [llama-cpp active + models exist]
         │              │
         │              ▼
         │        LlamaCppRuntime.chatStream()
         │              │
         │              │  WorkerBridge.chat(messages)
         │              ▼
         │        inference.worker.ts  (worker_threads)
         │              │
         │              │  node-llama-cpp
         │              │  LlamaChatSession.prompt(…, onTextChunk)
         │              │
         │        onTextChunk fires → worker posts { type:'chunk', text }
         │              │
         │              ▼
         │        WorkerBridge receives 'chunk' event
         │              │
         │              ▼
         │        mainWindow.webContents.send('ollama:stream:<id>', { role:'assistant', content: text })
         │
         └─── [soft-fallback: no GGUF models, Ollama available]
                        │
                        ▼
                  OllamaRuntime.chatStream()
                        │
                  HTTP POST localhost:11434/api/chat (streaming)
                        │
                  mainWindow.webContents.send('ollama:stream:<id>', …)

         ▼  (back in renderer)
preload.ts  →  electronAPI.ollama.onStream(channelId, cb)
         │
         ▼
ollamaChat.service.ts  onChunk/onComplete callbacks
         │
         ▼
ChatMessage.tsx — token by token render
```

---

### 5.2 Model Pull / Download Flow

```
ModelSelector or ModelDetailPanel
  user clicks "Download <Model>"
         │
         │  handlePullModel(modelName)
         │  → looks up model.gguf_url from catalog
         ▼
pullModelWithProgress(modelName, callbacks, ggufUrl?)
         │
         ├─── [Electron detected]
         │         │
         │         │  electronAPI.ollama.pullModel({ modelName, url: ggufUrl })
         │         │  ipcMain.handle('ollama:pullModel', payload)
         │         ▼
         │   ollama.handlers.ts → runtimeManager.pullModel(payload, …)
         │         │
         │         ├─── [runtime = llama-cpp]
         │         │         │
         │         │         ▼
         │         │   LlamaCppRuntime.pullModel()
         │         │         │
         │         │         ▼
         │         │   ModelScanner.pullModel(payload, window, channelId)
         │         │         │
         │         │         │  if url provided:
         │         │         │    HTTP/HTTPS GET url → stream to <userData>/models/<name>.gguf
         │         │         │    fires progress events on ollama:pull:<channelId>
         │         │         │
         │         │         │  if no url:
         │         │         │    returns 400: URL required for GGUF downloads
         │         │
         │         └─── [runtime = ollama (fallback)]
         │                   │
         │                   ▼
         │             OllamaRuntime.pullModel(modelName)
         │                   │
         │                   ▼
         │             spawn: ollama pull <modelName>
         │             progress events on ollama:pull:<channelId>
         │
         │  electronAPI.ollama.onPullProgress(channelId, cb)
         │  → fires onProgress / onComplete / onError in ModelSelector
         │
         └─── [Web mode — no Electron]
                   │
                   ▼
            fetch POST /api/models/pull  (SSE stream)
            → same onProgress / onComplete callbacks
```

---

### 5.3 Runtime Selection & Soft Fallback

```
App starts
   │
   ▼
RuntimeManager constructor
   ├── registers 'llama-cpp'  → LlamaCppRuntime
   └── registers 'ollama'     → OllamaRuntime
   activeRuntimeId = 'llama-cpp'

Any inference request arrives
   │
   ▼
RuntimeManager.getRuntimeForOperation()
   │
   ├── activeRuntimeId = 'llama-cpp'?
   │       │
   │       ▼
   │   LlamaCppRuntime.checkAvailability()
   │       │
   │       ├── [models exist in <userData>/models/]  ──→  return LlamaCppRuntime ✓
   │       │
   │       └── [no models found]
   │               │
   │               ▼
   │           OllamaRuntime.checkAvailability()
   │               │
   │               ├── [Ollama daemon responds]
   │               │   activeRuntimeId ← 'ollama'
   │               │   return OllamaRuntime  (silent fallback)
   │               │
   │               └── [Ollama not available either]
   │                   return LlamaCppRuntime  (original, let it fail gracefully)
   │
   └── activeRuntimeId = 'ollama'?  ──→  return OllamaRuntime directly

User toggles Runtime Engine in Settings
   │
   ▼
electronAPI.ollama.setRuntime('llama-cpp' | 'ollama')
ipcMain 'ollama:setRuntime'
   │
   ▼
RuntimeManager.setActiveRuntime(runtimeId)
   ├── disposes previous runtime (WorkerBridge.dispose() or no-op)
   └── activeRuntimeId ← new value
```

---

### 5.4 Worker Thread Lifecycle

```
LlamaCppRuntime constructed
         │
         │  new WorkerBridge()
         ▼
WorkerBridge spawns worker_thread  ←─────────────────────────┐
  inference.worker.ts                                         │
         │                                                    │
         │  posts { type: 'ready' }                          │ restart on
         ▼                                                    │ abnormal exit
WorkerBridge marks worker ready                              │

chatStream() called
         │  WorkerBridge.loadModel(path) if model changed
         │    → posts { cmd:'load', modelPath } to worker
         │    ← worker replies { type:'result', requestId }
         │
         │  WorkerBridge.chat(channelId, messages)
         │    → posts { cmd:'chat', channelId, messages }
         │    ← worker posts { type:'chunk', channelId, text }  (many)
         │    ← worker posts { type:'done', channelId, stats }
         │    ← worker posts { type:'result', requestId }  (completion ack)
         │
         │  WorkerBridge fires chunkListeners(channelId) → LlamaCppRuntime
         │    → mainWindow.webContents.send('ollama:stream:<channelId>', chunk)
         ▼

dispose()
   WorkerBridge.dispose()
   → posts { cmd: 'unload' }  then worker.terminate()
```

---

## 6. File Inventory — Every Changed File

### Electron Backend (`nexus-electron/src/`)

| File | Status | What Changed |
|---|---|---|
| `services/ai-runtime/IAIRuntime.ts` | Modified | Added `PullModelInput` union type; `dispose()` method; `pullModel` accepts `PullModelInput` |
| `services/ai-runtime/RuntimeManager.ts` | Modified | Default runtime `llama-cpp`; `setActiveRuntime` with dispose; `getRuntimeForOperation()` soft-fallback; `getActiveRuntimeId()` |
| `services/ai-runtime/OllamaRuntime.ts` | Modified | `pullModel` accepts `PullModelInput`; added no-op `dispose()` |
| `services/ai-runtime/LlamaCppRuntime.ts` | **NEW** | Full `IAIRuntime` implementation using `WorkerBridge` + `ModelScanner` |
| `services/ai-runtime/WorkerBridge.ts` | **NEW** | Worker lifecycle, request/response orchestration, chunk streaming |
| `services/ai-runtime/workerProtocol.ts` | **NEW** | Typed command/event message contracts for worker thread boundary |
| `services/ModelScanner.ts` | **NEW** | GGUF file scanner, resolver, info, delete (path-traversal protected), HTTP/HTTPS download |
| `workers/inference.worker.ts` | **NEW** | Real node-llama-cpp inference; session-per-request pattern; abort support |
| `ipc/ollama.handlers.ts` | Modified | All routes via `runtimeManager`; `ollama:setRuntime`; `ollama:getRuntime`; pull accepts object payload; error broadcast |
| `ipc/onboarding.handlers.ts` | Modified | `checkOllama` uses `modelScanner.scan()`; `startOllama` creates models dir |
| `preload.ts` | Modified | `pullModel(payload)` accepts object; added `getRuntime()` and `setRuntime()` |
| `types/node-llama-cpp.d.ts` | **NEW** | Ambient module declaration for node-llama-cpp |

### Frontend (`nexus-frontend/src/`)

| File | Status | What Changed |
|---|---|---|
| `services/ollamaChat.service.ts` | Modified | `pullOllamaModel` accepts optional `url`; sends `{modelName, url}` payload to IPC |
| `services/models.ts` | Modified | `AvailableModel.gguf_url?` field; `pullModelWithProgress` routes through IPC in Electron |
| `components/chat/model-selector.tsx` | Modified | Resolves `gguf_url` from catalog before calling `pullModelWithProgress` |
| `components/chat/settings-dialog.tsx` | Modified | Inference Engine section with llama-cpp/ollama toggle, loads + saves state via IPC |

---

## 7. IPC Channel Reference

### Invoke Channels (request/response)

| Channel | Payload | Response | Handler |
|---|---|---|---|
| `ollama:checkAvailability` | — | `{available, installed, running}` | `runtimeManager.checkAvailability()` |
| `ollama:listModels` | — | `{success, models[]}` | `runtimeManager.listModels()` |
| `ollama:modelInfo` | `modelName: string` | `{success, info}` | `runtimeManager.modelInfo()` |
| `ollama:pullModel` | `string \| {modelName, url?}` | `{success, channelId}` | `runtimeManager.pullModel()` |
| `ollama:deleteModel` | `modelName: string` | `{success}` | `runtimeManager.deleteModel()` |
| `ollama:chat` | `{conversationId, userId, model, messages, …}` | `{success, channelId}` | `runtimeManager.chatStream()` |
| `ollama:generate` | `{prompt, model, system?}` | `{success, channelId}` | `runtimeManager.generateStream()` |
| `ollama:getRuntime` | — | `{success, runtimeId}` | `runtimeManager.getActiveRuntimeId()` |
| `ollama:setRuntime` | `'llama-cpp' \| 'ollama'` | `{success, runtimeId}` | `runtimeManager.setActiveRuntime()` |

### Push Channels (main → renderer, one-way)

| Channel | When fired | Payload |
|---|---|---|
| `ollama:stream:<channelId>` | Every token chunk | `{role:'assistant', content: string}` |
| `ollama:stream:<channelId>` | Completion | `{type:'done', …stats}` |
| `ollama:stream:<channelId>` | Error | `{type:'error', error: string}` |
| `ollama:stream:<channelId>` | Web-search status | `{type:'status', content: string}` |
| `ollama:pull:<channelId>` | Download progress | `{type:'progress', percentage, completed, total}` |
| `ollama:pull:<channelId>` | Download done | `{type:'done'}` |
| `ollama:pull:<channelId>` | Download error | `{type:'error', error: string}` |

---

## 8. Key Design Decisions

### 1. Session-per-request (not persistent session)
`LlamaChatSession` is created fresh for every `handleChat()` call in the worker. The `LlamaChatSessionCtor` class reference is stored at module level (not an instance), instantiated per request.

**Why:** Persistent sessions accumulate context and consume unbounded memory. The system prompt + message array is passed in with each request — context management lives in the callers.

### 2. Soft Fallback, not Hard Switch
`getRuntimeForOperation()` silently switches `activeRuntimeId` to `'ollama'` if no GGUF models exist. The switch is not permanent — it will re-evaluate on each operation.

**Why:** Zero-friction upgrade path. Users who have Ollama installed today keep working immediately. Their experience only changes after they download a GGUF model.

### 3. Worker Thread Isolation
node-llama-cpp runs in `worker_threads`, not the main thread or a child process.

**Tradeoffs:**
- `worker_threads` share memory with main process (cheaper IPC than child_process)
- But GPU context + llama model occupy the worker's V8 heap, protecting main thread
- Worker restart on abnormal exit (non-zero exit code) is automatic in `WorkerBridge`

### 4. Dynamic Import of node-llama-cpp
`inference.worker.ts` uses `await import('node-llama-cpp')` inside `handleLoad()`, not a top-level `require`.

**Why:** Avoids bundling the native addon at module resolution time (Electron builder quirk). Also means the worker starts instantly — the 1–3 s llama initialization only happens when the first model is actually requested.

### 5. Directory Traversal Guard in ModelScanner
`deleteModel()` validates that the resolved absolute path starts with the models directory string before calling `fs.unlink`.

**Why:** OWASP A01 — path inputs derived from user-provided model names must never escape the sandboxed directory.

### 6. IPC Surface Unchanged
All existing `ollama:*` channel names and payload shapes are preserved. No frontend refactoring required to adopt the new backend — the abstraction boundary is in `ollama.handlers.ts`.

### 7. gguf_url as Optional Catalog Field
`AvailableModel.gguf_url?` is optional. Backend admins include it for models that ship as GGUF files. Ollama-served models leave it undefined and the pull falls through to `ollama pull <name>`.

---

## 9. Dependency Graph

```
                     ┌──────────────────────────┐
                     │     inference.worker.ts   │
                     │  (worker_threads)         │
                     │                           │
                     │  ● node-llama-cpp (npm)   │
                     │  ● getLlama()             │
                     │  ● LlamaChatSession       │
                     └─────────▲─────────────────┘
                               │ postMessage / on('message')
                     ┌─────────┴─────────────────┐
                     │      WorkerBridge.ts       │
                     │  (main process)            │
                     └─────────▲─────────────────┘
                               │
                     ┌─────────┴─────────────────┐
                     │   LlamaCppRuntime.ts       │◄─── ModelScanner.ts
                     └─────────▲─────────────────┘          │
                               │                     <userData>/models/*.gguf
                     ┌─────────┴──────────────────────────────┐
                     │          RuntimeManager.ts              │◄── OllamaRuntime.ts
                     │  (singleton)                           │         │
                     │  activeRuntimeId = 'llama-cpp'         │    OllamaService.ts
                     │  getRuntimeForOperation() [fallback]   │    (HTTP + CLI)
                     └─────────▲──────────────────────────────┘
                               │
                     ┌─────────┴──────────────┐
                     │   ollama.handlers.ts    │
                     │   onboarding.handlers   │
                     └─────────▲──────────────┘
                               │  ipcMain.handle
                     ┌─────────┴──────────────┐
                     │      preload.ts         │
                     │  contextBridge.exposeInMainWorld
                     └─────────▲──────────────┘
                               │  window.electronAPI.ollama.*
                     ┌─────────┴──────────────┐
                     │   React Renderer        │
                     │  ollamaChat.service.ts  │
                     │  models.ts              │
                     │  model-selector.tsx     │
                     │  settings-dialog.tsx    │
                     └────────────────────────┘
```

---

## 10. Potential Gotchas & Operational Notes

### Node / Electron Version
`node-llama-cpp@3.x` requires **Node ≥ 20**. Electron 29+ ships Node 20. Older Electron versions will need an upgrade.

### First-Run Model Load Latency
When a user first selects a GGUF model, the worker dynamically imports node-llama-cpp and loads the model file. This one-time cost is 3–15 s depending on model size and disk speed. Subsequent chats in the same session reuse the loaded model context.

### Memory Check
`handleLoad()` checks `os.freemem()` against `1.2 × file_size`. If available RAM is insufficient, the worker replies with an error and the UI receives a friendly message. Users with tight RAM should use smaller quantizations (Q4_K_M, Q2_K).

### Model File Path
GGUF files must live in `<userData>/models/`. The `userData` path is typically:
- Windows: `%APPDATA%\nexus-ai\models\`
- macOS: `~/Library/Application Support/nexus-ai/models/`
- Linux: `~/.config/nexus-ai/models/`

`ModelScanner.ensureModelsDir()` creates this directory automatically on `onboarding:startOllama`.

### Ollama Fallback Behaviour
If a user starts the app with no GGUF models **and** Ollama is not running, `checkAvailability` returns `available: false`. The onboarding screen shows the models directory path and prompts for a download.

### Worker Restart
If the worker thread crashes (OOM, unhandled exception), `WorkerBridge` detects the non-zero exit code and automatically relaunches it. Pending in-flight requests receive an error reply; the next request re-triggers a `load` command.

### Runtime Toggle Persistence
`setRuntime` updates `activeRuntimeId` in-memory only. The selection is **not persisted** across app restarts — the constructor always defaults to `'llama-cpp'`. The soft fallback will switch to Ollama automatically if there are no GGUF models. If you want persistence, write the chosen `runtimeId` to app config (e.g., SQLite `app_config` table) and re-load it in `RuntimeManager`'s constructor.

### Pull URL Security
`ModelScanner.pullModel()` only accepts URLs beginning with `http://` or `https://`. The download uses standard Node `http`/`https` modules, follows redirects, and writes to a path-validated destination. Do not allow user-supplied URLs from untrusted sources without sanitising origin.

---

*Document generated: March 2026 — covers Phases 1–5 of the Ollama → node-llama-cpp migration.*
