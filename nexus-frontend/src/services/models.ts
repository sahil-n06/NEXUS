import { api, adminApiFetch } from "@/lib/api";
import apiFetch from "@/lib/api"; // Keep for admin functions

export interface AvailableModel {
  _id: string;
  name: string;
  display_name: string;
  description: string;
  size: string;
  category: string;
  tags: string[];
  performance_tier: "fast" | "balanced" | "powerful";
  min_ram_gb: number;
  use_cases: string[];
  is_active: boolean;
  model_family?: string;
  parameters?: string;
  provider?: string;
  /** Direct GGUF download URL for local llama-cpp inference. Only populated for local models. */
  gguf_url?: string;
  created_at?: string;
  updated_at?: string;
}

export interface PulledModel extends AvailableModel {
  pulled_at: string;
  usage_count: number;
  last_used: string | null;
  is_pulled: true;
}

export interface ModelsResponse {
  success: boolean;
  data: AvailableModel[];
  count: number;
}

export interface PullModelRequest {
  modelName: string;
}

export interface PullModelResponse {
  success: boolean;
  message: string;
  model: string;
}

/**
 * Get all available models for users
 * Uses unified API layer - routes to IPC (Electron) or REST API (Web)
 */
export async function getAvailableModels(): Promise<ModelsResponse> {
  const data = await api.models.getAvailable();
  return {
    success: data.success !== false,
    data: data.data || data,
    count: data.count || (Array.isArray(data.data) ? data.data.length : 0),
  };
}

// Admin: Get available models for organization selection
export interface AvailableModelForOrg {
  _id: string;
  name: string;
  display_name: string;
  description: string;
  category: string;
  tags: string[];
  performance_tier: "fast" | "balanced" | "powerful";
  size: string;
  min_ram_gb: number;
}

export interface AvailableModelsForOrgResponse {
  success: boolean;
  data: AvailableModelForOrg[];
  pagination?: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
}

export async function getAvailableModelsForOrganization(): Promise<AvailableModelsForOrgResponse> {
  // Smart fetch that works for both SuperAdmin and OrgAdmin contexts
  const superAdminToken = localStorage.getItem('superAdminToken');
  const adminToken = localStorage.getItem('adminAuthToken');
  
  let token: string | null = null;
  let endpoint = '/api/admin/models';
  
  // Check SuperAdmin context first
  if (superAdminToken) {
    token = superAdminToken;
    // SuperAdmins can use the same admin models endpoint or a dedicated one
    endpoint = '/api/admin/models';
  } else if (adminToken) {
    token = adminToken;
    endpoint = '/api/admin/models';
  }
  
  if (!token) {
    throw new Error('No authentication token found. Please log in as Super Admin or Organization Admin.');
  }
  
  try {
    const queryParams = new URLSearchParams({
      is_active: 'true',
      limit: '100'
    });
    
    const apiUrl = import.meta.env.VITE_API_URL;
    const fullUrl = `${apiUrl}${endpoint}?${queryParams}`;
    
    console.log('🔄 Fetching models from:', fullUrl);
    console.log('🔑 Using token:', token ? `${token.substring(0, 10)}...` : 'none');
    
    const response = await fetch(fullUrl, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    });
    
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      console.error('❌ API Error:', response.status, errorData);
      throw new Error(errorData.error || errorData.message || `HTTP error! status: ${response.status}`);
    }
    
    const result = await response.json();
    console.log('✅ Models fetched successfully:', result.data?.length || 0, 'models');
    
    return {
      success: result.success !== false,
      data: result.data || [],
      pagination: result.pagination
    };
  } catch (error) {
    console.error('❌ Error fetching models for organization:', error);
    throw error;
  }
}

// Admin: Get all models (with pagination and filters)
export async function getAllModels(params?: {
  page?: number;
  limit?: number;
  category?: string;
  is_active?: boolean;
}) {
  const queryParams = new URLSearchParams();
  if (params?.page) queryParams.append("page", params.page.toString());
  if (params?.limit) queryParams.append("limit", params.limit.toString());
  if (params?.category) queryParams.append("category", params.category);
  if (params?.is_active !== undefined) queryParams.append("is_active", params.is_active.toString());
  
  const query = queryParams.toString();
  return adminApiFetch(`/api/admin/models${query ? `?${query}` : ""}`);
}

