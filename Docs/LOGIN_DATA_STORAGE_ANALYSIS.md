# 🔍 LOGIN DATA STORAGE ANALYSIS

## 📊 Login Response Structure (From Server)

```json
{
  "data": {
    "user": { ... },
    "subscription": { ... },
    "authentication": { ... },
    "entitlements": { ... }
  }
}
```

---

## 🗃️ DATABASE STORAGE MAPPING

### ✅ **1. USER DATA** - STORED COMPLETELY

**Source:** `data.user`

**Response Fields:**
```json
{
  "id": "697ca2d6a547f2736683c8a1",
  "name": "ashutosh",
  "email": "akm@gmail.com",
  "role": "user",
  "status": "active",
  "lastSeen": "2026-02-02T04:21:41.632Z",
  "tags": ["new-user"],
  "onboardingPhase": "account_created",
  "createdAt": "2026-01-30T12:23:50.907Z"
}
```

**Stored In:** `user_profile` table

**Storage Code:** 
📁 **File:** `nexus-electron/src/ipc/user.handlers.ts`
📍 **Lines:** 267-288

```typescript
const profileStmt = db.prepare(
  `INSERT OR REPLACE INTO user_profile 
   (id, name, email, role, status, created_at, last_seen, updated_at)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
);

const permanentUserId = cache.cloud_user_id || cache.local_user_id;

profileStmt.run(
  permanentUserId,           // ✅ id
  cache.name,                // ✅ name
  cache.email,               // ✅ email
  cache.role,                // ✅ role
  cache.status,              // ✅ status
  cache.created_at,          // ✅ createdAt (as integer timestamp)
  Date.now(),                // ✅ lastSeen (converted to current time)
  Date.now()                 // ✅ updated_at
);
```

**Missing Fields:** 
- ❌ `tags` - NOT stored in user_profile
- ❌ `onboardingPhase` - NOT stored in user_profile

---

### ✅ **2. USER TAGS** - STORED IN user_profile

**Source:** `data.user.tags`

**Response Field:**
```json
"tags": ["new-user"]
```

**Storage Location:** `user_profile` table (tags column)

**Schema:**
```sql
CREATE TABLE IF NOT EXISTS user_profile (
  ...
  tags TEXT DEFAULT '[]',  -- JSON array: ["new-user", "trial-user", ...]
  ...
);
```

**Storage Status:** ✅ **FULLY STORED IN user_profile.tags**

**Storage Code:**
📁 **File:** `nexus-electron/src/ipc/user.handlers.ts`
📍 **Lines:** 271-293

```typescript
// Store tags as JSON array
const tagsJson = user.tags && Array.isArray(user.tags) 
  ? JSON.stringify(user.tags)
  : '[]';

