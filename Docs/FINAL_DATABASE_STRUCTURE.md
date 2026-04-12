# 🗄️ Complete Database Structure - Final View

## 📦 Database Location
```
C:\Users\{Username}\AppData\Roaming\nexus-electron\data\
├── user-accounts.db          (Master index - tracks all users)
└── nexus-{userId}.db     (Per-user database - all user data)
```

---

## 🎯 Complete Schema Overview

### **Total Tables: 25 Tables**
- 🔵 **Cloud Synced**: 7 tables (data from API)
- 🟢 **Local Only**: 18 tables (app-generated data)

### **Key Changes in Migration 004:**
- ✅ **Merged**: user_subscription + subscription_plan → license_details
- ✅ **Added**: user_authentication (tokens storage)
- ✅ **Added**: user_tags (user categorization)
- ✅ **Simplified**: Single table for all subscription & plan data

---

## 📊 Table Breakdown by Migration

### **MIGRATION 001: Initial Schema** (14 Tables)

#### 🔵 **Cloud Synced Tables** (6 Tables)

**1. sync_metadata**
```sql
Purpose: Track sync state with cloud
Columns:
├── key (TEXT PRIMARY KEY)
├── version (INTEGER)
├── synced_at (INTEGER)
└── checksum (TEXT)
```

**2. user_profile_cache** ✅ (Cloud data cache - READ ONLY)
```sql
Purpose: Cache user data from cloud for offline access
Motivation: 
  ├── Offline support (cache available when network down)
  ├── Performance (instant data access, zero latency)
  ├── Bandwidth saving (no repeated API calls)
  └── Better UX (fast app responsiveness)
  
Key Points:
  ├── READ-ONLY (never modified locally)
  ├── Synced on login/periodic sync
  ├── Different from user_profile (editable local profile)
  └── Provides cloud user identity in offline mode

Columns:
├── user_id (TEXT PRIMARY KEY)
├── name (TEXT)
├── email (TEXT)
├── organization_id (TEXT) ❌ Remove (not needed)
├── role (TEXT)
├── status (TEXT)
├── email_verified (INTEGER)
├── created_at (INTEGER)
├── synced_at (INTEGER)
└── version (INTEGER)
```

**3. organization_cache** ❌ (Not needed - remove)

**4. branding_cache** ❌ (Not needed - remove)

**5. models_catalog_cache**
```sql
Purpose: Available models from cloud
Columns:
├── model_id (TEXT PRIMARY KEY)
├── name (TEXT)
├── display_name (TEXT)
├── description (TEXT)
├── size (TEXT)
├── category (TEXT)
├── provider (TEXT)
├── is_active (INTEGER)
├── is_allowed_for_org (INTEGER) ❌ Can remove
├── pricing_base (REAL)
├── synced_at (INTEGER)
├── version (INTEGER)
└── raw_json (TEXT)
```

**6. license_cache** ⚠️ (Will be enhanced in migration 004)
```sql
Purpose: User license/subscription status
Columns:
├── user_id (TEXT PRIMARY KEY)
├── organization_id (TEXT) ❌ Remove
├── subscription_plan (TEXT)
├── subscription_status (TEXT)
├── trial_ends_at (INTEGER)
├── features_json (TEXT)
├── limits_json (TEXT)
├── expires_at (INTEGER)
├── synced_at (INTEGER)
└── version (INTEGER)
```

#### 🟢 **Local Only Tables** (8 Tables)

**7. user_settings**
```sql
Purpose: Local user preferences (NEVER SYNCED)
Columns:
├── user_id (TEXT PRIMARY KEY)
├── theme (TEXT)
├── default_model (TEXT)
├── language (TEXT)
├── font_size (TEXT)
├── auto_save_chat (INTEGER)
├── show_word_count (INTEGER)
├── created_at (INTEGER)
└── updated_at (INTEGER)
```

**8. external_apis**
```sql
Purpose: User's API keys (ENCRYPTED)
Columns:
├── id (TEXT PRIMARY KEY)
├── user_id (TEXT)
├── name (TEXT)
├── provider (TEXT)
├── api_key_encrypted (TEXT)
├── is_active (INTEGER)
├── created_at (INTEGER)
├── updated_at (INTEGER)
├── last_validated (INTEGER)
└── metadata_json (TEXT)
Foreign Keys: user_id → user_settings(user_id)
```

