<div align="center">

<img src="nexus-electron/resources/nexus.png" alt="Nexus AI Logo" width="120" />

# Nexus — Sovereign AI Desktop

**The AI workspace that runs entirely on your silicon. No cloud required. No surveillance. No compromise.**

[![License: ISC](https://img.shields.io/badge/License-ISC-blue.svg)](https://opensource.org/licenses/ISC)
[![Platform: macOS](https://img.shields.io/badge/macOS-10.13%2B-black?logo=apple)](https://github.com/Tussle-Digital/NexusAI_Personal/releases)
[![Platform: Windows](https://img.shields.io/badge/Windows-10%2F11-blue?logo=windows)](https://github.com/Tussle-Digital/NexusAI_Personal/releases)
[![Platform: Linux](https://img.shields.io/badge/Linux-AppImage%20%7C%20deb-orange?logo=linux)](https://github.com/Tussle-Digital/NexusAI_Personal/releases)
[![Electron](https://img.shields.io/badge/Electron-39-47848F?logo=electron)](https://www.electronjs.org/)
[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript)](https://www.typescriptlang.org/)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)
[![Stars](https://img.shields.io/github/stars/Tussle-Digital/NexusAI_Personal?style=social)](https://github.com/Tussle-Digital/NexusAI_Personal/stargazers)

[**Download Now**](https://github.com/Tussle-Digital/NexusAI_Personal/releases) · [**Documentation**](nexus-electron/NEXUS_SYSTEM_ARCH.md) · [**Report Bug**](https://github.com/Tussle-Digital/NexusAI_Personal/issues) · [**Request Feature**](https://github.com/Tussle-Digital/NexusAI_Personal/issues)

---

> *"No cloud. No telemetry. No surveillance. Just raw inference on your silicon."*

</div>

---

## Why Nexus?

Every AI tool forces you to choose: **intelligence or privacy**. Cloud-based tools harvest your data. Other local tools are slow, clunky, or limited to a single engine. **Nexus eliminates that compromise.**

| Feature | Nexus | Jan | LM Studio | Ollama Desktop |
|---------|:-----:|:---:|:---------:|:--------------:|
| GGUF local inference | ✅ | ✅ | ✅ | ✅ |
| Pre-warm model pipeline (fast first token) | ✅ | ❌ | ❌ | ❌ |
| Multi-engine routing (GGUF + Ollama + Cloud API) | ✅ | ❌ | ❌ | ❌ |
| Web search via MCP (local models) | ✅ | ❌ | ❌ | ❌ |
| Multi-model compare mode | ✅ | ❌ | ❌ | ❌ |
| Persistent user AI memory | ✅ | ❌ | ❌ | ❌ |
| Metal / CUDA hardware acceleration | ✅ | ✅ | ✅ | ✅ |
| Auto-update + code signing | ✅ | ✅ | ✅ | ❌ |
| 100% offline capable | ✅ | ✅ | ✅ | ✅ |
| Cloud API fallbacks (OpenAI, Groq, Gemini) | ✅ | ⚠️ | ⚠️ | ❌ |

---

## Features

### Snappy AI — Proactive Pre-warm Pipeline
Nexus is the **fastest local AI desktop app for first-token latency**. On startup, it probes your hardware (VRAM, CPU cores, Metal/CUDA) and speculatively loads the most-likely model into memory — *before you ever type a message*. The result: **~2.5 seconds faster first token** versus cold-start tools like Jan and LM Studio.

### Multi-Engine Architecture
One app, every runtime:
- **Llama-cpp** — Direct GGUF execution with Apple Metal & NVIDIA CUDA acceleration
- **Ollama** — Seamless integration with your running Ollama instance  
- **Cloud APIs** — Optional encrypted fallbacks: OpenAI, Groq, Gemini, Perplexity
- Zero config switching — Nexus routes your message to the right engine automatically via a single `modelEngine:chat` IPC entry point

### Persistent User AI Memory
Nexus learns who you are **across every conversation and every model switch**. It automatically extracts your skills, projects, goals, and domain expertise from conversations, then injects this context into every new model session. Switch from Llama to GPT-4 — it already knows your project. The memory grows richer over time, without you doing anything.

### Web Search via MCP
Give your local models **eyes on the live internet** — without leaving your machine. Nexus manages a local Model Context Protocol server (DuckDuckGo), injects real-time search results into model context, and stores citations with each message. Air-gapped privacy. Real-time intelligence.

### Multi-Model Compare Mode
Run the same prompt against **multiple models simultaneously** in a side-by-side UI. Compare Llama 3.2 vs Mistral vs GPT-4 in one shot. Essential for model evaluation, benchmarking, or finding the best answer.

### Privacy First, Always
- **100% offline** for local inference — zero network pings
- No telemetry, no data collection, no analytics
- All data in a local SQLite database you own
- Optional cloud sync — you control when and what syncs

---

## Screenshots

> _Coming soon — screenshots will be added after first public release. Star the repo to get notified._

---

## Quick Start

### Prerequisites

| Requirement | Notes |
|------------|-------|
| Node.js 20+ | [nodejs.org](https://nodejs.org) |
| npm 10+ | Comes with Node.js |
| Git | [git-scm.com](https://git-scm.com) |
| Ollama (optional) | [ollama.ai](https://ollama.ai) — for Ollama models |

**macOS only:** Xcode Command Line Tools  
```bash
xcode-select --install
```

### Clone & Install

```bash
# Clone the repository
git clone https://github.com/Tussle-Digital/NexusAI_Personal.git
cd NexusAI_Personal

# Install both packages
cd nexus-electron && npm install
cd ../nexus-frontend && npm install
cd ..
```

### Development Mode

```bash
# Start both frontend dev server + Electron (from nexus-electron/)
cd nexus-electron
npm run dev
```

The app opens automatically. Hot reload is enabled for both the frontend (Vite HMR) and the Electron main process.

### Production Build

```bash
cd nexus-electron

# macOS (DMG — Intel + Apple Silicon)
npm run build:mac

# Windows (NSIS installer)
npm run build:win

# Linux (AppImage + .deb)
npm run build:linux
```

Outputs land in `nexus-electron/build/`.

---

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                     NEXUS DESKTOP APP                          │
│                                                                 │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │              PRESENTATION LAYER (Renderer)               │  │
│  │    React 18 + Vite · Zustand · Shadcn/UI · TypeScript    │  │
│  │                                                           │  │
│  │   Chat UI ─ Model Selector ─ Compare Mode ─ Settings     │  │
│  └─────────────────────────┬─────────────────────────────────┘  │
│                            │ IPC (contextBridge)                 │
│  ┌─────────────────────────▼─────────────────────────────────┐  │
│  │              ORCHESTRATION LAYER (Main Process)          │  │
│  │                                                           │  │
│  │   RuntimeManager ─ MCPLifecycleManager ─ ConfigManager   │  │
│  │   SessionManager ─ EntitlementManager ─ SystemScanner     │  │
│  └────┬──────────────┬──────────────┬───────────────────────┘  │
│       │              │              │                            │
│  ┌────▼───┐   ┌──────▼──────┐  ┌───▼──────────────────────┐   │
│  │Llama   │   │   Ollama    │  │   Cloud APIs             │   │
│  │cpp     │   │  Runtime    │  │  OpenAI · Groq · Gemini  │   │
│  │Worker  │   │  (local)    │  │  Perplexity · Custom     │   │
│  │Thread  │   └─────────────┘  └──────────────────────────┘   │
│  └────────┘                                                      │
│       ↕                                                          │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │              DATA LAYER (SQLite via sql.js)              │   │
│  │  Conversations · Messages · User Memory · Files · Prefs   │   │
│  └──────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
```

**Key design decisions:**
- Worker Thread isolation for LLM inference — the UI never blocks during generation
- Repository Pattern for all database access — clean, testable data layer
- Unified `IAIRuntime` interface — add new engines without touching the UI
- Lazy MCP initialization — web search spins up only when first needed
- Proactive pre-warm — `SystemScanner` fires during startup idle time

---

## Tech Stack

<details>
<summary><b>Frontend</b></summary>

| Technology | Version | Purpose |
|-----------|---------|---------|
| React | 18.3 | UI framework |
| TypeScript | 5.8 | Type safety |
| Vite | 5.4 | Build tool + HMR |
| Tailwind CSS | 3.4 | Styling |
| Shadcn/UI | latest | Component library |
| Zustand | 5.0 | State management |
| Framer Motion | 12.x | Animations |
| React Router | 6.x | Routing |
| TanStack Query | 5.x | Server state |

</details>

<details>
<summary><b>Backend (Electron Main)</b></summary>

| Technology | Version | Purpose |
|-----------|---------|---------|
| Electron | 39 | Desktop runtime |
| TypeScript | 5.3 | Type safety |
| node-llama-cpp | 3.18 | GGUF inference engine |
| sql.js | 1.13 | SQLite adapter |
| systeminformation | 5.31 | Hardware probing |
| electron-updater | 6.6 | Auto-updates |
| Axios | 1.13 | HTTP client |
| uuid | 13 | Unique IDs |

</details>

<details>
<summary><b>AI Engines</b></summary>

| Engine | Backend | Acceleration | Models |
|--------|---------|-------------|--------|
| Llama-cpp | node-llama-cpp | Metal / CUDA / CPU | Any .gguf file |
| Ollama | HTTP API | Metal / CUDA / CPU | All Ollama models |
| OpenAI | REST | Cloud | GPT-4, GPT-4o, o1... |
| Groq | REST | Cloud (ultra-fast) | Llama, Mixtral... |
| Gemini | REST | Cloud | Gemini 1.5, 2.0... |
| Perplexity | REST | Cloud | Sonar models |

</details>

---

## Project Structure

```
SovereignAi/
├── nexus-electron/              # Electron main process
│   ├── src/
│   │   ├── main.ts             # App lifecycle entry point
│   │   ├── preload.ts          # Secure IPC bridge
│   │   ├── ipc/               # 17 IPC handler modules
│   │   ├── services/
│   │   │   ├── ai-runtime/    # RuntimeManager + engine implementations
│   │   │   ├── MCPLifecycleManager.ts
│   │   │   ├── SystemScanner.ts
│   │   │   ├── ModelScanner.ts
│   │   │   └── ...
│   │   ├── database/
│   │   │   ├── repositories/  # 12 repository classes
│   │   │   └── migrations/    # Versioned SQL migrations
│   │   └── workers/
│   │       └── inference.worker.ts  # Isolated LLM thread
│   ├── electron-builder.yml    # Multi-platform packaging config
│   └── package.json
│
├── nexus-frontend/              # React/Vite renderer
│   ├── src/
│   │   ├── components/
│   │   │   ├── chat/          # 20+ chat components
│   │   │   └── ui/            # Shadcn component library
│   │   ├── hooks/             # Custom React hooks
│   │   ├── stores/            # Zustand state stores
│   │   ├── services/          # API/IPC service layer
│   │   └── pages/             # Route pages
│   └── package.json
│
├── Docs/                        # 60+ architecture & feature docs
├── build-macos.sh
├── build-windows.bat
└── build-linux.sh
```

---

## Contributing

We actively welcome contributions from the community. Every PR, issue, and idea helps make Nexus better for everyone.

### Ways to Contribute

| Type | How |
|------|-----|
| Bug reports | [Open an issue](https://github.com/Tussle-Digital/NexusAI_Personal/issues/new?template=bug_report.md) |
| Feature requests | [Open an issue](https://github.com/Tussle-Digital/NexusAI_Personal/issues/new?template=feature_request.md) |
| Code contributions | Fork → branch → PR (see below) |
| Documentation | Edit any `.md` file and open a PR |
| Model engine integrations | Open an issue to discuss first |
| Translations | Help us localize the UI |

### Development Workflow

```bash
# 1. Fork and clone
git clone https://github.com/YOUR_USERNAME/NexusAI_Personal.git

# 2. Create a feature branch
git checkout -b feat/your-feature-name

# 3. Install dependencies
cd nexus-electron && npm install
cd ../nexus-frontend && npm install

# 4. Run in dev mode
cd nexus-electron && npm run dev

# 5. Make your changes
# 6. Test locally across platforms if possible

# 7. Commit with a clear message
git commit -m "feat: add llama.cpp quantization selector"

# 8. Push and open a PR
git push origin feat/your-feature-name
```

### Commit Message Convention

We follow [Conventional Commits](https://www.conventionalcommits.org/):

```
feat:     New feature
fix:      Bug fix
docs:     Documentation only
refactor: Code change that neither fixes a bug nor adds a feature
perf:     Performance improvement
test:     Adding missing tests
chore:    Build process or auxiliary tool changes
```

### Good First Issues

Look for issues tagged [`good first issue`](https://github.com/Tussle-Digital/NexusAI_Personal/issues?q=is%3Aopen+is%3Aissue+label%3A%22good+first+issue%22) — these are intentionally scoped to be approachable for new contributors.

### Adding a New AI Engine

Nexus uses a clean `IAIRuntime` interface. To add a new engine:

1. Create `nexus-electron/src/services/ai-runtime/YourRuntime.ts` implementing `IAIRuntime`
2. Register it in `RuntimeManager.ts`
3. Add routing logic in `ollama.handlers.ts` (model prefix detection)
4. Add the model source prefix in `preload.ts`

The UI requires zero changes — the abstraction handles it all.

---

## Roadmap

### Active Development
- [ ] Plugin / extension system for community model engines
- [ ] Image generation support (Stable Diffusion, Flux via local inference)
- [ ] Voice input & text-to-speech output
- [ ] Advanced user memory with graph-based knowledge representation
- [ ] RAG (Retrieval-Augmented Generation) with local document indexing
- [ ] Custom agent workflows (chain-of-thought, tool use)

### Planned
- [ ] Mobile companion app (iOS / Android) with sync
- [ ] Whisper integration for local speech-to-text
- [ ] OpenAI-compatible API server mode (use Nexus as a local API endpoint)
- [ ] Python plugin runtime for custom tools
- [ ] Multi-user workspace mode

### Shipped
- [x] GGUF inference via Llama-cpp (Metal + CUDA)
- [x] Ollama multi-model support
- [x] Cloud API fallbacks (OpenAI, Groq, Gemini, Perplexity)
- [x] Real-time streaming chat
- [x] Multi-model compare mode
- [x] Web search via MCP (DuckDuckGo)
- [x] Persistent user AI memory
- [x] Auto-update system (GitHub Releases)
- [x] File attachments (PDF, DOCX, XLSX, CSV, TXT)
- [x] Saved prompts with slash commands
- [x] Context window management (smart + custom)
- [x] Code signing & notarization (macOS)
- [x] Multi-platform builds (macOS, Windows, Linux)
- [x] Hardware acceleration detection (Metal, CUDA)
- [x] Proactive model pre-warming pipeline

---

## Hardware Support

| Platform | CPU | GPU Acceleration | Notes |
|---------|-----|-----------------|-------|
| macOS (Apple Silicon) | ARM64 | Metal ✅ | Best performance |
| macOS (Intel) | x64 | None / eGPU | Supported |
| Windows | x64 / ARM64 | CUDA (NVIDIA) ✅ | RTX recommended |
| Linux | x64 | CUDA (NVIDIA) ✅ | AppImage or .deb |

**Minimum specs:** 8GB RAM, 10GB free disk (for models)  
**Recommended:** 16GB+ RAM, Apple Silicon M1+ or NVIDIA RTX GPU

---

## Building from Source

### macOS

```bash
cd nexus-electron

# Install dependencies
npm install

# Rebuild native modules for Electron
npm run rebuild

# Development
npm run dev

# Production DMG (universal)
npm run build:mac
```

### Windows

```bash
cd nexus-electron

npm install
npm run rebuild

# Development
npm run dev

# Production installer
npm run build:win:x64      # 64-bit
npm run build:win:arm64    # ARM64 (Snapdragon X / Qualcomm)
npm run build:win:universal # Both architectures
```

### Linux

```bash
cd nexus-electron

npm install
npm run rebuild

# Development
npm run dev

# Production
npm run build:linux   # AppImage + .deb
```

---

## Security

Nexus is designed privacy-first:

- **No mandatory cloud dependency** — all local inference runs 100% offline
- **Secure IPC bridge** — Electron `contextBridge` limits renderer access to main process
- **Encrypted API keys** — External API keys stored encrypted in local SQLite
- **No telemetry** — Zero analytics, zero crash reporting by default
- **Session-only JWTs** — Auth tokens expire after 90 days; stored locally
- **File path validation** — Input sanitization prevents directory traversal

Found a security issue? Please email us privately before opening a public issue.

---

## License

Distributed under the **ISC License**. See [`LICENSE`](LICENSE) for full text.

---

## Acknowledgements

Nexus stands on the shoulders of giants:

- [**node-llama-cpp**](https://github.com/withcatai/node-llama-cpp) — The fastest Node.js binding for llama.cpp
- [**Ollama**](https://ollama.ai) — Local model management made simple
- [**Electron**](https://electronjs.org) — Cross-platform desktop framework
- [**shadcn/ui**](https://ui.shadcn.com) — Beautiful, accessible React components
- [**llama.cpp**](https://github.com/ggerganov/llama.cpp) — The engine powering local inference
- [**Model Context Protocol**](https://modelcontextprotocol.io) — Standardized tool integration for AI

---

<div align="center">

**If Nexus saves you from feeding your data to the cloud, give it a ⭐**

Built with privacy and performance in mind.  
[**GitHub**](https://github.com/Tussle-Digital/NexusAI_Personal) · [**Issues**](https://github.com/Tussle-Digital/NexusAI_Personal/issues) · [**Releases**](https://github.com/Tussle-Digital/NexusAI_Personal/releases)

</div>