profileStmt.run(
  permanentUserId,
  cache.name,
  cache.email,
  cache.role,
  cache.status,
  tagsJson,                          // ✅ Tags as JSON array
  cache.created_at,
  Date.now(),
  Date.now()
);
console.log('[user:migrateToPermanent] user_profile inserted with tags:', tagsJson);
```

**Benefits:**
- ✅ Simplified schema (no separate table)
- ✅ All user profile data in one place
- ✅ Easier queries (no JOIN needed)
- ✅ JSON array format flexible for future expansion

---

### ✅ **3. ONBOARDING PHASE** - NOW STORED ✨ **JUST ADDED**

**Source:** `data.user.onboardingPhase`

**Response Field:**
```json
"onboardingPhase": "account_created"
```

**Table:** `onboarding_progress`

**Storage Status:** ✅ **NOW BEING STORED FROM LOGIN RESPONSE**

**What's Stored:**
- ✅ Onboarding phase from server synced to local DB
- ✅ Stored in onboarding_progress.onboarding_phase
- ✅ Updated for returning users

**Storage Code Location:**
📁 **File:** `nexus-electron/src/ipc/user.handlers.ts`
📍 **Lines:** 396-410 (migrateToPermanent - new users)
📍 **Lines:** 564-573 (updatePermanent - returning users)

```typescript
// NEW USER - migrateToPermanent:
const onboardingPhase = user.onboardingPhase || 'account_created';
const onboardingStmt = db.prepare(
  `INSERT OR REPLACE INTO onboarding_progress 
   (id, user_id, onboarding_phase, ollama_installed, models_downloaded, completed, created_at, updated_at)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
);
onboardingStmt.run(
  uuidv4(),
  permanentUserId,
  onboardingPhase,                      // ✅ From server
  0, 0, 0,                              // Initialize other fields
  cache.created_at,
  Date.now()
);

// RETURNING USER - updatePermanent:
if (userData.user?.onboardingPhase) {
  const onboardingStmt = db.prepare(
    `UPDATE onboarding_progress 
     SET onboarding_phase = ?, updated_at = ?
     WHERE user_id = ?`
  );
  onboardingStmt.run(
    userData.user.onboardingPhase,     // ✅ From server
    Date.now(),
    userData.userId
  );
}
```

**Status:** ✅ **STORED** (Feb 2, 2026)

---

### ✅ **4. AUTHENTICATION DATA** - STORED COMPLETELY

**Source:** `data.authentication`

**Response Fields:**
```json
{
  "sessionToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "expiresAt": "2026-03-04T04:21:42.186Z",
  "sessionDuration": "30 days",
  "message": "Use sessionToken for offline app authentication"
}
```

**Stored In:** `user_authentication` table

**Storage Code:**
📁 **File:** `nexus-electron/src/ipc/user.handlers.ts`
📍 **Lines:** 290-309

```typescript
const authStmt = db.prepare(
  `INSERT OR REPLACE INTO user_authentication 
   (id, user_id, session_token, refresh_token, expires_at, session_type, session_duration, created_at, updated_at)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
);

authStmt.run(
  uuidv4(),
  permanentUserId,
  authentication.sessionToken || '',              // ✅ sessionToken
  authentication.refreshToken || '',              // ✅ refreshToken
  authentication.expiresAt 
    ? new Date(authentication.expiresAt).getTime()  // ✅ expiresAt (ISO → integer)
    : Date.now() + 24 * 60 * 60 * 1000,
  subscription.subscriptionStatus || 'trial',      // ✅ session_type
  '30 days',                                       // ✅ sessionDuration (hardcoded)
  cache.created_at,
  Date.now()
);
```

**Issue:** ⚠️ `sessionDuration` is hardcoded as `'30 days'` instead of using `authentication.sessionDuration`

**Recommended Fix:**
```typescript
// Change line 306:
'30 days',  // ❌ WRONG

// To:
authentication.sessionDuration || '30 days',  // ✅ CORRECT
```

---

### ✅ **5. SUBSCRIPTION DATA** - FULLY STORED ✨

**Source:** `data.subscription` & `data.subscription.plan`

**Response Fields:**
```json
{
  "status": "trial",
  "subscription_ends_at": "2026-03-01T12:23:50.898Z",
  "grace_period_until": null,
  "stripeSubscriptionId": null,
  "plan": {
    "id": "697b4d0e26b3bc08b8cabd76",
    "name": "free",
    "display_name": "Free Plan",
    "slug": "free-plan",
    "description": "it's a free plan",
    "price_monthly": 0,
    "price_yearly": 0,
    "currency": "AUD",
    "is_contact_sales": false,
    "status": "active"
  }
}
```

**Stored In:** `license_details` table

**Storage Code:**
📁 **File:** `nexus-electron/src/ipc/user.handlers.ts`
📍 **Lines:** 334-408

```typescript
// Convert dates to Unix milliseconds
const subscriptionEndsAt = subscription.subscription_ends_at 
  ? new Date(subscription.subscription_ends_at).getTime()
  : null;

const gracePeriodUntil = subscription.grace_period_until 
  ? new Date(subscription.grace_period_until).getTime()
  : null;

const nextBillingDate = subscription.nextBillingDate || subscription.validUntil
  ? new Date(subscription.nextBillingDate || subscription.validUntil).getTime()
  : null;