// Admin: Create new model
export async function createModel(model: Partial<AvailableModel>) {
  return adminApiFetch("/api/admin/models", {
    method: "POST",
    body: JSON.stringify(model),
  });
}

// Admin: Update existing model
export async function updateModel(id: string, model: Partial<AvailableModel>) {
  return adminApiFetch(`/api/admin/models/${id}`, {
    method: "PUT",
    body: JSON.stringify(model),
  });
}

// Admin: Delete model
export async function deleteModel(id: string) {
  return adminApiFetch(`/api/admin/models/${id}`, {
    method: "DELETE",
  });
}

// Pull model to local system (future implementation)
export async function pullModel(modelName: string): Promise<PullModelResponse> {
  return adminApiFetch("/api/admin/models/pull", {
    method: "POST",
    body: JSON.stringify({ modelName }),
  });
}

// Check locally pulled models status (future implementation)
export async function getLocalModels(): Promise<string[]> {
  try {
    const response = await apiFetch("admin/models/local");
    return response.models || [];
  } catch (error) {
    console.warn("Could not fetch local models:", error);
    return [];
  }
}

// Get model usage statistics (future implementation)
export async function getModelUsage(modelId: string) {
  return apiFetch(`admin/models/${modelId}/usage`);
}

// User: Get pulled models with full details
export async function getUserPulledModels(): Promise<{ success: boolean; data: PulledModel[]; count: number }> {
  return apiFetch("user/pulled-models");
}

// User: Add a model to pulled models
export async function addPulledModel(modelName: string): Promise<{ success: boolean; message: string; model: AvailableModel }> {
  return apiFetch("user/pulled-models", {
    method: "POST",
    body: { model_name: modelName } as any,
  });
}

// User: Remove a model from pulled models
export async function removePulledModel(modelName: string): Promise<{ success: boolean; message: string }> {
  return apiFetch(`user/pulled-models/${modelName}`, {
    method: "DELETE",
  });
}

// User: Update model usage statistics
export async function updateModelUsage(modelName: string): Promise<{ success: boolean; message: string }> {
  return apiFetch(`user/pulled-models/${modelName}/usage`, {
    method: "POST",
  });
}

// Progress tracking interfaces for real model pulling
export interface PullProgress {
  type: 'progress' | 'error' | 'complete' | 'heartbeat';
  status?: string;
  completed?: number;
  total?: number;
  digest?: string;
  percentage?: number;
  error?: string;
  code?: string;
  suggestions?: string[];
  success?: boolean;
  modelName?: string;
  message?: string;
}

export interface PullCallbacks {
  onProgress?: (progress: PullProgress) => void;
  onError?: (error: PullProgress) => void;
  onComplete?: (result: PullProgress) => void;
}

