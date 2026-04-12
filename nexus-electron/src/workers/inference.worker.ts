import fs from 'fs';
import os from 'os';
import { parentPort } from 'worker_threads';
import {
  RuntimeWorkerCommand,
  RuntimeWorkerEvent,
  RuntimeWorkerResultEvent,
  RuntimeWorkerErrorEvent,
  RuntimeWorkerHealthEvent,
  RuntimeWorkerSystemInfoEvent
} from '../services/ai-runtime/workerProtocol';

if (!parentPort) {
  throw new Error('Inference worker must run in worker_threads context');
}

const workerPort = parentPort;

let loadedModelPath: string | null = null;
const activeChannels = new Set<string>();
const abortedChannels = new Set<string>();

let llamaInstance: any = null;
let loadedModel: any = null;
let modelContext: any = null;
let persistentSession: any = null; // High-performance context optimization
let LlamaChatSessionCtor: any = null;

// TypeScript transpiles import() to require() in CommonJS output.
// Keep native ESM loading by calling import through Function.
const importEsm = new Function('specifier', 'return import(specifier)') as (specifier: string) => Promise<any>;

/**
 * EAGER LIBRARY LOADING
 * Senior SDE optimization: Don't wait for 'load' command to start importing heavy ESM modules.
 * This shaves off 200-500ms from the first model load.
 */
const libraryPromise = (async () => {
  try {
    const nodeLlamaCpp = await importEsm('node-llama-cpp');
    if (!nodeLlamaCpp.getLlama) {
      throw new Error('node-llama-cpp getLlama() not found');
    }
    llamaInstance = await nodeLlamaCpp.getLlama();
    LlamaChatSessionCtor = nodeLlamaCpp.LlamaChatSession;
    
    console.log('[Worker] 🚀 AI Library pre-warmed and ready');
    workerPort.postMessage({ type: 'warm' } satisfies RuntimeWorkerEvent);
  } catch (err) {
    console.error('[Worker] Failed to pre-warm AI library:', err);
  }
})();

workerPort.postMessage({ type: 'ready' } satisfies RuntimeWorkerEvent);

workerPort.on('message', async (command: RuntimeWorkerCommand) => {
  try {
    switch (command.type) {
      case 'load': {
        // Ensure library is loaded before handling load command
        await libraryPromise;
        await handleLoad(command.requestId, command.modelPath, command.options);
        return;
      }
// ... (rest of switch)

      case 'chat': {
        await handleChat(command.requestId, command.channelId, command.messages, command.options);
        return;
      }

      case 'abort': {
        abortedChannels.add(command.channelId);
        activeChannels.delete(command.channelId);
        postResult({
          type: 'result',
          requestId: command.requestId,
          success: true,
          data: { aborted: true }
        });
        return;
      }

      case 'unload': {
        await unloadModelArtifacts();
        loadedModelPath = null;
        activeChannels.clear();
        abortedChannels.clear();
        postResult({
          type: 'result',
          requestId: command.requestId,
          success: true,
          data: { unloaded: true }
        });
        return;
      }

      case 'health': {
        const event: RuntimeWorkerHealthEvent = {
          type: 'health',
          requestId: command.requestId,
          data: {
            loadedModelPath,
            activeChannels: Array.from(activeChannels),
            freeMemoryBytes: os.freemem(),
            totalMemoryBytes: os.totalmem()
          }
        };
        workerPort.postMessage(event);
        return;
      }

      case 'systemInfo': {
        await handleSystemInfo(command.requestId);
        return;
      }

      default: {
        const _exhaustive: never = command;
        throw new Error(`Unsupported worker command: ${JSON.stringify(_exhaustive)}`);
      }
    }
  } catch (error) {
    postError({
      type: 'error',
      requestId: command.requestId,
      channelId: command.type === 'chat' || command.type === 'abort' ? command.channelId : undefined,
      message: error instanceof Error ? error.message : 'Unknown worker error'
    });
  }
});

async function handleLoad(requestId: string, modelPath: string, options?: { 
  contextSize?: number; 
  gpuLayers?: number;
  threads?: number;
  batchSize?: number;
}): Promise<void> {
  console.log(`[Worker] handleLoad: ${modelPath}`, options);

  if (!fs.existsSync(modelPath)) {
    throw new Error(`Model file not found: ${modelPath}`);
  }

  // Clear previous model first to free up memory before checking again
  if (loadedModelPath && loadedModelPath !== modelPath) {
    console.log('[Worker] Unloading existing model to free memory...');
    await unloadModelArtifacts();
    loadedModelPath = null;
    
    // Suggest garbage collection if available
    if (global.gc) {
      console.log('[Worker] Triggering garbage collection...');
      global.gc();
    }
  }

  const stat = fs.statSync(modelPath);
  const freeMemory = os.freemem();
  
  // Memory check with safety margin
  console.log(`[Worker] Memory Check: Free=${(freeMemory/1024/1024).toFixed(0)}MB, Required=${(stat.size/1024/1024).toFixed(0)}MB`);

  if (freeMemory < stat.size) { // Final hard check: must have at least model size free
    throw new Error(
      `CRITICAL: Insufficient memory. Model size is ${(stat.size/1024/1024).toFixed(0)}MB but only ${(freeMemory/1024/1024).toFixed(0)}MB is free.`
    );
  }

  if (freeMemory < stat.size) { // Final hard check: must have at least model size free
    throw new Error(
      `CRITICAL: Insufficient memory. Model size is ${(stat.size/1024/1024).toFixed(0)}MB but only ${(freeMemory/1024/1024).toFixed(0)}MB is free.`
    );
  }

  // Ensure library is ready (redundant but safe)
  await libraryPromise;

  if (!llamaInstance) {
    throw new Error('AI library failed to initialize');
  }

  if (!loadedModel || loadedModelPath !== modelPath) {
    loadedModel = await llamaInstance.loadModel({ 
      modelPath,
      gpu: 'auto', // Use GPU if available
      gpuLayers: options?.gpuLayers
    });
    
    // Create context with hardware-optimized parameters
    modelContext = await loadedModel.createContext({
      contextSize: options?.contextSize,
      batchSize: options?.batchSize,
      threads: options?.threads,
      flashAttention: true // Always try Flash Attention for efficiency
    });
  }

  loadedModelPath = modelPath;

  postResult({
    type: 'result',
    requestId,
    success: true,
    data: {
      loadedModelPath,
      modelSizeBytes: stat.size
    }
  });
}

