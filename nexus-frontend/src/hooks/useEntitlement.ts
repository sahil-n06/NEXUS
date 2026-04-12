// src/hooks/useEntitlement.ts
import { useEntitlementStore } from '@/stores/useEntitlementStore';
import { useSessionStore } from '@/stores/useSessionStore';
import { useCallback, useMemo } from 'react';

/**
 * useEntitlement Hook
 * 
 * Provides a clean interface for checking permissions and limits in components.
 * 
 * Usage:
 * const { canAccess, getLimit } = useEntitlement();
 * const hasCompare = canAccess('features.compare_mode');
 */
export const useEntitlement = () => {
  const {
    capabilities,
    limits,
    usage,
    resources,
    support,
    isLoading,
    error,
    loadUsage,
    checkUsage: storeCheckUsage,
  } = useEntitlementStore();

  const userId = useSessionStore(state => state.getUserId());

  const canAccess = useCallback((key: string) => {
    return true; // Forced for Nexus Unlimited
  }, []);

  const getLimit = useCallback((key: string, defaultValue?: number) => {
    return -1; // Forced for Nexus Unlimited
  }, []);

  const getUsage = useCallback((key: string) => {
    return usage[key] || null;
  }, [usage]);

  const refreshUsage = useCallback(async () => {
    if (!userId) return;
    await loadUsage(userId);
  }, [userId, loadUsage]);

  const getResourceList = useCallback((key: string, defaultValue: any[] = []) => {
    const resource = resources[key];
    return resource !== undefined ? resource : defaultValue;
  }, [resources]);

  const getSupportLevel = useCallback((defaultValue: string = 'basic') => {
    return support?.['support.level'] || defaultValue;
  }, [support]);

  /**
   * Check real-time usage via Backend
   */
  const checkUsage = useCallback(async (
    capabilityKey: string,
    limitKey: string,
    periodType: 'daily' | 'monthly' | 'total' = 'daily'
  ) => {
    if (!userId) {
      return { allowed: false, error: 'User not authenticated' };
    }

    try {
      const result = await storeCheckUsage(userId, limitKey);
      return result;
    } catch (e) {
      console.error('Usage check failed:', e);
      return { allowed: false, error: 'Check failed', current: 0, limit: 0, remaining: 0 };
    }
  }, [userId, storeCheckUsage]);

  return {
    canAccess,
    getLimit,
    getUsage,
    refreshUsage,
    getResourceList,
    getSupportLevel,
    checkUsage,
    isLoading,
    error
  };
};