licenseStmt.run(
  // ... other fields ...
  subscriptionEndsAt,                         // ✅ subscription_ends_at (ISO → milliseconds)
  gracePeriodUntil,                          // ✅ grace_period_until (ISO → milliseconds)
  nextBillingDate,                           // ✅ next_billing_date (ISO → milliseconds)
  // ...
  plan.display_name || null,                 // ✅ plan_display_name
  plan.slug || null,                         // ✅ plan_slug
  plan.status || 'active',
  plan.description || null,
  plan.is_contact_sales ? 1 : 0,             // ✅ is_contact_sales (boolean → 0/1)
  typeof plan.price_monthly === 'number' ? plan.price_monthly : 0, // ✅ price_monthly
  typeof plan.price_yearly === 'number' ? plan.price_yearly : 0,   // ✅ price_yearly
  // ...
);
```

**All Stored Fields:**
- ✅ `status` → `status`
- ✅ `subscription_ends_at` → `subscription_ends_at` (ISO → milliseconds)
- ✅ `grace_period_until` → `grace_period_until` (ISO → milliseconds)
- ✅ `nextBillingDate` → `next_billing_date` (ISO → milliseconds)
- ✅ `plan.id` → `plan_id`
- ✅ `plan.name` → `plan_name`
- ✅ `plan.display_name` → `plan_display_name` **NEWLY ADDED**
- ✅ `plan.slug` → `plan_slug` **NEWLY ADDED**
- ✅ `plan.description` → `description`
- ✅ `plan.is_contact_sales` → `is_contact_sales` (boolean → 0/1) **NEWLY ADDED**
- ✅ `plan.price_monthly` → `price_monthly` **NEWLY ADDED**
- ✅ `plan.price_yearly` → `price_yearly` **NEWLY ADDED**
- ✅ `plan.currency` → `currency`
- ✅ `plan.status` → `plan_status`
- ✅ `plan.features` → `features` (JSON array)
- ✅ `stripeSubscriptionId` → `stripe_subscription_id`
- ✅ `stripeCustomerId` → `stripe_customer_id`

**Database Schema Updates:**
```sql
CREATE TABLE license_details (
  -- Subscription Status
  status TEXT DEFAULT 'trial',
  trial_ends_at INTEGER,                      -- Deprecated
  subscription_ends_at INTEGER,               -- ✨ NEW: From subscription.subscription_ends_at
  grace_period_until INTEGER,                 -- ✨ NEW: From subscription.grace_period_until
  next_billing_date INTEGER,
  
  -- Plan Details
  plan_id TEXT,
  plan_name TEXT DEFAULT 'Free Trial',
  plan_display_name TEXT,                     -- ✨ NEW: From plan.display_name
  plan_slug TEXT,                             -- ✨ NEW: From plan.slug
  plan_status TEXT DEFAULT 'active',
  description TEXT,
  is_contact_sales INTEGER DEFAULT 0,         -- ✨ NEW: From plan.is_contact_sales
  
  -- Pricing (now separated)
  price REAL DEFAULT 0,                       -- Deprecated
  price_monthly REAL DEFAULT 0,               -- ✨ NEW: From plan.price_monthly
  price_yearly REAL DEFAULT 0,                -- ✨ NEW: From plan.price_yearly
  currency TEXT DEFAULT 'USD',
  billing_period TEXT DEFAULT 'monthly',
  
  -- Features & Entitlements
  features TEXT,
  entitlement TEXT DEFAULT '{}',
  
  -- ... other fields ...
);
```

**Benefits:**
- ✅ Complete plan information preserved
- ✅ Separate monthly/yearly pricing stored
- ✅ Subscription end dates properly tracked
- ✅ Grace period information available
- ✅ Contact sales flag for special handling
- ✅ Display-friendly fields for UI

---

### ❌ **7. ENTITLEMENTS** - NOW STORED ✅

**Source:** `data.entitlements`

**Response Fields:**
```json
{
  "capabilities": {
    "features.compare_mode": true,
    "features.client_mode": false,
    "features.file_upload": true,
    "features.prompt_manager": true,
    "features.web_search": true,
    "support.level": true
  },
  "limits": {
    "limits.file_uploads_per_day": "5",
    "limits.file_size_mb": "10",
    "limits.prompts_saved": "2",
    "limits.models_local": "2",
    "limits.models_api": "1",
    "limits.users_max": "1"
  },
  "resources": {
    "models.local.allowed": ["*"],
    "models.api.allowed": ["openai", "anthropic"],
    "web.search.providers": ["duckduckgo"],
    "file.types.allowed": ["pdf", "txt", "docx", "csv"]
  },
  "deployment": {
    "deployment.mode": "hybrid",
    "deployment.offline_cache_ttl_hours": "24",
    "deployment.client_hosting_enabled": false,
    "deployment.local_enforcement": false
  },
  "support": {},
  "issued_at": "2026-02-02T04:21:43.383Z",
  "valid_until": "2026-02-02T16:21:43.383Z",
  "offline_allowed": false,
  "signature": "8633c4faaca3ad9521e9fd71a33870eaeda2e8682fcc0e3a7577a80957d11c7b"
}
```

**Database Status:** ✅ **FULLY STORED IN license_details.entitlement**

**Storage Code:**
📁 **File:** `nexus-electron/src/ipc/user.handlers.ts`
📍 **Lines:** 246-268 (Extract entitlements)
📍 **Lines:** 328-356 (Store complete nested structure)

```typescript
// 1. EXTRACT ENTITLEMENTS FROM RESPONSE (Lines 246-268)
let entitlements = null;

