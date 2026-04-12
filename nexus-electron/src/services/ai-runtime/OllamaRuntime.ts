import { BrowserWindow } from 'electron';
import ollamaService, { OllamaChatRequest, OllamaGenerateRequest } from '../OllamaService';
import { ChatStreamCallbacks, IAIRuntime, PullModelInput, RuntimeAvailability, WebSearchChatCallbacks } from './IAIRuntime';

export class OllamaRuntime implements IAIRuntime {
  readonly runtimeId = 'ollama' as const;

  async checkAvailability(): Promise<RuntimeAvailability> {
    const installCheck = await ollamaService.isInstalled();

    if (!installCheck.installed) {
      return {
        installed: false,
        running: false,
        available: false,
        version: null,
        message: 'Ollama is not installed. Please download from https://ollama.ai'
      };
    }

    let running = await ollamaService.isAvailable();

    // Preserve current behavior: auto-start service if installed but not running.
    if (!running) {
      const started = await ollamaService.startService();
      if (started) {
        await new Promise(resolve => setTimeout(resolve, 3000));
        running = await ollamaService.isAvailable();
      }
    }

    return {
      installed: true,
      running,
      available: running,
      version: installCheck.version
    };
  }

  async listModels() {
    return ollamaService.listModels();
  }

  async getSystemInfo() {
    return {
      hasGpu: true,
      gpuType: 'unknown (managed by Ollama)',
      systemInfo: 'Controlled by Ollama daemon'
    };
  }

  async modelInfo(modelName: string) {
    return ollamaService.showModelInfo(modelName);
  }

  async pullModel(
    model: PullModelInput,
    window: BrowserWindow,
    channelId: string,
    processTracker?: Map<string, any>
  ): Promise<void> {
    const modelName = typeof model === 'string' ? model : model.modelName;
    return ollamaService.pullModel(modelName, window, channelId, processTracker);
  }

  async deleteModel(modelName: string): Promise<void> {
    return ollamaService.deleteModel(modelName);
  }

  async chatStream(
    request: OllamaChatRequest,
    window: BrowserWindow,
    channelId: string,
    callbacks?: ChatStreamCallbacks
  ): Promise<void> {
    return ollamaService.chatStream(request, window, channelId, callbacks);
  }

  async streamChatWithWebSearch(
    request: OllamaChatRequest,
    window: BrowserWindow,
    channelId: string,
    enableWebSearch: boolean = false,
    callbacks?: WebSearchChatCallbacks
  ): Promise<void> {
    return ollamaService.streamChatWithWebSearch(request, window, channelId, enableWebSearch, callbacks);
  }

  async generateStream(
    request: OllamaGenerateRequest,
    window: BrowserWindow,
    channelId: string
  ): Promise<void> {
    return ollamaService.generateStream(request, window, channelId);
  }

  async dispose(): Promise<void> {
    // No persistent resources to release for HTTP-backed Ollama runtime.
  }
}
