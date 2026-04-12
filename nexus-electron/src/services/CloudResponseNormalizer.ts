/**
 * =====================================================
 * CLOUD RESPONSE NORMALIZER
 * =====================================================
 * 
 * SINGLE SOURCE OF TRUTH for parsing all cloud backend responses.
 * 
 * Plan Types:
 * - PAID: User made payment (price > 0 OR recentPayment exists)
 * - COUPON: Price = 0 but server provides entitlements + "coupon-user" tag
 * - FREE: No server entitlements, fallback to local FREE tier
 * 
 * Key Principle: Presence of server entitlements determines if it's PAID/COUPON
 * Only fallback to FREE when no server entitlements exist
 */

import { FREE_TIER_ENTITLEMENTS, FREE_PLAN_DETAILS } from '../config/defaultEntitlements';

// =====================================================
// TYPES
// =====================================================

export type PlanType = 'paid' | 'coupon' | 'free';

export interface NormalizedUser {
  id: string;
  name: string;
  email: string;
  role: string;
  status: string;
  tags: string[];
  onboardingPhase?: string;
  createdAt?: number;
}

export interface NormalizedPlan {
  id: string;
  name: string;
  display_name: string;
  slug: string;
  description?: string;
  // Prices are now stored in recentPayment, not in plan
  price_monthly: number;  // Kept for backward compatibility, always 0
  price_yearly: number;   // Kept for backward compatibility, always 0
  currency: string;
  features: string[];
  is_contact_sales: boolean;
  seats?: number;
  max_models?: number;
  category?: string;
}

export interface NormalizedRecentPayment {
  id: string;
  amount: number;
  currency: string;
  status: string;
  transactionId: string | null;
  date: string;
}

export interface NormalizedEntitlements {
  capabilities: Record<string, any>;
  limits: Record<string, any>;
  resources: Record<string, any>;
  deployment: Record<string, any>;
  support: Record<string, any>;
  valid_until?: string | null;
  offline_allowed: boolean;
  source: 'server' | 'free-tier';  // Whether entitlements came from server or local FREE tier
}

export interface NormalizedSubscription {
  status: 'active' | 'trial' | 'expired' | 'cancelled' | 'pending';
  planType: PlanType;  // 'paid' | 'coupon' | 'free'
  trialEndsAt?: string | null;
  validUntil?: string | null;
  nextBillingDate?: string | null;
  stripeCustomerId?: string | null;
  stripeSubscriptionId?: string | null;
  recentPayment: NormalizedRecentPayment | null;
}

export interface NormalizedAuthentication {
  sessionToken: string;
  refreshToken: string | null;
  expiresAt: string | null;
  tokenType?: string;
}

export interface NormalizedCloudData {
  // Core data
  user: NormalizedUser;
  plan: NormalizedPlan;
  entitlements: NormalizedEntitlements;
  subscription: NormalizedSubscription;
  authentication: NormalizedAuthentication;
  
  // Metadata
  source: 'server' | 'free-tier';
  raw: any;
  timestamp: number;
  
  // Helper flags
  planType: PlanType;
  hasServerEntitlements: boolean;  // True if entitlements came from server (paid or coupon)
  isCouponUser: boolean;  // True if user has coupon-user tag
}

// =====================================================
// MAIN NORMALIZER CLASS
// =====================================================

export class CloudResponseNormalizer {
  
  /**
   * Normalize any cloud response into a consistent format
   * This is the ONLY method that should access raw response properties
   */
  static normalize(response: any): NormalizedCloudData {
    console.log('[CloudNormalizer] 🔄 Normalizing cloud response');
    
    // Guard against invalid input
    if (!response) {
      console.warn('[CloudNormalizer] ⚠️ Empty response, using FREE tier fallback');
      return this.createFreeTierFallback(response);
    }

    // Step 1: Extract the actual data payload (handle nested { data: {...} } structure)
    const rawData = this.extractDataPayload(response);
    
    // Step 2: Extract user data (with tags for coupon detection)
    const user = this.extractUser(rawData);
    
    // Step 3: Check if user has coupon-user tag
    const isCouponUser = user.tags.includes('coupon-user');
    
    // Step 4: Extract entitlements - THIS DETERMINES IF WE HAVE SERVER DATA
    const entitlements = this.extractEntitlements(rawData);
    const hasServerEntitlements = entitlements.source === 'server';
    
    // Step 5: Extract plan data (still useful for display even if price=0)
    const plan = this.extractPlan(rawData);
    
    // Step 6: Extract recent payment (now the source of price info)
    const recentPayment = this.extractRecentPayment(rawData);
    
    // Step 7: Determine plan type based on entitlements and tags
    const planType = this.determinePlanType(hasServerEntitlements, isCouponUser, recentPayment);
    
    // Step 8: Extract subscription status
    const subscription = this.extractSubscription(rawData, planType, recentPayment);
    
    // Step 9: Extract authentication data
    const authentication = this.extractAuthentication(rawData);
    
    // Step 10: Construct normalized object
    const normalized: NormalizedCloudData = {
      user,
      plan,
      entitlements,
      subscription,
      authentication,
      source: hasServerEntitlements ? 'server' : 'free-tier',
      raw: response,
      timestamp: Date.now(),
      planType,
      hasServerEntitlements,
      isCouponUser
    };
    
    console.log('[CloudNormalizer] ✅ Normalization complete:', {
      userId: user.id,
      planName: plan.name,
      planType,
      hasServerEntitlements,
      isCouponUser,
      hasRecentPayment: !!recentPayment,
      paymentAmount: recentPayment?.amount
    });
    
    return normalized;
  }
  
