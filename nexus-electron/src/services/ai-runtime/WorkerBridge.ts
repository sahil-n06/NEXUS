import path from 'path';
import { Worker } from 'worker_threads';
import {
  RuntimeWorkerCommand,
  RuntimeWorkerEvent,
  RuntimeWorkerResultEvent,
  RuntimeWorkerHealthEvent,
  RuntimeWorkerErrorEvent,
  RuntimeWorkerChunkEvent,
  RuntimeWorkerDoneEvent,
  RuntimeWorkerSystemInfoEvent
} from './workerProtocol';

export interface WorkerBridgeOptions {
  workerScriptPath?: string;
  maxOperationTimeoutMs?: number;
}

interface PendingRequest {
  resolve: (value: any) => void;
  reject: (error: Error) => void;
  timeout: NodeJS.Timeout;
}

export class WorkerBridge {
  private worker: Worker | null = null;
  private readonly workerScriptPath: string;
  private readonly maxOperationTimeoutMs: number;
  private readonly pending = new Map<string, PendingRequest>();
  private readonly activeChannels = new Set<string>();

  constructor(options: WorkerBridgeOptions = {}) {
    this.workerScriptPath = options.workerScriptPath
      || path.join(__dirname, '..', '..', 'workers', 'inference.worker.js');
    this.maxOperationTimeoutMs = options.maxOperationTimeoutMs || 120000;
  }

  async ensureStarted(): Promise<void> {
    if (this.worker) {
      return;
    }

    this.worker = new Worker(this.workerScriptPath);

    this.worker.on('message', this.handleMessage);
    this.worker.on('error', this.handleWorkerError);
    this.worker.on('exit', this.handleWorkerExit);

    // Worker sends a fire-and-forget "ready" event. Do not block startup on it.
  }

  async loadModel(modelPath: string, options?: { 
    contextSize?: number; 
    gpuLayers?: number;
    threads?: number;
    batchSize?: number;
  }): Promise<void> {
    await this.ensureStarted();
    await this.sendRequest<void>({
      type: 'load',
      requestId: this.newRequestId(),
      modelPath,
      options
    });
  }

  async unloadModel(): Promise<void> {
    if (!this.worker) {
      return;
    }

    await this.sendRequest<void>({
      type: 'unload',
      requestId: this.newRequestId()
    });

    this.activeChannels.clear();
  }

  async abort(channelId: string): Promise<void> {
    if (!this.worker) {
      return;
    }

    await this.sendRequest<void>({
      type: 'abort',
      requestId: this.newRequestId(),
      channelId
    });

    this.activeChannels.delete(channelId);
  }

  async chat(
    channelId: string,
    messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
    options: { temperature?: number; maxTokens?: number } | undefined,
    callbacks?: {
      onChunk?: (text: string) => void;
      onDone?: (stats?: RuntimeWorkerDoneEvent['stats']) => void;
      onError?: (error: string) => void;
    }
  ): Promise<void> {
    await this.ensureStarted();

    this.activeChannels.add(channelId);

    let streamTimeout: NodeJS.Timeout | null = null;

    const resetHeartbeat = () => {
      if (streamTimeout) {
        clearTimeout(streamTimeout);
      }
      streamTimeout = setTimeout(() => {
        callbacks?.onError?.('Stream timeout: No response from model for 2 minutes');
        cleanup();
      }, 120000); // 2 minute inactivity timeout
    };

    const cleanup = () => {
      if (streamTimeout) {
        clearTimeout(streamTimeout);
        streamTimeout = null;
      }
      this.activeChannels.delete(channelId);
      this.offChunkListener(channelId, onChunkListener);
      this.offDoneListener(channelId, onDoneListener);
      this.offChannelErrorListener(channelId, onErrorListener);
    };

    const onChunkListener = (event: RuntimeWorkerChunkEvent) => {
      resetHeartbeat();
      callbacks?.onChunk?.(event.content);
    };

    const onDoneListener = (event: RuntimeWorkerDoneEvent) => {
      cleanup();
      callbacks?.onDone?.(event.stats);
    };

    const onErrorListener = (event: RuntimeWorkerErrorEvent) => {
      cleanup();
      callbacks?.onError?.(event.message);
    };

    this.onChunkListener(channelId, onChunkListener);
    this.onDoneListener(channelId, onDoneListener);
    this.onChannelErrorListener(channelId, onErrorListener);

    // Initial heartbeat start
    resetHeartbeat();

    try {
      this.worker?.postMessage({
        type: 'chat',
        requestId: this.newRequestId(),
        channelId,
        messages,
        options
      });
    } catch (error) {
      cleanup();
      throw error;
    }
  }

  async health(): Promise<RuntimeWorkerHealthEvent['data']> {
    await this.ensureStarted();
    return this.sendRequest<RuntimeWorkerHealthEvent['data']>({
      type: 'health',
      requestId: this.newRequestId()
    });
  }

  async getSystemInfo(): Promise<RuntimeWorkerSystemInfoEvent['data']> {
    await this.ensureStarted();
    return this.sendRequest<RuntimeWorkerSystemInfoEvent['data']>({
      type: 'systemInfo',
      requestId: this.newRequestId()
    });
  }

  async dispose(): Promise<void> {
    if (!this.worker) {
      return;
    }

    try {
      await this.unloadModel();
    } catch (error) {
      // Ignore unload failures during dispose.
    }

    await this.worker.terminate();
    this.worker = null;
    this.activeChannels.clear();

    for (const pending of this.pending.values()) {
      clearTimeout(pending.timeout);
      pending.reject(new Error('Worker disposed before request completion'));
    }
    this.pending.clear();
  }

