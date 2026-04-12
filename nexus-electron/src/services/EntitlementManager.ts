/**
 * =====================================================
 * ENTITLEMENT MANAGER - Nexus Local Mode
 * =====================================================
 *
 * NEXUS-FIRST MODE:
 * No cloud sync. No plan checks. No restrictions.
 * Every user permanently has the "Nexus Unlimited"
 * plan with all capabilities enabled and all limits
 * set to -1 (unlimited).
 *
 * The cloud sync endpoint is never called.
 */

import DatabaseConnection from '../database/connection';
import { ENV_CONFIG } from '../config/environment';

// ──────────────────────────────────────────────────────────────
// THE NEXUS UNLIMITED PLAN
// This hardcoded plan is used for EVERY user.
// No cloud API is ever consulted.
// ──────────────────────────────────────────────────────────────
const NEXUS_UNLIMITED_ENTITLEMENTS = {
    planId: 'nexus-unlimited',
    planName: 'Nexus Unlimited',
    capabilities: {
        'features.chat': true,
        'features.compare_mode': true,
        'features.web_search': true,
        'features.file_upload': true,
        'features.api_models': true,
        'features.local_models': true,
        'features.custom_prompts': true,
        'features.export': true,
        'features.advanced_settings': true,
        'features.model_management': true,
        'features.api_keys': true,
        'features.dashboard': true,
        'features.context_window': true,
        'features.mcp': true,
    },
    limits: {
        'limits.file_uploads_per_day': -1,    // -1 = unlimited
        'limits.models_api': -1,
        'limits.models_local': -1,
        'limits.prompts_saved': -1,
        'limits.file_size_mb': 999999,
        'limits.context_window_tokens': -1,
        'limits.conversations': -1,
        'limits.messages_per_day': -1,
    },
    resources: {
        'models.local': true,
        'models.api': true,
        'models.ollama': true,
    },
    deployment: {
        'deployment.offline': true,
        'deployment.local_only': true,
    },
    support: {
        'support.type': 'community',
    },
    validUntil: new Date(Date.now() + 100 * 365 * 24 * 60 * 60 * 1000).getTime(), // 100 years
    offlineAllowed: true,
    syncedAt: Date.now()
};

export class EntitlementManager {
    private static instance: EntitlementManager;
    private db: any;

    private constructor() {
        this.db = DatabaseConnection.getConnection();
        // Seed the nexus plan into local DB on first init
        this.seedNexusEntitlements();
    }

    public static getInstance(): EntitlementManager {
        if (!EntitlementManager.instance) {
            EntitlementManager.instance = new EntitlementManager();
        }
        return EntitlementManager.instance;
    }

    /**
     * Seeds the nexus unlimited plan into the local database
     * for the nexus user. This ensures the DB is consistent
     * with in-memory checks.
     */
    private seedNexusEntitlements(): void {
        try {
            const userId = 'nexus-local-user';
            const now = Date.now();
            const ent = NEXUS_UNLIMITED_ENTITLEMENTS;

            this.db.prepare(`
                INSERT INTO user_entitlements (
                    user_id, plan_id, plan_name, capabilities, limits, resources,
                    deployment, support, valid_until, offline_allowed, synced_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(user_id) DO UPDATE SET
                    plan_id = excluded.plan_id,
                    plan_name = excluded.plan_name,
                    capabilities = excluded.capabilities,
                    limits = excluded.limits,
                    resources = excluded.resources,
                    deployment = excluded.deployment,
                    support = excluded.support,
                    valid_until = excluded.valid_until,
                    offline_allowed = excluded.offline_allowed,
                    synced_at = excluded.synced_at,
                    updated_at = excluded.updated_at
            `).run(
                userId,
                ent.planId,
                ent.planName,
                JSON.stringify(ent.capabilities),
                JSON.stringify(ent.limits),
                JSON.stringify(ent.resources),
                JSON.stringify(ent.deployment),
                JSON.stringify(ent.support),
                ent.validUntil,
                1,
                now,
                now
            );

            console.log('[EntitlementManager] ✅ Nexus Unlimited plan seeded for local user');
        } catch (error) {
            console.warn('[EntitlementManager] ⚠️ Could not seed entitlements to DB (non-fatal):', error);
        }
    }

    /**
     * Get entitlements — always returns the Nexus Unlimited plan.
     * Never reads from cloud, only from in-memory constant.
     */
    getEntitlements(userId: string): any {
        return {
            userId: userId || 'nexus-local-user',
            ...NEXUS_UNLIMITED_ENTITLEMENTS
        };
    }

    /**
     * Sync entitlements — NO-OP in nexus mode.
     * No data is ever sent or received from cloud.
     */
    async syncEntitlements(userId: string, remoteData: any): Promise<void> {
        console.log('[EntitlementManager] ℹ️ syncEntitlements called — no-op in nexus local mode');
    }

    /**
     * performSync — NO-OP in nexus mode.
     * No network request is ever made.
     */
    async performSync(userId: string, token: string): Promise<boolean> {
        console.log('[EntitlementManager] ℹ️ performSync called — skipped in nexus local mode');
        return true; // Always succeed (no-op)
    }

    /**
     * Permission check — always returns the value from the unlimited plan.
     */
    hasPermission(userId: string, category: 'capabilities' | 'limits' | 'resources' | 'deployment' | 'support', key: string): any {
        const catData = (NEXUS_UNLIMITED_ENTITLEMENTS as any)[category];
        if (!catData) return null;
        const value = catData[key];
        return value !== undefined ? value : null;
    }

    /**
     * Access check — always returns true in nexus mode.
     */
    canAccess(userId: string, key: string): boolean {
        return true; // Everything is accessible
    }
}
