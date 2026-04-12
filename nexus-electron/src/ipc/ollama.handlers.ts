/**
 * ========================================
 * OLLAMA IPC HANDLERS
 * ========================================
 * 
 * IPC handlers for Ollama communication
 * Handles streaming chat, model management, etc.
 */

import { ipcMain, BrowserWindow, dialog } from 'electron';
import { OllamaChatRequest, OllamaGenerateRequest, OllamaMessage } from '../services/OllamaService';
import { MessageRepository } from '../database/repositories/MessageRepository';
import ConversationRepository from '../database/repositories/ConversationRepository';
import { ModelParameterRepository } from '../database/repositories/ModelParameterRepository';
import { EntitlementManager } from '../services/EntitlementManager';
import { UsageManager } from '../services/UsageManager';
import { v4 as uuidv4 } from 'uuid';
import { mcpLifecycleManager } from '../services/MCPLifecycleManager';
import { runtimeManager } from '../services/ai-runtime/RuntimeManager';
import { modelScanner } from '../services/ModelScanner';
import { OllamaRuntime } from '../services/ai-runtime/OllamaRuntime';
import LocalBackendManager from '../services/LocalBackendManager';

// Track active pull processes (channelId -> ChildProcess)
const activePullProcesses = new Map<string, any>();

// Use lazy initialization to avoid database dependency issues during app startup
let messageRepository: MessageRepository | null = null;
let conversationRepository: ConversationRepository | null = null;
let modelParameterRepository: ModelParameterRepository | null = null;
let mcpInitialized = false;

function getMessageRepository(): MessageRepository {
  if (!messageRepository) {
    messageRepository = new MessageRepository();
  }
  return messageRepository;
}

function getConversationRepository(): ConversationRepository {
  if (!conversationRepository) {
    conversationRepository = new ConversationRepository();
  }
  return conversationRepository;
}

function getModelParameterRepository(): ModelParameterRepository {
  if (!modelParameterRepository) {
    modelParameterRepository = ModelParameterRepository.getInstance();
  }
  return modelParameterRepository;
}

/**
 * Lazy initialize MCP server when first web search is requested
 * This keeps app lightweight and offline-safe
 * MCP only loads when user explicitly enables web search
 */
async function ensureMCPInitialized(): Promise<boolean> {
  if (mcpInitialized) {
    return true; // Already initialized
  }

  try {
    console.log('[Ollama IPC] 🚀 Lazy-starting MCP server for first web search...');
    const started = await mcpLifecycleManager.start();

    if (started) {
      mcpInitialized = true;
      console.log('[Ollama IPC] ✅ MCP server initialized and ready');
      return true;
    } else {
      console.warn('[Ollama IPC] ⚠️ MCP server failed to start');
      return false;
    }
  } catch (error) {
    console.error('[Ollama IPC] ❌ Error initializing MCP:', error);
    return false;
  }
}

function getModelSource(model: string): 'llama-cpp' | 'ollama' | 'api' | null {
  if (model.startsWith('llama-cpp_')) {
    return 'llama-cpp';
  }

  if (model.startsWith('ollama_')) {
    return 'ollama';
  }

  if (model.startsWith('api_')) {
    return 'api';
  }

  // Fallback heuristics for un-prefixed models
  if (model.toLowerCase().endsWith('.gguf')) {
    return 'llama-cpp';
  }

  // Default fallback: assume Ollama for tagged names or simple identifiers
  // This ensures that models selected from raw tag list (e.g. llama3) still work.
  console.log(`[getModelSource] 🔍 No prefix found for model "${model}", defaulting to "ollama" runtime.`);
  return 'ollama';
}

function stripModelPrefix(model: string): string {
  return model.replace(/^(llama-cpp_|ollama_|api_.+?_)/, '');
}

function parseApiModel(model: string): { provider: string; modelId: string } | null {
  const match = model.match(/^api_([^_]+)_(.+)$/);
  if (!match) {
    return null;
  }

  return {
    provider: match[1],
    modelId: match[2]
  };
}

/**
 * Register all Ollama-related IPC handlers
 */