  private async sendRequest<T>(command: RuntimeWorkerCommand): Promise<T> {
    if (!this.worker) {
      throw new Error('Worker is not started');
    }

    return new Promise<T>((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.pending.delete(command.requestId);
        reject(new Error(`Worker request timed out: ${command.type}`));
      }, this.maxOperationTimeoutMs);

      this.pending.set(command.requestId, {
        resolve,
        reject,
        timeout
      });

      this.worker?.postMessage(command);
    });
  }

  private readonly handleMessage = (event: RuntimeWorkerEvent): void => {
    if (event.type === 'result') {
      this.resolveResult(event);
      return;
    }

    if (event.type === 'health') {
      this.resolveHealth(event);
      return;
    }

    if (event.type === 'systemInfo') {
      this.resolveSystemInfo(event);
      return;
    }

    if (event.type === 'chunk') {
      this.emitChunk(event);
      return;
    }

    if (event.type === 'done') {
      this.emitDone(event);
      return;
    }

    if (event.type === 'error') {
      this.handleRuntimeError(event);
    }
  };

  private resolveResult(event: RuntimeWorkerResultEvent): void {
    const pending = this.pending.get(event.requestId);
    if (!pending) {
      return;
    }

    clearTimeout(pending.timeout);
    this.pending.delete(event.requestId);

    if (!event.success) {
      pending.reject(new Error(event.data?.message || 'Worker command failed'));
      return;
    }

    pending.resolve(event.data as never);
  }

  private resolveHealth(event: RuntimeWorkerHealthEvent): void {
    const pending = this.pending.get(event.requestId);
    if (!pending) {
      return;
    }

    clearTimeout(pending.timeout);
    this.pending.delete(event.requestId);
    pending.resolve(event.data as never);
  }

  private resolveSystemInfo(event: RuntimeWorkerSystemInfoEvent): void {
    const pending = this.pending.get(event.requestId);
    if (!pending) {
      return;
    }

    clearTimeout(pending.timeout);
    this.pending.delete(event.requestId);
    pending.resolve(event.data as never);
  }

  private handleRuntimeError(event: RuntimeWorkerErrorEvent): void {
    if (event.requestId) {
      const pending = this.pending.get(event.requestId);
      if (pending) {
        clearTimeout(pending.timeout);
        this.pending.delete(event.requestId);
        pending.reject(new Error(event.message));
        return;
      }
    }

    if (event.channelId) {
      this.emitChannelError(event.channelId, event);
      return;
    }
  }

  private readonly handleWorkerError = (error: Error): void => {
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timeout);
      pending.reject(error);
    }
    this.pending.clear();
  };

  private readonly handleWorkerExit = (code: number): void => {
    if (code !== 0) {
      this.handleWorkerError(new Error(`Inference worker exited with code ${code}`));
    }
    this.worker = null;
    this.activeChannels.clear();
  };

  private newRequestId(): string {
    return `req_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  }

  // Lightweight event bus for channel stream events.
  private readonly chunkListeners = new Map<string, Set<(event: RuntimeWorkerChunkEvent) => void>>();
  private readonly doneListeners = new Map<string, Set<(event: RuntimeWorkerDoneEvent) => void>>();
  private readonly errorListeners = new Map<string, Set<(event: RuntimeWorkerErrorEvent) => void>>();

  private onChunkListener(channelId: string, listener: (event: RuntimeWorkerChunkEvent) => void): void {
    const listeners = this.chunkListeners.get(channelId) || new Set();
    listeners.add(listener);
    this.chunkListeners.set(channelId, listeners);
  }

  private offChunkListener(channelId: string, listener: (event: RuntimeWorkerChunkEvent) => void): void {
    const listeners = this.chunkListeners.get(channelId);
    if (!listeners) {
      return;
    }
    listeners.delete(listener);
    if (listeners.size === 0) {
      this.chunkListeners.delete(channelId);
    }
  }

  private emitChunk(event: RuntimeWorkerChunkEvent): void {
    const listeners = this.chunkListeners.get(event.channelId);
    if (!listeners) {
      return;
    }
    for (const listener of listeners) {
      listener(event);
    }
  }

  private onDoneListener(channelId: string, listener: (event: RuntimeWorkerDoneEvent) => void): void {
    const listeners = this.doneListeners.get(channelId) || new Set();
    listeners.add(listener);
    this.doneListeners.set(channelId, listeners);
  }

  private offDoneListener(channelId: string, listener: (event: RuntimeWorkerDoneEvent) => void): void {
    const listeners = this.doneListeners.get(channelId);
    if (!listeners) {
      return;
    }
    listeners.delete(listener);
    if (listeners.size === 0) {
      this.doneListeners.delete(channelId);
    }
  }

  private emitDone(event: RuntimeWorkerDoneEvent): void {
    const listeners = this.doneListeners.get(event.channelId);
    if (!listeners) {
      return;
    }
    for (const listener of listeners) {
      listener(event);
    }
  }

  private onChannelErrorListener(channelId: string, listener: (event: RuntimeWorkerErrorEvent) => void): void {
    const listeners = this.errorListeners.get(channelId) || new Set();
    listeners.add(listener);
    this.errorListeners.set(channelId, listeners);
  }

  private offChannelErrorListener(channelId: string, listener: (event: RuntimeWorkerErrorEvent) => void): void {
    const listeners = this.errorListeners.get(channelId);
    if (!listeners) {
      return;
    }
    listeners.delete(listener);
    if (listeners.size === 0) {
      this.errorListeners.delete(channelId);
    }
  }

  private emitChannelError(channelId: string, event: RuntimeWorkerErrorEvent): void {
    const listeners = this.errorListeners.get(channelId);
    if (!listeners) {
      return;
    }
    for (const listener of listeners) {
      listener(event);
    }
  }
}
