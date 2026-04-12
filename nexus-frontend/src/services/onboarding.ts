import apiFetch from '../lib/api';

const API_BASE = (import.meta as any).env?.VITE_API_URL as string;
const OLLAMA_BASE_URL = (import.meta as any).env?.VITE_OLLAMA_BASE_URL as string || 'http://localhost:11434';

export interface OnboardingStep {
  ollama_installed: boolean;
  models_selected: boolean;
  models_downloaded: boolean;
}

export interface ConfigCheck {
  completed: boolean;
  steps: OnboardingStep;
  completed_at: string | null;
}

export interface ModelDetails {
  name: string;
  model: string;
  modified_at: string;
  size: number;
  digest: string;
  details: {
    parent_model: string;
    format: string;
    family: string;
    families: string[];
    parameter_size: string;
    quantization_level: string;
  };
}

export interface OllamaStatus {
  installed: boolean;
  running: boolean;
  version: string | null;
  models: ModelDetails[];
}

export interface OrganizationModels {
  organization: string;
  models: {
    downloaded: ModelDetails[];
    available: ModelDetails[];
    recommended: ModelDetails[];
  };
  totalAllowed: number;
}

export interface ModelPullProgress {
  status: string;
  completed?: number;
  total?: number;
  message?: string;
}

export interface OnboardingVerification {
  configComplete: boolean;
  ollamaRunning: boolean;
  modelsDownloaded: boolean;
  allChecks: boolean;
}

class OnboardingService {
  // Check Ollama installation status and fetch models (Local Electron IPC - NO cloud API)
  async checkOllama(): Promise<OllamaStatus> {
    if (typeof window !== 'undefined' && (window as any).electronAPI) {
      // Electron: Use local IPC
      const response = await ((window as any).electronAPI as any).onboarding.checkOllama();
      if (!response.success) {
        throw new Error(response.error || 'Failed to check Ollama');
      }
      
      // If Ollama is running, fetch models
      if (response.data.running) {
        try {
          const modelsResponse = await fetch(`${OLLAMA_BASE_URL}/api/tags`, {
            method: 'GET',
            signal: AbortSignal.timeout(5000),
          });
          
          if (modelsResponse.ok) {
            const data = await modelsResponse.json() as { models?: any[] };
            const models = data.models || [];
            
            // Parse full model details
            response.data.models = models.map((m: any) => ({
              name: m.name || m.model,
              model: m.model || m.name,
              modified_at: m.modified_at || new Date().toISOString(),
              size: m.size || 0,
              digest: m.digest || '',
              details: {
                parent_model: m.details?.parent_model || '',
                format: m.details?.format || 'gguf',
                family: m.details?.family || 'unknown',
                families: m.details?.families || [],
                parameter_size: m.details?.parameter_size || 'Unknown',
                quantization_level: m.details?.quantization_level || 'Unknown',
              },
            }));
          }
        } catch (error) {
          console.warn('⚠️ Failed to fetch models, but Ollama is running:', error);
        }
      }
      
      return response.data;
    } else {
      // Web fallback (should not be used for Ollama checks)
      throw new Error('Ollama checks are only available in Electron app');
    }
  }

  // Start Ollama service (Local Electron IPC - NO cloud API)
  async startOllama(): Promise<{ success: boolean; message?: string; error?: string }> {
    if (typeof window !== 'undefined' && (window as any).electronAPI) {
      // Electron: Use local IPC
      return await ((window as any).electronAPI as any).onboarding.startOllama();
    } else {
      throw new Error('Ollama start is only available in Electron app');
    }
  }

  // Get organization models (Local Ollama API - NO cloud API)
  async getOrganizationModels(): Promise<OrganizationModels> {
    try {
      console.log('📦 Fetching models from local Ollama API...');
      
      // Hit local Ollama API to get downloaded models
      const response = await fetch(`${OLLAMA_BASE_URL}/api/tags`, {
        method: 'GET',
        signal: AbortSignal.timeout(10000),
      });

      if (!response.ok) {
        throw new Error(`Ollama API returned ${response.status}`);
      }

      const data = await response.json() as { models?: any[] };
      const models = data.models || [];

      console.log('✅ Models fetched from Ollama:', models.length);

      // Parse full model details
      const downloadedModels: ModelDetails[] = models.map((m: any) => ({
        name: m.name || m.model,
        model: m.model || m.name,
        modified_at: m.modified_at || new Date().toISOString(),
        size: m.size || 0,
        digest: m.digest || '',
        details: {
          parent_model: m.details?.parent_model || '',
          format: m.details?.format || 'gguf',
          family: m.details?.family || 'unknown',
          families: m.details?.families || [],
          parameter_size: m.details?.parameter_size || 'Unknown',
          quantization_level: m.details?.quantization_level || 'Unknown',
        },
      }));
      
      // All downloaded models are available
      const availableModels = downloadedModels;
      const recommendedModels = downloadedModels.slice(0, 2); // First 2 as recommended

      return {
        organization: 'Default Organization',
        models: {
          downloaded: downloadedModels,
          available: availableModels,
          recommended: recommendedModels,
        },
        totalAllowed: 10, // Placeholder
      };
    } catch (error: any) {
      console.error('❌ Failed to fetch models from Ollama:', error);
      
      // Return empty models on error
      return {
        organization: 'Default Organization',
        models: {
          downloaded: [],
          available: [],
          recommended: [],
        },
        totalAllowed: 10,
      };
    }
  }

