export type RuntimeWorkerCommand =
  | LoadModelCommand
  | ChatCommand
  | AbortCommand
  | UnloadCommand
  | HealthCommand
  | SystemInfoCommand;

export type RuntimeWorkerEvent =
  | RuntimeWorkerReadyEvent
  | RuntimeWorkerWarmEvent
  | RuntimeWorkerResultEvent
  | RuntimeWorkerChunkEvent
  | RuntimeWorkerDoneEvent
  | RuntimeWorkerErrorEvent
  | RuntimeWorkerHealthEvent
  | RuntimeWorkerSystemInfoEvent;

export interface LoadModelCommand {
  type: 'load';
  requestId: string;
  modelPath: string;
  options?: {
    contextSize?: number;
    gpuLayers?: number;
    threads?: number;
    batchSize?: number;
  };
}

export interface ChatCommand {
  type: 'chat';
  requestId: string;
  channelId: string;
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
  options?: {
    temperature?: number;
    maxTokens?: number;
  };
}

export interface AbortCommand {
  type: 'abort';
  requestId: string;
  channelId: string;
}

export interface UnloadCommand {
  type: 'unload';
  requestId: string;
}

export interface HealthCommand {
  type: 'health';
  requestId: string;
}

export interface SystemInfoCommand {
  type: 'systemInfo';
  requestId: string;
}

export interface RuntimeWorkerReadyEvent {
  type: 'ready';
}

export interface RuntimeWorkerWarmEvent {
  type: 'warm';
}

export interface RuntimeWorkerResultEvent {
  type: 'result';
  requestId: string;
  success: boolean;
  data?: any;
}

export interface RuntimeWorkerChunkEvent {
  type: 'chunk';
  channelId: string;
  content: string;
}

export interface RuntimeWorkerDoneEvent {
  type: 'done';
  channelId: string;
  stats?: {
    promptTokens?: number;
    completionTokens?: number;
    totalDurationMs?: number;
  };
}

export interface RuntimeWorkerErrorEvent {
  type: 'error';
  requestId?: string;
  channelId?: string;
  message: string;
  code?: string;
}

export interface RuntimeWorkerHealthEvent {
  type: 'health';
  requestId: string;
  data: {
    loadedModelPath: string | null;
    activeChannels: string[];
    freeMemoryBytes: number;
    totalMemoryBytes: number;
  };
}

export interface RuntimeWorkerSystemInfoEvent {
  type: 'systemInfo';
  requestId: string;
  data: {
    cpuScale?: number;
    hasGpu: boolean;
    gpuType: string;
    isArm?: boolean;
    systemInfo?: string;
  };
}
