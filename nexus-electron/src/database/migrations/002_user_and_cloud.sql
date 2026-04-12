-- =====================================================
-- MIGRATION 002: User & Cloud Data
-- =====================================================
-- Purpose: User authentication, subscription, and cloud-synced data
-- Created: 2025-12-12
-- Version: 2.0
-- Flow: Cache (temporary) → Permanent (after onboarding)
-- =====================================================

-- =====================================================
-- TABLE 1: user_profile_cache (TEMPORARY STORAGE)
-- =====================================================
-- Purpose: Temporary storage during registration/login until onboarding completes
-- Lifecycle: Register/Login → Store here → Onboarding complete → Migrate to permanent → Delete cache
-- NOTE: This is a per-user database, so local_user_id is always "desktop-user" or account name
--       cloud_user_id stores the MongoDB ID from backend (optional for offline mode)
-- =====================================================
DROP TABLE IF EXISTS user_profile_cache;
DROP INDEX IF EXISTS idx_user_profile_cache_local_user;
DROP INDEX IF EXISTS idx_user_profile_cache_cloud_user;
DROP INDEX IF EXISTS idx_user_profile_cache_email;

CREATE TABLE IF NOT EXISTS user_profile_cache (
  id TEXT PRIMARY KEY,
  local_user_id TEXT NOT NULL,         -- Local DB identity: "desktop-user" or account name
  cloud_user_id TEXT,                  -- Optional: MongoDB user ID from backend
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  role TEXT DEFAULT 'user',
  status TEXT DEFAULT 'active',
  
  -- Backend response data stored as JSON
  subscription_data TEXT,              -- JSON: {status, planId, trialEndsAt, nextBillingDate, plan: {...}}
  authentication_data TEXT,            -- JSON: {sessionToken, refreshToken, expiresAt, sessionDuration}
  
  -- Metadata
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX idx_user_profile_cache_local_user ON user_profile_cache(local_user_id);
CREATE INDEX idx_user_profile_cache_cloud_user ON user_profile_cache(cloud_user_id);
CREATE INDEX idx_user_profile_cache_email ON user_profile_cache(email);

-- Clean up any corrupted data from old schema
VACUUM;

-- =====================================================
-- TABLE 2: user_profile (PERMANENT USER DATA)
-- =====================================================
-- Purpose: Core user identity after onboarding completes
-- Migrated from: user_profile_cache
-- =====================================================
CREATE TABLE IF NOT EXISTS user_profile (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  role TEXT DEFAULT 'user',
  status TEXT DEFAULT 'active',
  email_verified INTEGER DEFAULT 0,
  profile_image_url TEXT,
  bio TEXT DEFAULT '',
  tags TEXT DEFAULT '[]',              -- JSON array: ["new-user", "trial-user", ...]
  preferences TEXT DEFAULT '{}',
  created_at INTEGER NOT NULL,
  last_seen INTEGER,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_user_profile_email ON user_profile(email);
CREATE INDEX IF NOT EXISTS idx_user_profile_status ON user_profile(status);

-- =====================================================
-- TABLE 3: user_authentication (SESSION TOKENS)
-- =====================================================
-- Purpose: Store session and refresh tokens for offline authentication
-- Migrated from: user_profile_cache.authentication_data
-- =====================================================
CREATE TABLE IF NOT EXISTS user_authentication (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE,
  session_token TEXT NOT NULL,
  refresh_token TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  session_duration TEXT,
  session_type TEXT DEFAULT 'trial',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES user_profile(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_user_authentication_user ON user_authentication(user_id);
CREATE INDEX IF NOT EXISTS idx_user_authentication_expires ON user_authentication(expires_at);

-- =====================================================
-- TABLE 4: license_details (SUBSCRIPTION & PLAN)
-- =====================================================
-- Purpose: User subscription status + plan details merged into one table
-- Migrated from: user_profile_cache.subscription_data
-- =====================================================
CREATE TABLE IF NOT EXISTS license_details (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE,
  
  -- Subscription Status
  status TEXT,
  trial_ends_at INTEGER,
  subscription_ends_at INTEGER,         -- ✨ NEW: Trial/subscription end date from server
  grace_period_until INTEGER,           -- ✨ NEW: Grace period until date
  next_billing_date INTEGER,
  stripe_subscription_id TEXT,
  stripe_customer_id TEXT,
  
  -- Plan Details
  plan_id TEXT,
  plan_name TEXT,
  plan_display_name TEXT,               -- ✨ NEW: Display name (e.g., "Free Plan", "Pro Plan")
  plan_slug TEXT,                       -- ✨ NEW: Slug (e.g., "free-plan", "pro-plan")
  plan_status TEXT,
  plan_category TEXT
  description TEXT,
  is_contact_sales INTEGER DEFAULT 0,   -- ✨ NEW: Whether plan requires contact sales (boolean as 0/1)
  
  -- Pricing (separate monthly and yearly)
  price REAL DEFAULT 0,                 -- Deprecated: kept for backwards compatibility
  price_monthly REAL DEFAULT 0,         -- ✨ NEW: Monthly price
  price_yearly REAL DEFAULT 0,          -- ✨ NEW: Yearly price
  currency TEXT,
  billing_period TEXT,
  
  -- Features & Limits (JSON)
  features TEXT,                        -- JSON array: ["feature1", "feature2", ...]
  entitlement TEXT DEFAULT '{}',        -- JSON: {capabilities, limits, resources, deployment, support, ...}
  is_coupon_member INTEGER DEFAULT 0,   -- ✨ NEW: Whether user is on a coupon/gifted plan
  seats INTEGER DEFAULT 1,
  max_models INTEGER,
  offline_model_size_limit INTEGER,
  recent_payment TEXT,                  -- ✨ NEW: JSON blob of most recent payment details from server
  
  -- Metadata
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES user_profile(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_license_details_user ON license_details(user_id);
CREATE INDEX IF NOT EXISTS idx_license_details_status ON license_details(status);
CREATE INDEX IF NOT EXISTS idx_license_details_subscription_ends ON license_details(subscription_ends_at);

-- =====================================================
-- TABLE 5: user_preferences (USER-SPECIFIC SETTINGS)
-- =====================================================
-- Purpose: User-specific preferences (different from app-wide user_settings)
-- These come from cloud and can be synced across devices
-- =====================================================
CREATE TABLE IF NOT EXISTS user_preferences (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE,
  default_model TEXT DEFAULT 'Choose Model',
  offline_mode INTEGER DEFAULT 0,
  notifications_enabled INTEGER DEFAULT 1,
  auto_sync INTEGER DEFAULT 1,
  preferences_json TEXT, -- JSON: Additional custom preferences
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES user_profile(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_user_preferences_user ON user_preferences(user_id);

-- =====================================================
-- TABLE 6: onboarding_progress (DYNAMIC ONBOARDING)
-- =====================================================
-- Purpose: Track onboarding steps (always checked, never assumed complete)
-- Note: Ollama check happens every time user navigates to onboarding
-- =====================================================
CREATE TABLE IF NOT EXISTS onboarding_progress (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE,
  
  -- Onboarding Steps (all optional, checked dynamically)
  ollama_installed INTEGER DEFAULT 0,
  ollama_version TEXT,
  models_downloaded INTEGER DEFAULT 0,
  downloaded_models_count INTEGER DEFAULT 0,
  default_model_set TEXT,
  
  -- Phase tracking (from backend)
  onboarding_phase TEXT DEFAULT 'account_created',
  
  -- Completion flag (set when user clicks "Proceed to Chat")
  completed INTEGER DEFAULT 0,
  completed_at INTEGER,
  
  -- Metadata
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES user_profile(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_onboarding_progress_user ON onboarding_progress(user_id);
CREATE INDEX IF NOT EXISTS idx_onboarding_progress_completed ON onboarding_progress(completed);
