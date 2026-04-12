/**
 * =====================================================
 * DEFAULT ENTITLEMENTS FOR FREE TIER
 * =====================================================
 * Purpose: Store FREE plan entitlements as constant
 * Usage: Initialize new users on registration
 * Synced: Yes - stored in both license_details and user_entitlements
 * =====================================================
 */

/**
 * Complete FREE tier entitlements structure
 * Matches server response format exactly
 */
export const FREE_TIER_ENTITLEMENTS = {
    capabilities: {
        "features.compare_mode": false,
        "features.client_mode": false,
        "features.file_upload": true,
        "features.prompt_manager": true,
        "features.web_search": true
    },
    limits: {
        "limits.file_uploads_per_day": "2",
        "limits.file_size_mb": "10",
        "limits.prompts_saved": "5",
        "limits.models_local": "2",
        "limits.models_api": "1",
        "limits.users_max": "1"
    },
    resources: {
        "models.local.allowed": ["Any"],
        "models.api.allowed": ["openai", "anthropic", "google", "perplexity", "azure-openai"],
        "web.search.providers": ["duckduckgo"],
        "file.types.allowed": ["json", "md", "txt", "docx", "csv"]
    },
    deployment: {
        "deployment.mode": "hybrid",
        "deployment.offline_cache_ttl_hours": "24",
        "deployment.client_hosting_enabled": false,
        "deployment.local_enforcement": false
    },
    support: {
        "support.level": ["email", "ticket"],
    },
    issued_at: new Date().toISOString(),
    valid_until: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
    offline_allowed: false,
    signature: ""
};

/**
 * FREE plan metadata (for license_details table)
 */
export const FREE_PLAN_DETAILS = {
    plan_id: "free-plan-001",
    plan_name: "Free Plan",
    plan_display_name: "Free",
    plan_slug: "free",
    status: "active",
    price_monthly: 0,
    price_yearly: 0,
    currency: "AUD",
    billing_period: "monthly",
    features: [
        "Compare Mode",
        "File Upload (2 per day)",
        "Prompt Manager",
        "Local & Cloud Models",
        "Email Support",
        "Hip Hipp Hooray!"
    ]
};

/**
 * Helper: Get grouped entitlements for user_entitlements table
 */
export function getGroupedEntitlements(fullEntitlements: any = FREE_TIER_ENTITLEMENTS) {
    return {
        capabilities: fullEntitlements.capabilities || {},
        limits: fullEntitlements.limits || {},
        resources: fullEntitlements.resources || {},
        deployment: fullEntitlements.deployment || {},
        support: fullEntitlements.support || {}
    };
}

/**
 * Helper: Create complete license_details object
 */
export function createFreeLicenseDetails(userId: string) {
    const now = Date.now();
    return {
        id: `lic_${userId}_${now}`,
        user_id: userId,
        status: "active",
        subscription_ends_at: now + 365 * 24 * 60 * 60 * 1000,
        plan_id: FREE_PLAN_DETAILS.plan_id,
        plan_name: FREE_PLAN_DETAILS.plan_name,
        plan_display_name: FREE_PLAN_DETAILS.plan_display_name,
        plan_slug: FREE_PLAN_DETAILS.plan_slug,
        is_contact_sales: 0,
        price: 0,
        price_monthly: 0,
        price_yearly: 0,
        currency: "USD",
        billing_period: "monthly",
        features: JSON.stringify(FREE_PLAN_DETAILS.features),
        entitlement: JSON.stringify(FREE_TIER_ENTITLEMENTS),
        seats: 1,
        created_at: now,
        updated_at: now
    };
}

/**
 * Helper: Create complete user_entitlements object
 */
export function createFreeUserEntitlements(userId: string) {
    const now = Date.now();
    const grouped = getGroupedEntitlements();
    return {
        user_id: userId,
        plan_id: FREE_PLAN_DETAILS.plan_id,
        plan_name: FREE_PLAN_DETAILS.plan_name,
        capabilities: JSON.stringify(grouped.capabilities),
        limits: JSON.stringify(grouped.limits),
        resources: JSON.stringify(grouped.resources),
        deployment: JSON.stringify(grouped.deployment),
        support: JSON.stringify(grouped.support),
        valid_until: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).getTime(),
        offline_allowed: 0,
        synced_at: now,
        updated_at: now
    };
}

export default {
    FREE_TIER_ENTITLEMENTS,
    FREE_PLAN_DETAILS,
    getGroupedEntitlements,
    createFreeLicenseDetails,
    createFreeUserEntitlements
};