  /**
   * Extract the actual data payload from potentially nested response
   * Handles: { data: {...} } or { data: { data: {...} } } or direct object
   */
  private static extractDataPayload(response: any): any {
    // If response has data property, it might be nested
    if (response.data) {
      // Could be { data: { data: {...} } } - double nested
      if (response.data.data) {
        console.log('[CloudNormalizer] 📦 Detected double-nested data structure');
        return response.data.data;
      }
      // Standard { data: {...} }
      console.log('[CloudNormalizer] 📦 Detected nested data structure');
      return response.data;
    }
    // Direct response
    console.log('[CloudNormalizer] 📦 Detected direct response structure');
    return response;
  }
  
  /**
   * Extract user data from response with special attention to tags
   */
  private static extractUser(data: any): NormalizedUser {
    // Try multiple possible locations
    const userSource = data.user || data.profile || data;
    
    // Extract tags - critical for coupon detection
    let tags: string[] = [];
    if (Array.isArray(userSource.tags)) {
      tags = userSource.tags;
    } else if (userSource.tags && typeof userSource.tags === 'string') {
      try {
        tags = JSON.parse(userSource.tags);
      } catch {
        tags = [userSource.tags];
      }
    }
    
    return {
      id: userSource.id || userSource._id || userSource.userId || 'unknown',
      name: userSource.name || userSource.fullName || 'User',
      email: userSource.email || '',
      role: userSource.role || 'user',
      status: userSource.status || userSource.active ? 'active' : 'pending',
      tags: tags,
      onboardingPhase: userSource.onboardingPhase || 'account_created',
      createdAt: userSource.createdAt ? new Date(userSource.createdAt).getTime() : Date.now()
    };
  }
  
  /**
   * Extract plan data from response
   * Note: Prices are now in recentPayment, not in plan
   */
  private static extractPlan(data: any): NormalizedPlan {
    // Try multiple locations in order of priority
    let planSource = data.plan; // Root level
    
    if (!planSource && data.subscription?.plan) {
      planSource = data.subscription.plan;
      console.log('[CloudNormalizer] 📋 Found plan in subscription.plan');
    }
    
    if (!planSource && data.user?.plan) {
      planSource = data.user.plan;
      console.log('[CloudNormalizer] 📋 Found plan in user.plan');
    }
    
    // If still no plan, use FREE tier defaults
    if (!planSource) {
      console.log('[CloudNormalizer] 📋 No plan found, using FREE tier defaults');
      return this.createFreePlan();
    }
    
    // Extract features array
    let features: string[] = [];
    if (Array.isArray(planSource.features)) {
      features = planSource.features;
    } else if (planSource.features && typeof planSource.features === 'object') {
      features = Object.entries(planSource.features)
        .filter(([_, enabled]) => enabled === true)
        .map(([key]) => key);
    }
    
    return {
      id: planSource.id || planSource._id || FREE_PLAN_DETAILS.plan_id,
      name: planSource.name || planSource.plan_name || FREE_PLAN_DETAILS.plan_name,
      display_name: planSource.display_name || planSource.name || FREE_PLAN_DETAILS.plan_display_name,
      slug: planSource.slug || planSource.plan_slug || FREE_PLAN_DETAILS.plan_slug,
      description: planSource.description || '',
      // Prices are now 0 - actual payment stored in recentPayment
      price_monthly: 0,
      price_yearly: 0,
      currency: planSource.currency || 'INR',
      features: features,
      is_contact_sales: planSource.is_contact_sales ? true : false,
      seats: planSource.seats || 1,
      max_models: planSource.max_models || planSource.maxModels || null,
      category: planSource.category || 'personal'
    };
  }
  