export function registerOllamaHandlers(mainWindow: BrowserWindow): void {

  /**
   * Check if Ollama is available
   * First checks if installed via CLI, then checks if service is running
   */
  ipcMain.handle('ollama:checkAvailability', async () => {
    try {
      const availability = await runtimeManager.checkAvailability();
      console.log('[IPC] Runtime availability check:', availability);
      return {
        success: true,
        ...availability
      };
    } catch (error) {
      console.error('[IPC] Ollama availability check failed:', error);
      return {
        success: false,
        installed: false,
        running: false,
        available: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  });

  /**
   * List available models
   */
  ipcMain.handle('ollama:listModels', async () => {
    try {
      const models = await runtimeManager.listModels();
      return { success: true, models };
    } catch (error) {
      console.error('[IPC] List models failed:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to list models'
      };
    }
  });

  /**
   * Get model information
   */
  ipcMain.handle('ollama:modelInfo', async (_event, modelName: string) => {
    try {
      const info = await runtimeManager.modelInfo(modelName);
      return { success: true, info };
    } catch (error) {
      console.error('[IPC] Get model info failed:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get model info'
      };
    }
  });

  /**
   * Pull/download a model (CLI-based with real process spawning)
   */
  ipcMain.handle('ollama:pullModel', async (_event, payload: string | { modelName: string; url?: string }) => {
    try {
      const channelId = uuidv4();
      const modelName = typeof payload === 'string' ? payload : payload.modelName;

      console.log(`[Ollama IPC] 🚀 Initiating model pull for: ${modelName}, channelId: ${channelId}`);

      // Start pulling model in background
      // The service will handle spawning the actual CLI process
      runtimeManager.pullModel(payload, mainWindow, channelId, activePullProcesses).catch(error => {
        console.error('[IPC] Model pull failed:', error);
        activePullProcesses.delete(channelId); // Clean up on error
        try {
          if (!mainWindow.isDestroyed() && !mainWindow.webContents.isDestroyed()) {
            mainWindow.webContents.send(`ollama:pull:${channelId}`, {
              type: 'error',
              error: error instanceof Error ? error.message : 'Model pull failed'
            });
          }
        } catch { /* window gone */ }
      });

      return { success: true, channelId };
    } catch (error) {
      console.error('[IPC] Pull model failed:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to pull model'
      };
    }
  });

  /**
   * Import local GGUF files into app-managed models directory.
   */
  ipcMain.handle('ollama:importGgufFiles', async () => {
    try {
      const picker = await dialog.showOpenDialog(mainWindow, {
        title: 'Import GGUF Models',
        properties: ['openFile', 'multiSelections'],
        filters: [{ name: 'GGUF Models', extensions: ['gguf'] }]
      });

      if (picker.canceled || picker.filePaths.length === 0) {
        return { success: false, canceled: true, importedCount: 0, skippedCount: 0 };
      }

      const result = modelScanner.importModelFiles(picker.filePaths);

      return {
        success: true,
        importedCount: result.imported.length,
        skippedCount: result.skipped.length,
        imported: result.imported,
        skipped: result.skipped
      };
    } catch (error) {
      console.error('[IPC] Import GGUF failed:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to import GGUF files'
      };
    }
  });

  /**
   * Detect available model engines/sources explicitly.
   */
  ipcMain.handle('ollama:detectSources', async () => {
    try {
      const localModels = modelScanner.scan();
      const ollamaRuntime = new OllamaRuntime();
      const ollamaAvailability = await ollamaRuntime.checkAvailability();

      return {
        success: true,
        activeRuntimeId: runtimeManager.getActiveRuntimeId(),
        local: {
          engine: 'llama-cpp',
          installed: true,
          available: localModels.length > 0,
          modelsCount: localModels.length,
          modelsDir: modelScanner.getModelsDir()
        },
        ollama: {
          engine: 'ollama',
          installed: !!ollamaAvailability.installed,
          running: !!ollamaAvailability.running,
          available: !!ollamaAvailability.available,
          version: ollamaAvailability.version || null
        }
      };
    } catch (error) {
      console.error('[IPC] Source detection failed:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to detect model sources'
      };
    }
  });

  /**
   * Get engine-specific system info (GPU, CPU, RAM)
   */
  ipcMain.handle('ollama:getSystemInfo', async () => {
    try {
      const runtime = runtimeManager.getActiveRuntime();
      const info = await runtime.getSystemInfo();
      return { success: true, ...info };
    } catch (error) {
      console.error('[IPC] System info failed:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get system info'
      };
    }
  });

  /**
   * Delete a model
   */
  ipcMain.handle('ollama:deleteModel', async (_event, modelName: string) => {
    try {
      await runtimeManager.deleteModel(modelName);
      return { success: true };
    } catch (error) {
      console.error('[IPC] Delete model failed:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to delete model'
      };
    }
  });

  /**
   * Send chat message with streaming response
   * This is the main chat endpoint that:
   * 1. Creates user message in DB
   * 2. Creates assistant message in DB (initially empty)
   * 3. Streams response from Ollama
   * 4. Updates assistant message as chunks arrive
   */
  const universalModelEngineChatHandler = async (_event: any, payload: {
    conversationId: string;
    userId: string;
    model: string;
    messages: Array<{ role: string; content: string }>;
    temperature?: number;
    systemPrompt?: string;
    enableWebSearch?: boolean;
  }) => {
    const channelId = uuidv4();

    try {
      let { conversationId, userId, model, messages, temperature, systemPrompt, enableWebSearch } = payload;

      // 🛡️ LIMIT CHECK REMOVED: Local/Offline models should allow unlimited messages.
      // limits.models_local refers to number of concurrent models allowed, NOT message count.

      // 🛡️ SECURITY CHECK: Verify if web search is enabled but user      // 🛡️ SECURITY CHECK: Verify if web search is enabled but user doesn't have entitlement
      if (enableWebSearch) {
        const entitlementManager = EntitlementManager.getInstance();
        const entitlements = entitlementManager.getEntitlements(userId);
        if (!entitlements?.capabilities['features.web_search']) {
          console.warn(`[Ollama IPC] 🚨 Unauthorized web search attempt by user: ${userId}`);
          enableWebSearch = false;
        }
      }

      console.log(`[Ollama IPC] 💬 Chat Request: user=${userId} model=${model} conv=${conversationId} webSearch=${enableWebSearch}`);

      console.log('🟣🟣🟣🟣🟣🟣🟣🟣🟣🟣🟣🟣🟣🟣🟣🟣🟣🟣🟣🟣🟣');
      console.log('\n');

      // Validate inputs
      if (!conversationId || !userId || !model || !messages?.length) {
        const error = 'Missing required fields: conversationId, userId, model, or messages';
        console.error('[Ollama IPC]', error);
        return {
          success: false,
          error
        };
      }

      // Validate model format (should be like "llama2:7b", not empty)
      if (!model || model.trim().length === 0) {
        const error = 'Invalid model name: model cannot be empty';
        console.error('[Ollama IPC]', error);
        return {
          success: false,
          error
        };
      }

      const msgRepo = getMessageRepository();
      const convRepo = getConversationRepository();

      // Senior SDE Optimization: Minimize blocking DB operations
      // We perform a single check for conversation, then move to DB writes
      const conversation = convRepo.findById(conversationId);
      if (!conversation) {
        throw new Error(`Conversation not found: ${conversationId}`);
      }

      const lastMessage = messages[messages.length - 1];
      if (!lastMessage || lastMessage.role !== 'user') {
        throw new Error('Last message must be from user');
      }

      // 🛡️ DETECT RUNTIME early
      const runtimeSource = getModelSource(model);
      if (!runtimeSource) {
        throw new Error(`Invalid model source for ${model}`);
      }
      const modelWithoutPrefixResource = stripModelPrefix(model);

      console.log(`[Universal Chat] Routing to ${runtimeSource} runtime`);

      // CREATE MESSAGES (USER + ASSISTANT)
      const userMessageId = msgRepo.create({
        conversation_id: conversationId,
        user_id: userId,
        sender: 'user',
        text: lastMessage.content,
        prompt: lastMessage.content,
        model,
        status: 'done',
      });

      const assistantMessageId = msgRepo.create({
        conversation_id: conversationId,
        user_id: userId,
        sender: 'model',
        text: '',
        model: modelWithoutPrefixResource,
        model_name: modelWithoutPrefixResource,
        status: 'streaming',
      });

      const ollamaMessages: OllamaMessage[] = messages.map(msg => ({
        role: msg.role as 'user' | 'assistant' | 'system',
        content: msg.content
      }));

      const ollamaRequest: OllamaChatRequest = {
        model: modelWithoutPrefixResource,
        messages: ollamaMessages,
        stream: true,
        options: {
          temperature: temperature || 0.7,
        },
      };

      // Tracking for progress and completion
      let accumulatedContent = '';
      let isComplete = false;
      let hasErrored = false;
      let webSearchContextUsed: string | null = null;

      // Guard: only send IPC if the window and its webContents are still alive.
      // Without this, navigating away or reloading mid-stream throws
      // "TypeError: Object has been destroyed" on every remaining chunk.
      const safeSend = (channel: string, payload: any): void => {
        try {
          if (!mainWindow || mainWindow.isDestroyed() || !mainWindow.webContents || mainWindow.webContents.isDestroyed()) {
            return;
          }
          mainWindow.webContents.send(channel, payload);
        } catch {
          // Silently swallow — window was torn down between the guard and the send
        }
      };

      const handleStreamChunk = (content: string, fullText: string) => {
        accumulatedContent = fullText;
        msgRepo.updateText(assistantMessageId, accumulatedContent);

        if (runtimeSource !== 'llama-cpp') {
          safeSend(`ollama:stream:${channelId}`, {
            role: 'assistant',
            content: content
          });
        }
      };

      const handleStreamComplete = (data: any) => {
        isComplete = true;
        const totalTokens = data?.eval_count || data?.tokens || 0;

        msgRepo.update(assistantMessageId, {
          text: accumulatedContent,
          status: 'done',
          usage_completion_tokens: totalTokens,
          web_search_context: null
        });

        if (runtimeSource !== 'llama-cpp') {
          safeSend(`ollama:stream:${channelId}`, {
            type: 'done',
            status: 'done',
            content: accumulatedContent,
            tokens: totalTokens,
            messageId: assistantMessageId,
            modelName: modelWithoutPrefixResource
          });
        }

        try { convRepo.update(conversationId, {}); } catch (e) {}
      };

      const handleStreamError = (error: string) => {
        if (!isComplete && !hasErrored) {
          hasErrored = true;
          msgRepo.update(assistantMessageId, {
            status: 'error',
            error: error,
          });

          if (runtimeSource !== 'llama-cpp') {
            safeSend(`ollama:stream:${channelId}`, {
              role: 'error',
              content: `❌ ${runtimeSource.toUpperCase()} Error: ${error}`,
              isError: true
            });
          }
        }
      };

      const runGgufChat = async () => {
        await runtimeManager.chatWithLlamaCpp(ollamaRequest, mainWindow, channelId, {
          onChunk: handleStreamChunk,
          onComplete: handleStreamComplete,
          onError: handleStreamError
        });
      };

      const runOllamaChat = async () => {
        const ollamaRuntime = new OllamaRuntime();
        const availability = await ollamaRuntime.checkAvailability();
        if (!availability.available) {
          throw new Error(availability.message || 'Ollama service is not available');
        }

        await runtimeManager.chatWithOllama(ollamaRequest, mainWindow, channelId, {
          onChunk: handleStreamChunk,
          onComplete: handleStreamComplete,
          onError: handleStreamError
        });
      };

      const runApiCloudChat = async () => {
        const parsedApiModel = parseApiModel(model);
        if (!parsedApiModel) {
          throw new Error(`Invalid API model identifier: ${model}`);
        }

        const apiKeyResult = await LocalBackendManager.getApiKeyForProvider(parsedApiModel.provider, userId);
        if (!apiKeyResult.success || !apiKeyResult.data) {
          throw new Error(apiKeyResult.error || `No API key configured for ${parsedApiModel.provider}`);
        }

        const apiResponse = await LocalBackendManager.sendChatCompletion({
          provider: parsedApiModel.provider,
          apiKey: apiKeyResult.data,
          model: parsedApiModel.modelId,
          messages: ollamaMessages,
          contextStrategy: 'conversation_history'
        });

        if (!apiResponse.success || !apiResponse.message?.content) {
          throw new Error(apiResponse.error || 'External API returned an empty response');
        }

        accumulatedContent = apiResponse.message.content;
        handleStreamChunk(accumulatedContent, accumulatedContent);
        handleStreamComplete({ tokens: 0 });
      };

      // Start streaming in BACKGROUND (don't await!) so frontend can set up listener
      setTimeout(async () => {
        try {
          if (enableWebSearch && runtimeSource !== 'api') {
            const mcpReady = await ensureMCPInitialized();
            if (!mcpReady) {
              safeSend(`ollama:stream:${channelId}`, {
                role: 'system',
                content: '⚠️ Web search unavailable, responding without web context...',
                isSystemMessage: true
              });
              await runtimeManager.chatStream(ollamaRequest, mainWindow, channelId, {
                onChunk: handleStreamChunk,
                onComplete: handleStreamComplete,
                onError: handleStreamError
              });
              return;
            }

            await runtimeManager.streamChatWithWebSearch(ollamaRequest, mainWindow, channelId, true, {
              onSearch: (context: any) => { webSearchContextUsed = JSON.stringify(context); },
              onChunk: handleStreamChunk,
              onComplete: (data: any) => {
                isComplete = true;
                msgRepo.update(assistantMessageId, {
                  text: accumulatedContent,
                  status: 'done',
                  usage_completion_tokens: data?.tokens || 0,
                  web_search_context: webSearchContextUsed || undefined
                });
                try { convRepo.update(conversationId, {}); } catch (e) {}
              },
              onError: handleStreamError
            });
            return;
          }

          if (runtimeSource === 'llama-cpp') {
            await runGgufChat();
          } else if (runtimeSource === 'ollama') {
            await runOllamaChat();
          } else if (runtimeSource === 'api') {
            await runApiCloudChat();
          }
        } catch (error: any) {
          handleStreamError(error.message || 'Streaming failed');
        }
      }, 0);

      // Return immediately so frontend can set up listener BEFORE chunks arrive
      return {
        success: true,
        channelId,
        // userMessageId: null, // Commented out since user message is created separately
        assistantMessageId,
      };

    } catch (error) {
      console.error('[IPC] Chat failed:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Chat request failed',
      };
    }
  };

  // Unified chat entry point for model-engine based routing
  ipcMain.handle('modelEngine:chat', universalModelEngineChatHandler);
  // Backward-compatible existing channel
  ipcMain.handle('ollama:chat', universalModelEngineChatHandler);

  /**
   * Generate completion (simple prompt -> response)
   */
  ipcMain.handle('ollama:generate', async (_event, payload: {
    model: string;
    prompt: string;
    system?: string;
    temperature?: number;
  }) => {
    const channelId = uuidv4();

    try {
      const { model, prompt, system, temperature } = payload;

      if (!model || !prompt) {
        return {
          success: false,
          error: 'Missing required fields: model or prompt'
        };
      }

      const request: OllamaGenerateRequest = {
        model,
        prompt,
        system,
        stream: true,
        options: {
          temperature: temperature || 0.7,
        },
      };

      // Start streaming
      runtimeManager.generateStream(request, mainWindow, channelId).catch(error => {
        console.error('[IPC] Generate stream failed:', error);
      });

      return {
        success: true,
        channelId,
      };

    } catch (error) {
      console.error('[IPC] Generate failed:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Generate request failed',
      };
    }
  });

  /**
   * Get preferred models for a user
   */
  ipcMain.handle('ollama:getPreferredModels', async (_event, userId: string, type: string = 'ollama') => {
    try {
      const models = getModelParameterRepository().getPreferredModels(userId, type);
      return { success: true, data: models };
    } catch (error) {
      console.error('[IPC] Get preferred models failed:', error);
      return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
    }
  });

  /**
   * Set preferred models for a user
   */
  ipcMain.handle('ollama:setPreferredModels', async (_event, userId: string, modelNames: string[], type: string = 'ollama') => {
    try {
      getModelParameterRepository().setPreferredModels(userId, modelNames, type);
      return { success: true };
    } catch (error) {
      console.error('[IPC] Set preferred models failed:', error);
      return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
    }
  });

  /**
   * Get the currently active inference runtime
   */
  ipcMain.handle('ollama:getRuntime', async () => {
    return { success: true, runtimeId: runtimeManager.getActiveRuntimeId() };
  });

  /**
   * Switch the active inference runtime (llama-cpp or ollama)
   */
  ipcMain.handle('ollama:setRuntime', async (_event, runtimeId: 'ollama' | 'llama-cpp') => {
    try {
      await runtimeManager.setActiveRuntime(runtimeId);
      console.log(`[IPC] Runtime switched to: ${runtimeId}`);
      return { success: true, runtimeId };
    } catch (error) {
      console.error('[IPC] Set runtime failed:', error);
      return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
    }
  });

  /**
   * Clean up active processes on window close
   */
  mainWindow.on('closed', () => {
    console.log('[Ollama IPC] 🧹 Main window closed - killing active pull processes...');
    for (const [channelId, process] of activePullProcesses.entries()) {
      if (process && process.kill) {
        try {
          process.kill();
          console.log(`[Ollama IPC] ✅ Killed process for channel: ${channelId}`);
        } catch (error) {
          console.warn(`[Ollama IPC] ⚠️ Failed to kill process ${channelId}:`, error);
        }
      }
      activePullProcesses.delete(channelId);
    }

    runtimeManager.dispose().catch(error => {
      console.warn('[Ollama IPC] ⚠️ Failed to dispose runtime manager cleanly:', error);
    });
  });

  console.log('✅ Ollama IPC handlers registered');
}
