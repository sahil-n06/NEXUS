# Nexus AI (Nexus) - Project Agent Map

This document provides a high-fidelity architectural and technical map of the **Nexus AI (Nexus)** project. It is designed to give AI agents and developers immediate context for the application's structure, logic, and core capabilities.

---

## 🏛️ Project Vision
**Nexus AI** is a privacy-first, local-heavy AI companion. It enables high-performance LLM inference directly on user hardware while maintaining a seamless hybrid experience with cloud fallbacks and real-time web search integration.

**Core Philosophy:**
- **Privacy First**: Local inference by default (GGUF/Ollama).
- **No Compromise**: Hardware-accelerated local performance (zero-latency pre-warming).
- **Extensible**: Model Context Protocol (MCP) for web search and tool integration.

---

## 🏗️ System Architecture

The project follows a modular Electron-based architecture, separating the OS-level system management from the AI inference and UI logic.

### 1. Electron Main Process (`src/main.ts`)
The orchestrator of the application lifecycle. It manages:
- System-level initialization (directories, databases, configs).
- Window management and lifecycle events.
- **AI Pre-warming**: Orchestrates background loading of AI runtimes and models.
- **IPC Handler Registration**: Connects system services to the renderer process.

### 2. IPC Layer (`src/ipc/`)
A typed communication bridge between the Electron Main process and the UI.
- **`ollama.handlers.ts`**: The primary router for chat requests across all engines (Llama-cpp, Ollama, Cloud).
- **`mcp.handlers.ts`**: Handles Model Context Protocol interactions for web search and tools.
- **`conversation.handlers.ts` / `message.handlers.ts`**: Standardized CRUD operations for local persistence.

### 3. Service Layer (`src/services/`)
Encapsulates business logic and external integrations.
- **AI Runtimes (`src/services/ai-runtime/`)**:
    - **`LlamaCppRuntime.ts`**: Native GGUF inference via `node-llama-cpp`. Optimized for direct hardware access (Metal/CUDA).
    - **`OllamaRuntime.ts`**: Integration with locally running Ollama services.
    - **`RuntimeManager.ts`**: An abstraction layer that routes chat/completion requests to the appropriate engine based on model prefix.
- **MCP Ecosystem**:
    - **`MCPLifecycleManager.ts`**: Manages the lifecycle of MCP servers (like web search).
    - **`MCPService.ts`**: Orchestrates tool calls and context gathering.
- **Core Utilities**:
    - **`ConfigManager.ts`**: Application settings and model configurations.
    - **`SystemScanner.ts`**: Proactive hardware probing (CPU/GPU/RAM) for inference optimization.
    - **`ModelScanner.ts`**: Discovers and manages local `.gguf` and Ollama models.

### 4. Persistence Layer (`src/database/`)
Synchronous SQLite-based storage optimized for low-latency desktop use.
- **`repositories/`**: Domain-specific persistence logic.
    - `MessageRepository.ts`: Stores chat history, including usage tokens and web search context.
    - `ConversationRepository.ts`: Manages chat sessions and metadata.
    - `ExternalApiRepository.ts`: Stores API keys and cloud configuration.

### 5. Worker System (`src/workers/`)
Maintains UI responsiveness by offloading heavy AI operations.
- **`inference.worker.ts`**: Handles the actual `node-llama-cpp` inference loop, token streaming, and hardware info gathering in a separate thread.

---

## 🤖 AI Inference Strategy

The application uses an **Intelligent Pre-warm Pipeline** to eliminate cold-start latency:
1.  **Startup**: `RuntimeManager` triggers background initialization of all runtimes.
2.  **Hardware Probing**: `SystemScanner` identifies GPU/RAM availability.
3.  **Library Loading**: `node-llama-cpp` is eagerly loaded into the inference worker.
4.  **Model Pre-loading**: If enabled, the default/last-used model is loaded into memory before the user sends the first message.
5.  **Graceful Awaiting**: If a user sends a message *during* a pre-load, the request waits for the pre-load to finish rather than starting a new synchronous load.

---

## 🛠️ Tech Stack
- **Frontend**: Typed UI (implied).
- **Runtime**: Electron / Node.js (TypeScript).
- **Persistence**: SQLite.
- **Local Inference**: `node-llama-cpp`, `Ollama`.
- **System Metrics**: `systeminformation`.
- **Packaging**: `electron-builder`.

---

## 📂 Key Directory Map
```text
src/
├── main.ts             # App entry point & lifecycle
├── preload.ts          # IPC exposing logic
├── ipc/                # Electron Communication Handlers
├── services/           # Business Logic & AI Engines
│   └── ai-runtime/     # Inference Backend Abstractions
├── database/           # SQLite Connections & Repositories
└── workers/            # Multi-threaded Worker logic
```