  // Pull/download a model with real-time progress (Local Ollama API - NO cloud API)
  async pullModel(
    modelName: string,
    onProgress?: (progress: ModelPullProgress) => void
  ): Promise<void> {
    console.log(`📥 Starting model pull: ${modelName}`);
    
    return new Promise((resolve, reject) => {
      // Hit local Ollama API to pull model
      const url = `${OLLAMA_BASE_URL}/api/pull`;

      fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ name: modelName })
      }).then(response => {
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}: Failed to pull model`);
        }

        const reader = response.body?.getReader();
        if (!reader) {
          throw new Error('No response body');
        }

        const decoder = new TextDecoder();
        let buffer = '';
        
        function readStream(): Promise<void> {
          return reader.read().then(({ done, value }) => {
            if (done) {
              console.log(`✅ Model pull completed: ${modelName}`);
              resolve();
              return;
            }

            buffer += decoder.decode(value);
            const lines = buffer.split('\n');
            buffer = lines.pop() || '';

            for (const line of lines) {
              if (line.trim()) {
                try {
                  const data = JSON.parse(line);
                  console.log(`📊 Pull progress for ${modelName}:`, data);
                  
                  if (onProgress) {
                    onProgress({
                      status: data.status || 'pulling',
                      completed: data.completed || 0,
                      total: data.total || 0,
                      message: data.status === 'pulling' 
                        ? `Pulling: ${data.status}` 
                        : data.status,
                    });
                  }
                } catch (e) {
                  // Ignore JSON parse errors for incomplete chunks
                  console.log('Line:', line);
                }
              }
            }

            return readStream();
          });
        }

        return readStream();
      }).catch(error => {
        console.error(`❌ Failed to pull model ${modelName}:`, error);
        reject(error);
      });
    });
  }

  // Get user configuration status (Local Electron IPC - NO cloud API)
  async getConfigStatus(): Promise<ConfigCheck> {
    if (typeof window !== 'undefined' && (window as any).electronAPI) {
      // Get userId from session
      const session = await ((window as any).electronAPI as any).session.get();
      const userId = session?.data?.user?.id || 'default-user';
      
      const response = await ((window as any).electronAPI as any).onboarding.getConfigStatus(userId);
      if (!response.success) {
        throw new Error(response.error || 'Failed to get config status');
      }
      return response.data;
    } else {
      throw new Error('Config status is only available in Electron app');
    }
  }

  // Update configuration step (Local Electron IPC - NO cloud API)
  async updateConfigStep(step: keyof OnboardingStep, completed: boolean = true): Promise<ConfigCheck> {
    if (typeof window !== 'undefined' && (window as any).electronAPI) {
      // Get userId from session
      const session = await ((window as any).electronAPI as any).session.get();
      const userId = session?.data?.user?.id || 'default-user';
      
      const response = await ((window as any).electronAPI as any).onboarding.updateConfigStep(userId, step, completed);
      if (!response.success) {
        throw new Error(response.error || 'Failed to update config step');
      }
      return response.data;
    } else {
      throw new Error('Config update is only available in Electron app');
    }
  }

  // Get preferred models
  async getPreferredModels(userId: string, type: string = 'ollama'): Promise<any[]> {
    if (typeof window !== 'undefined' && (window as any).electronAPI?.ollama) {
      const response = await (window as any).electronAPI.ollama.getPreferredModels(userId, type);
      if (!response.success) {
        throw new Error(response.error || 'Failed to get preferred models');
      }
      return response.data;
    }
    return [];
  }

  // Set preferred models
  async setPreferredModels(userId: string, modelNames: string[], type: string = 'ollama'): Promise<void> {
    if (typeof window !== 'undefined' && (window as any).electronAPI?.ollama) {
      const response = await (window as any).electronAPI.ollama.setPreferredModels(userId, modelNames, type);
      if (!response.success) {
        throw new Error(response.error || 'Failed to set preferred models');
      }
    }
  }

  // Verify onboarding completion
  async verifyCompletion(): Promise<OnboardingVerification> {
    const response = await apiFetch('onboarding/verify', {
      method: 'GET'
    });
    return response.data;
  }
}

export default new OnboardingService();