  /**
   * Extract recent payment data - NEW primary source of price info
   */
  private static extractRecentPayment(data: any): NormalizedRecentPayment | null {
    const paymentSource = data.recentPayment || data.recent_payment || data.payment;
    
    if (!paymentSource) {
      return null;
    }
    
    return {
      id: paymentSource.id || paymentSource._id || null,
      amount: Number(paymentSource.amount) || 0,
      currency: paymentSource.currency || 'INR',
      status: paymentSource.status || 'completed',
      transactionId: paymentSource.transactionId || paymentSource.transaction_id || null,
      date: paymentSource.date || paymentSource.createdAt || new Date().toISOString()
    };
  }
  
  /**
   * Extract entitlements from response
   * This is the KEY method - presence of server entitlements determines plan type
   */
  private static extractEntitlements(data: any): NormalizedEntitlements {
    // Try multiple locations for entitlements
    let entitlementsSource = data.entitlements; // Root level
    
    if (!entitlementsSource && data.subscription?.entitlements) {
      entitlementsSource = data.subscription.entitlements;
    }
    
    if (!entitlementsSource && data.plan?.entitlements) {
      entitlementsSource = data.plan.entitlements;
    }
    
    // If entitlements exist in server response, use them
    if (entitlementsSource) {
      console.log('[CloudNormalizer] ✅ Found server entitlements');
      
      // Check if we have a valid_until field at root level
      const validUntil = data.validUntil || data.valid_until || entitlementsSource.valid_until;
      
      // Check offline_allowed flag
      const offlineAllowed = data.offlineAllowed === true || 
                             data.offline_allowed === true || 
                             entitlementsSource.offline_allowed === true;
      
      return {
        capabilities: entitlementsSource.capabilities || {},
        limits: entitlementsSource.limits || {},
        resources: entitlementsSource.resources || {},
        deployment: entitlementsSource.deployment || {},
        support: entitlementsSource.support || {},
        valid_until: validUntil || null,
        offline_allowed: offlineAllowed,
        source: 'server'
      };
    }
    
    // No server entitlements - return FREE tier
    console.log('[CloudNormalizer] 📋 No server entitlements found, using FREE tier');
    return this.createFreeEntitlements();
  }
  
  /**
   * Determine plan type based on:
   * 1. Has server entitlements? (paid or coupon)
   * 2. Has coupon-user tag? (coupon)
   * 3. Has recent payment with amount > 0? (paid)
   */
  private static determinePlanType(
    hasServerEntitlements: boolean,
    isCouponUser: boolean,
    recentPayment: NormalizedRecentPayment | null
  ): PlanType {
    if (!hasServerEntitlements) {
      console.log('[CloudNormalizer] 🆓 No server entitlements -> FREE plan');
      return 'free';
    }
    
    // Has server entitlements - check if it's coupon or paid
    if (isCouponUser) {
      console.log('[CloudNormalizer] 🎟️ Coupon user detected -> COUPON plan');
      return 'coupon';
    }
    
    // Check if there's a recent payment with amount > 0
    if (recentPayment && recentPayment.amount > 0) {
      console.log('[CloudNormalizer] 💳 Recent payment found -> PAID plan');
      return 'paid';
    }
    
    // Has server entitlements but no payment and not coupon user
    // This could be a plan-based coupon (100% discount) - still treat as coupon
    console.log('[CloudNormalizer] 🎫 Server entitlements with no payment -> COUPON plan');
    return 'coupon';
  }
  
  /**
   * Extract subscription status data
   */
  private static extractSubscription(
    data: any, 
    planType: PlanType,
    recentPayment: NormalizedRecentPayment | null
  ): NormalizedSubscription {
    // Determine status from multiple possible fields
    let status: 'active' | 'trial' | 'expired' | 'cancelled' | 'pending' = 'active';
    
    if (data.subscriptionStatus) {
      status = this.mapStatus(data.subscriptionStatus);
    } else if (data.active !== undefined) {
      status = data.active === true ? 'active' : 'pending';
    } else if (data.subscription?.status) {
      status = this.mapStatus(data.subscription.status);
    } else if (data.status) {
      status = this.mapStatus(data.status);
    }
    
    return {
      status,
      planType,
      trialEndsAt: data.trialEndsAt || data.trial_ends_at || null,
      validUntil: data.validUntil || data.valid_until || null,
      nextBillingDate: data.nextBillingDate || data.next_billing_date || null,
      stripeCustomerId: data.stripeCustomerId || data.stripe_customer_id || null,
      stripeSubscriptionId: data.stripeSubscriptionId || data.stripe_subscription_id || null,
      recentPayment
    };
  }
  
