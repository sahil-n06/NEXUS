/**
 * ========================================
 * OLLAMA CHAT SERVICE - IPC Communication
 * ========================================
 * 
 * Handles chat operations through Electron IPC to local Ollama
 * Provides streaming responses and model management
 */

import { isElectron } from './smartChat.service';

export interface OllamaChatOptions {
  conversationId: string;
  userId: string;
  model: string;
  messages: Array<{ role: string; content: string }>;
  temperature?: number;
  systemPrompt?: string;
  enableWebSearch?: boolean;
  onChunk?: (content: string) => void;
  onStatus?: (status: { type: string, content: string, status?: string, risk?: 'low' | 'medium' | 'high' }) => void;
  onSearch?: (results: any) => void;
  onComplete?: (data: any) => void;
  onError?: (error: string) => void;
}

/**
 * Send chat message to Ollama via IPC with streaming
 */
export async function sendOllamaChat(options: OllamaChatOptions): Promise<{
  success: boolean;
  channelId?: string;
  userMessageId?: string;
  assistantMessageId?: string;
  error?: string;
  cleanup?: () => void;
}> {
  if (!isElectron()) {
    return {
      success: false,
      error: 'Ollama chat is only available in Electron mode',
    };
  }

  if (!(window as any).electronAPI?.modelEngine) {
    return {
      success: false,
      error: 'Model Engine API not available',
    };
  }

  try {
    // 🔍 Log what we're sending to backend
    console.log('\n\n');
    console.log('🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢');
    console.log('🟢 OLLAMA CHAT SERVICE - SENDING TO BACKEND');
    console.log('🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢');
    console.log('Request Details:');
    console.log('  - Conversation ID:', options.conversationId);
    console.log('  - User ID:', options.userId);
    console.log('  - Model:', options.model);
    console.log('  - Temperature:', options.temperature || 0.7);
    console.log('\n');
    
    console.log('📋 Message Array Analysis:');
    console.log('  - Total Messages:', options.messages?.length || 0);
    console.log('  - Expected: 2 (system + user)');
    console.log('  - Status:', options.messages?.length === 2 ? '✅ COMPRESSED' : '⚠️ NOT COMPRESSED');
    console.log('\n');
    
    let totalTokens = 0;
    options.messages?.forEach((msg, idx) => {
      const tokens = Math.ceil(msg.content.length / 4);
      totalTokens += tokens;
      console.log(`  Message [${idx}]:`);
      console.log(`    - Role: ${msg.role}`);
      console.log(`    - Content Length: ${msg.content.length} chars`);
      console.log(`    - Estimated Tokens: ${tokens}`);
      
      if (msg.role === 'system') {
        console.log(`    - Preview (first 200 chars):`);
        const preview = msg.content.substring(0, 200).split('\n').join('\n      ');
        console.log(`      ${preview}...`);
      } else if (msg.role === 'user') {
        console.log(`    - User Message: "${msg.content.substring(0, 100)}${msg.content.length > 100 ? '...' : ''}"`);
      }
      console.log('');
    });
    
    console.log('📊 Token Summary:');
    console.log('  - Total Tokens (estimated):', totalTokens);
    console.log('  - Target Range: 400-600 tokens');
    console.log('  - Status:', (totalTokens >= 400 && totalTokens <= 800) ? '✅ OPTIMAL' : (totalTokens > 800 ? '⚠️ HIGH' : '⚠️ LOW'));
    console.log('\n');
    console.log('🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢');
    console.log('\n');

    const modelEngineApi = (window as any).electronAPI?.modelEngine;
    const ollamaApi = (window as any).electronAPI?.ollama;
    const chatInvoker = typeof modelEngineApi?.chat === 'function' ? modelEngineApi.chat : ollamaApi?.chat;

    if (typeof chatInvoker !== 'function') {
      return {
        success: false,
        error: 'No chat IPC method found (modelEngine.chat / ollama.chat)',
      };
    }

    // Start chat through unified model engine IPC
    const result = await chatInvoker({
      conversationId: options.conversationId,
      userId: options.userId,
      model: options.model.startsWith('ollama_') ? options.model : `ollama_${options.model}`,
      messages: options.messages,
      temperature: options.temperature,
      systemPrompt: options.systemPrompt,
      enableWebSearch: options.enableWebSearch,
    });

    console.log('[OllamaChat Service] ✅ BACKEND RESPONSE:', result);

    if (!result.success || !result.channelId) {
      console.error('[OllamaChat Frontend] ❌ Invalid response - no channelId:', result);
      return {
        success: false,
        error: result.error || 'Failed to start Ollama chat',
      };
    }

    let accumulatedContent = '';

    console.log('[OllamaChat Frontend] 🎧 Setting up stream listener for channelId:', result.channelId);
    console.log('[OllamaChat Frontend] 🎧 modelEngine exists:', !!(window as any).electronAPI?.modelEngine);
    console.log('[OllamaChat Frontend] 🎧 onStream exists:', typeof modelEngineApi?.onStream);

    // Setup streaming listener
    const streamListener = typeof modelEngineApi?.onStream === 'function' ? modelEngineApi.onStream : ollamaApi?.onStream;
    if (typeof streamListener !== 'function') {
      return {
        success: false,
        error: 'No stream listener found (modelEngine.onStream / ollama.onStream)',
      };
    }

    const cleanup = streamListener(result.channelId, (data: any) => {
      console.log('[OllamaChat Frontend] 📨 RECEIVED IPC EVENT!', JSON.stringify(data).substring(0, 200), 'fullData:', data);
      
      // Handle assistant message chunks
      if (data.role === 'assistant') {
        const newContent = data.content || '';
        accumulatedContent += newContent;
        
        console.log('[OllamaChat Frontend] 📝 Chunk content received:', newContent.length, 'chars | Total so far:', accumulatedContent.length);
        
        // Call onChunk callback with incremental content
        if (options.onChunk) {
          console.log('[OllamaChat Frontend] 🔄 Calling onChunk callback with:', newContent.length, 'chars');
          options.onChunk(newContent);
        } else {
          console.warn('[OllamaChat Frontend] ⚠️ onChunk callback not provided!');
        }
      }
      // Handle status/warning messages from backend stream
      else if (data.type === 'status') {
        console.log('[OllamaChat Frontend] 🔍 Status update:', data.content);
        if (options.onStatus) {
          options.onStatus(data);
        }
      }
      else if (data.type === 'warning' || data.status === 'warning') {
        console.warn('[OllamaChat Frontend] ⚠️ Runtime warning:', data.content);
        if (options.onStatus) {
          options.onStatus({
            type: 'warning',
            content: data.content || 'Model may be slow or unstable on this hardware',
            status: 'warning',
            risk: data.risk
          });
        }
      }
      // Handle search results
      else if (data.type === 'search_results') {
        console.log('[OllamaChat Frontend] 📚 Search results received');
        if (options.onSearch) {
          options.onSearch(data.data);
        }
      }
      // Handle error messages
      else if (data.role === 'error' || data.isError) {
        console.error('[OllamaChat Frontend] ❌ Error received:', data.content);
        if (options.onError) {
          options.onError(data.content || 'Stream error');
        }
        cleanup();
      }
      // Handle system messages
      else if (data.role === 'system') {
        console.log('[OllamaChat Frontend] ℹ️ System message:', data.content);
      }
      // Handle completion
      else if (data.type === 'done' || data.status === 'done') {
        console.log('[OllamaChat Frontend] ✅ Stream completed with', accumulatedContent.length, 'total chars');
        
        // Stream complete
        if (options.onComplete) {
          options.onComplete({
            content: accumulatedContent,
            ...data,
          });
        }
        cleanup();
      } else if (data.type === 'error') {
        console.log('[OllamaChat Frontend] ❌ Stream error:', data.error);
        
        // Error occurred
        if (options.onError) {
          options.onError(data.error || 'Stream error');
        }
        cleanup();
      }
    });

    return {
      success: true,
      channelId: result.channelId,
      userMessageId: result.userMessageId,
      assistantMessageId: result.assistantMessageId,
      cleanup,
    };
  } catch (error) {
    console.error('[OllamaChat] Failed to send message:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * Send chat message to LlamaCpp via IPC with streaming
 */
export async function sendLlamaCppChat(options: OllamaChatOptions): Promise<{
  success: boolean;
  channelId?: string;
  userMessageId?: string;
  assistantMessageId?: string;
  error?: string;
  cleanup?: () => void;
}> {
  if (!isElectron()) {
    return {
      success: false,
      error: 'LlamaCpp chat is only available in Electron mode',
    };
  }

  if (!(window as any).electronAPI?.modelEngine) {
    return {
      success: false,
      error: 'Model Engine API not available',
    };
  }

  try {
    // 🔍 Log what we're sending to backend
    console.log('\n\n');
    console.log('🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡');
    console.log('🟡 LLAMA-CPP CHAT SERVICE - SENDING TO BACKEND');
    console.log('🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡');
    console.log('Request Details:');
    console.log('  - Conversation ID:', options.conversationId);
    console.log('  - User ID:', options.userId);
    console.log('  - Model:', options.model);
    console.log('  - Temperature:', options.temperature || 0.7);
    console.log('\n');
    
    console.log('📋 Message Array Analysis:');
    console.log('  - Total Messages:', options.messages?.length || 0);
    console.log('  - Expected: 2 (system + user)');
    console.log('  - Status:', options.messages?.length === 2 ? '✅ COMPRESSED' : '⚠️ NOT COMPRESSED');
    console.log('\n');
    
    let totalTokens = 0;
    options.messages?.forEach((msg, idx) => {
      const tokens = Math.ceil(msg.content.length / 4);
      totalTokens += tokens;
      console.log(`  Message [${idx}]:`);
      console.log(`    - Role: ${msg.role}`);
      console.log(`    - Content Length: ${msg.content.length} chars`);
      console.log(`    - Estimated Tokens: ${tokens}`);
      
      if (msg.role === 'system') {
        console.log(`    - Preview (first 200 chars):`);
        const preview = msg.content.substring(0, 200).split('\n').join('\n      ');
        console.log(`      ${preview}...`);
      } else if (msg.role === 'user') {
        console.log(`    - User Message: "${msg.content.substring(0, 100)}${msg.content.length > 100 ? '...' : ''}"`);
      }
      console.log('');
    });
    
    console.log('📊 Token Summary:');
    console.log('  - Total Tokens (estimated):', totalTokens);
    console.log('  - Target Range: 400-600 tokens');
    console.log('  - Status:', (totalTokens >= 400 && totalTokens <= 800) ? '✅ OPTIMAL' : (totalTokens > 800 ? '⚠️ HIGH' : '⚠️ LOW'));
    console.log('\n');
    console.log('🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡🟡');
    console.log('\n');

    const modelEngineApi = (window as any).electronAPI?.modelEngine;
    const ollamaApi = (window as any).electronAPI?.ollama;
    const chatInvoker = typeof modelEngineApi?.chat === 'function' ? modelEngineApi.chat : ollamaApi?.chat;

    if (typeof chatInvoker !== 'function') {
      return {
        success: false,
        error: 'No chat IPC method found (modelEngine.chat / ollama.chat)',
      };
    }

    // Start chat through unified model engine IPC
    const result = await chatInvoker({
      conversationId: options.conversationId,
      userId: options.userId,
      model: options.model,
      messages: options.messages,
      temperature: options.temperature,
      systemPrompt: options.systemPrompt,
      enableWebSearch: options.enableWebSearch,
    });

    console.log('[LlamaCppChat Service] ✅ BACKEND RESPONSE:', result);

    if (!result.success || !result.channelId) {
      console.error('[LlamaCppChat Frontend] ❌ Invalid response - no channelId:', result);
      return {
        success: false,
        error: result.error || 'Failed to start LlamaCpp chat',
      };
    }

    let accumulatedContent = '';

    console.log('[LlamaCppChat Frontend] 🎧 Setting up stream listener for channelId:', result.channelId);
    console.log('[LlamaCppChat Frontend] 🎧 modelEngine exists:', !!(window as any).electronAPI?.modelEngine);
    console.log('[LlamaCppChat Frontend] 🎧 onStream exists:', typeof modelEngineApi?.onStream);

    // Setup streaming listener
    const streamListener = typeof modelEngineApi?.onStream === 'function' ? modelEngineApi.onStream : ollamaApi?.onStream;
    if (typeof streamListener !== 'function') {
      return {
        success: false,
        error: 'No stream listener found (modelEngine.onStream / ollama.onStream)',
      };
    }

    const cleanup = streamListener(result.channelId, (data: any) => {
      console.log('[LlamaCppChat Frontend] 📨 RECEIVED IPC EVENT!', JSON.stringify(data).substring(0, 200), 'fullData:', data);
      
      // Handle assistant message chunks
      if (data.role === 'assistant') {
        const newContent = data.content || '';
        accumulatedContent += newContent;
        
        console.log('[LlamaCppChat Frontend] 📝 Chunk content received:', newContent.length, 'chars | Total so far:', accumulatedContent.length);
        
        // Call onChunk callback with incremental content
        if (options.onChunk) {
          console.log('[LlamaCppChat Frontend] 🔄 Calling onChunk callback with:', newContent.length, 'chars');
          options.onChunk(newContent);
        } else {
          console.warn('[LlamaCppChat Frontend] ⚠️ onChunk callback not provided!');
        }
      }
      // Handle status/warning messages from backend stream
      else if (data.type === 'status') {
        console.log('[LlamaCppChat Frontend] 🔍 Status update:', data.content);
        if (options.onStatus) {
          options.onStatus(data);
        }
      }
      else if (data.type === 'warning' || data.status === 'warning') {
        console.warn('[LlamaCppChat Frontend] ⚠️ Runtime warning:', data.content);
        if (options.onStatus) {
          options.onStatus({
            type: 'warning',
            content: data.content || 'Model may be slow or unstable on this hardware',
            status: 'warning',
            risk: data.risk
          });
        }
      }
      // Handle search results
      else if (data.type === 'search_results') {
        console.log('[LlamaCppChat Frontend] 📚 Search results received');
        if (options.onSearch) {
          options.onSearch(data.data);
        }
      }
      // Handle error messages
      else if (data.role === 'error' || data.isError) {
        console.error('[LlamaCppChat Frontend] ❌ Error received:', data.content);
        if (options.onError) {
          options.onError(data.content || 'Stream error');
        }
        cleanup();
      }
      // Handle system messages
      else if (data.role === 'system') {
        console.log('[LlamaCppChat Frontend] ℹ️ System message:', data.content);
      }
      // Handle completion
      else if (data.type === 'done' || data.status === 'done') {
        console.log('[LlamaCppChat Frontend] ✅ Stream completed with', accumulatedContent.length, 'total chars');
        
        // Stream complete
        if (options.onComplete) {
          options.onComplete({
            content: accumulatedContent,
            ...data,
          });
        }
        cleanup();
      } else if (data.type === 'error') {
        console.log('[LlamaCppChat Frontend] ❌ Stream error:', data.error);
        
        // Error occurred
        if (options.onError) {
          options.onError(data.error || 'Stream error');
        }
        cleanup();
      }
    });

    return {
      success: true,
      channelId: result.channelId,
      userMessageId: result.userMessageId,
      assistantMessageId: result.assistantMessageId,
      cleanup,
    };
  } catch (error) {
    console.error('[LlamaCppChat] Failed to send message:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

// ========================================
// LLAMA-CPP (GGUF) DETECTION - ISOLATED PATH
// ========================================

/**
 * Check if LlamaCpp GGUF models are available
 * This checks the llama-cpp runtime with GGUF files
 */
export async function checkLlamaCppAvailability(): Promise<boolean> {
  if (!isElectron() || !(window as any).electronAPI?.modelEngine) {
    return false;
  }

  try {
    const result = await (window as any).electronAPI.modelEngine.checkLlamaCppAvailability();
    return result.available || false;
  } catch (error) {
    console.error('[LlamaCppChat] Availability check failed:', error);
    return false;
  }
}

/**
 * Get list of available LlamaCpp GGUF models
 * Returns GGUF files from the models directory
 */
export async function getLlamaCppModels(): Promise<Array<{
  name: string;
  size: number;
  modified_at: string;
  details?: any;
}>> {
  if (!isElectron() || !(window as any).electronAPI?.modelEngine) {
    return [];
  }

  try {
    const result = await (window as any).electronAPI.modelEngine.listLlamaCppModels();
    if (result.success && result.models) {
      return result.models;
    }
    return [];
  } catch (error) {
    console.error('[LlamaCppChat] Failed to list models:', error);
    return [];
  }
}

// ========================================
// OLLAMA DETECTION - ISOLATED PATH
// ========================================

/**
 * Check if Ollama is available
 * This checks the ollama runtime (requires Ollama CLI installed)
 */
export async function checkOllamaAvailability(): Promise<boolean> {
  if (!isElectron() || !(window as any).electronAPI?.modelEngine) {
    return false;
  }

  try {
    const result = await (window as any).electronAPI.modelEngine.checkOllamaAvailability();
    return result.available || false;
  } catch (error) {
    console.error('[OllamaChat] Availability check failed:', error);
    return false;
  }
}

/**
 * Get list of available Ollama models
 * Returns models from the Ollama service
 */
export async function getOllamaModels(): Promise<Array<{
  name: string;
  size: number;
  modified_at: string;
  details?: any;
}>> {
  if (!isElectron() || !(window as any).electronAPI?.modelEngine) {
    return [];
  }

  try {
    const result = await (window as any).electronAPI.modelEngine.listOllamaModels();
    if (result.success && result.models) {
      return result.models;
    }
    return [];
  } catch (error) {
    console.error('[OllamaChat] Failed to list models:', error);
    return [];
  }
}

/**
 * Get currently selected Ollama model from localStorage
 */
export function getSelectedOllamaModel(): string | null {
  return localStorage.getItem('selectedOllamaModel');
}

/**
 * Set selected Ollama model in localStorage
 */
export function setSelectedOllamaModel(modelName: string): void {
  localStorage.setItem('selectedOllamaModel', modelName);
}

/**
 * Pull/download a LlamaCpp GGUF model
 * Requires a direct download URL
 */
export async function pullLlamaCppModel(
  modelName: string,
  url: string,
  onProgress?: (progress: any) => void
): Promise<{ success: boolean; error?: string }> {
  if (!isElectron() || !(window as any).electronAPI?.modelEngine) {
    return { success: false, error: 'Model Engine not available' };
  }

  try {
    const result = await (window as any).electronAPI.modelEngine.pullLlamaCppModel({ modelName, url });
    
    if (!result.success || !result.channelId) {
      return { success: false, error: result.error };
    }

    // Listen for progress updates
    const cleanup = (window as any).electronAPI.modelEngine.onLlamaCppPullProgress(result.channelId, (data) => {
      if (onProgress) {
        onProgress(data);
      }
      
      if (data.type === 'done' || data.type === 'error') {
        cleanup();
      }
    });

    return { success: true };
  } catch (error) {
    console.error('[LlamaCpp] Failed to pull model:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * Pull/download an Ollama model
 * Pass only the model name (e.g., "mistral", "llama2")
 */
export async function pullOllamaModel(
  modelName: string,
  onProgress?: (progress: any) => void,
  url?: string
): Promise<{ success: boolean; error?: string }> {
  if (!isElectron() || !(window as any).electronAPI?.modelEngine) {
    return { success: false, error: 'Model Engine not available' };
  }

  try {
    const payload = url ? { modelName, url } : modelName;
    const result = await (window as any).electronAPI.modelEngine.pullOllamaModel(payload);
    
    if (!result.success || !result.channelId) {
      return { success: false, error: result.error };
    }

    // Listen for progress updates
    const cleanup = (window as any).electronAPI.modelEngine.onOllamaPullProgress(result.channelId, (data) => {
      if (onProgress) {
        onProgress(data);
      }
      
      if (data.type === 'done' || data.type === 'error') {
        cleanup();
      }
    });

    return { success: true };
  } catch (error) {
    console.error('[OllamaChat] Failed to pull model:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * Delete a LlamaCpp GGUF model
 */
export async function deleteLlamaCppModel(modelName: string): Promise<{ success: boolean; error?: string }> {
  if (!isElectron() || !(window as any).electronAPI?.modelEngine) {
    return { success: false, error: 'Model Engine not available' };
  }

  try {
    const result = await (window as any).electronAPI.modelEngine.deleteLlamaCppModel(modelName);
    return { success: result.success, error: result.error };
  } catch (error) {
    console.error('[LlamaCpp] Failed to delete model:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * Delete an Ollama model
 */
export async function deleteOllamaModel(modelName: string): Promise<{ success: boolean; error?: string }> {
  if (!isElectron() || !(window as any).electronAPI?.modelEngine) {
    return { success: false, error: 'Model Engine not available' };
  }

  try {
    const result = await (window as any).electronAPI.modelEngine.deleteOllamaModel(modelName);
    return { success: result.success, error: result.error };
  } catch (error) {
    console.error('[OllamaChat] Failed to delete model:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}