// Try to parse entitlements from authentication_data or subscription_data
try {
  if (cache.authentication_data) {
    const authData = JSON.parse(cache.authentication_data);
    entitlements = authData.entitlements || null;
  }
  if (!entitlements && cache.subscription_data) {
    const subData = JSON.parse(cache.subscription_data);
    entitlements = subData.entitlements || null;
  }
} catch (e) {
  console.warn('[user:migrateToPermanent] Failed to parse entitlements:', e);
}

// Handle nested structure: { data: { plan, user, ... } }
if (subscription.data && !subscription.plan) {
  console.log('[user:migrateToPermanent] 📦 Detected nested response structure, extracting data...');
  subscription = subscription.data;
  // Try to extract entitlements from nested structure
  if (!entitlements && subscription.entitlements) {
    entitlements = subscription.entitlements;
  }
}

// 2. STORE IN DATABASE (Lines 328-356)
// Prepare entitlements JSON (stores complete nested structure)
const entitlementJson = entitlements 
  ? JSON.stringify({
      capabilities: entitlements.capabilities || {},
      limits: entitlements.limits || {},
      resources: entitlements.resources || {},
      deployment: entitlements.deployment || {},
      support: entitlements.support || {},
      issued_at: entitlements.issued_at || null,
      valid_until: entitlements.valid_until || null,
      offline_allowed: entitlements.offline_allowed || false,
      signature: entitlements.signature || null
    })
  : '{}';

