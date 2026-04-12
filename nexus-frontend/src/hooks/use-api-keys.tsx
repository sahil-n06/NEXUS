import { useState, useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalApi, apiKeysService, Provider } from '../services/apiKeys.service';
import { useToast } from './use-toast';
import { useOnlineGuard } from './useNetworkStatus';
import { useApp } from './useApp';

export function useApiKeys() {
  const [isLoading, setIsLoading] = useState(false);
  const { toast } = useToast();
  const { user } = useApp();
  const queryClient = useQueryClient();
  const { isOnline, canReachBackend } = useOnlineGuard();

  // Fetch all API keys with React Query - Using Electron IPC
  const {
    data: apiKeys = [],
    isLoading: isQueryLoading,
    refetch: fetchApiKeys
  } = useQuery<ExternalApi[]>({
    queryKey: ['user-api-keys', user?.id],
    queryFn: async () => {
      if (!(window as any).electronAPI) {
        throw new Error('Electron API not available');
      }
      
      const userId = user?.id || 'desktop-user';
      console.log('[use-api-keys] Fetching keys for user:', userId);
      const response = await (window as any).electronAPI.externalApi.list(userId);
      if (response.success && Array.isArray(response.data)) {
        return response.data;
      }
      throw new Error('Failed to fetch API keys');
    },
    staleTime: 5 * 60 * 1000, // 5 minutes
    gcTime: 10 * 60 * 1000, // 10 minutes
    refetchOnWindowFocus: false,
    retry: 2,
    enabled: !!user?.id || true // Allow fallback
  });

  // Function to invalidate related queries (including model lists)
  const invalidateRelatedQueries = useCallback(async () => {
    console.log('🔄 Invalidating related queries after API key change...');
    await queryClient.invalidateQueries({ queryKey: ['user-api-keys'] });
    await queryClient.invalidateQueries({ queryKey: ['categorized-models'] });
    await queryClient.invalidateQueries({ queryKey: ['available-models'] });
    console.log('✅ Related queries invalidated');
  }, [queryClient]);

  // Add new API key - Using Electron IPC
  const addApiKey = useCallback(async (data: { name: string; provider: string; api_key: string; models?: any[]; modelCount?: number; selectedModels?: any[] }) => {
    setIsLoading(true);
    try {
      if (!(window as any).electronAPI) {
        throw new Error('Electron API not available');
      }
      
      const userId = user?.id || 'desktop-user';
      const response = await (window as any).electronAPI.externalApi.save({
        ...data,
        userId
      });

      if (response.success) {
        toast({
          title: 'Success',
          description: 'API key added successfully',
        });
        await invalidateRelatedQueries(); // Trigger real-time updates
      }
      return response;
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: error.message,
      });
      throw error;
    } finally {
      setIsLoading(false);
    }
  }, [invalidateRelatedQueries, toast, user?.id]);

  // Save API key - Using Electron IPC
  const saveApiKey = useCallback(async (data: { 
    name: string; 
    provider: string; 
    api_key: string; 
    models?: any[]; 
    modelCount?: number; 
    selectedModels?: any[] 
  }) => {
    setIsLoading(true);
    try {
      if (!(window as any).electronAPI) {
        throw new Error('Electron API not available');
      }
      
      const userId = user?.id || 'desktop-user';
      console.log('[use-api-keys] Saving API key for user:', userId, data.name);
      
      const response = await (window as any).electronAPI.externalApi.save({
        ...data,
        userId
      });

      if (response.success) {
        toast({
          title: 'Success',
          description: 'API key saved successfully',
        });
        await invalidateRelatedQueries(); // Trigger real-time updates
      } else {
        throw new Error(response.error || 'Failed to save API key');
      }
      return response;
    } catch (error: any) {
      console.error('[use-api-keys] Save error:', error);
      toast({
        variant: 'destructive',
        title: 'Error',
        description: error.message,
      });
      throw error;
    } finally {
      setIsLoading(false);
    }
  }, [invalidateRelatedQueries, toast, user?.id]);

  // Update API key - Using Electron IPC
  const updateApiKey = useCallback(async (apiId: string, updates: Partial<ExternalApi>) => {
    setIsLoading(true);
    try {
      if (!(window as any).electronAPI) {
        throw new Error('Electron API not available');
      }
      const response = await (window as any).electronAPI.externalApi.update(apiId, updates);
      if (response.success) {
        toast({
          title: 'Success',
          description: 'API key updated successfully',
        });
        await invalidateRelatedQueries(); // Trigger real-time updates
      } else {
        throw new Error(response.error || 'Failed to update API key');
      }
      return response;
    } catch (error: any) {
      console.error('[use-api-keys] Update error:', error);
      toast({
        variant: 'destructive',
        title: 'Error',
        description: error.message,
      });
      throw error;
    } finally {
      setIsLoading(false);
    }
  }, [invalidateRelatedQueries, toast]);

  // Delete API key - Using Electron IPC
  const deleteApiKey = useCallback(async (apiId: string) => {
    setIsLoading(true);
    try {
      if (!(window as any).electronAPI) {
        throw new Error('Electron API not available');
      }
      const response = await (window as any).electronAPI.externalApi.delete(apiId);
      if (response.success) {
        toast({
          title: 'Success',
          description: 'API key deleted successfully',
        });
        await invalidateRelatedQueries(); // Trigger real-time updates
      } else {
        throw new Error(response.error || 'Failed to delete API key');
      }
      return response;
    } catch (error: any) {
      console.error('[use-api-keys] Delete error:', error);
      toast({
        variant: 'destructive',
        title: 'Error',
        description: error.message,
      });
      throw error;
    } finally {
      setIsLoading(false);
    }
  }, [invalidateRelatedQueries, toast]);

  // Toggle API key status - Using Electron IPC
  const toggleApiStatus = useCallback(async (apiId: string, isActive: boolean) => {
    setIsLoading(true);
    try {
      if (!(window as any).electronAPI) {
        throw new Error('Electron API not available');
      }
      const response = await (window as any).electronAPI.externalApi.toggle(apiId, isActive);
      if (response.success) {
        toast({
          title: 'Success',
          description: `API key ${isActive ? 'activated' : 'deactivated'} successfully`,
        });
        await invalidateRelatedQueries(); // Trigger real-time updates
      }
      return response;
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: error.message,
      });
      throw error;
    } finally {
      setIsLoading(false);
    }
  }, [invalidateRelatedQueries, toast]);

  // Verify API key with provider - Using Electron IPC
  const verifyApiKey = useCallback(async (data: { provider: string; api_key: string; name?: string }) => {
    // Check if online before validation
    if (!isOnline || !canReachBackend) {
      toast({
        variant: 'destructive',
        title: '📵 You\'re Offline',
        description: 'API key validation requires an active internet connection. Please check your network and try again.',
      });
      return { success: false, error: 'Network connection required' };
    }

    setIsLoading(true);
    try {
      if (!(window as any).electronAPI) {
        throw new Error('Electron API not available');
      }
      
      console.log('[API Validation] Starting validation for provider:', data.provider);
      
      // ✅ Add timeout wrapper (60 seconds)
      const timeoutPromise = new Promise((_, reject) => {
        setTimeout(() => reject(new Error('Validation timeout - provider took too long to respond (60s)')), 60000);
      });
      
      const userId = user?.id || 'desktop-user';
      const validationPromise = (window as any).electronAPI.externalApi.validate({
        ...data,
        userId
      });
      
      const response = await Promise.race([validationPromise, timeoutPromise]) as any;
      
      console.log('[API Validation] Response received:', response);
      
      if (response.success) {
        const modelCount = (response.data as any)?.modelCount ?? 0;
        toast({
          title: 'Validation Successful',
          description: `API key validated with ${data.provider}. Found ${modelCount} models.`,
        });
      } else {
        // ✅ Properly extract error message from response
        let errorMessage = 'Validation failed';
        if (response.error) {
          if (typeof response.error === 'string') {
            errorMessage = response.error;
          } else if (typeof response.error === 'object') {
            // Try to extract message from error object
            errorMessage = response.error.message || response.error.error || JSON.stringify(response.error);
          }
        }
        console.log('[API Validation] Throwing error:', errorMessage);
        throw new Error(errorMessage);
      }
      return response;
    } catch (error: any) {
      console.error('[API Validation] Error:', error);
      toast({
        variant: 'destructive',
        title: 'Validation Failed',
        description: error.message || 'Unknown error occurred',
      });
      throw error;
    } finally {
      setIsLoading(false);
    }
  }, [toast, isOnline, canReachBackend]);

  return {
    apiKeys,
    isLoading: isLoading || isQueryLoading,
    fetchApiKeys,
    addApiKey,
    saveApiKey,
    updateApiKey,
    deleteApiKey,
    toggleApiStatus,
    verifyApiKey,
    invalidateRelatedQueries, // Add this for manual triggers
  };
}

// Hook to fetch supported providers
export function useSupportedProviders() {
  const { toast } = useToast();

  const {
    data: providers = [],
    isLoading,
    error
  } = useQuery<Provider[]>({
    queryKey: ['supported-providers'],
    queryFn: async () => {
      const response = await apiKeysService.getSupportedProviders();
      if (response.success && response.data?.providers) {
        return response.data.providers;
      }
      throw new Error('Failed to fetch providers');
    },
    staleTime: 60 * 60 * 1000, // 1 hour - providers don't change often
    gcTime: 24 * 60 * 60 * 1000, // 24 hours
    refetchOnWindowFocus: false,
    retry: 2
  });

  return {
    providers,
    isLoading,
    error
  };
}