import { BrowserWindow } from 'electron';
import { OllamaChatRequest, OllamaGenerateRequest } from '../OllamaService';
import { ChatStreamCallbacks, IAIRuntime, PullModelInput, WebSearchChatCallbacks } from './IAIRuntime';
import { OllamaRuntime } from './OllamaRuntime';
import { LlamaCppRuntime } from './LlamaCppRuntime';

export class RuntimeManager {
  private static instance: RuntimeManager | null = null;
  private readonly runtimes: Record<string, IAIRuntime>;
  private activeRuntimeId: 'ollama' | 'llama-cpp' = 'ollama';

  private constructor() {
    this.runtimes = {
      'llama-cpp': new LlamaCppRuntime(),
      ollama: new OllamaRuntime()
    };

    // Primary Runtime: node-llama-cpp (Local GGUF)
    // Ollama is an optional secondary engine, not a silent fallback.
    this.activeRuntimeId = 'llama-cpp';
  }

  static getInstance(): RuntimeManager {
    if (!RuntimeManager.instance) {
      RuntimeManager.instance = new RuntimeManager();
    }
    return RuntimeManager.instance;
  }

  /**
   * Orchestrate background initialization for all runtimes.
   */
  async initialize(): Promise<void> {
    console.log('[RuntimeManager] Initializing AI runtimes...');
    const initPromises = Object.values(this.runtimes)
      .filter(r => typeof r.initialize === 'function')
      .map(r => r.initialize!());
    
    await Promise.all(initPromises);
  }

  async setActiveRuntime(runtimeId: 'ollama' | 'llama-cpp'): Promise<void> {
    if (!this.runtimes[runtimeId]) {
      throw new Error(`Runtime not registered: ${runtimeId}`);
    }

    if (this.activeRuntimeId !== runtimeId) {
      await this.runtimes[this.activeRuntimeId].dispose();
    }

    this.activeRuntimeId = runtimeId;
  }

  getActiveRuntime(): IAIRuntime {
    return this.runtimes[this.activeRuntimeId];
  }

  getActiveRuntimeId(): 'ollama' | 'llama-cpp' {
    return this.activeRuntimeId;
  }

  private async getRuntimeForOperation(): Promise<IAIRuntime> {
    // No more silent fallback to Ollama. 
    // We use the runtime explicitly selected by the user (defaulting to llama-cpp).
    return this.getActiveRuntime();
  }

  async checkAvailability() {
    const runtime = await this.getRuntimeForOperation();
    return runtime.checkAvailability();
  }

  async listModels() {
    const runtime = await this.getRuntimeForOperation();
    return runtime.listModels();
  }

  async modelInfo(modelName: string) {
    const runtime = await this.getRuntimeForOperation();
    return runtime.modelInfo(modelName);
  }

  async pullModel(
    model: PullModelInput,
    window: BrowserWindow,
    channelId: string,
    processTracker?: Map<string, any>
  ) {
    const runtime = await this.getRuntimeForOperation();
    return runtime.pullModel(model, window, channelId, processTracker);
  }

  async deleteModel(modelName: string) {
    const runtime = await this.getRuntimeForOperation();
    return runtime.deleteModel(modelName);
  }

  async chatStream(
    request: OllamaChatRequest,
    window: BrowserWindow,
    channelId: string,
    callbacks?: ChatStreamCallbacks
  ) {
    const runtime = await this.getRuntimeForOperation();
    return runtime.chatStream(request, window, channelId, callbacks);
  }

  async chatWithLlamaCpp(
    request: OllamaChatRequest,
    window: BrowserWindow,
    channelId: string,
    callbacks?: ChatStreamCallbacks
  ) {
    await this.setActiveRuntime('llama-cpp');
    return this.runtimes['llama-cpp'].chatStream(request, window, channelId, callbacks);
  }

  async chatWithOllama(
    request: OllamaChatRequest,
    window: BrowserWindow,
    channelId: string,
    callbacks?: ChatStreamCallbacks
  ) {
    await this.setActiveRuntime('ollama');
    return this.runtimes.ollama.chatStream(request, window, channelId, callbacks);
  }

  async streamChatWithWebSearch(
    request: OllamaChatRequest,
    window: BrowserWindow,
    channelId: string,
    enableWebSearch: boolean = false,
    callbacks?: WebSearchChatCallbacks
  ) {
    const runtime = await this.getRuntimeForOperation();
    return runtime.streamChatWithWebSearch(
      request,
      window,
      channelId,
      enableWebSearch,
      callbacks
    );
  }

  async generateStream(
    request: OllamaGenerateRequest,
    window: BrowserWindow,
    channelId: string
  ) {
    const runtime = await this.getRuntimeForOperation();
    return runtime.generateStream(request, window, channelId);
  }

  async dispose() {
    return this.getActiveRuntime().dispose();
  }
}

export const runtimeManager = RuntimeManager.getInstance();
