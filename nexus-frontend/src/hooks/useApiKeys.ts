import { useState, useCallback } from 'react';
import { api } from '@/lib/api';
import { useApp } from '@/hooks/useApp';

export interface ExternalApi {
/* Lines 5-18 omitted */
    lastRefreshed?: string;
  };
}

export interface ApiKeyResponse {
/* Lines 23-35 omitted */
  validatedAt?: string;
}

/**
 * Hook for managing user API keys
 * Uses unified API layer (IPC for Electron, HTTP for Web)
 */
export function useApiKeys() {
  const { user } = useApp();
  const [apiKeys, setApiKeys] = useState<ExternalApi[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Get current user ID (desktop app - single user fallback)
  const getCurrentUserId = useCallback((): string => {
    return user?.id || 'desktop-user';
  }, [user]);

  // Fetch all API keys for current user
  const fetchApiKeys = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const userId = getCurrentUserId();
      console.log('[useApiKeys] Fetching keys for user:', userId);
      const data = await api.externalApi.list(userId);
      setApiKeys(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setError(err.message || 'Failed to fetch API keys');
      setApiKeys([]);
    } finally {
      setIsLoading(false);
    }
  }, [getCurrentUserId]);

  // Validate API key
  const verifyApiKey = useCallback(async (data: { 
    provider: string; 
    api_key: string; 
    name?: string 
  }): Promise<ApiKeyResponse> => {
    setError(null);
    try {
      return await api.externalApi.validate({ ...data, userId: getCurrentUserId() });
    } catch (err: any) {
/* Lines 83-90 omitted */
    }
  }, [getCurrentUserId]);

  // Add new API key (validate + save)
  const addApiKey = useCallback(async (data: { 
    provider: string; 
    api_key: string; 
    name?: string 
  }): Promise<ApiKeyResponse> => {
    setError(null);
    try {
      const userId = getCurrentUserId();
      // First validate
      const validateResponse = await api.externalApi.validate({ ...data, userId });
      if (!validateResponse.success) {
        return validateResponse;
      }

      // Then save
      const saveResponse = await api.externalApi.save({
        name: data.name || data.provider,
        provider: data.provider,
        api_key: data.api_key,
        models: validateResponse.models,
        modelCount: validateResponse.modelCount,
        userId
      });

      // Refresh the list
      await fetchApiKeys();
      
      return { success: true, data: saveResponse };
    } catch (err: any) {
/* Lines 123-130 omitted */
    }
  }, [fetchApiKeys, getCurrentUserId]);

  // Save validated API key
  const saveApiKey = useCallback(async (data: { 
    name: string; 
    provider: string; 
    api_key: string; 
    models?: any[];
    modelCount?: number;
    selectedModels?: any[];
  }): Promise<ApiKeyResponse> => {
    setError(null);
    try {
      const userId = getCurrentUserId();
      console.log('[useApiKeys] Saving API key for user:', userId);
      const savedData = await api.externalApi.save({
        name: data.name,
        provider: data.provider,
        api_key: data.api_key,
        models: data.models,
        modelCount: data.modelCount,
        selectedModels: data.selectedModels,
        userId
      });
      
      // Refresh the list
      await fetchApiKeys();
      
      return { success: true, data: savedData };
    } catch (err: any) {
/* Lines 163-170 omitted */
    }
  }, [fetchApiKeys, getCurrentUserId]);

  // Update API key
  const updateApiKey = useCallback(async (apiId: string, updates: any): Promise<ApiKeyResponse> => {
    setError(null);
    try {
      const userId = getCurrentUserId();
      const updatedData = await api.externalApi.update(apiId, { ...updates, userId });
      
      // Refresh the list to get updated metadata
      await fetchApiKeys();
      
      return { success: true, data: updatedData };
    } catch (err: any) {
/* Lines 188-195 omitted */
    }
  }, [fetchApiKeys, getCurrentUserId]);

  // Toggle API key status
  const toggleApiStatus = useCallback(async (
    apiId: string, 
    isActive: boolean
  ): Promise<ApiKeyResponse> => {
    setError(null);
    try {
      const userId = getCurrentUserId();
      await api.externalApi.toggle(apiId, isActive, userId);
      
      // Update local state
      setApiKeys(prev => 
        prev.map(key => 
          key._id === apiId ? { ...key, is_active: isActive } : key
        )
      );
      
      return { success: true };
    } catch (err: any) {
/* Lines 218-225 omitted */
    }
  }, [getCurrentUserId]);

  // Delete API key
  const deleteApiKey = useCallback(async (apiId: string): Promise<ApiKeyResponse> => {
    setError(null);
    try {
      const userId = getCurrentUserId();
      await api.externalApi.delete(apiId, userId);
      
      // Update local state
      setApiKeys(prev => prev.filter(key => key._id !== apiId));
      
      return { success: true };
    } catch (err: any) {
/* Lines 240-247 omitted */
    }
  }, [getCurrentUserId]);
/* Lines 249-261 omitted */

  return {
    apiKeys,
    isLoading,
    error,
    fetchApiKeys,
    verifyApiKey,
    addApiKey,
    saveApiKey,
    updateApiKey,
    toggleApiStatus,
    deleteApiKey,
  };
}
