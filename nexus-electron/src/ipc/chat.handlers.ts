/**
 * ========================================
 * CHAT COMPLETIONS IPC HANDLERS
 * ========================================
 * 
 * Handles API model chat completions
 * Routes requests to cloud backend
 */

import { ipcMain } from 'electron';
import LocalBackendManager from '../services/LocalBackendManager';
import { UsageManager } from '../services/UsageManager';
import { EntitlementManager } from '../services/EntitlementManager';
import SessionManager from '../services/SessionManager';

/**
 * Chat Completion Payload from Frontend
 */
interface ChatCompletionPayload {
  provider: string;
  apiKey: string;
  model: string;
  messages: Array<{ role: string; content: string }>;
  contextStrategy?: string;
}

/**
 * Register all Chat IPC handlers
 */
export function registerChatHandlers(): void {
  const backendManager = LocalBackendManager;

  /**
   * Send message to API model (Google, OpenAI, etc.)
   * This proxies the request to the cloud backend
   * 
   * @param event IPC event
   * @param payload Chat completion payload with API key and messages
   */
  ipcMain.handle('chat:sendApiMessage', async (event, payload: ChatCompletionPayload) => {
    try {
      // ✅ NO CAPABILITY CHECK: User already passed limit check when saving API key
      // If API key exists in their database, they can use it

      console.log('[IPC Handler] 💬 Received chat:sendApiMessage', {
        provider: payload.provider,
        model: payload.model,
        messagesCount: payload.messages.length,
        contextStrategy: payload.contextStrategy
      });

      // Print full payload for debugging
      console.log('[IPC Handler] 📋 FULL PAYLOAD:', JSON.stringify({
        provider: payload.provider,
        apiKey: payload.apiKey ? `${payload.apiKey.substring(0, 10)}...` : 'MISSING',
        model: payload.model,
        messagesCount: payload.messages.length,
        messages: payload.messages,
        contextStrategy: payload.contextStrategy
      }, null, 2));

      // Validate payload
      if (!payload.provider || !payload.model || !Array.isArray(payload.messages)) {
        return {
          success: false,
          error: 'Invalid payload: provider, model, and messages are required'
        };
      }

      if (!payload.apiKey) {
        return {
          success: false,
          error: `No API key provided for provider: ${payload.provider}`
        };
      }

      // Build the request for cloud backend
      const cloudBackendPayload = {
        provider: payload.provider,
        apiKey: payload.apiKey,
        model: payload.model,
        messages: payload.messages,
        contextStrategy: payload.contextStrategy || 'conversation_history'
      };

      console.log('[IPC Handler] 📤 SENDING TO BACKEND - Endpoint: /api/chat/completions', {
        provider: payload.provider,
        model: payload.model,
        messagesCount: payload.messages.length,
        firstMessage: payload.messages[0],
        lastMessage: payload.messages[payload.messages.length - 1]
      });

      // Proxy to cloud backend (using LocalBackendManager's proxy method)
      const response = await backendManager.sendChatCompletion(cloudBackendPayload);

      console.log('[IPC Handler] ✅ Cloud backend response received:', {
        success: response.success,
        hasMessage: !!response.message,
        messagePreview: response.message?.content?.substring(0, 100),
        error: response.error
      });

      return response;
    } catch (error: any) {
      console.error('[IPC Handler] ❌ Error in chat:sendApiMessage:', error);
      return {
        success: false,
        error: error.message || 'Failed to send message'
      };
    }
  });

  /**
   * Stream message to API model
   * Returns streamed chunks as they arrive
   * 
   * @param event IPC event
   * @param payload Chat completion payload
   */
  ipcMain.handle('chat:streamApiMessage', async (event, payload: ChatCompletionPayload) => {
    try {
      // ✅ NO CAPABILITY CHECK: User already passed limit check when saving API key
      // If API key exists in their database, they can use it

      console.log('[IPC Handler] 🌊 Received chat:streamApiMessage (streaming)', {
        provider: payload.provider,
        model: payload.model
      });

      // For now, use non-streaming endpoint
      // TODO: Implement proper streaming with event emitters
      const response = await backendManager.streamChatCompletion({
        provider: payload.provider,
        apiKey: payload.apiKey,
        model: payload.model,
        messages: payload.messages,
        contextStrategy: payload.contextStrategy || 'conversation_history'
      });

      return response;
    } catch (error: any) {
      console.error('[IPC Handler] ❌ Error in chat:streamApiMessage:', error);
      return {
        success: false,
        error: error.message || 'Failed to stream message'
      };
    }
  });

  /**
   * Send compare mode request to cloud backend
   * Sends message to multiple models simultaneously
   * 
   * @param event IPC event
   * @param payload Compare mode payload with multiple models
   */
  ipcMain.handle('chat:sendCompareMessage', async (event, payload: any) => {
    console.log('\n\n');
    console.log('🔵🔵🔵🔵🔵🔵🔵🔵🔵🔵🔵🔵🔵🔵🔵🔵🔵🔵🔵🔵🔵');
    console.log('🔵 IPC HANDLER: chat:sendCompareMessage');
    console.log('🔵🔵🔵🔵🔵🔵🔵🔵🔵🔵🔵🔵🔵🔵🔵🔵🔵🔵🔵🔵🔵');
    console.log('[IPC Handler] 💬 Received compare mode request:', {
      requestId: payload.requestId,
      mode: payload.mode,
      modelsCount: payload.models?.length,
      messagesCount: payload.messages?.length,
      contextStrategy: payload.contextStrategy
    });

    try {
      // Validate payload
      if (!payload.models || !Array.isArray(payload.models) || payload.models.length < 2) {
        return {
          success: false,
          error: 'Invalid payload: At least 2 models are required for compare mode'
        };
      }

      if (!payload.messages || !Array.isArray(payload.messages)) {
        return {
          success: false,
          error: 'Invalid payload: messages array is required'
        };
      }

      console.log('[IPC Handler] 📋 Compare Request Details:');
      console.log('  - Request ID:', payload.requestId);
      console.log('  - Models:', payload.models.map((m: any) => `${m.provider}/${m.model}`));
      console.log('  - Messages Count:', payload.messages.length);
      console.log('  - Context Strategy:', payload.contextStrategy);
      console.log('');

      // Forward to cloud backend via LocalBackendManager
      const response = await backendManager.sendCompareRequest(payload);

      console.log('[IPC Handler] ✅ Compare response received:', {
        success: response.success,
        hasResponses: !!response.responses,
        responsesCount: response.responses?.length,
        error: response.error
      });

      console.log('🔵🔵🔵 IPC HANDLER COMPLETE 🔵🔵🔵\n\n');

      return response;
    } catch (error: any) {
      console.error('[IPC Handler] ❌ Error in chat:sendCompareMessage:', error);
      return {
        success: false,
        error: error.message || 'Failed to send compare request'
      };
    }
  });
}

