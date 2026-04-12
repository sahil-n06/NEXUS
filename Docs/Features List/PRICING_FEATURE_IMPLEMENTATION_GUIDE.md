# 🎯 Pricing-Based Feature Implementation Guide
## Industry Standards & Complete Implementation Strategy

---

## 📋 Table of Contents
1. [Industry Standards Overview](#1-industry-standards-overview)
2. [Architecture & System Design](#2-architecture--system-design)
3. [Database Schema Design](#3-database-schema-design)
4. [Feature Gating Logic](#4-feature-gating-logic)
5. [Security Implementation](#5-security-implementation)
6. [Usage Tracking & Quotas](#6-usage-tracking--quotas)
7. [Payment Integration](#7-payment-integration)
8. [Implementation Roadmap](#8-implementation-roadmap)

---

## 1. Industry Standards Overview

### 🏢 Popular Applications Using Pricing Tiers

**SaaS Applications:**
- **Slack**: Free, Pro, Business+, Enterprise Grid
- **Notion**: Free, Plus, Business, Enterprise
- **GitHub**: Free, Team, Enterprise
- **VS Code (GitHub Copilot)**: Individual, Business, Enterprise
- **Figma**: Starter, Professional, Organization, Enterprise
- **Linear**: Free, Standard, Plus, Enterprise

**Desktop Applications:**
- **Sketch**: Standard, Business
- **Cursor AI**: Hobby, Pro, Business
- **Adobe Creative Cloud**: Individual, Business, Teams, Enterprise
- **CleanMyMac X**: One Mac, Family

### 🔑 Common Patterns They Use

```
✅ Feature Gating (Disable/Enable features based on plan)
✅ Usage Quotas (Daily/Monthly limits on actions)
✅ License Validation (Server-side + Local caching)
✅ Grace Periods (Trial extensions, payment failures)
✅ Soft Limits (Warnings before hard cutoffs)
✅ Grandfathering (Old users keep their plan benefits)
✅ Seat Management (Multi-user plans)
```

---

## 2. Architecture & System Design

### 🏗️ System Components

```
┌─────────────────────────────────────────────────────────────┐
│                   PRICING SYSTEM ARCHITECTURE                │
└─────────────────────────────────────────────────────────────┘

┌──────────────┐      ┌──────────────┐      ┌──────────────┐
│   Frontend   │◄────►│   Electron   │◄────►│   Backend    │
│  (React/UI)  │      │  Main Process│      │  (Cloud API) │
└──────────────┘      └──────────────┘      └──────────────┘
       │                      │                      │
       │                      ▼                      │
       │              ┌──────────────┐              │
       │              │  SQLite DB   │              │
       │              │  (Local)     │              │
       │              └──────────────┘              │
       │                      │                      │
       └──────────────────────┴──────────────────────┘
                              │
                              ▼
                    ┌──────────────────┐
                    │  License Service │
                    │  Feature Gates   │
                    │  Usage Tracker   │
                    └──────────────────┘
```

### 📦 Core Services to Build

```typescript
1. LicenseService          // Validate license, check plan status
2. FeatureGateService      // Check if feature is allowed
3. UsageTrackingService    // Track daily/monthly usage
4. QuotaManagerService     // Enforce limits (files, prompts, models)
5. PaymentService          // Handle Stripe integration
6. PlanUpgradeService      // Manage plan changes
7. LocalClientService      // For Business tier local server
```

---

## 3. Database Schema Design

### 🗄️ New Tables Required

#### **Table 1: subscription_plans** (Static Reference)
```sql
-- Stores all available plans and their features
CREATE TABLE subscription_plans (
  id TEXT PRIMARY KEY,              -- 'free', 'pro', 'business', 'enterprise'
  name TEXT NOT NULL,               -- 'Free', 'Pro', 'Business', 'Enterprise'
  price_monthly REAL NOT NULL,      -- 0, 19.99, 49.99, 0 (contact sales)
  price_yearly REAL NOT NULL,       -- 0, 199, 549.99, 0
  currency TEXT DEFAULT 'AUD',
  
  -- Feature Limits
  daily_file_uploads INTEGER,       -- 5, -1, -1, -1 (-1 = unlimited)
  max_file_size_mb INTEGER,         -- 10, 30, -1, -1
  max_saved_prompts INTEGER,        -- 5, 100, -1, -1
  max_local_models INTEGER,         -- 1, 5, -1, -1
  max_api_models INTEGER,           -- 1, 5, -1, -1
  max_users INTEGER,                -- 1, 1, 3, -1
  
  -- Feature Flags
  has_web_search BOOLEAN DEFAULT 1,
  has_arena_mode BOOLEAN DEFAULT 0,
  has_local_client_mode BOOLEAN DEFAULT 0,
  has_unlimited_uploads BOOLEAN DEFAULT 0,
  
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

-- Insert default plans
INSERT INTO subscription_plans VALUES
('free', 'Free', 0, 0, 'AUD', 5, 10, 5, 1, 1, 1, 1, 0, 0, 0, ...),
('pro', 'Pro', 19.99, 199, 'AUD', -1, 30, 100, 5, 5, 1, 1, 1, 0, 0, ...),
('business', 'Business', 49.99, 549.99, 'AUD', -1, -1, -1, -1, -1, 3, 1, 1, 1, 1, ...),
('enterprise', 'Enterprise', 0, 0, 'AUD', -1, -1, -1, -1, -1, -1, 1, 1, 1, 1, ...);
```

#### **Table 2: user_subscription** (Already exists - needs update)
```sql
-- Update existing license_details table
ALTER TABLE license_details ADD COLUMN plan_id TEXT DEFAULT 'free';
ALTER TABLE license_details ADD COLUMN billing_cycle TEXT DEFAULT 'monthly'; -- monthly/yearly
ALTER TABLE license_details ADD COLUMN payment_method TEXT; -- stripe/manual
ALTER TABLE license_details ADD COLUMN grace_period_ends_at INTEGER;
ALTER TABLE license_details ADD COLUMN cancellation_requested INTEGER DEFAULT 0;

-- Add foreign key (conceptually)
-- FOREIGN KEY (plan_id) REFERENCES subscription_plans(id)
```

#### **Table 3: usage_tracking** (NEW)
```sql
-- Track daily/monthly usage for quota enforcement
CREATE TABLE usage_tracking (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  feature_type TEXT NOT NULL,       -- 'file_upload', 'prompt_save', 'model_add', 'api_call'
  usage_date TEXT NOT NULL,         -- YYYY-MM-DD format
  usage_count INTEGER DEFAULT 0,
  
  -- Usage metadata
  metadata TEXT,                     -- JSON: {fileSize: 15mb, modelName: 'gpt-4', etc}
  
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  
  FOREIGN KEY (user_id) REFERENCES user_profile(id) ON DELETE CASCADE
);

CREATE INDEX idx_usage_tracking_user_date ON usage_tracking(user_id, usage_date);
CREATE INDEX idx_usage_tracking_feature ON usage_tracking(feature_type);
```

#### **Table 4: feature_usage_cache** (NEW)
```sql
-- Real-time cache of today's usage (for performance)
CREATE TABLE feature_usage_cache (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE,
  
  -- Today's counts
  files_uploaded_today INTEGER DEFAULT 0,
  prompts_saved_today INTEGER DEFAULT 0,
  models_added_today INTEGER DEFAULT 0,
  
  -- Cumulative counts
  total_saved_prompts INTEGER DEFAULT 0,
  total_local_models INTEGER DEFAULT 0,
  total_api_models INTEGER DEFAULT 0,
  
  last_reset_date TEXT NOT NULL,    -- YYYY-MM-DD
  
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  
  FOREIGN KEY (user_id) REFERENCES user_profile(id) ON DELETE CASCADE
);
```

#### **Table 5: payment_history** (NEW)
```sql
-- Track all payment transactions
CREATE TABLE payment_history (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  
  -- Payment details
  amount REAL NOT NULL,
  currency TEXT DEFAULT 'AUD',
  billing_cycle TEXT,               -- monthly/yearly
  plan_id TEXT NOT NULL,
  
  -- Stripe details
  stripe_payment_id TEXT,
  stripe_invoice_id TEXT,
  payment_method TEXT,
  payment_status TEXT,              -- succeeded/failed/pending
  
  -- Timestamps
  payment_date INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  
  FOREIGN KEY (user_id) REFERENCES user_profile(id) ON DELETE CASCADE,
  FOREIGN KEY (plan_id) REFERENCES subscription_plans(id)
);

CREATE INDEX idx_payment_user ON payment_history(user_id);
CREATE INDEX idx_payment_status ON payment_history(payment_status);
```

#### **Table 6: team_members** (NEW - For Business Tier)
```sql
-- Track team members for Business plan
CREATE TABLE team_members (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL,      -- Main subscriber
  member_email TEXT NOT NULL,
  member_name TEXT,
  role TEXT DEFAULT 'member',       -- owner/admin/member
  status TEXT DEFAULT 'invited',    -- invited/active/suspended
  
  -- Access control
  invite_token TEXT,
  invite_sent_at INTEGER,
  joined_at INTEGER,
  last_active_at INTEGER,
  
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  
  FOREIGN KEY (owner_user_id) REFERENCES user_profile(id) ON DELETE CASCADE
);

CREATE INDEX idx_team_owner ON team_members(owner_user_id);
CREATE INDEX idx_team_email ON team_members(member_email);
```

---

## 4. Feature Gating Logic

### 🚪 Feature Gate Service Implementation

```typescript
// src/services/FeatureGateService.ts

export interface FeatureGateResult {
  allowed: boolean;
  reason?: string;
  limit?: number;
  current?: number;
  upgradeRequired?: string; // Plan name needed
}

export class FeatureGateService {
  private static instance: FeatureGateService;
  private db: any;

  static getInstance(): FeatureGateService {
    if (!this.instance) {
      this.instance = new FeatureGateService();
    }
    return this.instance;
  }

  /**
   * Check if user can upload a file
   */
  async canUploadFile(userId: string, fileSizeMB: number): Promise<FeatureGateResult> {
    // Step 1: Get user's current plan
    const plan = await this.getUserPlan(userId);
    
    // Step 2: Check daily limit
    const usage = await this.getTodayUsage(userId, 'file_upload');
    
    if (plan.daily_file_uploads !== -1 && usage >= plan.daily_file_uploads) {
      return {
        allowed: false,
        reason: `Daily file limit reached (${plan.daily_file_uploads} files)`,
        limit: plan.daily_file_uploads,
        current: usage,
        upgradeRequired: 'pro'
      };
    }

    // Step 3: Check file size limit
    if (plan.max_file_size_mb !== -1 && fileSizeMB > plan.max_file_size_mb) {
      return {
        allowed: false,
        reason: `File too large (max ${plan.max_file_size_mb}MB)`,
        limit: plan.max_file_size_mb,
        current: fileSizeMB,
        upgradeRequired: plan.id === 'free' ? 'pro' : 'business'
      };
    }

    return { allowed: true };
  }

  /**
   * Check if user can save a prompt
   */
  async canSavePrompt(userId: string): Promise<FeatureGateResult> {
    const plan = await this.getUserPlan(userId);
    const totalSaved = await this.getTotalSavedPrompts(userId);

    if (plan.max_saved_prompts !== -1 && totalSaved >= plan.max_saved_prompts) {
      return {
        allowed: false,
        reason: `Prompt limit reached (${plan.max_saved_prompts} prompts)`,
        limit: plan.max_saved_prompts,
        current: totalSaved,
        upgradeRequired: totalSaved < 100 ? 'pro' : 'business'
      };
    }

    return { allowed: true };
  }

  /**
   * Check if user can add a model
   */
  async canAddModel(userId: string, modelType: 'local' | 'api'): Promise<FeatureGateResult> {
    const plan = await this.getUserPlan(userId);
    const currentCount = await this.getModelCount(userId, modelType);

    const limit = modelType === 'local' ? plan.max_local_models : plan.max_api_models;
    
    if (limit !== -1 && currentCount >= limit) {
      return {
        allowed: false,
        reason: `${modelType} model limit reached (${limit} models)`,
        limit: limit,
        current: currentCount,
        upgradeRequired: limit < 5 ? 'pro' : 'business'
      };
    }

    return { allowed: true };
  }

  /**
   * Check if feature is available in plan
   */
  async hasFeature(userId: string, feature: string): Promise<FeatureGateResult> {
    const plan = await this.getUserPlan(userId);

    const featureMap: Record<string, boolean> = {
      'web_search': plan.has_web_search,
      'arena_mode': plan.has_arena_mode,
      'local_client_mode': plan.has_local_client_mode,
      'unlimited_uploads': plan.has_unlimited_uploads
    };

    if (!featureMap[feature]) {
      return {
        allowed: false,
        reason: `Feature not available in ${plan.name} plan`,
        upgradeRequired: this.getRequiredPlan(feature)
      };
    }

    return { allowed: true };
  }

  // Helper methods
  private async getUserPlan(userId: string): Promise<any> {
    // Query license_details and join with subscription_plans
    const stmt = this.db.prepare(`
      SELECT sp.* 
      FROM license_details ld
      JOIN subscription_plans sp ON ld.plan_id = sp.id
      WHERE ld.user_id = ?
    `);
    stmt.bind([userId]);
    stmt.step();
    return stmt.getAsObject();
  }

  private async getTodayUsage(userId: string, featureType: string): Promise<number> {
    const today = new Date().toISOString().split('T')[0]; // YYYY-MM-DD
    const stmt = this.db.prepare(`
      SELECT SUM(usage_count) as total
      FROM usage_tracking
      WHERE user_id = ? AND feature_type = ? AND usage_date = ?
    `);
    stmt.bind([userId, featureType, today]);
    stmt.step();
    const result = stmt.getAsObject();
    return result.total || 0;
  }

  private async getTotalSavedPrompts(userId: string): Promise<number> {
    const stmt = this.db.prepare(`
      SELECT COUNT(*) as total FROM saved_prompts WHERE user_id = ?
    `);
    stmt.bind([userId]);
    stmt.step();
    return stmt.getAsObject().total;
  }

  private async getModelCount(userId: string, modelType: 'local' | 'api'): Promise<number> {
    const stmt = this.db.prepare(`
      SELECT COUNT(*) as total 
      FROM pulled_models 
      WHERE user_id = ? AND model_type = ?
    `);
    stmt.bind([userId, modelType]);
    stmt.step();
    return stmt.getAsObject().total;
  }

  private getRequiredPlan(feature: string): string {
    const upgradeMap: Record<string, string> = {
      'arena_mode': 'pro',
      'local_client_mode': 'business',
      'unlimited_uploads': 'business'
    };
    return upgradeMap[feature] || 'pro';
  }
}
```

### 🎮 Usage in Frontend/IPC Handlers

```typescript
// Example: File upload handler
ipcMain.handle('files:upload', async (event, fileData) => {
  const userId = getCurrentUserId();
  const fileSizeMB = fileData.size / (1024 * 1024);

  // Check permission
  const gate = FeatureGateService.getInstance();
  const result = await gate.canUploadFile(userId, fileSizeMB);

  if (!result.allowed) {
    return {
      success: false,
      error: result.reason,
      upgradeRequired: result.upgradeRequired,
      limit: result.limit,
      current: result.current
    };
  }

  // Proceed with upload
  const uploaded = await uploadFile(fileData);

  // Track usage
  await UsageTrackingService.track(userId, 'file_upload', 1, {
    fileName: fileData.name,
    fileSize: fileSizeMB
  });

  return { success: true, data: uploaded };
});
```

---

## 5. Security Implementation

### 🔒 Security Measures

#### **1. License Validation (Multi-Layer)**

```typescript
// src/services/LicenseService.ts

export class LicenseService {
  /**
   * Validate license on app startup
   */
  async validateLicense(userId: string): Promise<LicenseStatus> {
    // Layer 1: Check local database
    const localLicense = await this.getLocalLicense(userId);
    
    // Layer 2: Check with backend (if online)
    try {
      const serverLicense = await this.validateWithServer(userId);
      
      // Update local cache if server response is valid
      if (serverLicense.valid) {
        await this.updateLocalLicense(userId, serverLicense);
        return serverLicense;
      }
    } catch (error) {
      console.warn('Server validation failed, using cached license');
    }

    // Layer 3: Check grace period if offline
    if (this.isInGracePeriod(localLicense)) {
      return {
        valid: true,
        plan: localLicense.plan_id,
        expiresAt: localLicense.grace_period_ends_at,
        isGracePeriod: true
      };
    }

    // Layer 4: Downgrade to free if expired
    if (this.isExpired(localLicense)) {
      await this.downgradeToFree(userId);
      return {
        valid: true,
        plan: 'free',
        message: 'Subscription expired. Downgraded to Free plan.'
      };
    }

    return localLicense;
  }

  /**
   * Validate with backend server
   */
  private async validateWithServer(userId: string): Promise<any> {
    const response = await axios.post(
      `${API_BASE_URL}/api/v1/subscription/validate`,
      { userId },
      { headers: { Authorization: `Bearer ${getToken()}` } }
    );

    return response.data;
  }

  /**
   * Check if user is in grace period (e.g., 7 days after payment failure)
   */
  private isInGracePeriod(license: any): boolean {
    if (!license.grace_period_ends_at) return false;
    return Date.now() < license.grace_period_ends_at;
  }

  /**
   * Check if subscription is expired
   */
  private isExpired(license: any): boolean {
    if (license.status === 'trial' && license.trial_ends_at) {
      return Date.now() > license.trial_ends_at;
    }
    if (license.next_billing_date) {
      return Date.now() > license.next_billing_date + (7 * 24 * 60 * 60 * 1000); // 7 days grace
    }
    return false;
  }

  /**
   * Downgrade user to free plan
   */
  private async downgradeToFree(userId: string): Promise<void> {
    const stmt = this.db.prepare(`
      UPDATE license_details 
      SET plan_id = 'free', status = 'expired', updated_at = ?
      WHERE user_id = ?
    `);
    stmt.bind([Date.now(), userId]);
    stmt.step();
    stmt.free();

    // Trigger notification to user
    await this.notifyDowngrade(userId);
  }
}
```

#### **2. Encryption for Sensitive Data**

```typescript
// src/utils/encryption.ts
import crypto from 'crypto';

const ENCRYPTION_KEY = process.env.LICENSE_ENCRYPTION_KEY || 'your-32-char-secret-key-here!';
const ALGORITHM = 'aes-256-cbc';

export function encrypt(text: string): string {
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv(ALGORITHM, Buffer.from(ENCRYPTION_KEY, 'utf-8'), iv);
  let encrypted = cipher.update(text, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  return iv.toString('hex') + ':' + encrypted;
}

export function decrypt(encryptedData: string): string {
  const parts = encryptedData.split(':');
  const iv = Buffer.from(parts.shift()!, 'hex');
  const encrypted = parts.join(':');
  const decipher = crypto.createDecipheriv(ALGORITHM, Buffer.from(ENCRYPTION_KEY, 'utf-8'), iv);
  let decrypted = decipher.update(encrypted, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}
```

#### **3. Machine ID Binding (Prevent License Sharing)**

```typescript
// src/services/DeviceBindingService.ts
import { machineIdSync } from 'node-machine-id';

export class DeviceBindingService {
  /**
   * Bind license to current device
   */
  async bindLicenseToDevice(userId: string): Promise<void> {
    const deviceId = machineIdSync(true); // Use machine ID hash
    
    const stmt = this.db.prepare(`
      INSERT INTO device_bindings (id, user_id, device_id, bound_at)
      VALUES (?, ?, ?, ?)
    `);
    stmt.bind([uuid(), userId, deviceId, Date.now()]);
    stmt.step();
    stmt.free();
  }

  /**
   * Validate device is authorized
   */
  async validateDevice(userId: string): Promise<boolean> {
    const currentDeviceId = machineIdSync(true);
    
    const stmt = this.db.prepare(`
      SELECT COUNT(*) as count 
      FROM device_bindings 
      WHERE user_id = ? AND device_id = ?
    `);
    stmt.bind([userId, currentDeviceId]);
    stmt.step();
    const result = stmt.getAsObject();
    stmt.free();

    return result.count > 0;
  }

  /**
   * Allow device transfer (e.g., user buys new laptop)
   */
  async transferLicense(userId: string, oldDeviceId: string): Promise<void> {
    // Require backend confirmation
    const confirmed = await this.confirmTransferWithBackend(userId, oldDeviceId);
    
    if (confirmed) {
      // Remove old device
      this.db.run('DELETE FROM device_bindings WHERE user_id = ? AND device_id = ?', 
        [userId, oldDeviceId]);
      
      // Bind to new device
      await this.bindLicenseToDevice(userId);
    }
  }
}
```

#### **4. Rate Limiting & Abuse Prevention**

```typescript
// src/services/RateLimiterService.ts

export class RateLimiterService {
  private static readonly LIMITS = {
    'api_call': { perMinute: 60, perHour: 1000 },
    'file_upload': { perMinute: 10, perHour: 100 },
    'model_download': { perHour: 5, perDay: 20 }
  };

  /**
   * Check if action is rate limited
   */
  async checkRateLimit(userId: string, action: string): Promise<boolean> {
    const limit = RateLimiterService.LIMITS[action];
    if (!limit) return true;

    const now = Date.now();
    const oneMinuteAgo = now - 60000;
    const oneHourAgo = now - 3600000;

    // Check per-minute limit
    const minuteCount = await this.getActionCount(userId, action, oneMinuteAgo);
    if (minuteCount >= limit.perMinute) {
      throw new Error(`Rate limit exceeded: ${action} (${limit.perMinute}/min)`);
    }

    // Check per-hour limit
    const hourCount = await this.getActionCount(userId, action, oneHourAgo);
    if (hourCount >= limit.perHour) {
      throw new Error(`Rate limit exceeded: ${action} (${limit.perHour}/hour)`);
    }

    return true;
  }

  private async getActionCount(userId: string, action: string, since: number): Promise<number> {
    const stmt = this.db.prepare(`
      SELECT SUM(usage_count) as total
      FROM usage_tracking
      WHERE user_id = ? AND feature_type = ? AND created_at >= ?
    `);
    stmt.bind([userId, action, since]);
    stmt.step();
    return stmt.getAsObject().total || 0;
  }
}
```

---

## 6. Usage Tracking & Quotas

### 📊 Usage Tracking Service

```typescript
// src/services/UsageTrackingService.ts

export class UsageTrackingService {
  private static instance: UsageTrackingService;

  static getInstance(): UsageTrackingService {
    if (!this.instance) {
      this.instance = new UsageTrackingService();
    }
    return this.instance;
  }

  /**
   * Track a feature usage
   */
  async track(
    userId: string,
    featureType: 'file_upload' | 'prompt_save' | 'model_add' | 'api_call',
    count: number = 1,
    metadata?: any
  ): Promise<void> {
    const today = new Date().toISOString().split('T')[0];

    // Check if record exists for today
    let stmt = this.db.prepare(`
      SELECT id, usage_count FROM usage_tracking
      WHERE user_id = ? AND feature_type = ? AND usage_date = ?
    `);
    stmt.bind([userId, featureType, today]);
    
    if (stmt.step()) {
      // Update existing record
      const existing = stmt.getAsObject();
      stmt.free();

      const updateStmt = this.db.prepare(`
        UPDATE usage_tracking
        SET usage_count = usage_count + ?, metadata = ?, updated_at = ?
        WHERE id = ?
      `);
      updateStmt.bind([count, JSON.stringify(metadata), Date.now(), existing.id]);
      updateStmt.step();
      updateStmt.free();
    } else {
      // Insert new record
      stmt.free();

      const insertStmt = this.db.prepare(`
        INSERT INTO usage_tracking (id, user_id, feature_type, usage_date, usage_count, metadata, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const now = Date.now();
      insertStmt.bind([uuid(), userId, featureType, today, count, JSON.stringify(metadata), now, now]);
      insertStmt.step();
      insertStmt.free();
    }

    // Update cache
    await this.updateCache(userId, featureType, count);
  }

  /**
   * Update real-time cache
   */
  private async updateCache(userId: string, featureType: string, count: number): Promise<void> {
    const today = new Date().toISOString().split('T')[0];

    // Check if cache exists
    let stmt = this.db.prepare(`
      SELECT * FROM feature_usage_cache WHERE user_id = ?
    `);
    stmt.bind([userId]);

    if (stmt.step()) {
      const cache = stmt.getAsObject();
      stmt.free();

      // Reset if new day
      if (cache.last_reset_date !== today) {
        await this.resetDailyCache(userId, today);
      }

      // Update cache
      const field = this.getCacheField(featureType);
      const updateStmt = this.db.prepare(`
        UPDATE feature_usage_cache
        SET ${field} = ${field} + ?, updated_at = ?
        WHERE user_id = ?
      `);
      updateStmt.bind([count, Date.now(), userId]);
      updateStmt.step();
      updateStmt.free();
    } else {
      // Create cache
      stmt.free();
      await this.createCache(userId, today);
    }
  }

  /**
   * Reset daily counters
   */
  private async resetDailyCache(userId: string, newDate: string): Promise<void> {
    const stmt = this.db.prepare(`
      UPDATE feature_usage_cache
      SET files_uploaded_today = 0,
          prompts_saved_today = 0,
          models_added_today = 0,
          last_reset_date = ?,
          updated_at = ?
      WHERE user_id = ?
    `);
    stmt.bind([newDate, Date.now(), userId]);
    stmt.step();
    stmt.free();
  }

  /**
   * Get current usage for display
   */
  async getCurrentUsage(userId: string): Promise<any> {
    const stmt = this.db.prepare(`
      SELECT * FROM feature_usage_cache WHERE user_id = ?
    `);
    stmt.bind([userId]);
    stmt.step();
    const result = stmt.getAsObject();
    stmt.free();

    return {
      today: {
        filesUploaded: result.files_uploaded_today,
        promptsSaved: result.prompts_saved_today,
        modelsAdded: result.models_added_today
      },
      total: {
        savedPrompts: result.total_saved_prompts,
        localModels: result.total_local_models,
        apiModels: result.total_api_models
      }
    };
  }

  private getCacheField(featureType: string): string {
    const map: Record<string, string> = {
      'file_upload': 'files_uploaded_today',
      'prompt_save': 'prompts_saved_today',
      'model_add': 'models_added_today'
    };
    return map[featureType] || 'files_uploaded_today';
  }
}
```

---

## 7. Payment Integration

### 💳 Stripe Integration (Backend Required)

```typescript
// Backend API Endpoints (Node.js/Express)

/**
 * POST /api/v1/subscription/create-checkout
 * Create Stripe checkout session
 */
app.post('/api/v1/subscription/create-checkout', async (req, res) => {
  const { userId, planId, billingCycle } = req.body;

  // Get plan details
  const plan = await db.query('SELECT * FROM subscription_plans WHERE id = ?', [planId]);
  
  const price = billingCycle === 'yearly' ? plan.price_yearly : plan.price_monthly;

  // Create Stripe checkout session
  const session = await stripe.checkout.sessions.create({
    customer_email: req.user.email,
    payment_method_types: ['card'],
    line_items: [{
      price_data: {
        currency: 'aud',
        product_data: {
          name: `${plan.name} Plan (${billingCycle})`,
          description: `Nexus ${plan.name} subscription`
        },
        unit_amount: Math.round(price * 100), // Convert to cents
        recurring: {
          interval: billingCycle === 'yearly' ? 'year' : 'month'
        }
      },
      quantity: 1
    }],
    mode: 'subscription',
    success_url: `${process.env.FRONTEND_URL}/payment-success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${process.env.FRONTEND_URL}/pricing`,
    metadata: {
      userId: userId,
      planId: planId
    }
  });

  res.json({ checkoutUrl: session.url });
});

/**
 * POST /api/v1/webhook/stripe
 * Handle Stripe webhooks
 */
app.post('/api/v1/webhook/stripe', async (req, res) => {
  const sig = req.headers['stripe-signature'];
  
  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, sig, process.env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  // Handle events
  switch (event.type) {
    case 'checkout.session.completed':
      await handleCheckoutComplete(event.data.object);
      break;
    
    case 'invoice.payment_succeeded':
      await handlePaymentSuccess(event.data.object);
      break;
    
    case 'invoice.payment_failed':
      await handlePaymentFailed(event.data.object);
      break;
    
    case 'customer.subscription.deleted':
      await handleSubscriptionCancelled(event.data.object);
      break;
  }

  res.json({ received: true });
});

async function handleCheckoutComplete(session: any) {
  const userId = session.metadata.userId;
  const planId = session.metadata.planId;

  // Update user subscription
  await db.query(`
    UPDATE license_details
    SET plan_id = ?,
        status = 'active',
        stripe_subscription_id = ?,
        stripe_customer_id = ?,
        next_billing_date = ?,
        updated_at = ?
    WHERE user_id = ?
  `, [planId, session.subscription, session.customer, 
      Date.now() + (30 * 24 * 60 * 60 * 1000), Date.now(), userId]);

  // Log payment
  await db.query(`
    INSERT INTO payment_history (id, user_id, amount, plan_id, payment_status, payment_date, created_at)
    VALUES (?, ?, ?, ?, 'succeeded', ?, ?)
  `, [uuid(), userId, session.amount_total / 100, planId, Date.now(), Date.now()]);

  // Send confirmation email
  await sendPaymentConfirmation(userId);
}
```

### 📱 Electron Frontend Integration

```typescript
// nexus-frontend/src/pages/Pricing.tsx

export function PricingPage() {
  const [loading, setLoading] = useState(false);

  const handleUpgrade = async (planId: string, cycle: 'monthly' | 'yearly') => {
    setLoading(true);

    try {
      // Call backend to create checkout session
      const response = await fetch(`${API_URL}/api/v1/subscription/create-checkout`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          userId: currentUser.id,
          planId: planId,
          billingCycle: cycle
        })
      });

      const { checkoutUrl } = await response.json();

      // Open Stripe checkout in external browser
      await window.electronAPI.shell.openExternal(checkoutUrl);

      // Start polling for payment completion
      startPaymentPolling();
    } catch (error) {
      console.error('Upgrade failed:', error);
      toast.error('Failed to start upgrade process');
    } finally {
      setLoading(false);
    }
  };

  const startPaymentPolling = () => {
    const interval = setInterval(async () => {
      // Check subscription status
      const response = await fetch(`${API_URL}/api/v1/subscription/status`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });

      const data = await response.json();

      if (data.status === 'active') {
        clearInterval(interval);
        
        // Update local database
        await window.electronAPI.subscription.update(data);
        
        toast.success('Subscription activated!');
        navigate('/dashboard');
      }
    }, 3000); // Poll every 3 seconds

    // Stop polling after 5 minutes
    setTimeout(() => clearInterval(interval), 300000);
  };

  return (
    <div className="pricing-page">
      <h1>Choose Your Plan</h1>
      
      <div className="plans">
        {/* Free Plan */}
        <PlanCard
          name="Free"
          price="$0"
          features={[
            'No prompt/token limits',
            'Web search (DuckDuckGo)',
            '5 files/day (10MB max)',
            '5 saved prompts',
            '1 on-prem + ChatGPT API'
          ]}
          buttonText="Current Plan"
          disabled
        />

        {/* Pro Plan */}
        <PlanCard
          name="Pro"
          price="$19.99/mo or $199/yr"
          features={[
            'Everything in Free',
            'Arena mode',
            'Unlimited uploads (30MB max)',
            '100 saved prompts',
            '5 local + 5 API models'
          ]}
          buttonText="Upgrade to Pro"
          onUpgrade={() => handleUpgrade('pro', 'monthly')}
        />

        {/* Business Plan */}
        <PlanCard
          name="Business"
          price="$49.99/mo or $549.99/yr"
          features={[
            'Everything in Pro',
            '3 users',
            'Local client mode',
            'Unlimited file size',
            'Unlimited prompts & models'
          ]}
          buttonText="Upgrade to Business"
          onUpgrade={() => handleUpgrade('business', 'monthly')}
          highlighted
        />

        {/* Enterprise Plan */}
        <PlanCard
          name="Enterprise"
          price="Contact Sales"
          features={[
            'Everything in Business',
            'Unlimited users',
            'Priority support',
            'Custom integrations',
            'SLA guarantees'
          ]}
          buttonText="Contact Sales"
          onUpgrade={() => window.electronAPI.shell.openExternal('mailto:sales@nexusai.com')}
        />
      </div>
    </div>
  );
}
```

---

## 8. Implementation Roadmap

### 📅 Phase-wise Implementation

#### **Phase 1: Database & Core Services (Week 1-2)**
- [ ] Create migration 005: Add pricing tables
- [ ] Implement `FeatureGateService`
- [ ] Implement `UsageTrackingService`
- [ ] Implement `LicenseService`
- [ ] Add IPC handlers for subscription queries

#### **Phase 2: Feature Gating (Week 3-4)**
- [ ] Integrate gates in file upload handler
- [ ] Integrate gates in prompt save handler
- [ ] Integrate gates in model management
- [ ] Add UI notifications for limits
- [ ] Create upgrade prompts in UI

#### **Phase 3: Payment Integration (Week 5-6)**
- [ ] Setup Stripe account
- [ ] Create backend checkout endpoints
- [ ] Implement webhook handlers
- [ ] Build pricing page UI
- [ ] Test payment flows (sandbox)

#### **Phase 4: Business Features (Week 7-8)**
- [ ] Implement team member management
- [ ] Build local client mode (server/client architecture)
- [ ] Add invite system for Business plan
- [ ] Test multi-user scenarios

#### **Phase 5: Security & Testing (Week 9-10)**
- [ ] Implement device binding
- [ ] Add license encryption
- [ ] Setup rate limiting
- [ ] Penetration testing
- [ ] Load testing

#### **Phase 6: UI/UX Polish (Week 11-12)**
- [ ] Design billing page
- [ ] Add usage dashboard
- [ ] Create plan comparison tooltips
- [ ] Implement grace period notifications
- [ ] Add payment history view

---

## 🎯 Key Takeaways

### ✅ Industry Best Practices
1. **Soft Limits First**: Warn before blocking
2. **Grace Periods**: Give users time to upgrade
3. **Transparent Pricing**: Show limits clearly
4. **Easy Upgrades**: One-click upgrade flow
5. **Grandfathering**: Respect existing users
6. **Trial Extensions**: Offer trial extensions for engagement

### 🔐 Security Checklist
- ✅ Server-side license validation
- ✅ Device binding to prevent sharing
- ✅ Encrypted token storage
- ✅ Rate limiting on expensive operations
- ✅ Webhook signature verification
- ✅ Grace period for payment failures
- ✅ Audit logs for subscription changes

### 📊 Monitoring & Analytics
- Track conversion rates (Free → Pro → Business)
- Monitor feature usage by plan
- Detect abuse patterns (excessive API calls)
- Alert on failed payments
- Dashboard for admin analytics

---

## 📚 Additional Resources

### Example Companies to Study
- **Cursor AI**: https://cursor.sh/pricing (Very similar to your model)
- **Linear**: https://linear.app/pricing (Clean implementation)
- **Notion**: https://www.notion.so/pricing (Granular limits)

### Libraries & Tools
- **Stripe**: https://stripe.com/docs/api
- **node-machine-id**: https://www.npmjs.com/package/node-machine-id
- **sql.js**: https://sql.js.org/ (Already in use)
- **electron-store**: For encrypted settings storage

### Testing
- **Stripe Test Cards**: https://stripe.com/docs/testing
- **Postman Collections**: Create for all payment endpoints
- **Unit Tests**: For FeatureGateService, UsageTrackingService

---

## 🚀 Next Steps

1. **Review this document** with your team
2. **Prioritize features** based on MVP requirements
3. **Setup development environment** (Stripe sandbox, test users)
4. **Create detailed tasks** in your project management tool
5. **Start with Phase 1** (Database & Core Services)

---

**Document Version**: 1.0  
**Last Updated**: January 27, 2026  
**Author**: GitHub Copilot  
**Status**: Ready for Implementation