  /**
   * Map various status strings to standard values
   */
  private static mapStatus(status: string): 'active' | 'trial' | 'expired' | 'cancelled' | 'pending' {
    const normalized = String(status).toLowerCase();
    if (normalized.includes('trial')) return 'trial';
    if (normalized.includes('expir')) return 'expired';
    if (normalized.includes('cancel')) return 'cancelled';
    if (normalized.includes('pend')) return 'pending';
    return 'active';
  }
  
  /**
   * Extract authentication data
   */
  private static extractAuthentication(data: any): NormalizedAuthentication {
    const authSource = data.authentication || data.auth || data;
    
    return {
      sessionToken: authSource.sessionToken || authSource.token || authSource.accessToken || '',
      refreshToken: authSource.refreshToken || null,
      expiresAt: authSource.expiresAt || authSource.expires_at || null,
      tokenType: authSource.tokenType || 'Bearer'
    };
  }
  
  /**
   * Create FREE tier plan
   */
  private static createFreePlan(): NormalizedPlan {
    return {
      id: FREE_PLAN_DETAILS.plan_id,
      name: FREE_PLAN_DETAILS.plan_name,
      display_name: FREE_PLAN_DETAILS.plan_display_name,
      slug: FREE_PLAN_DETAILS.plan_slug,
      description: '',
      price_monthly: 0,
      price_yearly: 0,
      currency: 'INR',
      features: FREE_PLAN_DETAILS.features,
      is_contact_sales: false,
      seats: 1,
      max_models: 0,
      category: 'personal'
    };
  }
  
  /**
   * Create FREE tier entitlements
   */
  private static createFreeEntitlements(): NormalizedEntitlements {
    return {
      capabilities: FREE_TIER_ENTITLEMENTS.capabilities,
      limits: FREE_TIER_ENTITLEMENTS.limits,
      resources: FREE_TIER_ENTITLEMENTS.resources,
      deployment: FREE_TIER_ENTITLEMENTS.deployment,
      support: FREE_TIER_ENTITLEMENTS.support,
      valid_until: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
      offline_allowed: FREE_TIER_ENTITLEMENTS.offline_allowed,
      source: 'free-tier'
    };
  }
  
  /**
   * Create FREE tier fallback when server response is invalid
   */
  private static createFreeTierFallback(rawResponse: any, userId?: string): NormalizedCloudData {
    const freePlan = this.createFreePlan();
    const freeEntitlements = this.createFreeEntitlements();
    
    return {
      user: {
        id: userId || 'unknown',
        name: 'User',
        email: '',
        role: 'user',
        status: 'active',
        tags: ['new-user'],
        onboardingPhase: 'account_created',
        createdAt: Date.now()
      },
      plan: freePlan,
      entitlements: freeEntitlements,
      subscription: {
        status: 'active',
        planType: 'free',
        validUntil: freeEntitlements.valid_until,
        recentPayment: null
      },
      authentication: {
        sessionToken: '',
        refreshToken: null,
        expiresAt: null
      },
      source: 'free-tier',
      raw: rawResponse,
      timestamp: Date.now(),
      planType: 'free',
      hasServerEntitlements: false,
      isCouponUser: false
    };
  }
  
  /**
   * Helper to get plan type without full normalization
   */
  static getPlanType(response: any): PlanType {
    try {
      const normalized = this.normalize(response);
      return normalized.planType;
    } catch (error) {
      console.error('[CloudNormalizer] Error getting plan type:', error);
      return 'free';
    }
  }
  
  /**
   * Helper to check if response has server entitlements
   */
  static hasServerEntitlements(response: any): boolean {
    try {
      const normalized = this.normalize(response);
      return normalized.hasServerEntitlements;
    } catch (error) {
      return false;
    }
  }
  
  /**
   * Helper to get recent payment amount (for UI display)
   */
  static getPaymentAmount(response: any): number {
    try {
      const normalized = this.normalize(response);
      return normalized.subscription.recentPayment?.amount || 0;
    } catch (error) {
      return 0;
    }
  }
}

// =====================================================
// DEFAULT EXPORT
// =====================================================

export default CloudResponseNormalizer;