/**
 * =====================================================
 * USAGE MANAGER - Nexus Local Mode
 * =====================================================
 *
 * NEXUS-FIRST MODE:
 * No limits. No quotas. No tracking of usage counts.
 * Every call to checkAccess() returns ALLOWED.
 * Usage tracking calls are silently no-ops.
 */

import { EntitlementManager } from './EntitlementManager';
import { UsageTrackingRepository } from '../database/repositories/UsageTrackingRepository';

export interface UsageCheckResult {
    allowed: boolean;
    current: number;
    limit: number;
    remaining: number;
    message?: string;
}

export class UsageManager {
    private static instance: UsageManager;
    private entitlementManager: EntitlementManager;
    private usageRepo: UsageTrackingRepository;

    private constructor() {
        this.entitlementManager = EntitlementManager.getInstance();
        this.usageRepo = UsageTrackingRepository.getInstance();
    }

    static getInstance(): UsageManager {
        if (!this.instance) {
            this.instance = new UsageManager();
        }
        return this.instance;
    }

    /**
     * NEXUS MODE: Always allow access.
     * No capabilities, no limits, no quotas enforced.
     */
    checkAccess(
        userId: string,
        capabilityKey: string | null,
        limitKey: string,
        periodType: 'daily' | 'monthly' | 'total' = 'daily'
    ): UsageCheckResult {
        // Unlimited for all users, all features, always
        return {
            allowed: true,
            current: 0,
            limit: -1,      // -1 = unlimited
            remaining: -1,
            message: undefined
        };
    }

    /**
     * Track usage — silent no-op in nexus mode.
     * We don't count, we don't gate.
     */
    trackUsage(
        userId: string,
        limitKey: string,
        amount: number = 1,
        periodType: 'daily' | 'monthly' | 'total' = 'daily'
    ): number {
        return 0; // No tracking
    }

    /**
     * Set usage — silent no-op in nexus mode.
     */
    setUsage(
        userId: string,
        limitKey: string,
        count: number,
        periodType: 'daily' | 'monthly' | 'total' = 'daily'
    ): void {
        // No-op: nexus mode doesn't track usage
    }

    /**
     * Initialize default usage — no-op in nexus mode.
     */
    initializeDefaultUsage(userId: string): void {
        // No-op
    }

    /**
     * Usage summary — returns unlimited for all known limits.
     */
    getUsageSummary(userId: string): Record<string, { current: number; limit: number; remaining: number }> {
        const unlimitedEntry = { current: 0, limit: -1, remaining: -1 };

        return {
            'limits.file_uploads_per_day': unlimitedEntry,
            'limits.models_api': unlimitedEntry,
            'limits.models_local': unlimitedEntry,
            'limits.prompts_saved': unlimitedEntry,
            'limits.file_size_mb': { current: 0, limit: -1, remaining: -1 },
            'limits.context_window_tokens': unlimitedEntry,
            'limits.conversations': unlimitedEntry,
            'limits.messages_per_day': unlimitedEntry,
        };
    }

    private getPeriodIdentity(type: 'daily' | 'monthly' | 'total'): string {
        const now = new Date();
        if (type === 'daily') return now.toISOString().split('T')[0];
        if (type === 'monthly') return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
        return 'all';
    }
}