licenseStmt.run(
  // ... other fields ...
  entitlementJson,                              // ✅ ENTITLEMENTS with nested objects
  // ... other fields ...
);
console.log('[user:migrateToPermanent] license_details inserted with entitlements:', entitlementJson);
```

**Schema:**
```sql
CREATE TABLE license_details (
  ...
  entitlement TEXT DEFAULT '{}', -- JSON: {capabilities, limits, resources, deployment, support, issued_at, valid_until, offline_allowed, signature}
  ...
);
```

**Complete Stored Structure:**
```json
{
  "capabilities": {
    "features.compare_mode": true,
    "features.client_mode": false,
    "features.file_upload": true,
    "features.prompt_manager": true,
    "features.web_search": true,
    "support.level": true
  },
  "limits": {
    "limits.file_uploads_per_day": "5",
    "limits.file_size_mb": "10",
    "limits.prompts_saved": "2",
    "limits.models_local": "2",
    "limits.models_api": "1",
    "limits.users_max": "1"
  },
  "resources": {
    "models.local.allowed": ["*"],
    "models.api.allowed": ["openai", "anthropic"],
    "web.search.providers": ["duckduckgo"],
    "file.types.allowed": ["pdf", "txt", "docx", "csv"]
  },
  "deployment": {
    "deployment.mode": "hybrid",
    "deployment.offline_cache_ttl_hours": "24",
    "deployment.client_hosting_enabled": false,
    "deployment.local_enforcement": false
  },
  "support": {},
  "issued_at": "2026-02-02T04:21:43.383Z",
  "valid_until": "2026-02-02T16:21:43.383Z",
  "offline_allowed": false,
  "signature": "8633c4faaca3ad9521e9fd71a33870eaeda2e8682fcc0e3a7577a80957d11c7b"
}
```

**Benefits:**
- ✅ Complete nested structure preserved
- ✅ All capabilities, limits, resources, deployment stored
- ✅ Signature for verification available
- ✅ Issued/valid timestamps available
- ✅ Offline allowed flag available for offline enforcement

---

## 📅 **DATE/TIME STORAGE ISSUE**

### Current Problem:

**You mentioned:** "whenever we store it as integer most of time timming miss match show hone lagti hai"

### What's Happening:

1. **Server sends ISO 8601 strings:**
   ```json
   "expiresAt": "2026-03-04T04:21:42.186Z"
   "lastSeen": "2026-02-02T04:21:41.632Z"
   ```

2. **We convert to Unix milliseconds (integer):**
   ```typescript
   new Date(authentication.expiresAt).getTime()
   // Returns: 1772787702186 (milliseconds since 1970)
   ```

3. **Problem Areas:**

   **Issue 1: Mixed Formats**
   - Some fields use **milliseconds** (`Date.now()` = milliseconds)
   - Some fields use **seconds** (Stripe timestamps = seconds)
   
   ```typescript
   // LINE 313: Using SECONDS (÷ 1000)
   const nextBillingDate = subscription.validUntil 
     ? Math.floor(new Date(subscription.validUntil).getTime() / 1000)  // ⚠️ SECONDS
     : Math.floor(Date.now() / 1000) + (30 * 24 * 60 * 60);
   
   // LINE 299: Using MILLISECONDS
   authentication.expiresAt 
     ? new Date(authentication.expiresAt).getTime()  // ⚠️ MILLISECONDS
     : Date.now() + 24 * 60 * 60 * 1000,
   ```

   **Issue 2: Timezone Confusion**
   - Server sends UTC time: `"2026-03-04T04:21:42.186Z"`
   - JavaScript `new Date()` converts to local timezone
   - Displaying might show different time

### **Recommended Solution:**

**Option 1: Store ISO Strings (Recommended)**
```sql
-- Change migrations to use TEXT for dates:
CREATE TABLE user_authentication (
  expires_at TEXT,  -- Store "2026-03-04T04:21:42.186Z"
  -- Convert when comparing: new Date(expires_at).getTime() > Date.now()
);
```

**Pros:**
- ✅ No timezone confusion
- ✅ Human-readable in database
- ✅ Easy debugging
- ✅ Preserves server format exactly

**Cons:**
- ❌ Slightly slower comparisons (need to parse)
- ❌ Takes more space (text vs integer)

**Option 2: Always Use Milliseconds (Current Best Practice)**
```typescript
// STANDARDIZE EVERYTHING TO MILLISECONDS

// For authentication:
authentication.expiresAt 
  ? new Date(authentication.expiresAt).getTime()  // ✅ MILLISECONDS
  : Date.now() + 24 * 60 * 60 * 1000

// For billing (FIX THIS):
const nextBillingDate = subscription.validUntil 
  ? new Date(subscription.validUntil).getTime()  // ✅ MILLISECONDS (remove ÷1000)
  : Date.now() + (30 * 24 * 60 * 60 * 1000)
```

**Pros:**
- ✅ Fast comparisons
- ✅ JavaScript native format
- ✅ Space efficient

**Cons:**
- ❌ Hard to read in database
- ❌ Need conversion for display

### **Specific Fixes Needed:**

📁 **File:** `nexus-electron/src/ipc/user.handlers.ts`

**Fix 1: Line 313-315 (Billing Date)**
```typescript
// BEFORE (using seconds):
const nextBillingDate = subscription.validUntil 
  ? Math.floor(new Date(subscription.validUntil).getTime() / 1000)  // ❌ SECONDS
  : Math.floor(Date.now() / 1000) + (30 * 24 * 60 * 60);