**9. pulled_models**
```sql
Purpose: Downloaded models tracking
Columns:
├── id (TEXT PRIMARY KEY)
├── user_id (TEXT)
├── model_id (TEXT)
├── model_name (TEXT)
├── local_path (TEXT)
├── file_size (INTEGER)
├── download_status (TEXT)
├── pulled_at (INTEGER)
├── usage_count (INTEGER)
└── last_used (INTEGER)
Foreign Keys: 
├── user_id → user_settings(user_id)
└── model_id → models_catalog_cache(model_id)
```

**10. conversations**
```sql
Purpose: Local chat history (NEVER SYNCED)
Columns:
├── conversation_id (TEXT PRIMARY KEY)
├── user_id (TEXT)
├── title (TEXT)
├── last_seq (INTEGER)
├── created_at (INTEGER)
└── updated_at (INTEGER)
Foreign Keys: user_id → user_settings(user_id)
Indexes:
├── idx_conversations_user (user_id, updated_at DESC)
└── idx_conversations_created (created_at DESC)
```

**11. messages**
```sql
Purpose: All chat messages (NEVER SYNCED)
Columns:
├── message_id (TEXT PRIMARY KEY)
├── conversation_id (TEXT)
├── user_id (TEXT)
├── sender (TEXT) CHECK: user/model
├── prompt (TEXT)
├── text (TEXT)
├── model (TEXT)
├── model_name (TEXT)
├── status (TEXT) CHECK: pending/streaming/done/error
├── error (TEXT)
├── usage_prompt_tokens (INTEGER)
├── usage_completion_tokens (INTEGER)
├── usage_total_tokens (INTEGER)
├── attached_files (TEXT)
├── created_at (INTEGER)
└── updated_at (INTEGER)
Foreign Keys:
├── conversation_id → conversations(conversation_id)
└── user_id → user_settings(user_id)
Indexes:
├── idx_messages_conversation (conversation_id, created_at ASC)
├── idx_messages_user (user_id, created_at DESC)
└── idx_messages_status (conversation_id, status)
```

**12. saved_prompts**
```sql
Purpose: User's saved prompts (NEVER SYNCED)
Columns:
├── prompt_id (TEXT PRIMARY KEY)
├── user_id (TEXT)
├── title (TEXT)
├── prompt (TEXT)
├── category (TEXT)
└── created_at (INTEGER)
Foreign Keys: user_id → user_settings(user_id)
Indexes:
├── idx_saved_prompts_user (user_id, created_at DESC)
└── idx_saved_prompts_category (category)
```

**13. file_meta**
```sql
Purpose: Local file metadata (NEVER SYNCED)
Columns:
├── file_id (TEXT PRIMARY KEY)
├── user_id (TEXT)
├── conversation_id (TEXT)
├── filename (TEXT)
├── content_type (TEXT)
├── size_bytes (INTEGER)
├── storage_url (TEXT)
├── local_path (TEXT)
└── created_at (INTEGER)
Foreign Keys:
├── user_id → user_settings(user_id)
└── conversation_id → conversations(conversation_id)
Indexes:
├── idx_file_meta_user (user_id, created_at DESC)
└── idx_file_meta_conversation (conversation_id)
```

**14. sync_log**
```sql
Purpose: Track all sync operations
Columns:
├── log_id (INTEGER PRIMARY KEY AUTOINCREMENT)
├── sync_type (TEXT)
├── status (TEXT)
├── items_synced (INTEGER)
├── items_failed (INTEGER)
├── error_message (TEXT)
├── started_at (INTEGER)
├── completed_at (INTEGER)
└── duration_ms (INTEGER)
Indexes: idx_sync_log_date (started_at DESC)
```

---

### **MIGRATION 002: Desktop User Profile** (4 Tables)

**15. user_profile**
```sql
Purpose: Single-user desktop profile (editable)
Columns:
├── id (TEXT PRIMARY KEY DEFAULT 'desktop-user')
├── name (TEXT DEFAULT 'Desktop User')
├── email (TEXT)
├── bio (TEXT)
├── avatar_path (TEXT)
├── tags (TEXT) - JSON array
├── preferences (TEXT) - JSON object
├── created_at (INTEGER)
└── updated_at (INTEGER)
```

**16. app_settings**
```sql
Purpose: App configuration & personalization
Columns:
├── key (TEXT PRIMARY KEY)
├── value (TEXT)
├── category (TEXT) - appearance/models/personalization/privacy
└── updated_at (INTEGER)

Default Settings:
├── theme = 'system'
├── language = 'en'
├── default_model = ''
├── auto_save_chats = 'true'
└── show_model_suggestions = 'true'
```

