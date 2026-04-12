# Nexus

**Nexus** is a high-performance, privacy-first desktop application designed to run multi-billion parameter LLMs directly on your local hardware. It's built for those who refuse to choose between the intelligence of modern AI and the absolute sovereignty of their data.

No cloud. No telemetry. No surveillance. Just raw inference on your silicon.

---

## 🌩️ The Problem: The "Privacy Tax"
Modern AI faces a massive dilemma. If you want high-tier intelligence, you usually have to pay a "Privacy Tax"—streaming your most sensitive thoughts, code, and data to a cloud provider's server. 

Local LLMs exist, but they are often:
1.  **Painfully Slow**: Cold starts and unoptimized memory management make them feel "clunky."
2.  **Disconnected**: They lack the real-time web context that makes cloud models so useful.
3.  **Complex**: Managing GGUF weights, CUDA/Metal drivers, and inference workers is a part-time job.

**Nexus** was built to kill these problems.

---

## 🔥 The Hacks: How we made Local AI "Snappy"

Most local AI apps start loading the model *after* you hit enter. That's a 3–5 second penalty every time. We fixed that with a few engineering "hacks":

### 1. The "Snappy AI" Pre-warm Pipeline
Nexus doesn't wait for you. During the idle startup phase, it probes your system (`SystemScanner`) to map out your VRAM, CPU cores, and instruction sets. It then proactively:
- **Eagerly loads native libraries** into isolated worker threads.
- **Speculatively pre-warms** the most likely model into memory.
By the time you finish typing your first prompt, the engine is already at a "hot" state.

### 2. Multi-Threaded Inference Workers
We offload the heavy lifting (`node-llama-cpp`) to dedicated Node.js Worker Threads. This keeps the Electron Main process and the React UI perfectly fluid at 60FPS, even when the model is saturating your GPU.

### 3. MCP context Injection (Web Search)
We integrated the **Model Context Protocol (MCP)** to give air-gapped models "eyes" on the live web. Nexus manages local MCP servers that retrieve real-time data, which is then dynamically injected into the model's context window. You get the intelligence of a web-connected model without your data ever leaving the machine.

---

## 🏗️ Architecture for Engineers

Nexus is built on a **Decoupled Bridge Architecture**:

- **The UI (React/Vite)**: A clean, high-fidelity interface for interaction.
- **The Orchestrator (Electron Main)**: Manages lifecycle, security, and the typed IPC bridge.
- **The Runtimes (Bridge Pattern)**: A unified interface that routes requests across:
    - **Llama-cpp**: Direct GGUF execution for maximum silicon performance.
    - **Ollama**: Seamless integration for those already in the Ollama ecosystem.
    - **Cloud API**: Optional, encrypted fallbacks for high-tier reasoning.
- **The Persistence (SQLite)**: A local-only SQL vault for session history and model indices.

---

## 🚀 Getting Started

### Prerequisites
- **macOS**: Apple Silicon (M1/M2/M3) is highly recommended for Metal acceleration.
- **Windows**: NVIDIA GPU with CUDA support recommended.
- **Linux**: Supported via standard GGUF CPU/GPU execution.

### Setup
```bash
# Clone the repository
git clone https://github.com/sahil-n06/NEXUS.git nexus
cd nexus/nexus-electron

# Install dependencies
npm install

# Rebuild native modules for your specific hardware
npm run rebuild

# Launch in developer mode
npm run dev
```

---

## 🛡️ Security & Privacy Audit
We believe in "Trust, but Verify."
- **Networking**: All external networking is disabled by default. Cloud fallbacks must be explicitly enabled and keyed.
- **Persistence**: Your database is a flat file on your disk. No hidden syncs.
- **Telemetry**: 0.0%. We don't want your data, and we've engineered the app so we *can't* see it even if we wanted to.

---

## 📜 License
This project is licensed under the [ISC License](LICENSE). 

Built with 🖤 for the Nexus community.
