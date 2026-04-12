import { create } from 'zustand';
import { persist } from 'zustand/middleware';

// Detect if running in Electron
const isElectron = (): boolean => {
  return typeof window !== 'undefined' && (window as any).electronAPI !== undefined;
};

interface Provider {
  value: string;
  label: string;
  keyPattern?: string;
  baseUrl?: string;
}

interface Model {
  id: string;
  name: string;
  provider: string;
  description?: string;
  created?: number;
  owned_by?: string;
}

interface ValidationResult {
  valid: boolean;
  provider?: string;
  models?: Model[];
  modelCount?: number;
  error?: string;
  detectedAutomatically?: boolean;
}

interface IntegrationState {
  // Current form state
  provider: string;
  apiKey: string;
  apiName: string;

  // Available providers
  providers: Provider[];
  isLoadingProviders: boolean;

  // Validation state
  isValidating: boolean;
  validationResult: ValidationResult | null;
  isValidated: boolean;

  // Connected models
  connectedModels: Model[];
  availableModels: Model[];
  isLoadingModels: boolean;

  // UI state
  showAddProviderModal: boolean;

  // Actions
  setProvider: (provider: string) => void;
  setApiKey: (apiKey: string) => void;
  setApiName: (apiName: string) => void;

  fetchSupportedProviders: () => Promise<void>;
  validateKey: () => Promise<ValidationResult>;
  saveKey: () => Promise<boolean>;

  fetchAvailableModels: () => Promise<void>;
  refreshModels: () => Promise<void>;

  reset: () => void;
  setShowAddProviderModal: (show: boolean) => void;

  // Provider management
  addCustomProvider: (provider: Omit<Provider, 'value'> & { value?: string }) => void;
}

export const useIntegrationStore = create<IntegrationState>()(
  persist(
    (set, get) => ({
      // Initial state
      provider: '',
      apiKey: '',
      apiName: '',

      providers: [], // Start with empty, will fetch from backend
      isLoadingProviders: false,

      isValidating: false,
      validationResult: null,
      isValidated: false,

      connectedModels: [],
      availableModels: [],
      isLoadingModels: false,

      showAddProviderModal: false,

      // Actions
      setProvider: (provider: string) => {
        set({
          provider,
          validationResult: null,
          isValidated: false
        });
      },

      setApiKey: (apiKey: string) => {
        set({
          apiKey,
          validationResult: null,
          isValidated: false
        });
      },

      setApiName: (apiName: string) => {
        set({ apiName });
      },

      fetchSupportedProviders: async () => {
        set({ isLoadingProviders: true });

        try {
          if (isElectron()) {
            // Electron IPC call
            const result = await (window as any).electronAPI!.externalApi.listSupportedProviders();

            if (result.success && result.data?.providers) {
              const providers = result.data.providers.map((p: any) => ({
                value: p.id,
                label: p.name,
                keyPattern: p.keyPattern
              }));
              set({ providers });
            } else {
              console.error('Failed to fetch providers: Response unsuccessful');
              set({ providers: [] });
            }
          } else {
            // Web mode - not supported yet
            console.warn('fetchSupportedProviders not supported in web mode');
            set({ providers: [] });
          }
        } catch (error: any) {
          console.error('Failed to fetch supported providers:', error);
          set({ providers: [] });
        } finally {
          set({ isLoadingProviders: false });
        }
      },

      validateKey: async (): Promise<ValidationResult> => {
        const { provider, apiKey } = get();

        if (!provider) {
          const result: ValidationResult = {
            valid: false,
            error: 'Please select a provider'
          };
          set({ validationResult: result, isValidated: false });
          return result;
        }

        if (!apiKey.trim()) {
          const result: ValidationResult = {
            valid: false,
            error: 'API key is required'
          };
          set({ validationResult: result, isValidated: false });
          return result;
        }

        set({ isValidating: true, validationResult: null });

        try {
          if (!isElectron()) {
            throw new Error('Validation only supported in Electron mode');
          }

          // IPC call to validate (cloud backend will validate + fetch models)
          const validateResult = await (window as any).electronAPI!.externalApi.validate({
            provider,
            api_key: apiKey.trim()
          });

          if (!validateResult.success) {
            const result: ValidationResult = {
              valid: false,
              error: validateResult.error || 'Validation failed'
            };
            set({ validationResult: result, isValidated: false });
            return result;
          }

          const models = validateResult.data?.models || [];
          const result: ValidationResult = {
            valid: true,
            provider: validateResult.data?.provider || provider,
            models: models,
            modelCount: validateResult.data?.modelCount || models.length
          };

          set({
            validationResult: result,
            isValidated: true
          });

          return result;

        } catch (error: any) {
          const result: ValidationResult = {
            valid: false,
            error: error.message || 'Validation failed'
          };

          set({ validationResult: result, isValidated: false });
          return result;

        } finally {
          set({ isValidating: false });
        }
      },

      saveKey: async (): Promise<boolean> => {
        const { provider, apiKey, apiName, validationResult } = get();

        if (!provider || !apiKey.trim() || !apiName.trim()) {
          throw new Error('Provider, API key, and name are required');
        }

        if (!validationResult?.valid) {
          throw new Error('Please validate your API key first');
        }

        try {
          if (!isElectron()) {
            throw new Error('Save only supported in Electron mode');
          }

          const result = await (window as any).electronAPI!.externalApi.save({
            provider,
            api_key: apiKey.trim(),
            name: apiName.trim(),
            models: validationResult.models || [],
            modelCount: validationResult.modelCount || 0
          });

          if (result.success) {
            // Reset form
            set({
              provider: '',
              apiKey: '',
              apiName: '',
              validationResult: null,
              isValidated: false
            });

            // Refresh available models
            get().fetchAvailableModels();

            return true;
          }

          return false;

        } catch (error: any) {
          throw new Error(error.message || 'Failed to save API key');
        }
      },

      fetchAvailableModels: async () => {
        set({ isLoadingModels: true });

        try {
          if (isElectron()) {
            const result = await (window as any).electronAPI!.models.listAvailable();

            if (result.success) {
              set({
                availableModels: result.data || [],
                connectedModels: result.data || []
              });
            }
          }
        } catch (error: any) {
          console.error('Failed to fetch available models:', error);
        } finally {
          set({ isLoadingModels: false });
        }
      },

      refreshModels: async () => {
        set({ isLoadingModels: true });

        try {
          const response = await axiosInstance.post('/api/models/refresh');

          if (response.data.success) {
            // Fetch updated models
            await get().fetchAvailableModels();
          }

        } catch (error: any) {
          console.error('Failed to refresh models:', error);
        } finally {
          set({ isLoadingModels: false });
        }
      },

      reset: () => {
        set({
          provider: '',
          apiKey: '',
          apiName: '',
          validationResult: null,
          isValidated: false,
          showAddProviderModal: false
        });
      },

      setShowAddProviderModal: (show: boolean) => {
        set({ showAddProviderModal: show });
      },

      addCustomProvider: (newProvider) => {
        const { providers } = get();
        const value = newProvider.value || newProvider.label.toLowerCase().replace(/\s+/g, '-');

        const customProvider: Provider = {
          ...newProvider,
          value
        };

        set({
          providers: [...providers, customProvider],
          provider: value,
          showAddProviderModal: false
        });
      }
    }),
    {
      name: 'integration-store',
      partialize: (state) => ({
        // Don't persist providers - always fetch fresh from backend
        connectedModels: state.connectedModels
      })
    }
  )
);