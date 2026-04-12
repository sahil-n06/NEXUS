import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { useEntitlementStore } from './useEntitlementStore';

export interface CompareModel {
  id: string;
  name: string;
  display_name: string;
  category?: string;
  provider?: string;
  performance_tier?: string;
  size?: string;
}

interface CompareState {
  isComparing: boolean;
  selectedModels: CompareModel[];
  limit: number;
  hasShownLimitAlert: boolean;
  
  // Actions
  startCompare: () => { success: boolean; message?: string };
  stopCompare: () => void;
  toggleCompare: () => { success: boolean; message?: string };
  addModel: (model: CompareModel) => { success: boolean; message?: string };
  removeModel: (modelId: string) => void;
  resetCompare: () => void;
  setLimit: (limit: number) => void;
  resetLimitAlert: () => void;
}

export const useCompareStore = create<CompareState>()(
  persist(
    (set, get) => {
      // Fetch initial limit from entitlements
      const getInitialLimit = () => {
        return useEntitlementStore.getState().getLimit('compare.model_limit', 2);
      };

      return {
        isComparing: false,
        selectedModels: [],
        limit: getInitialLimit(), // Dynamically fetch from entitlements
        hasShownLimitAlert: false,

        startCompare: () => {
          const canAccess = useEntitlementStore.getState().hasCapability('features.compare_mode');
          if (!canAccess) {
            return { success: false, message: 'Compare mode is not available in your current plan.' };
          }
          
          // Sync limit on start
          const allowedLimit = useEntitlementStore.getState().getLimit('compare.model_limit', 2);
          set({ isComparing: true, limit: allowedLimit });
          return { success: true };
        },
        
        stopCompare: () => set({ isComparing: false }),
        
        toggleCompare: () => {
          const canAccess = useEntitlementStore.getState().hasCapability('features.compare_mode');
          if (!canAccess) {
            return { success: false, message: 'Compare mode is not available in your current plan.' };
          }

          const nextState = !get().isComparing;
          
          // Sync limit on toggle
          const allowedLimit = useEntitlementStore.getState().getLimit('compare.model_limit', 2);
          
          set({ 
            isComparing: nextState,
            limit: allowedLimit,
            selectedModels: !nextState ? [] : get().selectedModels
          });
          return { success: true };
        },

        addModel: (model: CompareModel) => {
          const state = get();
          
          // Dynamic Limit from Entitlement Store
          const allowedLimit = useEntitlementStore.getState().getLimit('compare.model_limit', 2);
          
          // Ensure state limit is synced
          if (state.limit !== allowedLimit) {
              set({ limit: allowedLimit });
          }
          
          // Check if model already exists
          const exists = state.selectedModels.some(m => m.id === model.id);
          if (exists) {
            return {
              success: false,
              message: 'This model is already selected for comparison'
            };
          }

          // Check limit using dynamic entitlement
          if (state.selectedModels.length >= allowedLimit) {
            set({ hasShownLimitAlert: true });
            return {
              success: false,
              message: `You've reached your plan's comparison limit (${allowedLimit} models). Upgrade to add more.`
            };
          }

          // Add model
          set((state) => ({
            selectedModels: [...state.selectedModels, model]
          }));

          return { success: true };
        },

        removeModel: (modelId: string) => {
          set((state) => {
            const newModels = state.selectedModels.filter(m => m.id !== modelId);
            
            // If all models removed, exit compare mode
            return {
              selectedModels: newModels,
              isComparing: newModels.length > 0 ? state.isComparing : false
            };
          });
        },

        resetCompare: () => set({
          isComparing: false,
          selectedModels: [],
          hasShownLimitAlert: false
        }),

        setLimit: (limit: number) => set({ limit }),

        resetLimitAlert: () => set({ hasShownLimitAlert: false })
      };
    },
    {
      name: 'compare-models-storage',
      // Only persist selectedModels to restore previous comparison
      partialize: (state) => ({ 
        selectedModels: state.selectedModels 
      })
    }
  )
);
