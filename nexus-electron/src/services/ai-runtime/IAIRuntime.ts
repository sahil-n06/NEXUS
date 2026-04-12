import { BrowserWindow } from 'electron';
import { OllamaChatRequest, OllamaGenerateRequest, OllamaModel } from '../OllamaService';

export interface RuntimeAvailability {
  installed: boolean;
  running: boolean;
  available: boolean;
  version: string | null;
  message?: string;
}

export interface ChatStreamCallbacks {
  onChunk?: (content: string, fullText: string) => void;
  onComplete?: (data: any) => void;
  onError?: (error: string) => void;
}

export interface WebSearchChatCallbacks extends ChatStreamCallbacks {
  onSearch?: (context: any) => void;
}

export type PullModelInput = string | { modelName: string; url?: string };

export interface IAIRuntime {
  readonly runtimeId: 'ollama' | 'llama-cpp';
  initialize?(): Promise<void>;

  checkAvailability(): Promise<RuntimeAvailability>;
  listModels(): Promise<OllamaModel[]>;
  getSystemInfo(): Promise<any>;
  modelInfo(modelName: string): Promise<any>;
  pullModel(
    model: PullModelInput,
    window: BrowserWindow,
    channelId: string,
    processTracker?: Map<string, any>
  ): Promise<void>;
  deleteModel(modelName: string): Promise<void>;
  chatStream(
    request: OllamaChatRequest,
    window: BrowserWindow,
    channelId: string,
    callbacks?: ChatStreamCallbacks
  ): Promise<void>;
  streamChatWithWebSearch(
    request: OllamaChatRequest,
    window: BrowserWindow,
    channelId: string,
    enableWebSearch?: boolean,
    callbacks?: WebSearchChatCallbacks
  ): Promise<void>;
  generateStream(
    request: OllamaGenerateRequest,
    window: BrowserWindow,
    channelId: string
  ): Promise<void>;
  dispose(): Promise<void>;
}
