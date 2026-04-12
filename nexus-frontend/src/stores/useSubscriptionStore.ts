import { create } from 'zustand';

export interface SubscriptionData {
  id: string;
  user_id: string;
  status: string; // 'active', 'trial', 'cancelled'
  plan_id: string;
  plan_name: string;
  price: number;
  currency: string;
  billing_period: string;
  features: string[];
  is_coupon_member: boolean;
  seats: number;
  max_models: number | null;
  offline_model_size_limit: number | null;
  stripe_subscription_id: string;
  stripe_customer_id: string;
  trial_ends_at: number | null;
  next_billing_date: number | null;
  subscription_ends_at: number | null; // ✨ Added
  entitlement: string | any; // ✨ Added (JSON string or object)
  recent_payment: any | null; // ✨ Added for Pro Member check
  updated_at: number;
  tags?: string | string[] | null; // ✨ Added for custom recognition
}

interface SubscriptionState {
  subscription: SubscriptionData | null;
  isLoading: boolean;
  error: string | null;

  // Actions
  setSubscription: (data: SubscriptionData | null) => void;
  fetchSubscription: (userId: string) => Promise<void>;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
  clearSubscription: () => void;
}

/**
 * Zustand store for global subscription state
 * Syncs with local SQLite DB via Electron IPC
 */
export const useSubscriptionStore = create<SubscriptionState>((set) => ({
  subscription: null,
  isLoading: false,
  error: null,

  setSubscription: (data) => set({ subscription: data }),

  setLoading: (loading) => set({ isLoading: loading }),

  setError: (error) => set({ error }),

  clearSubscription: () => set({ subscription: null, error: null }),

  fetchSubscription: async (userId: string) => {
    if (!userId) {
      set({ subscription: null, isLoading: false });
      return;
    }

    set({ isLoading: true, error: null });
    try {
      const isElectron = typeof window !== 'undefined' && (window as any).electronAPI !== undefined;

      if (isElectron) {
        const result = await (window as any).electronAPI.database.subscription.getLicense(userId);

        if (result.success && result.data) {
          const data = result.data;

          // Parse features if it's a JSON string
          const features = typeof data.features === 'string'
            ? JSON.parse(data.features || '[]')
            : data.features || [];

          // Parse recent_payment if it's a JSON string
          const recent_payment = typeof data.recent_payment === 'string'
            ? JSON.parse(data.recent_payment || 'null')
            : data.recent_payment || null;

          set({
            subscription: {
              ...data,
              features,
              recent_payment,
              is_coupon_member: !!data.is_coupon_member,
              coupon_code: data.coupon_code || null,
              tags: typeof data.tags === 'string' ? JSON.parse(data.tags || '[]') : (data.tags || [])
            },
            isLoading: false
          });
        } else {
          set({ subscription: null, isLoading: false });
        }
      }
    } catch (err: any) {
      console.error('[SubscriptionStore] ❌ Error fetching subscription:', err);
      set({ error: err.message, isLoading: false });
    }
  }
}));

export default useSubscriptionStore;
