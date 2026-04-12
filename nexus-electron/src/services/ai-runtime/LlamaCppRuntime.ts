import { BrowserWindow } from 'electron';
import { OllamaChatRequest, OllamaGenerateRequest } from '../OllamaService';

function safeSend(window: BrowserWindow, channel: string, payload: any): void {
  try {
    if (!window || window.isDestroyed() || !window.webContents || window.webContents.isDestroyed()) return;
    window.webContents.send(channel, payload);
  } catch { /* window destroyed mid-stream */ }
}
import { modelScanner } from '../ModelScanner';
import { mcpService } from '../MCPService';
import { buildUnifiedWebSearchPrompt, extractSearchResultsFromMCP } from '../webSearchContextBuilder';
import { WorkerBridge } from './WorkerBridge';
import { ChatStreamCallbacks, IAIRuntime, PullModelInput, RuntimeAvailability, WebSearchChatCallbacks } from './IAIRuntime';
import { ModelValidator } from './ModelValidator';
import { SystemScanner } from './SystemScanner';
import { RuntimeConfigEngine } from './RuntimeConfigEngine';

export class LlamaCppRuntime implements IAIRuntime {
  readonly runtimeId = 'llama-cpp' as const;
  private readonly workerBridge: WorkerBridge;
  private readonly validator: ModelValidator;
  private readonly scanner: SystemScanner;
  private readonly configEngine: RuntimeConfigEngine;
  private loadedModelPath: string | null = null;
  private loadModelPromise: Promise<void> | null = null;
  private cachedConfig: any = null;

  constructor() {
    this.workerBridge = new WorkerBridge();
    this.validator = new ModelValidator();
    this.scanner = new SystemScanner();
    this.configEngine = new RuntimeConfigEngine();
  }

  /**
   * Senior SDE Optimization: Eager Initialization
   * This handles background model loading if configured.
   */
  async initialize(): Promise<void> {
    try {
      const configManager = (await import('../ConfigManager')).default.getInstance();
      const appConfig = configManager.getConfig();

      // 1. Eagerly probe hardware to warm up SystemScanner cache (FAULT TOLERANT)
      let systemInfo;
      try {
        console.log('[LlamaCppRuntime] 🌡️ Pre-warming system metrics...');
        systemInfo = await this.scanner.scan();
      } catch (scanError) {
        console.warn('[LlamaCppRuntime] ⚠️ Hardware probing failed, using defaults:', scanError);
        systemInfo = {
          cpuCores: 4,
          cpuUsage: 0,
          arch: process.arch,
          totalRAM: 8 * 1024 * 1024 * 1024,
          freeRAM: 4 * 1024 * 1024 * 1024,
          ramUsage: 50,
          gpuAvailable: false,
          freeDisk: 50 * 1024 * 1024 * 1024,
          platform: process.platform
        };
      }

      if (!appConfig.models.backgroundModelLoading) {
        console.log('[LlamaCppRuntime] Background loading disabled by user.');
        return;
      }

      // 2. Identify target model for pre-loading
      const models = modelScanner.scan();
      if (models.length === 0) return;

      const targetModel = appConfig.models.defaultModel 
        ? models.find(m => m.name === appConfig.models.defaultModel)
        : models[0]; // Fallback to first available model

      if (!targetModel) return;

      console.log(`[LlamaCppRuntime] 🚀 Background pre-loading model: ${targetModel.name}`);
      
      // 3. Trigger background load without awaiting it here
      this.loadModelPromise = (async () => {
        try {
          const validation = this.validator.validate(targetModel.path);
          if (!validation.valid) return;

          const decision = this.configEngine.generate(systemInfo as any, validation.size!);
          this.cachedConfig = decision.config;
          
          await this.workerBridge.loadModel(targetModel.path, this.cachedConfig);
          this.loadedModelPath = targetModel.path;
          console.log(`[LlamaCppRuntime] ✅ Background load complete: ${targetModel.name}`);
        } catch (err) {
          console.error('[LlamaCppRuntime] Background pre-load failed:', err);
        } finally {
          this.loadModelPromise = null;
        }
      })();
    } catch (criticalError) {
      console.error('[LlamaCppRuntime] ❌ Critical initialization error:', criticalError);
    }
  }

  async checkAvailability(): Promise<RuntimeAvailability> {
    const models = modelScanner.scan();
    return {
      installed: true,
      running: true,
      available: models.length > 0,
      version: 'node-llama-cpp',
      message: models.length > 0
        ? undefined
        : `No GGUF models found in ${modelScanner.getModelsDir()}`
    };
  }

  async listModels() {
    return modelScanner.scan();
  }

  async getSystemInfo() {
    return this.workerBridge.getSystemInfo();
  }

  async modelInfo(modelName: string) {
    return modelScanner.getModelInfo(modelName);
  }

  async pullModel(
    model: PullModelInput,
    window: BrowserWindow,
    channelId: string,
    _processTracker?: Map<string, any>
  ): Promise<void> {
    await modelScanner.pullModel(model, window, channelId);
  }

