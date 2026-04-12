/**
 * ========================================
 * API KEYS IPC HANDLERS
 * ========================================
 * 
 * Handles fetching and managing API keys
 * Keys are stored encrypted in database
 * Decryption happens in backend only
 */

import { ipcMain } from 'electron';
import LocalBackendManager from '../services/LocalBackendManager';

/**
 * Register all API Keys IPC handlers
 */
export function registerApiKeysHandlers(): void {
  const backendManager = LocalBackendManager;

  /**
   * Get API key for a specific provider
   * Returns decrypted key from database
   * 
   * @param event IPC event
   * @param provider Provider name (google, openai, groq, anthropic, cohere)
   * @param userId User ID
   */
  ipcMain.handle('apiKeys:getKeyForProvider', async (event, provider: string, userId?: string) => {
    console.log(`[IPC Handler] 🔑 Received call to apiKeys:getKeyForProvider for provider: ${provider}, user: ${userId}`);
    try {
      // Validate provider
      if (!provider || typeof provider !== 'string') {
        console.error('[IPC Handler] ❌ Invalid provider:', provider);
        return {
          success: false,
          error: 'Provider must be a non-empty string'
        };
      }

      // Call backend manager to fetch and decrypt key
      const result = await backendManager.getApiKeyForProvider(provider, userId);
      
      console.log(`[IPC Handler] ✅ API key fetched for ${provider}:`, {
        success: result.success,
        hasKey: !!result.data,
        keyLength: result.data?.length || 0
      });
      
      return {
        success: true,
        data: result.data,
        error: result.error || undefined
      };
    } catch (error: any) {
      console.error(`[IPC Handler] ❌ Error fetching API key for ${provider}:`, error);
      return {
        success: false,
        error: error.message || 'Failed to fetch API key'
      };
    }
  });

  /**
   * Get all active API keys
   * Returns array of {provider, key} pairs
   * 
   * @param event IPC event
   * @param userId User ID
   */
  ipcMain.handle('apiKeys:getAllActiveKeys', async (event, userId?: string) => {
    console.log(`[IPC Handler] 🔑 Received call to apiKeys:getAllActiveKeys for user: ${userId}`);
    try {
      const result = await backendManager.getAllActiveApiKeys(userId);
      
      console.log('[IPC Handler] ✅ All active API keys fetched:', {
        success: result.success,
        count: result.data?.length || 0
      });
      
      return {
        success: true,
        data: result.data || [],
        error: result.error || undefined
      };
    } catch (error: any) {
      console.error('[IPC Handler] ❌ Error fetching all API keys:', error);
      return {
        success: false,
        data: [],
        error: error.message || 'Failed to fetch API keys'
      };
    }
  });

  /**
   * Get a specific API key by ID
   * 
   * @param event IPC event
   * @param keyId Key ID from database
   */
  ipcMain.handle('apiKeys:getKeyById', async (event, keyId: string) => {
    console.log(`[IPC Handler] 🔑 Received call to apiKeys:getKeyById for ID: ${keyId}`);
    try {
      if (!keyId || typeof keyId !== 'string') {
        console.error('[IPC Handler] ❌ Invalid keyId:', keyId);
        return {
          success: false,
          error: 'Key ID must be a non-empty string'
        };
      }

      const result = await backendManager.getApiKeyById(keyId);
      
      console.log(`[IPC Handler] ✅ API key fetched for ID ${keyId}:`, {
        success: result.success,
        hasKey: !!result.data
      });
      
      return {
        success: true,
        data: result.data,
        error: result.error || undefined
      };
    } catch (error: any) {
      console.error(`[IPC Handler] ❌ Error fetching API key by ID:`, error);
      return {
        success: false,
        error: error.message || 'Failed to fetch API key'
      };
    }
  });
}