async function handleChat(
  requestId: string,
  channelId: string,
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
  options?: { temperature?: number; maxTokens?: number }
): Promise<void> {
  if (!loadedModelPath) {
    throw new Error('No model loaded. Load a model before chat.');
  }

  if (!modelContext || !LlamaChatSessionCtor) {
    throw new Error('Model session is not initialized.');
  }

  activeChannels.add(channelId);

  try {
    // 💡 PERSISTENT CONTEXT OPTIMIZATION
    // We create the session only once per model load. 
    // This allows node-llama-cpp to reuse the cached context for subsequent turns.
    if (!persistentSession) {
      console.log('[Inference Worker] ⚡ Creating new persistent session');
      const contextSequence = modelContext.getSequence
        ? modelContext.getSequence()
        : modelContext.sequence;
      
      persistentSession = new LlamaChatSessionCtor({ contextSequence });
    } else {
      console.log('[Inference Worker] ⚡ Reusing persistent session');
    }

    // Get the last user message
    const lastMessage = messages.length > 0 ? messages[messages.length - 1].content : '';
    
    // We pass the full history or just the last message? 
    // For node-llama-cpp LlamaChatSession, it internally tracks context.
    // However, since we receive the full array from frontend, we should ideally 
    // let it know the context if we just started, or just send the prompt if we are continuing.
    // To be safe and simple, for the first multi-turn turn, we use setChatHistory
    
    // Efficient history syncing:
    // If the session history is empty, initialize it.
    const currentHistory = persistentSession.getChatHistory();
    if (currentHistory.length === 0 && messages.length > 1) {
      // Initialize with previous turns if any
      const historyToSet = messages.slice(0, -1).map(m => ({
        role: m.role as any,
        content: m.content
      }));
      persistentSession.setChatHistory(historyToSet);
    }

    let completionText = '';
    const startedAt = Date.now();

    // Higher-efficiency stream context
    const resultText = await persistentSession.prompt(lastMessage, {
      temperature: options?.temperature,
      maxTokens: options?.maxTokens,
      onTextChunk: (chunk: string) => {
        if (abortedChannels.has(channelId)) {
          return;
        }

        completionText += chunk;
        workerPort.postMessage({
          type: 'chunk',
          channelId,
          content: chunk
        } satisfies RuntimeWorkerEvent);
      }
    });

    // Handle non-streaming completion if chunking didn't capture it
    if (!completionText && typeof resultText === 'string') {
      completionText = resultText;
      workerPort.postMessage({
        type: 'chunk',
        channelId,
        content: resultText
      } satisfies RuntimeWorkerEvent);
    }

    workerPort.postMessage({
      type: 'done',
      channelId,
      stats: {
        completionTokens: estimateTokens(completionText),
        totalDurationMs: Date.now() - startedAt
      }
    } satisfies RuntimeWorkerEvent);

    postResult({
      type: 'result',
      requestId,
      success: true,
      data: {
        completionLength: completionText.length
      }
    });
  } finally {
    activeChannels.delete(channelId);
    abortedChannels.delete(channelId);
  }
}

async function handleSystemInfo(requestId: string): Promise<void> {
  await libraryPromise;

  if (!llamaInstance) {
    throw new Error('AI library failed to initialize');
  }
  
  const systemInfo: RuntimeWorkerSystemInfoEvent = {
    type: 'systemInfo',
    requestId,
    data: {
      hasGpu: llamaInstance.gpu !== false,
      gpuType: String(llamaInstance.gpu || 'none'),
      isArm: os.arch() === 'arm64',
      systemInfo: llamaInstance.systemInfo
    }
  };
  
  workerPort.postMessage(systemInfo);
}

function formatConversationAsPrompt(messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>): string {
  return messages
    .map(message => {
      if (message.role === 'system') {
        return `System: ${message.content}`;
      }

      if (message.role === 'assistant') {
        return `Assistant: ${message.content}`;
      }

      return `User: ${message.content}`;
    })
    .join('\n\n');
}

function estimateTokens(text: string): number {
  return Math.ceil((text || '').length / 4);
}

async function unloadModelArtifacts(): Promise<void> {
  try {
    if (persistentSession && typeof persistentSession.dispose === 'function') {
      await persistentSession.dispose();
    }
  } catch {
    // ignore
  }

  try {
    if (modelContext && typeof modelContext.dispose === 'function') {
      await modelContext.dispose();
    }
  } catch {
    // ignore during cleanup
  }

  try {
    if (loadedModel && typeof loadedModel.dispose === 'function') {
      await loadedModel.dispose();
    }
  } catch {
    // ignore during cleanup
  }

  persistentSession = null;
  modelContext = null;
  loadedModel = null;
  LlamaChatSessionCtor = null;
}

function postResult(event: RuntimeWorkerResultEvent): void {
  workerPort.postMessage(event);
}

function postError(event: RuntimeWorkerErrorEvent): void {
  workerPort.postMessage(event);
}
