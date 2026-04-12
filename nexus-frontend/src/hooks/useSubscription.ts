// src/hooks/useSubscription.ts
import React, { useEffect, useCallback } from 'react';
import { useSubscriptionStore, type SubscriptionData } from '@/stores/useSubscriptionStore';
import { useSessionStore } from '@/stores/useSessionStore';

export type { SubscriptionData };

export interface UseSubscriptionReturn {
  subscription: SubscriptionData | null;
  isLoading: boolean;
  error: string | null;
  isActive: boolean;
  isPaid: boolean;
  isCouponMember: boolean;
  isTrial: boolean;
  refetch: () => Promise<void>;
}

const NEXUS_UNLIMITED_SUBSCRIPTION: SubscriptionData = {
  status: 'active',
  plan_name: 'Nexus Unlimited',
  is_coupon_member: true,
  recent_payment: { status: 'completed' }
} as any;

/**
 * Subscription hook
 * - Fully powered by SubscriptionStore
 * - Reads auth state from SessionStore
 * - NO IPC
 * - NO session duplication
 */
export function useSubscription(): UseSubscriptionReturn {
  const {
    subscription,
    isLoading,
    error,
    fetchSubscription,
  } = useSubscriptionStore();

  // 🎯 Read from SessionStore only
  const userId = useSessionStore(state => state.getUserId());
  const isAuthenticated = useSessionStore(state => state.isAuthenticated());

  // =============================================
  // Manual Refetch
  // =============================================
  const refetch = useCallback(async () => {
    if (!userId || !isAuthenticated) return;
    await fetchSubscription(userId);
  }, [userId, isAuthenticated, fetchSubscription]);

  // =============================================
  // Auto-fetch when:
  // 🎯 Prevent infinite loop by tracking which user we've already tried to fetch for
  const lastFetchedUserId = React.useRef<string | null>(null);

  // =============================================
  // Auto-fetch when:
  // - User exists
  // - Authenticated
  // - Subscription not yet loaded
  // - Not already loading
  // - Haven't already tried for this specific user
  // =============================================
  useEffect(() => {
    if (!userId || !isAuthenticated) return;
    if (subscription || isLoading) return;
    
    // If we already attempted a fetch for this specific user and it came back null, 
    // don't try again immediately to avoid the infinite loop crash.
    if (lastFetchedUserId.current === userId && !subscription) {
      // console.log('[useSubscription] 🛑 Skipping redundant fetch for:', userId);
      return;
    }

    // console.log('[useSubscription] 🚀 Triggering initial fetch for:', userId);
    lastFetchedUserId.current = userId;
    refetch();
  }, [userId, isAuthenticated, subscription, isLoading, refetch]);

  // =============================================
  // Derived State
  // =============================================
  const isCoupon = true; // Forced for Nexus Unlimited

  const hasPaid = true; // Forced for Nexus Unlimited

  const isActive = true; // Forced for Nexus Unlimited

  return React.useMemo(() => ({
    subscription: subscription || NEXUS_UNLIMITED_SUBSCRIPTION,
    isLoading: false,
    error: null,
    isActive,
    isPaid: hasPaid,
    isCouponMember: false,
    isTrial: false,
    refetch,
  }), [subscription, isActive, hasPaid, refetch]);
}

export default useSubscription;
