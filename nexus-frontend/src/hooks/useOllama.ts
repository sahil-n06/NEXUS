/**
 * ========================================
 * OLLAMA HOOK - React Hook for Ollama Integration
 * ========================================
 * 
 * Provides easy access to local Ollama LLM functionality
 * Handles streaming, model management, and chat operations
 */

import { useState, useEffect, useCallback } from 'react';

export interface OllamaModel {
  name: string;
  modified_at: string;
  size: number;
  digest: string;
  details?: {
    format: string;
    family: string;
    parameter_size: string;
  };
}

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export interface StreamData {
  type: 'chunk' | 'done' | 'error';
  data?: any;
  error?: string;
}

/**
 * Hook for using Ollama local LLM
 */
export function useOllama() {
  const [isAvailable, setIsAvailable] = useState<boolean>(false);
  const [models, setModels] = useState<OllamaModel[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const electronAPI = (window as any).electronAPI;

  /**
   * Check if Ollama is available
   */
  const checkAvailability = useCallback(async () => {
    if (!electronAPI?.ollama) {
      setIsAvailable(false);
      return false;
    }

    try {
      const result = await electronAPI.ollama.checkAvailability();
      setIsAvailable(result.available || false);
      return result.available || false;
    } catch (err) {
      console.error('[Ollama] Availability check failed:', err);
      setIsAvailable(false);
      return false;
    }
  }, [electronAPI]);

  /**
   * Load available models
   */
  const loadModels = useCallback(async () => {
    if (!electronAPI?.ollama) {
      setError('Electron API not available');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const result = await electronAPI.ollama.listModels();
      if (result.success && result.models) {
        setModels(result.models);
      } else {
        setError(result.error || 'Failed to load models');
      }
    } catch (err) {
      console.error('[Ollama] Failed to load models:', err);
      setError(err instanceof Error ? err.message : 'Failed to load models');
    } finally {
      setIsLoading(false);
    }
  }, [electronAPI]);

  /**
   * Send chat message with streaming
   */
  const sendChat = useCallback(async (
    conversationId: string,
    userId: string,
    model: string,
    messages: ChatMessage[],
    onStream: (data: StreamData) => void,
    options?: {
      temperature?: number;
      systemPrompt?: string;
    }
  ) => {
    if (!electronAPI?.ollama) {
      throw new Error('Electron API not available');
    }

    try {
      const result = await electronAPI.ollama.chat({
        conversationId,
        userId,
        model,
        messages,
        temperature: options?.temperature,
        systemPrompt: options?.systemPrompt,
      });

      if (!result.success || !result.channelId) {
        throw new Error(result.error || 'Failed to start chat');
      }

      // Listen for streaming events
      const cleanup = electronAPI.ollama.onStream(result.channelId, (data: StreamData) => {
        onStream(data);
      });

      return {
        channelId: result.channelId,
        userMessageId: result.userMessageId,
        assistantMessageId: result.assistantMessageId,
        cleanup,
      };
    } catch (err) {
      console.error('[Ollama] Chat failed:', err);
      throw err;
    }
  }, [electronAPI]);

  /**
   * Generate simple completion
   */
  const generate = useCallback(async (
    model: string,
    prompt: string,
    onStream: (data: StreamData) => void,
    options?: {
      system?: string;
      temperature?: number;
    }
  ) => {
    if (!electronAPI?.ollama) {
      throw new Error('Electron API not available');
    }

    try {
      const result = await electronAPI.ollama.generate({
        model,
        prompt,
        system: options?.system,
        temperature: options?.temperature,
      });

      if (!result.success || !result.channelId) {
        throw new Error(result.error || 'Failed to start generation');
      }

      // Listen for streaming events
      const cleanup = electronAPI.ollama.onStream(result.channelId, (data: StreamData) => {
        onStream(data);
      });

      return {
        channelId: result.channelId,
        cleanup,
      };
    } catch (err) {
      console.error('[Ollama] Generate failed:', err);
      throw err;
    }
  }, [electronAPI]);

  /**
   * Pull/download a model
   */
  const pullModel = useCallback(async (
    modelName: string,
    onProgress: (data: any) => void
  ) => {
    if (!electronAPI?.ollama) {
      throw new Error('Electron API not available');
    }

    try {
      const result = await electronAPI.ollama.pullModel(modelName);

      if (!result.success || !result.channelId) {
        throw new Error(result.error || 'Failed to start model pull');
      }

      // Listen for progress events
      const cleanup = electronAPI.ollama.onPullProgress(result.channelId, (data: any) => {
        onProgress(data);
      });

      return {
        channelId: result.channelId,
        cleanup,
      };
    } catch (err) {
      console.error('[Ollama] Pull model failed:', err);
      throw err;
    }
  }, [electronAPI]);

  /**
   * Delete a model
   */
  const deleteModel = useCallback(async (modelName: string) => {
    if (!electronAPI?.ollama) {
      throw new Error('Electron API not available');
    }

    try {
      const result = await electronAPI.ollama.deleteModel(modelName);
      if (!result.success) {
        throw new Error(result.error || 'Failed to delete model');
      }
      
      // Reload models after deletion
      await loadModels();
    } catch (err) {
      console.error('[Ollama] Delete model failed:', err);
      throw err;
    }
  }, [electronAPI, loadModels]);

  /**
   * Get model information
   */
  const getModelInfo = useCallback(async (modelName: string) => {
    if (!electronAPI?.ollama) {
      throw new Error('Electron API not available');
    }

    try {
      const result = await electronAPI.ollama.modelInfo(modelName);
      if (!result.success) {
        throw new Error(result.error || 'Failed to get model info');
      }
      return result.info;
    } catch (err) {
      console.error('[Ollama] Get model info failed:', err);
      throw err;
    }
  }, [electronAPI]);

  // Check availability on mount
  useEffect(() => {
    checkAvailability();
  }, [checkAvailability]);

  return {
    isAvailable,
    models,
    isLoading,
    error,
    checkAvailability,
    loadModels,
    sendChat,
    generate,
    pullModel,
    deleteModel,
    getModelInfo,
  };
}

export default useOllama;