  async deleteModel(modelName: string): Promise<void> {
    const targetPath = modelScanner.resolveModelPath(modelName);
    if (!targetPath) {
      throw new Error(`Model not found: ${modelName}`);
    }

    if (this.loadedModelPath === targetPath) {
      await this.workerBridge.unloadModel();
      this.loadedModelPath = null;
    }

    modelScanner.deleteModel(modelName);
  }

  async chatStream(
    request: OllamaChatRequest,
    window: BrowserWindow,
    channelId: string,
    callbacks?: ChatStreamCallbacks
  ): Promise<void> {
    // AWAIT BACKGROUND LOAD if it matches the requested model
    const modelPath = modelScanner.resolveModelPath(request.model);
    if (!modelPath) {
      throw new Error(`Model not found: ${request.model}`);
    }

    if (this.loadModelPromise && this.loadedModelPath === modelPath) {
      console.log(`[LlamaCppRuntime] ⏳ Waiting for background load of ${request.model} to finish...`);
      await this.loadModelPromise;
    }

    if (this.loadedModelPath !== modelPath) {
      // If we are currently loading something else, wait for it or abort? 
      // For simplicity, we just trigger a new sequential load.
      if (this.loadModelPromise) await this.loadModelPromise;

      console.log(`[LlamaCppRuntime] 🔄 Switching model to ${request.model}`);
      
      const validation = this.validator.validate(modelPath);
      if (!validation.valid) throw new Error(`Model validation failed: ${validation.errors.join(', ')}`);

      const systemInfo = await this.scanner.scan();
      const decision = this.configEngine.generate(systemInfo, validation.size!);
      const config = decision.config;
      
      if (request.options?.num_ctx) config.contextSize = request.options.num_ctx;

      if (this.loadedModelPath) await this.workerBridge.unloadModel();
      
      await this.workerBridge.loadModel(modelPath, config);
      this.loadedModelPath = modelPath;
      this.cachedConfig = config;
    }

    let fullText = '';
    await this.workerBridge.chat(
      channelId,
      request.messages,
      {
        temperature: request.options?.temperature,
        maxTokens: request.options?.max_tokens // Map max_tokens to worker's maxTokens
      },
      {
        onChunk: chunk => {
          fullText += chunk;
          callbacks?.onChunk?.(chunk, fullText);
          safeSend(window, `ollama:stream:${channelId}`, {
            role: 'assistant',
            content: chunk
          });
        },
        onDone: stats => {
          const donePayload = {
            type: 'done',
            status: 'done',
            content: fullText,
            tokens: stats?.completionTokens || 0
          };
          callbacks?.onComplete?.(donePayload);
          // Explicitly ensure the assistant role is sent with full content on done if needed
          safeSend(window, `ollama:stream:${channelId}`, donePayload);
        },
        onError: error => {
          callbacks?.onError?.(error);
          safeSend(window, `ollama:stream:${channelId}`, {
            role: 'error',
            content: error,
            isError: true
          });
        }
      }
    );
  }

  async streamChatWithWebSearch(
    request: OllamaChatRequest,
    window: BrowserWindow,
    channelId: string,
    enableWebSearch: boolean = false,
    callbacks?: WebSearchChatCallbacks
  ): Promise<void> {
    let contextInjectedMessages = [...request.messages];

    if (enableWebSearch && request.messages.length > 0) {
      try {
        const lastMsg = request.messages[request.messages.length - 1];

        if (lastMsg.role === 'user') {
          safeSend(window, `ollama:stream:${channelId}`, {
            type: 'status',
            content: 'Searching web...',
            status: 'searching'
          });

          const searchResults = await mcpService.search({
            query: lastMsg.content,
            maxResults: 5
          });

          const webSearchContext = extractSearchResultsFromMCP(searchResults);

          safeSend(window, `ollama:stream:${channelId}`, {
            type: 'search_results',
            data: webSearchContext
          });

          safeSend(window, `ollama:stream:${channelId}`, {
            type: 'status',
            content: `Found ${webSearchContext.resultCount} results. Generating answer...`,
            status: 'complete'
          });

          callbacks?.onSearch?.(webSearchContext);

          const unifiedSystemPrompt = buildUnifiedWebSearchPrompt({
            userQuery: lastMsg.content,
            searchContext: webSearchContext
          });

          contextInjectedMessages = contextInjectedMessages.filter(m => m.role !== 'system');
          contextInjectedMessages.unshift({ role: 'system', content: unifiedSystemPrompt });
        }
      } catch (error) {
        safeSend(window, `ollama:stream:${channelId}`, {
          type: 'status',
          content: 'Web search failed, responding with local model knowledge...',
          status: 'error'
        });
      }
    }

    await this.chatStream(
      {
        ...request,
        messages: contextInjectedMessages
      },
      window,
      channelId,
      callbacks
    );
  }

  async generateStream(
    request: OllamaGenerateRequest,
    window: BrowserWindow,
    channelId: string
  ): Promise<void> {
    const messages: OllamaChatRequest['messages'] = [];

    if (request.system) {
      messages.push({ role: 'system', content: request.system });
    }

    messages.push({ role: 'user', content: request.prompt });

    await this.chatStream(
      {
        model: request.model,
        messages,
        stream: true,
        options: request.options
      },
      window,
      channelId
    );
  }

  async dispose(): Promise<void> {
    await this.workerBridge.dispose();
    this.loadedModelPath = null;
  }
}