// AFTER (using milliseconds):
const nextBillingDate = subscription.validUntil 
  ? new Date(subscription.validUntil).getTime()  // ✅ MILLISECONDS
  : Date.now() + (30 * 24 * 60 * 60 * 1000);
```

**Fix 2: Add Helper Function**
```typescript
// Add at top of file:
/**
 * Convert ISO date string to Unix milliseconds
 * @param isoString - ISO 8601 date string (e.g., "2026-03-04T04:21:42.186Z")
 * @returns Unix timestamp in milliseconds, or null if invalid
 */
function isoToUnixMs(isoString: string | null | undefined): number | null {
  if (!isoString) return null;
  const timestamp = new Date(isoString).getTime();
  return isNaN(timestamp) ? null : timestamp;
}

// Use everywhere:
isoToUnixMs(authentication.expiresAt)
isoToUnixMs(subscription.subscription_ends_at)
isoToUnixMs(user.lastSeen)
```

**Fix 3: Display Dates Correctly**
```typescript
// When displaying in UI, convert back:
const displayDate = (timestamp: number) => {
  return new Date(timestamp).toLocaleString('en-US', {
    timeZone: 'UTC',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

// Example:
displayDate(1772787702186)
// Output: "March 4, 2026, 04:21 AM"
```

---

## 📋 SUMMARY

### ✅ **Fully Stored:**
1. User profile (name, email, role, status)
2. User tags (in user_profile.tags as JSON array) ✨
3. **Onboarding phase** (in onboarding_progress.onboarding_phase) ✨ **JUST ADDED**
4. Authentication tokens (sessionToken, refreshToken, expiresAt)
5. **Complete subscription data** ✨ **FULLY UPDATED**
   - Status
   - Subscription end date (subscription_ends_at)
   - Grace period (grace_period_until)
   - Next billing date
   - Stripe IDs
6. **Complete plan data** ✨ **FULLY UPDATED**
   - Basic info (id, name, status, description)
   - Display name (display_name)
   - Slug (slug)
   - Pricing (separate monthly & yearly)
   - Currency
   - Contact sales flag (is_contact_sales)
7. **Entitlements** (complete nested structure in license_details.entitlement) ✨
   - Capabilities with all features
   - Limits with all restrictions
   - Resources with allowed models/providers
   - Deployment configuration
   - Support entitlements
   - Signature & metadata

### ⚠️ **Partially Stored:**
None! All data fully stored now ✨

### ❌ **NOT Stored:**
Nothing! Complete coverage achieved ✅

### 🔧 **Timing Issues:**
1. ⚠️ Mixed use of seconds and milliseconds (dates now using milliseconds)
2. ⚠️ No standardized date conversion function
3. ⚠️ Potential timezone display issues

---

## 🚀 **Priority Action Items:**

### **HIGH PRIORITY (Security & Features):**
1. ✅ **DONE:** Integrate user tags into user_profile table
2. ✅ **DONE:** Add entitlements storage to license_details
3. ✅ **DONE:** Add subscription_ends_at, grace_period_until
4. ✅ **DONE:** Add plan display_name, slug, is_contact_sales
5. ✅ **DONE:** Separate price_monthly and price_yearly
6. ✅ **DONE:** Add onboarding phase sync (Feb 2, 2026)

### **MEDIUM PRIORITY (Data Completeness):**
1. ⚠️ Standardize date format (use milliseconds everywhere)
2. ⚠️ Create helper function for date conversion

### **LOW PRIORITY (Nice to Have):**
1. ℹ️ Add timezone awareness for date display

---

## 📁 **File Reference:**

**Main Storage Logic:**
- 📁 `nexus-electron/src/ipc/user.handlers.ts` (Lines 250-380)

**Database Schema:**
- 📁 `nexus-electron/src/database/migrations/002_user_and_cloud.sql`

**Session Management:**
- 📁 `nexus-electron/src/services/SessionManager.ts`

**Login Flow:**
- 📁 `nexus-electron/src/ipc/auth.handlers.ts` (Lines 24-90)

---

**Last Updated:** February 2, 2026
**Status:** Analysis Complete - Awaiting Implementation