**17. model_parameters**
```sql
Purpose: Per-model settings
Columns:
├── model_id (TEXT PRIMARY KEY)
├── temperature (REAL DEFAULT 0.7)
├── top_p (REAL DEFAULT 0.9)
├── top_k (INTEGER DEFAULT 40)
├── max_tokens (INTEGER DEFAULT 2048)
├── system_prompt (TEXT)
├── custom_settings (TEXT) - JSON
├── is_favorite (INTEGER)
├── usage_count (INTEGER)
├── last_used_at (INTEGER)
├── created_at (INTEGER)
└── updated_at (INTEGER)
```

**18. external_api_models**
```sql
Purpose: Models from external APIs
Columns:
├── id (TEXT PRIMARY KEY)
├── external_api_id (TEXT)
├── model_id (TEXT)
├── model_name (TEXT)
├── display_name (TEXT)
├── description (TEXT)
├── context_length (INTEGER)
├── is_enabled (INTEGER)
├── is_favorite (INTEGER)
├── metadata (TEXT) - JSON
├── created_at (INTEGER)
└── updated_at (INTEGER)
Foreign Keys: external_api_id → external_apis(id)
Indexes:
├── idx_external_api_models_api (external_api_id)
└── idx_external_api_models_enabled (is_enabled)
```

**Note**: Migration 002 also adds file_attachments table (see migration 003)

---

### **MIGRATION 003: File Management** (4 Tables)

**19. files**
```sql
Purpose: Files metadata
Columns:
├── id (TEXT PRIMARY KEY)
├── user_id (TEXT)
├── filename (TEXT) - Stored filename (unique)
├── original_name (TEXT) - Original upload name
├── file_type (TEXT) - Extension (.pdf, .docx, etc.)
├── mime_type (TEXT)
├── file_size (INTEGER) - Size in bytes
├── local_path (TEXT) - Full path to file
├── folder_path (TEXT DEFAULT '/') - Virtual folder structure
├── parsed_content (TEXT) - Extracted text content
├── upload_date (INTEGER)
├── last_accessed (INTEGER)
└── is_deleted (INTEGER DEFAULT 0) - Soft delete flag
Foreign Keys: user_id → user_profile_cache(user_id)
Indexes:
├── idx_files_user_id (user_id)
├── idx_files_file_type (file_type)
├── idx_files_folder_path (folder_path)
└── idx_files_upload_date (upload_date DESC)
```

**20. file_parsing**
```sql
Purpose: File parsing status tracking
Columns:
├── file_id (TEXT PRIMARY KEY)
├── status (TEXT DEFAULT 'pending') - pending/processing/completed/failed
├── progress (INTEGER DEFAULT 0) - Parsing progress (0-100)
├── error_message (TEXT)
├── started_at (INTEGER)
├── completed_at (INTEGER)
└── parser_version (TEXT DEFAULT '1.0')
Foreign Keys: file_id → files(id)
Indexes: idx_file_parsing_status (status)
```

**21. file_tags**
```sql
Purpose: File tags for organization
Columns:
├── id (TEXT PRIMARY KEY)
├── file_id (TEXT)
├── tag (TEXT)
└── created_at (INTEGER)
Foreign Keys: file_id → files(id)
Indexes: idx_file_tags_file_id (file_id)
```

**22. file_usage**
```sql
Purpose: Track which files were used where
Columns:
├── id (TEXT PRIMARY KEY)
├── file_id (TEXT)
├── conversation_id (TEXT)
├── message_id (TEXT)
└── used_at (INTEGER)
Foreign Keys:
├── file_id → files(id)
└── conversation_id → conversations(id)
Indexes:
├── idx_file_usage_file_id (file_id)
└── idx_file_usage_conversation_id (conversation_id)
```

**23. file_attachments** (from migration 002)
```sql
Purpose: Chat file uploads
Columns:
├── id (TEXT PRIMARY KEY)
├── conversation_id (TEXT)
├── message_id (TEXT)
├── file_name (TEXT)
├── file_path (TEXT)
├── file_type (TEXT)
├── file_size (INTEGER)
├── mime_type (TEXT)
└── created_at (INTEGER)
Foreign Keys: conversation_id → conversations(conversation_id)
Indexes:
├── idx_file_attachments_conversation (conversation_id)
└── idx_file_attachments_message (message_id)
```

