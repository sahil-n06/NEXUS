import { axiosInstance } from './axios-instance';

export interface ExternalApi {
  _id: string;
  name: string;
  provider: string;
  api_key: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  metadata?: {
    models?: any[];
    modelCount?: number;
    selectedModels?: any[];
    lastRefreshed?: string;
    model_json?: string;
  };
}

export interface ApiKeyResponse {
  success: boolean;
  data?: ExternalApi | ExternalApi[];
  message?: string;
  error?: string;
}

export interface Provider {
  value: string;
  label: string;
  description?: string;
}

export interface ProvidersResponse {
  success: boolean;
  data?: {
    providers: Provider[];
  };
  error?: string;
}

class ApiKeysService {
  private readonly baseUrl = '/api/user/external-apis';

  // Get all API keys
  async getAllApiKeys(): Promise<ApiKeyResponse> {
    try {
      const response = await axiosInstance.get(this.baseUrl);
      return response.data;
    } catch (error: any) {
      throw this.handleError(error);
    }
  }

  // Validate user API key via IPC (calls both /validate and /models endpoints)
  async validateApiKey(data: { provider?: string; api_key: string; name?: string }): Promise<ApiKeyResponse> {
    try {
      console.log('[apiKeysService] Validating API key via IPC:', {
        provider: data.provider,
        name: data.name,
        hasApiKey: !!data.api_key
      });

      // Call through IPC to Electron main process
      const response = await (window as any).electronAPI.externalApi.validate({
        provider: data.provider,
        api_key: data.api_key,
        name: data.name
      });

      console.log('[apiKeysService] Validation response:', {
        success: response.success,
        valid: response.data?.valid,
        modelCount: response.data?.modelCount || response.data?.models?.length || 0
      });

      if (!response.success) {
        return response;
      }

      // Transform response to match expected format
      return {
        success: true,
        data: {
          // Return the full response as-is, including models array
          _id: '', // placeholder
          name: response.data?.name || data.name || '',
          provider: response.data?.provider || data.provider || '',
          api_key: data.api_key,
          is_active: true,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          metadata: {
            models: response.data?.models || [],
            modelCount: response.data?.modelCount || 0,
            validationDetails: response.data?.validationDetails,
            valid: response.data?.valid
          }
        } as any
      };
    } catch (error: any) {
      console.error('[apiKeysService] Validation error:', error);
      return {
        success: false,
        error: error.message || 'Failed to validate API key'
      };
    }
  }

  // Save validated user API key with selected models
  async saveApiKey(data: { 
    name: string; 
    provider: string; 
    api_key: string; 
    models?: any[];
    modelCount?: number;
    selectedModels?: any[];
  }): Promise<ApiKeyResponse> {
    try {
      const response = await axiosInstance.post(`${this.baseUrl}/save`, {
        name: data.name,
        provider: data.provider,
        apiKey: data.api_key,
        models: data.models,
        modelCount: data.modelCount,
        selectedModels: data.selectedModels
      });
      return response.data;
    } catch (error: any) {
      throw this.handleError(error);
    }
  }

  // Add new API key (legacy method)
  async addApiKey(data: { name: string; provider: string; api_key: string }): Promise<ApiKeyResponse> {
    try {
      const response = await axiosInstance.post(this.baseUrl, data);
      return response.data;
    } catch (error: any) {
      throw this.handleError(error);
    }
  }

  // Update API key
  async updateApiKey(apiId: string, updates: Partial<ExternalApi>): Promise<ApiKeyResponse> {
    try {
      const response = await axiosInstance.patch(`${this.baseUrl}/${apiId}`, updates);
      return response.data;
    } catch (error: any) {
      throw this.handleError(error);
    }
  }

  // Delete API key
  async deleteApiKey(apiId: string): Promise<ApiKeyResponse> {
    try {
      const response = await axiosInstance.delete(`${this.baseUrl}/${apiId}`);
      return response.data;
    } catch (error: any) {
      throw this.handleError(error);
    }
  }

  // Toggle API key status
  async toggleApiStatus(apiId: string, isActive: boolean): Promise<ApiKeyResponse> {
    try {
      const response = await axiosInstance.patch(`${this.baseUrl}/${apiId}/toggle`, { is_active: isActive });
      return response.data;
    } catch (error: any) {
      throw this.handleError(error);
    }
  }

  // Verify API key with provider before saving (alias for validateApiKey)
  async verifyApiKey(data: { provider: string; api_key: string; name?: string }): Promise<ApiKeyResponse> {
    return this.validateApiKey(data);
  }

  // Get supported providers from backend via IPC
  async getSupportedProviders(): Promise<ProvidersResponse> {
    try {
      console.log('[apiKeysService] Fetching supported providers via IPC');
      
      // Call through IPC to Electron main process, which calls cloud backend
      const response = await (window as any).electronAPI.externalApi.getSupportedProviders();
      
      console.log('[apiKeysService] Raw response from backend:', response);
      
      // IPC Response structure:
      // { success: true, data: { success: true, data: { providers: [...], count: 4 }, source: 'online' }, source?: 'online' }
      // Need to access response.data.data.providers (double nesting from LocalBackendManager wrapper)
      
      const providersData = response.data?.data || response.data;
      
      if (response.success && Array.isArray(providersData?.providers)) {
        const providers = providersData.providers.map((providerName: string) => {
          // Map provider names to label and description
          const providerConfig: { [key: string]: { label: string; description: string } } = {
            'openai': { label: 'OpenAI', description: 'GPT-4O, GPT-4, and more' },
            'anthropic': { label: 'Anthropic', description: 'Claude 3 Opus, Sonnet, Haiku' },
            'google': { label: 'Google Gemini', description: 'Gemini 1.5 Pro, Flash' },
            'perplexity': { label: 'Perplexity', description: 'Online research powered AI' }
          };
          
          const config = providerConfig[providerName] || { 
            label: providerName.charAt(0).toUpperCase() + providerName.slice(1), 
            description: `${providerName} models` 
          };
          
          return {
            value: providerName,
            label: config.label,
            description: config.description
          };
        });
        
        console.log('[apiKeysService] Transformed providers:', providers);
        
        return {
          success: true,
          data: {
            providers
          }
        };
      }
      
      console.error('[apiKeysService] Invalid response structure:', providersData);
      throw new Error('Invalid response format from backend');
    } catch (error: any) {
      console.error('[apiKeysService] Error fetching providers:', error.message);
      throw error;
    }
  }

  private handleError(error: any): Error {
    console.error('API Error:', {
      status: error.response?.status,
      data: error.response?.data,
      headers: error.response?.headers,
      config: error.config
    });
    const message = error.response?.data?.error || error.message || 'An error occurred';
    return new Error(message);
  }
}

export const apiKeysService = new ApiKeysService();