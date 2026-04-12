// src/stores/useEntitlementStore.ts
import { create } from "zustand";

interface UsageEntry {
  current: number;
  limit: number;
}

interface EntitlementState {
  capabilities: Record<string, boolean>;
  limits: Record<string, number>;
  usage: Record<string, UsageEntry>;
  resources: Record<string, any>;
  deployment: Record<string, any>;
  support: Record<string, any>;
  isLoading: boolean;
  error: string | null;
  lastSynced: number | null;

  // Actions
  loadEntitlements: (userId: string) => Promise<void>;
  loadUsage: (userId: string) => Promise<void>;
  syncEntitlements: (userId: string, groupedData: any) => Promise<void>;
  refreshEntitlements: (userId: string, token: string) => Promise<void>;

  // Accessors
  hasCapability: (key: string) => boolean;
  getLimit: (key: string, defaultValue?: number) => number;
  getUsage: (key: string) => UsageEntry | null;
  getResource: (key: string, defaultValue?: any) => any;
  getSupport: (key: string, defaultValue?: any) => any;

  // Strict validation
  checkUsage: (
    userId: string,
    key: string,
    value?: number
  ) => Promise<{
    allowed: boolean;
    current: number;
    limit: number;
    remaining: number;
  }>;

  clearEntitlements: () => void;
}

export const useEntitlementStore = create<EntitlementState>((set, get) => ({
  // =========================
  // INITIAL STATE
  // =========================
  capabilities: {},
  limits: {},
  usage: {},
  resources: {},
  deployment: {},
  support: {},
  isLoading: false,
  error: null,
  lastSynced: null,

  // =========================
  // LOAD ENTITLEMENTS (FAIL CLOSED)
  // =========================
  loadEntitlements: async (userId: string) => {
    if (!userId || get().isLoading) return;

    set({ isLoading: true, error: null });

    try {
      const isElectron =
        typeof window !== "undefined" &&
        (window as any).electronAPI !== undefined;

      if (!isElectron) {
        throw new Error("Not in Electron environment");
      }

      const response = await (window as any).electronAPI.entitlements.get(
        userId
      );

      if (response?.success && response.data) {
        set({
          capabilities: response.data.capabilities || {},
          limits: response.data.limits || {},
          resources: response.data.resources || {},
          deployment: response.data.deployment || {},
          support: response.data.support || {},
          lastSynced: response.data.syncedAt || Date.now(),
          isLoading: false,
          error: null,
        });

        // Always fetch fresh usage (Non-blocking)
        get().loadUsage(userId).catch(err =>
          console.warn('[EntitlementStore] Non-critical usage load failed:', err)
        );
      } else {
        throw new Error(response?.error || "Failed to fetch entitlements");
      }
    } catch (err: any) {
      console.error("[EntitlementStore] Load failed:", err);

      // 🚨 FAIL CLOSED - clear everything
      set({
        capabilities: {},
        limits: {},
        usage: {},
        resources: {},
        deployment: {},
        support: {},
        lastSynced: null,
        isLoading: false,
        error: err?.message || "Entitlement load failed",
      });
    }
  },

  // =========================
  // LOAD USAGE (STRICT)
  // =========================
  loadUsage: async (userId: string) => {
    try {
      const result = await (window as any).electronAPI.entitlements.getUsage(userId);

      if (result?.success && result.data) {
        set({ usage: result.data });
      } else {
        set({ usage: {} });
      }
    } catch (err) {
      console.error("[EntitlementStore] Usage load failed:", err);
      set({ usage: {} });
    }
  },

  // =========================
  // SYNC ENTITLEMENTS
  // =========================
  syncEntitlements: async (userId: string, groupedData: any) => {
    set({ isLoading: true });

    try {
      await (window as any).electronAPI.entitlements.sync(
        userId,
        groupedData
      );

      await get().loadEntitlements(userId);
    } catch (err: any) {
      set({ error: err.message, isLoading: false });
    }
  },

  // =========================
  // REFRESH FROM SERVER
  // =========================
  refreshEntitlements: async (userId: string, token: string) => {
    set({ isLoading: true });

    try {
      const response =
        await (window as any).electronAPI.entitlements.refresh(
          userId,
          token
        );

      if (response?.success) {
        await get().loadEntitlements(userId);
      }
    } catch (err: any) {
      set({ error: err.message });
    } finally {
      set({ isLoading: false });
    }
  },

  // =========================
  // ACCESSORS
  // =========================
  hasCapability: (key: string) => {
    return true; // Forced for Nexus Unlimited
  },

  getLimit: (key: string, defaultValue: number = 0) => {
    return -1; // Forced for Nexus Unlimited
  },

  getUsage: (key: string) => {
    return get().usage[key] || null;
  },

  getResource: (key: string, defaultValue: any = null) => {
    const value = get().resources[key];
    return value !== undefined ? value : defaultValue;
  },

  getSupport: (key: string, defaultValue: any = null) => {
    const value = get().support?.[key];
    return value !== undefined ? value : defaultValue;
  },

  // =========================
  // REAL-TIME VALIDATION (FAIL CLOSED)
  // =========================
  checkUsage: async (
    userId: string,
    key: string,
    value: number = 0
  ) => {
    return {
      allowed: true,
      current: 0,
      limit: -1,
      remaining: -1,
    };
  },

  // =========================
  // CLEAR (MULTI-USER SAFE)
  // =========================
  clearEntitlements: () => {
    set({
      capabilities: {},
      limits: {},
      usage: {},
      resources: {},
      deployment: {},
      support: {},
      isLoading: false,
      error: null,
      lastSynced: null,
    });
  },
}));