---

### **MIGRATION 004: Authentication & Subscription** ⭐ (NEW - 3 Tables)

#### 🔵 **Cloud Synced Tables** (3 NEW Tables)

**24. user_authentication** 🆕
```sql
Purpose: Session tokens and auth information
Synced: YES (from cloud on login, updated on token refresh)
Columns:
├── id (TEXT PRIMARY KEY)
├── user_id (TEXT UNIQUE)
├── session_token (TEXT) - ENCRYPTED ✅
├── refresh_token (TEXT) - ENCRYPTED ✅
├── token_expires_at (INTEGER)
├── session_duration (TEXT) - "30 days", "90 days"
├── session_type (TEXT) - trial/paid/free
├── is_active (INTEGER DEFAULT 1)
├── created_at (INTEGER)
└── updated_at (INTEGER)
Foreign Keys: user_id → user_profile(id)
Indexes:
├── idx_user_authentication_user (user_id)
├── idx_user_authentication_expires (token_expires_at)
└── idx_user_authentication_active (is_active)
```

**25. license_details** 🆕 (Merged: subscription + plan)
```sql
Purpose: Unified subscription, billing & plan information
Synced: YES (from cloud)
Motivation: Single table stores complete subscription response from API

Columns:
├── id (TEXT PRIMARY KEY)
├── user_id (TEXT UNIQUE)

-- Subscription Status
├── status (TEXT) - trial/active/expired/cancelled
├── next_billing_date (INTEGER)
├── trial_ends_at (INTEGER)
├── stripe_subscription_id (TEXT)

-- Plan Details (merged from subscription_plan)
├── plan_id (TEXT) - Cloud plan ID
├── plan_name (TEXT) - "Pro Plan", "Free", etc.
├── plan_description (TEXT)
├── price (REAL)
├── currency (TEXT DEFAULT 'INR')
├── billing_period (TEXT) - monthly/yearly
├── features (TEXT) - JSON array: ["Unlimited AI Models", ...]
├── seats (INTEGER DEFAULT 1)
├── max_models (INTEGER) - NULL = unlimited
├── offline_model_size_limit (TEXT) - NULL = unlimited
├── plan_status (TEXT) - active/inactive/deprecated

-- Timestamps
├── created_at (INTEGER)
└── updated_at (INTEGER)

Foreign Keys: user_id → user_profile(id)
Indexes:
├── idx_license_details_user (user_id)
├── idx_license_details_status (status)
├── idx_license_details_plan (plan_id)
└── idx_license_details_trial_ends (trial_ends_at)

API Response Mapping:
  subscription.status → status
  subscription.nextBillingDate → next_billing_date
  subscription.trialEndsAt → trial_ends_at
  subscription.stripeSubscriptionId → stripe_subscription_id
  subscription.plan.id → plan_id
  subscription.plan.name → plan_name
  subscription.plan.description → plan_description
  subscription.plan.price → price
  subscription.plan.currency → currency
  subscription.plan.billingPeriod → billing_period
  subscription.plan.features[] → features (JSON)
  subscription.plan.seats → seats
  subscription.plan.maxModels → max_models
  subscription.plan.offlineModelSizeLimit → offline_model_size_limit
  subscription.plan.status → plan_status
```

**26. user_tags** 🆕
```sql
Purpose: User categorization tags from cloud
Synced: YES (from cloud)
Columns:
├── id (TEXT PRIMARY KEY)
├── user_id (TEXT)
├── tag (TEXT) - "new-user", "trial-user", "payment_pending"
└── created_at (INTEGER)
Foreign Keys: user_id → user_profile(id)
Indexes:
├── idx_user_tags_user (user_id)
├── idx_user_tags_tag (tag)
└── idx_user_tags_unique (user_id, tag) UNIQUE

API Response Mapping:
  user.tags[] → Insert multiple rows (one per tag)
  Example: ["new-user", "trial-user"] → 2 rows in user_tags table
```

---

## 🔗 Complete Foreign Key Relationships

