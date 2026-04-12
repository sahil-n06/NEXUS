-- =====================================================
-- MIGRATION 003: Fix user_profile_cache Schema
-- =====================================================
-- Purpose: Force drop and recreate user_profile_cache with correct schema
-- Issue: Migration 002 was executed before schema fix, so old schema persisted
-- Solution: New migration number forces re-execution
-- Created: 2025-12-12
-- =====================================================

-- Force drop old corrupted table
DROP TABLE IF EXISTS user_profile_cache;
DROP INDEX IF EXISTS idx_user_profile_cache_local_user;
DROP INDEX IF EXISTS idx_user_profile_cache_cloud_user;
DROP INDEX IF EXISTS idx_user_profile_cache_email;

-- Create fresh corrected table with explicit column order
CREATE TABLE user_profile_cache (
  id TEXT PRIMARY KEY,
  local_user_id TEXT,
  cloud_user_id TEXT,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  role TEXT DEFAULT 'user',
  status TEXT DEFAULT 'active',
  subscription_data TEXT,
  authentication_data TEXT,
  entitlements_data TEXT,              -- 💾 NEW: Store entitlements from login response
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

-- Recreate indexes
CREATE INDEX idx_user_profile_cache_local_user ON user_profile_cache(local_user_id);
CREATE INDEX idx_user_profile_cache_cloud_user ON user_profile_cache(cloud_user_id);
CREATE INDEX idx_user_profile_cache_email ON user_profile_cache(email);

-- =====================================================
-- MIGRATION 003: Usage Tracking System
-- =====================================================
-- Purpose: Track user consumption for feature gating/limits
-- Scope: Daily, Monthly, and Total usage tracking
-- =====================================================

CREATE TABLE IF NOT EXISTS usage_tracking (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    feature_key TEXT NOT NULL,      -- e.g., 'messages.total', 'files.upload'
    period_type TEXT NOT NULL,      -- 'daily', 'monthly', 'total'
    period_identity TEXT NOT NULL,  -- '2025-12-04', '2025-12', 'all'
    usage_count INTEGER DEFAULT 0,
    metadata TEXT DEFAULT '{}',      -- JSON for details (model_id, file_type, etc.)
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    
    FOREIGN KEY (user_id) REFERENCES user_profile(id) ON DELETE CASCADE,
    UNIQUE(user_id, feature_key, period_type, period_identity)
);

-- Indexes for lightning fast lookups during feature execution
CREATE INDEX idx_usage_user_feature ON usage_tracking(user_id, feature_key);
CREATE INDEX idx_usage_period ON usage_tracking(period_identity);

-- Cleanup trigger: Automatically update updated_at timestamp
CREATE TRIGGER IF NOT EXISTS trg_usage_tracking_update
AFTER UPDATE ON usage_tracking
BEGIN
    UPDATE usage_tracking SET updated_at = STRFTIME('%s', 'now') * 1000 WHERE id = OLD.id;
END;


-- Clean up
VACUUM;
