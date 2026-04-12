/**
 * API Chat Service
 * Handles API model requests with structured payload format
 * Sends to local backend → cloud backend → external API
 */

import { api } from '@/lib/api';
import {
  extractApiModelNameFromModelId,
  extractApiProviderFromModelId,
  isApiModel as isApiRoutedModel,
  isOllamaModel as isOllamaRoutedModel,
} from '@/services/modelRouting.service';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ChatCompletionPayload {
  provider: string;
  apiKey: string;
  model: string;
  messages: ChatMessage[];
  contextStrategy: 'conversation_history' | 'recent_context' | 'summarize' | 'none';
}

export interface ChatCompletionResponse {
  success: boolean;
  message?: {
    role: 'assistant';
    content: string;
  };
  error?: string;
}

/**
 * Extract provider from model ID
 * Example: "google_gemini-2.5-flash" → "google"
 */
export function extractProviderFromModelId(modelId: string): string {
  return extractApiProviderFromModelId(modelId);
}

/**
 * Extract model name from model ID
 * Example: "google_gemini-2.5-flash" → "gemini-2.5-flash"
 */
export function extractModelNameFromModelId(modelId: string): string {
  return extractApiModelNameFromModelId(modelId);
}

/**
 * Fetch API key for a provider from backend
 */
export async function fetchApiKeyForProvider(
  provider: string,
  userId?: string
): Promise<{ success: boolean; apiKey?: string; error?: string }> {
  try {
    console.log(`[apiChat] Fetching API key for provider: ${provider}, user: ${userId || 'current'}`);
    
    const response = await (window as any).electronAPI?.apiKeys?.getKeyForProvider(provider, userId);
    
    if (!response) {
      const errorMsg = 'No electronAPI available - App not running in Electron environment';
      console.error(`[apiChat] ❌ ${errorMsg}`);
      return { success: false, error: errorMsg };
    }
    
    if (!response.success) {
      const errorMsg = response.error || `No API key configured for ${provider}`;
      console.error(`[apiChat] ❌ Failed to fetch API key for ${provider}:`, errorMsg);
      return { success: false, error: errorMsg };
    }
    
    if (!response.data) {
      const errorMsg = `API key is empty for ${provider}. Please configure it in Settings.`;
      console.error(`[apiChat] ❌ ${errorMsg}`);
      return { success: false, error: errorMsg };
    }
    
    console.log(`[apiChat] ✅ API key fetched successfully for provider: ${provider}`);
    return { success: true, apiKey: response.data };
  } catch (error: any) {
    const errorMsg = error.message || 'Unknown error while fetching API key';
    console.error(`[apiChat] ❌ Error fetching API key for ${provider}:`, errorMsg);
    return { success: false, error: errorMsg };
  }
}

/**
 * Send message to API model with structured payload
 * This calls the local backend which proxies to cloud backend
 */