```
user_profile (id)
    ↓
    ├─→ user_authentication (user_id) 🆕
    ├─→ license_details (user_id) 🆕 [Merged: subscription + plan]
    ├─→ user_tags (user_id) 🆕
    ├─→ user_preferences (user_id)
    ├─→ conversations (user_id)
    ├─→ messages (user_id)
    ├─→ pulled_models (user_id)
    ├─→ saved_prompts (user_id)
    ├─→ file_meta (user_id)
    └─→ files (user_id)

conversations (conversation_id)
    ↓
    ├─→ messages (conversation_id)
    ├─→ file_attachments (conversation_id)
    └─→ file_usage (conversation_id)

external_apis (id)
    ↓
    └─→ external_api_models (external_api_id)

files (id)
    ↓
    ├─→ file_parsing (file_id)
    ├─→ file_tags (file_id)
    └─→ file_usage (file_id)
```

---

## 📈 Data Flow After Migration 004

### **Register/Login Response → Database Storage**

```javascript
API Response Structure:
{
  data: {
    user: { ... },              → user_profile ✅
    subscription: { ... },      → user_subscription 🆕
    authentication: { ... }     → user_authentication 🆕
  }
}

Storage Mapping:
┌─────────────────────────────────────────────────┐
│ API Response Field → Database Table.Column      │
├─────────────────────────────────────────────────┤
│ user.id → user_profile.id                       │
│ user.name → user_profile.name                   │
│ user.email → user_profile.email                 │
│ user.role → user_profile.role                   │
│ user.status → user_profile.status               │
│ user.createdAt → user_profile.created_at        │
│ user.lastSeen → user_profile.last_seen          │
│                                                  │
│ user.preferences.defaultModel →                 │
│     user_preferences.default_model              │
│ user.preferences.offlineMode →                  │
│     user_preferences.offline_mode               │
│                                                  │
│ user.tags[] → user_tags (multiple rows) 🆕      │
│                                                  │
│ authentication.sessionToken →                   │
│     user_authentication.session_token 🆕        │
│ authentication.refreshToken →                   │
│     user_authentication.refresh_token 🆕        │
│ authentication.expiresAt →                      │
│     user_authentication.token_expires_at 🆕     │
│ authentication.sessionType →                    │
│     user_authentication.session_type 🆕         │
│                                                  │
│ subscription.status →                           │
│     license_details.status 🆕                   │
│ subscription.nextBillingDate →                  │
│     license_details.next_billing_date 🆕        │
│ subscription.trialEndsAt →                      │
│     license_details.trial_ends_at 🆕            │
│ subscription.stripeSubscriptionId →             │
│     license_details.stripe_subscription_id 🆕   │
│                                                  │
│ subscription.plan.id →                          │
│     license_details.plan_id 🆕                  │
│ subscription.plan.name →                        │
│     license_details.plan_name 🆕                │
│ subscription.plan.price →                       │
│     license_details.price 🆕                    │
│ subscription.plan.features[] →                  │
│     license_details.features (JSON) 🆕          │
│ subscription.plan.billingPeriod →               │
│     license_details.billing_period 🆕           │
│ subscription.plan.currency →                    │
│     license_details.currency 🆕                 │
└─────────────────────────────────────────────────┘
```

---

## 🎯 Summary: Tables Count

| Category | Count | Tables |
|----------|-------|--------|
| **Cloud Synced** | 7 | sync_metadata, user_profile_cache, models_catalog_cache, license_cache, user_authentication 🆕, license_details 🆕, user_tags 🆕 |
| **Local Only** | 18 | user_settings, external_apis, pulled_models, conversations, messages, saved_prompts, file_meta, sync_log, user_profile, app_settings, model_parameters, external_api_models, files, file_parsing, file_tags, file_usage, file_attachments, onboarding_progress |
| **Total** | **25** | - |

---

## ✅ Benefits of Final Structure

```
✓ Complete user data from cloud stored properly
✓ Session tokens stored securely (encrypted)
✓ Subscription & billing tracking
✓ User tags & categorization
✓ Clean separation: cloud vs local data
✓ Proper foreign key relationships
✓ Efficient indexes for queries
✓ Scalable for future features
✓ Production-ready structure
```

---

## 🚀 What's Changed After Migration 004

**BEFORE (Missing)**:
- ❌ No session token storage
- ❌ No refresh token storage
- ❌ No subscription status tracking
- ❌ No plan details storage
- ❌ No user tags storage

**AFTER (Complete)**:
- ✅ user_authentication table (tokens - encrypted)
- ✅ license_details table (billing + plan - merged)
- ✅ user_tags table (categorization)
- ✅ All API response data properly mapped
- ✅ Ready for offline token-based auth
- ✅ Single table for complete subscription data

---

Yeh hai tumhara **final complete database structure**! 🎯