// Real model pulling with progress tracking using SSE or Electron IPC
export async function pullModelWithProgress(
  modelName: string, 
  callbacks: PullCallbacks,
  ggufUrl?: string
): Promise<void> {
  const { onProgress, onError, onComplete } = callbacks;

  // --- Electron mode: route through IPC instead of server SSE ---
  const electronOllama = typeof window !== 'undefined' && (window as any).electronAPI?.ollama;
  if (electronOllama) {
    try {
      const payload = ggufUrl ? { modelName, url: ggufUrl } : modelName;
      const result = await electronOllama.pullModel(payload);
      if (!result.success || !result.channelId) {
        onError && onError({
          type: 'error',
          error: result.error || 'Failed to initiate download'
        });
        return;
      }
      const cleanup = electronOllama.onPullProgress(result.channelId, (data: any) => {
        switch (data.type) {
          case 'progress':
            onProgress && onProgress(data);
            break;
          case 'error':
            onError && onError(data);
            cleanup();
            break;
          case 'done':
          case 'complete':
            onComplete && onComplete({ ...data, success: true, type: 'complete' });
            cleanup();
            break;
        }
      });
    } catch (error) {
      onError && onError({
        type: 'error',
        error: error instanceof Error ? error.message : 'Unknown error occurred',
        code: 'IPC_ERROR',
        suggestions: ['Check that the app is running correctly', 'Try restarting the application']
      });
    }
    return;
  }

  // --- Web mode: server-sent events from REST API ---
  try {
    const response = await fetch(`${import.meta.env.VITE_API_URL}/api/models/pull`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${localStorage.getItem('authToken')}`,
      },
      body: JSON.stringify({ modelName }),
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const reader = response.body?.getReader();
    if (!reader) {
      throw new Error('Response body is not readable');
    }

    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      
      // Process complete lines
      const lines = buffer.split('\n');
      buffer = lines.pop() || ''; // Keep incomplete line in buffer

      for (const line of lines) {
        if (line.trim()) {
          try {
            // Parse SSE data
            const eventData = line.replace(/^data: /, '');
            const progress: PullProgress = JSON.parse(eventData);

            switch (progress.type) {
              case 'progress':
                onProgress && onProgress(progress);
                break;
              case 'error':
                onError && onError(progress);
                return; // Stop processing on error
              case 'complete':
                onComplete && onComplete(progress);
                return; // Stop processing on completion
              case 'heartbeat':
                // Keep connection alive, no action needed
                break;
            }
          } catch (parseError) {
            console.warn('Failed to parse SSE data:', line, parseError);
          }
        }
      }
    }
  } catch (error) {
    console.error('Error in pullModelWithProgress:', error);
    onError && onError({
      type: 'error',
      error: error instanceof Error ? error.message : 'Unknown error occurred',
      code: 'CONNECTION_ERROR',
      suggestions: ['Check internet connection', 'Try again later', 'Contact support']
    });
  }
}

// Remove model from system (actual Ollama removal)
export async function removeModelFromSystem(modelName: string): Promise<{ success: boolean; message: string }> {
  return apiFetch("models/remove", {
    method: "DELETE",
    body: JSON.stringify({ modelName }),
  });
}

// Get categorized models for a specific user
export interface CategorizedModelsResponse {
  success: boolean;
  data: {
    downloaded: AvailableModel[];
    availableToDownload: AvailableModel[];
    availableGlobal: AvailableModel[];
  };
  user: {
    id: string;
    name: string;
    email: string;
    organization: {
      id: string;
      name: string;
    } | null;
  };
}

/**
 * Get categorized models for a specific user
 * Uses unified API layer - routes to IPC (Electron) or REST API (Web)
 */
export async function getUserCategorizedModels(userId: string): Promise<CategorizedModelsResponse> {
  const data = await api.models.getCategorized();
  // Transform data if needed to match expected format
  return data as CategorizedModelsResponse;
}

// =========================
// ADMIN COMBINED MODELS API
// =========================

export interface AdminCombinedModel {
  _id: string;
  name: string;
  display_name: string;
  description: string;
  size: string;
  category: string;
  tags: string[];
  performance_tier: "fast" | "balanced" | "powerful";
  min_ram_gb: number;
  provider?: string;
  model_family?: string;
  parameters?: string;
  use_cases: string[];
  external_source?: {
    api_name: string;
    api_id: string;
    provider: string;
    model_id: string;
    context_length?: number;
  };
}

export interface AdminCombinedModelsResponse {
  success: boolean;
  message: string;
  data: {
    models: {
      organization: AdminCombinedModel[];
      external_apis: AdminCombinedModel[];
      combined: AdminCombinedModel[];
    };
    statistics: {
      total_models: number;
      organization_models: number;
      external_models: number;
      models_by_tier: {
        fast: number;
        balanced: number;
        powerful: number;
      };
      models_by_category: Record<string, number>;
    };
    external_apis: {
      active_count: number;
      total_count: number;
      apis: Array<{
        id: string;
        name: string;
        provider: string;
        models_count: number;
        last_validated?: string;
        is_active: boolean;
      }>;
    };
    admin_info: {
      id: string;
      name: string;
      email: string;
      organization: {
        id: string;
        name: string;
        allowed_models_count: number;
      };
    };
  };
  timestamp: string;
}

export interface AdminModelsStatisticsResponse {
  success: boolean;
  message: string;
  data: {
    total_models: number;
    organization_models: number;
    external_models: number;
    models_by_tier: Record<string, number>;
    models_by_category: Record<string, number>;
    providers: Record<string, number>;
    size_distribution: Record<string, number>;
    external_api_status: {
      active_apis: number;
      total_apis: number;
      avg_models_per_api: number;
    };
  };
  timestamp: string;
}

// Get combined models for admin dashboard (organization + external APIs)
export async function getAdminCombinedModels(): Promise<AdminCombinedModelsResponse> {
  return adminApiFetch("/api/admin/models/combined");
}

// Get detailed statistics for admin dashboard
export async function getAdminModelsStatistics(): Promise<AdminModelsStatisticsResponse> {
  return adminApiFetch("/api/admin/models/statistics");
}