export async function sendMessageToApiModel(
  modelId: string,
  messages: ChatMessage[],
  contextStrategy: 'conversation_history' | 'recent_context' | 'summarize' | 'none' = 'conversation_history',
  onProgress?: (chunk: string) => void,
  signal?: AbortSignal,
  userId?: string
): Promise<ChatCompletionResponse> {
  try {
    // Step 1: Extract provider and model name
    const provider = extractProviderFromModelId(modelId);
    const modelName = extractModelNameFromModelId(modelId);
    
    console.log('[apiChat] 📋 Preparing payload:', {
      modelId,
      provider,
      modelName,
      messagesCount: messages.length,
      contextStrategy,
      userId
    });
    
    if (!provider) {
      return {
        success: false,
        error: 'Cannot determine provider for model: ' + modelId
      };
    }
    
    // Step 2: Fetch API key for this provider
    const keyResult = await fetchApiKeyForProvider(provider, userId);
    if (!keyResult.success || !keyResult.apiKey) {
      return {
        success: false,
        error: `No API key found for provider: ${provider}. Please add it in Settings.`
      };
    }
    
    // Step 3: Create structured payload
    const payload: ChatCompletionPayload = {
      provider,
      apiKey: keyResult.apiKey,
      model: modelName,
      messages,
      contextStrategy
    };
    
    console.log('[apiChat] 📤 Sending payload to cloud backend:', {
      provider: payload.provider,
      model: payload.model,
      messagesCount: payload.messages.length,
      contextStrategy: payload.contextStrategy
    });
    
    // Step 4: Check if running in Electron
    const isElectronEnv = typeof window !== 'undefined' && (window as any).electronAPI !== undefined;
    
    let result: ChatCompletionResponse;
    
    if (isElectronEnv) {
      // Use IPC to send to backend in Electron
      console.log('[apiChat] 💻 Using Electron IPC for API model chat');
      
      // 🔴 DETAILED MESSAGE LOGGING BEFORE IPC
      console.log('\n\n');
      console.log('🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴');
      console.log('🔴 MESSAGES BEING SENT TO IPC');
      console.log('🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴');
      console.log('Total messages:', payload.messages.length);
      console.log('Provider:', payload.provider);
      console.log('Model:', payload.model);
      console.log('\nAll messages:');
      payload.messages.forEach((msg, idx) => {
        console.log(`\n[${idx + 1}] ${msg.role.toUpperCase()}`);
        console.log(`Content length: ${msg.content.length} chars`);
        console.log(`Content:\n${msg.content}`);
        console.log('---');
      });
      console.log('🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴🔴\n\n');
      
      try {
        console.log('[apiChat] 📤 Calling electronAPI.chat.sendApiMessage...');
        result = await (window as any).electronAPI.chat.sendApiMessage(payload);
        console.log('[apiChat] 📥 IPC Response:', {
          success: result?.success,
          hasMessage: !!result?.message,
          error: result?.error,
          messagePreview: result?.message?.content?.substring(0, 100)
        });
      } catch (error: any) {
        console.error('[apiChat] ❌ IPC error:', {
          message: error?.message,
          error: error?.error,
          toString: String(error),
          stack: error?.stack
        });
        throw error;
      }
    } else {
      // Use HTTP fetch for web version
      console.log('[apiChat] 🌐 Using HTTP fetch for API model chat');
      const response = await fetch('/api/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('authToken')}`
        },
        body: JSON.stringify(payload),
        signal
      });
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(
          errorData.error || 
          `API request failed: ${response.status} ${response.statusText}`
        );
      }
      
      result = await response.json();
    }
    
    console.log('[apiChat] ✅ Response received:', {
      success: result.success,
      hasMessage: !!result.message,
      contentLength: result.message?.content.length
    });
    
    return result;
  } catch (error: any) {
    console.error('[apiChat] ❌ Error sending message:', error);
    return {
      success: false,
      error: error.message || 'Failed to send message to API model'
    };
  }
}

/**
 * Stream message to API model (with chunks)
 * For real-time token streaming
 */
export async function streamMessageToApiModel(
  modelId: string,
  messages: ChatMessage[],
  contextStrategy: 'conversation_history' | 'recent_context' | 'summarize' | 'none' = 'conversation_history',
  onChunk?: (chunk: string) => void,
  onError?: (error: string) => void,
  signal?: AbortSignal,
  userId?: string
): Promise<void> {
  try {
    // Step 1: Extract provider and model name
    const provider = extractProviderFromModelId(modelId);
    const modelName = extractModelNameFromModelId(modelId);
    
    console.log('[apiChat] 🌊 Streaming message:', {
      provider,
      modelName,
      messagesCount: messages.length,
      userId
    });
    
    if (!provider) {
      onError?.('Cannot determine provider for model: ' + modelId);
      return;
    }
    
    // Step 2: Fetch API key
    const keyResult = await fetchApiKeyForProvider(provider, userId);
    if (!keyResult.success || !keyResult.apiKey) {
      onError?.(`No API key found for provider: ${provider}`);
      return;
    }
    
    // Step 3: Create payload
    const payload: ChatCompletionPayload = {
      provider,
      apiKey: keyResult.apiKey,
      model: modelName,
      messages,
      contextStrategy
    };
    
    console.log('[apiChat] 📡 Streaming from cloud backend');
    
    // Step 4: Send streaming request
    const response = await fetch('/api/chat/completions/stream', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${localStorage.getItem('authToken')}`
      },
      body: JSON.stringify(payload),
      signal
    });
    
    if (!response.ok) {
      throw new Error(`Streaming request failed: ${response.status}`);
    }
    
    // Step 5: Handle SSE stream
    const reader = response.body?.getReader();
    const decoder = new TextDecoder();
    
    if (!reader) {
      onError?.('No response body available');
      return;
    }
    
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      
      const chunk = decoder.decode(value);
      // Parse SSE format: "data: {content}\n\n"
      const lines = chunk.split('\n');
      
      for (const line of lines) {
        if (line.startsWith('data: ')) {
          const content = line.substring(6);
          if (content && content !== '[DONE]') {
            onChunk?.(content);
          }
        }
      }
    }
    
    console.log('[apiChat] ✅ Streaming completed');
  } catch (error: any) {
    console.error('[apiChat] ❌ Streaming error:', error);
    onError?.(error.message || 'Streaming failed');
  }
}

/**
 * Check if model is API-based (has provider prefix)
 */
export function isApiModel(modelId: string): boolean {
  return isApiRoutedModel(modelId);
}

/**
 * Check if model is Ollama (no provider prefix)
 */
export function isOllamaModel(modelId: string): boolean {
  return isOllamaRoutedModel(modelId);
}
