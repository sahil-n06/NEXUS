# 🔐 Complete Login & Registration Data Storage Flow with DB Mapping

**Last Updated:** Feb 27, 2026  
**Target:** Detailed file-by-file breakdown of login/registration → data extraction → formatting → DB storage

---

## 📋 Table of Contents

1. [System Overview](#system-overview)
2. [Login Flow (Complete)](#login-flow-complete)
3. [Registration Flow (Complete)](#registration-flow-complete)
4. [Data Format Transformations](#data-format-transformations)
5. [File Responsibility Map](#file-responsibility-map)
6. [Database Tables & Storage](#database-tables--storage)
7. [Cache vs Permanent Storage](#cache-vs-permanent-storage)
8. [Complete Example: Login Response Processing](#complete-example-login-response-processing)
9. [Complete Example: Registration Response Processing](#complete-example-registration-response-processing)

---

## System Overview

### Architecture
```
┌─────────────────────────────────────────┐
│   Frontend (Login.tsx / Register.tsx)   │ ← User भरता है form
│   - Input validation                    │
│   - Calls smartAuth.service             │
└────────────────┬────────────────────────┘
                 │
         ↓ IPC Call (isElectron)
                 │
┌────────────────▼────────────────────────┐
│ Smart Auth Service (smartAuth.service)  │ ← Routing logic
│ - Checks if Electron                    │
│ - Routes to IPC या REST                  │
└────────────────┬────────────────────────┘
                 │
    ┌────────────┴────────────┐
    ↓ Electron IPC            ↓ Web REST API
    │                         │
    ├─→ electron API          └─→ api.auth.login
    │   - auth.login              (REST HTTP call)
    │   - auth.register
    │
┌───┴──────────────────────────────────┐
│ IPC Handlers                         │
│ - auth.handlers.ts                   │ ← Backend सभी handlers register करता है
│ - handleLogin (विस्तृत logic)        │
│ - handleRegister                     │
└────┬────────────────────────────────┘
     │
     ├─→ Backend Handler
     │   └─ backend.handlers.ts
     │      ├─ Cloud login/register API call
     │      └─ Response processing
     │
     ├─→ User Database Manager
     │   └─ UserDatabaseManager.ts
     │      ├─ loginUser() → master-db check
     │      └─ registerUser() → creates user-db
     │
     ├─→ Database Connection
     │   └─ connection.ts
     │      ├─ Initializes user database
     │      ├─ Runs migrations
     │      └─ Returns db instance
     │
     ├─→ Repositories (Data storage)
     │   ├─ UserProfileRepository.ts
     │   ├─ SubscriptionRepository.ts
     │   └─ Other repositories
     │
     └─→ Session Manager
         └─ SessionManager.ts
            └─ Saves session.json with tokens

         ↓ Response back to Frontend
         
┌─────────────────────────────────────┐
│ Frontend Store / Handler            │
│ - Save success response              │
│ - Update auth provider               │
│ - Redirect to dashboard             │
└─────────────────────────────────────┘
```

---

## Login Flow (Complete)

### 1️⃣ USER SUBMITS LOGIN FORM

**File:** [`nexus-frontend/src/pages/auth/Login.tsx`](nexus-frontend/src/pages/auth/Login.tsx#L30-L60)

```typescript
const handleSubmit = async (e: React.FormEvent) => {
  e.preventDefault();
  
  // User data from form
  const credentials = {
    email: formData.email,        // "user@example.com"
    password: formData.password   // "securePassword123"
  };
  
  // Clear old session
  await (window as any).electronAPI.session.clear();
  
  // **CRITICAL:** Call backend.login (NOT auth.login)
  const result = await (window as any).electronAPI.backend.login(credentials);
};
```

**Form Data Captured:**
```json
{
  "email": "john@example.com",
  "password": "securePassword123",
  "rememberMe": false
}
```

---

### 2️⃣ SMART AUTH SERVICE - ROUTING DECISION

**File:** [`nexus-frontend/src/services/smartAuth.service.ts`](nexus-frontend/src/services/smartAuth.service.ts#L14-L50)

```typescript
export const isElectron = (): boolean => {
  return typeof window !== 'undefined' && (window as any).electronAPI !== undefined;
};

export async function login(credentials: { email: string; password: string }) {
  if (isElectron()) {
    // 🟢 ELECTRON PATH: Call IPC Handler
    const result = await (window as any).electronAPI!.auth.login(credentials);
    
    if (!result.success) {
      throw new Error(result.error || 'Login failed');
    }
    
    // Store in localStorage for offline access
    if (result.data.token) {
      localStorage.setItem('authToken', result.data.token);
    }
    if (result.data.user) {
      localStorage.setItem('authProfile', JSON.stringify({ user: result.data.user }));
    }
    
    return result.data;
  } else {
    // 🔵 WEB PATH: Use REST API
    return authService.login(credentials);
  }
}
```

**Decision Point:**
- If `window.electronAPI` exists → **IPC Path** ✅
- Otherwise → **REST API Path**

---

### 3️⃣ BACKEND HANDLER - CLOUD API CALL

**File:** [`nexus-electron/src/ipc/backend.handlers.ts`](nexus-electron/src/ipc/backend.handlers.ts#L140-L200)

```typescript
export function registerBackendHandlers() {
  // User login - Authenticate with cloud backend
  ipcMain.handle('backend:login', async (_event, credentials) => {
    try {
      console.log('📝 Logging in user:', credentials.email);

      // **CLOUD API CALL**
      const response = await api.post('/auth/login', {
        email: credentials.email,
        password: credentials.password
      });

      console.log('✅ Cloud login successful');
      console.log('Response:', response.data);

      return {
        success: true,
        data: response.data.data,  // Nested response
      };
    } catch (error: any) {
      console.error('❌ Login failed:', error.response?.data || error.message);
      
      return {
        success: false,
        error: error.response?.data?.error || 'Login failed',
      };
    }
  });
}
```

**Cloud API Response Format:**
```json
{
  "status": "success",
  "data": {
    "user": {
      "id": "usr_123abc",
      "name": "John Doe",
      "email": "john@example.com",
      "role": "user",
      "status": "active"
    },
    "authentication": {
      "sessionToken": "eyJhbGciOiJIUzI1NiIs...",
      "refreshToken": "ref_token_xyz",
      "expiresAt": "2026-03-27T10:30:00Z",
      "tokenType": "Bearer"
    },
    "subscription": {
      "planId": "plan_premium",
      "planName": "Premium",
      "status": "active",
      "price_monthly": 999,
      "currency": "INR",
      "features": ["model_1", "model_2"],
      "entitlements": {
        "capabilities": ["chat", "compare"],
        "limits": {"messages_per_day": 100},
        "resources": {"concurrent_chats": 5}
      }
    },
    "organization": {
      "id": "org_456",
      "name": "Acme Corp",
      "role": "member"
    }
  }
}
```

---

### 4️⃣ AUTH HANDLER - MULTI-STEP FLOW

**File:** [`nexus-electron/src/ipc/auth.handlers.ts`](nexus-electron/src/ipc/auth.handlers.ts#L18-L150)

#### Step 1: Cloud Authentication

```typescript
ipcMain.handle('auth:login', async (event, credentials) => {
  try {
    console.log(`[Auth] Login attempt for: ${credentials.email}`);

    // Step 1: Try cloud backend authentication first
    let cloudUser = null;
    let cloudAuth = null;
    let cloudResponse = null;
    
    try {
      cloudResponse = await backendManager.handleLogin(credentials);
      if (cloudResponse.success) {
        const baseData = cloudResponse.data?.data || cloudResponse.data;
        cloudUser = baseData.user;
        cloudAuth = baseData.authentication;
        console.log('[Auth] Cloud authentication successful');
      }
    } catch (cloudError) {
      console.warn('[Auth] Cloud auth failed, trying local auth:', cloudError);
    }

    // ... continue to next steps
```

#### Step 2: Local Master Database Check & User Account Creation

```typescript
    // Step 2: Authenticate with local master database
    // (Creates new user account if doesn't exist, or updates last_login)
    const session = await userDbManager.loginUser(
      credentials.email,
      credentials.password
    );
    // Returns: { userId, userEmail, userName, dbPath, dbFilename }
```

**File:** [`nexus-electron/src/services/UserDatabaseManager.ts`](nexus-electron/src/services/UserDatabaseManager.ts#L1-L200)

```typescript
async loginUser(email: string, password: string): Promise<UserSession> {
  // 1. Check if user exists in master-db (user-accounts.db)
  const user = this.getMasterDbUser(email);
  
  if (!user) {
    // ❌ User doesn't exist → throw error
    throw new Error('User not found. Please register first.');
  }
  
  // ✅ Verify password hash
  const isPasswordValid = crypto.timingSafeEqual(
    user.password_hash,
    this.hashPassword(password)
  );
  
  if (!isPasswordValid) {
    throw new Error('Invalid password');
  }
  
  // 2. Get user's database path
  const dbPath = path.join(this.dbDirectory, user.db_filename);
  
  // 3. Update last_login
  this.updateLastLogin(user.id);
  
  return {
    userId: user.id,
    userEmail: user.email,
    userName: user.name,
    dbPath: dbPath,
    dbFilename: user.db_filename
  };
}
```

**Master Database Format (user-accounts.db):**
```sql
CREATE TABLE user_accounts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  db_filename TEXT NOT NULL,
  avatar_path TEXT,
  is_active INTEGER DEFAULT 1,
  last_login INTEGER,
  created_at INTEGER
);

-- Example record
INSERT INTO user_accounts VALUES (
  'usr_123abc',
  'John Doe',
  'john@example.com',
  'hashed_password_xyz',
  'nexus-usr_123abc.db',
  null,
  1,
  1708951200000,  -- last login timestamp
  1708867200000   -- created timestamp
);
```

#### Step 3: Switch to User's Database

```typescript
    // Step 3: Switch to user's database
    await DatabaseConnection.initialize(session.dbPath);
    console.log(`[Auth] Switched to user database: ${session.dbFilename}`);
```

**File:** [`nexus-electron/src/database/connection.ts`](nexus-electron/src/database/connection.ts#L1-L150)

```typescript
class DatabaseConnection {
  private static instance: DatabaseConnection | null = null;
  private db: any = null;
  private dbPath: string = '';

  static async initialize(dbPath: string): Promise<DatabaseConnection> {
    if (DatabaseConnection.instance && DatabaseConnection.instance.dbPath === dbPath) {
      return DatabaseConnection.instance;
    }

    // 1. Load or create database file
    if (!fs.existsSync(dbPath)) {
      console.log(`[DB] Creating new database at: ${dbPath}`);
      // Create new file
    }

    // 2. Load database with better-sqlite3
    const db = new Database(dbPath);
    console.log(`[DB] Database initialized: ${dbPath}`);

    // 3. Run migrations
    this.runMigrations(db);

    DatabaseConnection.instance = new DatabaseConnection();
    DatabaseConnection.instance.db = db;
    DatabaseConnection.instance.dbPath = dbPath;

    return DatabaseConnection.instance;
  }

  private runMigrations(db: any): void {
    const migrationsDir = path.join(__dirname, 'migrations');
    const files = fs.readdirSync(migrationsDir).sort();
    
    for (const file of files) {
      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      try {
        db.exec(sql);
        console.log(`✅ Migrated: ${file}`);
      } catch (error) {
        console.error(`❌ Migration failed: ${file}`, error);
        throw error;
      }
    }
  }
}
```

**Migrations Applied to User Database:**
- [`001_app_foundation.sql`](nexus-electron/src/database/migrations/001_app_foundation.sql) - Tables: conversations, messages, files, etc.
- [`002_user_and_cloud.sql`](nexus-electron/src/database/migrations/002_user_and_cloud.sql) - Tables: user_profile, user_entitlements, license_details, etc.
- [`003_user_tables_updates.sql`](nexus-electron/src/database/migrations/003_user_tables_updates.sql)
- [`004_update_files_table.sql`](nexus-electron/src/database/migrations/004_update_files_table.sql)

#### Step 4: Re-initialize LocalBackendManager

```typescript
    // Step 4: Re-initialize LocalBackendManager with new database
    await backendManager.initialize();
```

#### Step 5: Process Entitlements from Server Response

```typescript
    // Step 5: Process entitlements from server response
    if (cloudResponse && cloudResponse.success) {
      console.log('[Auth] 💳 Processing entitlements from server response...');
      
      const subscriptionRepo = SubscriptionRepository.getInstance();
      const baseData = cloudResponse.data?.data || cloudResponse.data;
      const serverPlan = baseData.subscription?.plan;
      const serverEntitlements = baseData.entitlements || baseData.subscription?.entitlements;

      // Check if plan is PAID (amount > 0)
      const isPaidPlan = (serverPlan?.price_monthly || serverPlan?.price || 0) > 0;

      if (isPaidPlan && serverEntitlements) {
        // PAID PLAN: Store server entitlements
        console.log('[Auth] ✅ PAID plan detected, storing server entitlements...');
        
        const now = Date.now();
        const licenseId = `lic_${session.userId}_${now}`;

        // Check if license_details already exists
        const existingLicense = DatabaseConnection.getConnection()
          .prepare(`SELECT id FROM license_details WHERE user_id = ?`)
          .get(session.userId);

        if (existingLicense) {
          // Update existing
          const updateStmt = DatabaseConnection.getConnection().prepare(`
            UPDATE license_details
            SET entitlement = ?, plan_id = ?, plan_name = ?, plan_slug = ?, 
                price = ?, currency = ?, status = ?, updated_at = ?
            WHERE user_id = ?
          `);
          updateStmt.run(
            JSON.stringify(serverEntitlements),
            serverPlan.id || serverPlan._id,
            serverPlan.name,
            serverPlan.slug,
            serverPlan.price_monthly || serverPlan.price || 0,
            serverPlan.currency,
            baseData.subscription?.status || 'active',
            now,
            session.userId
          );
        } else {
          // Create new license entry
          const insertStmt = DatabaseConnection.getConnection().prepare(`
            INSERT INTO license_details (
              id, user_id, status, plan_id, plan_name, plan_slug, price, currency, 
              billing_period, entitlement, features, seats, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `);
          insertStmt.run(
            licenseId,
            session.userId,
            baseData.subscription?.status || 'active',
            serverPlan.id || serverPlan._id,
            serverPlan.name,
            serverPlan.slug,
            serverPlan.price_monthly || serverPlan.price || 0,
            serverPlan.currency || 'INR',
            'monthly',
            JSON.stringify(serverEntitlements),
            JSON.stringify(serverPlan.features || []),
            1,
            now,
            now
          );
        }

        // Sync to user_entitlements table
        console.log('[Auth] 🔄 Syncing PAID plan to user_entitlements...');
        const entStmt = DatabaseConnection.getConnection().prepare(`
          INSERT OR REPLACE INTO user_entitlements (
            user_id, plan_id, plan_name, capabilities, limits, resources, 
            deployment, support, valid_until, offline_allowed, synced_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        entStmt.run(
          session.userId,
          serverPlan.id || serverPlan._id,
          serverPlan.name,
          JSON.stringify(serverEntitlements.capabilities || {}),
          JSON.stringify(serverEntitlements.limits || {}),
          JSON.stringify(serverEntitlements.resources || {}),
          JSON.stringify(serverEntitlements.deployment || {}),
          JSON.stringify(serverEntitlements.support || {}),
          serverEntitlements.valid_until ? new Date(serverEntitlements.valid_until).getTime() : null,
          serverEntitlements.offline_allowed ? 1 : 0,
          now,
          now
        );
        console.log('[Auth] ✅ PAID plan entitlements stored');
      } else {
        // FREE PLAN or NO PLAN: Use predefined FREE tier
        console.log('[Auth] 🆓 FREE plan detected, using predefined FREE tier...');
        
        const existing = DatabaseConnection.getConnection()
          .prepare(`SELECT id FROM license_details WHERE user_id = ?`)
          .get(session.userId);
        
        if (!existing) {
          subscriptionRepo.initializeFreeTierEntitlements(session.userId);
          console.log('[Auth] ✅ Predefined FREE tier entitlements initialized');
        }
      }
    }
```

**File:** [`nexus-electron/src/database/repositories/SubscriptionRepository.ts`](nexus-electron/src/database/repositories/SubscriptionRepository.ts)

```typescript
initializeFreeTierEntitlements(userId: string): void {
  const now = Date.now();
  const licenseId = `lic_free_${userId}_${now}`;
  
  // Predefined FREE tier entitlements
  const freeEntitlements = {
    capabilities: {
      chat: true,
      compare: false,
      fileUpload: true,
      webSearch: false
    },
    limits: {
      messages_per_day: 50,
      file_size_mb: 10,
      concurrent_chats: 2
    },
    resources: {
      maxTokens: 2000,
      supportedModels: ['llama2', 'mistral'],
      customKnowledgeBase: false
    },
    deployment: {
      offlineOnly: true,
      cloudSync: false
    },
    support: {
      email: false,
      chat: false,
      priority: false
    },
    valid_until: null,
    offline_allowed: true
  };

  const insertStmt = this.db.prepare(`
    INSERT INTO license_details (
      id, user_id, status, plan_id, plan_name, plan_slug, price, currency,
      billing_period, entitlement, features, seats, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  
  insertStmt.run(
    licenseId,
    userId,
    'active',
    'plan_free',
    'Free',
    'free',
    0,
    'INR',
    'monthly',
    JSON.stringify(freeEntitlements),
    JSON.stringify(freeEntitlements),
    1,
    now,
    now
  );
}
```

#### Step 6: Store Cloud Authentication Tokens

```typescript
    // Step 6: Store cloud authentication tokens (if available)
    if (cloudAuth && cloudResponse) {
      (backendManager as any).storedAuthToken = cloudAuth.sessionToken;
      (backendManager as any).storedAuthProfile = cloudResponse.data;
    }
```

#### Step 7: Save Session

```typescript
    // Step 7: Save session (persistent token storage)
    SessionManager.getInstance().saveSession({
      user: {
        id: session.userId,
        email: session.userEmail,
        name: session.userName,
        role: cloudUser?.role || 'user'
      },
      authentication: {
        accessToken: cloudAuth?.sessionToken || `local_${session.userId}`,
        refreshToken: cloudAuth?.refreshToken || null,
        expiresAt: cloudAuth?.expiresAt || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
      }
    });

    return {
      success: true,
      data: cloudResponse?.data?.data || {
        user: {
          id: session.userId,
          email: session.userEmail,
          name: session.userName
        },
        authentication: {
          sessionToken: `local_${session.userId}`,
          tokenType: 'Local'
        }
      }
    };
```

**File:** [`nexus-electron/src/services/SessionManager.ts`](nexus-electron/src/services/SessionManager.ts#L50-L120)

```typescript
public saveSession(data: {
  user: UserInfo;
  authentication: {
    accessToken: string;
    refreshToken: string;
    expiresAt: string;
  };
}): void {
  try {
    // Validate required fields
    if (!data || !data.user || !data.authentication) {
      throw new Error('Invalid session data');
    }

    const now = new Date().toISOString();

    this.currentSession = {
      userId: data.user.id,
      email: data.user.email,
      name: data.user.name || 'User',
      role: data.user.role,
      accessToken: data.authentication.accessToken,
      refreshToken: data.authentication.refreshToken || null,
      expiresAt: data.authentication.expiresAt,
      createdAt: now,
      lastUsed: now,
    };

    // Write to session.json file
    const sessionDir = path.dirname(this.sessionFilePath);
    if (!fs.existsSync(sessionDir)) {
      fs.mkdirSync(sessionDir, { recursive: true });
    }

    fs.writeFileSync(
      this.sessionFilePath,
      JSON.stringify(this.currentSession, null, 2),
      'utf8'
    );

    console.log('✅ Session saved to:', this.sessionFilePath);
  } catch (error) {
    console.error('❌ Failed to save session:', error);
    throw error;
  }
}
```

**Session File Location:**
```
{userData}/config/session.json

File Contents:
{
  "userId": "usr_123abc",
  "email": "john@example.com",
  "name": "John Doe",
  "role": "user",
  "accessToken": "eyJhbGciOiJIUzI1NiIs...",
  "refreshToken": "ref_token_xyz",
  "expiresAt": "2026-03-27T10:30:00Z",
  "createdAt": "2026-02-27T10:30:00Z",
  "lastUsed": "2026-02-27T10:30:00Z"
}
```

---

### 5️⃣ RESPONSE BACK TO FRONTEND

**File:** [`nexus-frontend/src/pages/auth/Login.tsx`](nexus-frontend/src/pages/auth/Login.tsx#L50-L120)

```typescript
const result = await (window as any).electronAPI.backend.login({
  email: formData.email,
  password: formData.password,
});

if (result.success && result.data) {
  const apiData = result.data?.data || result.data;

  if (apiData?.user && apiData?.authentication) {
    const userId = apiData.user.id || apiData.user._id;
    const userName = apiData.user.name;
    const userEmail = apiData.user.email;

    console.log('📥 Login successful for:', userEmail);

    // Check if user exists in permanent tables
    const existsResult = await (window as any).electronAPI.user.checkExists(userId);

    if (existsResult.success && existsResult.exists) {
      // ✅ Returning user - Update permanent tables
      const updateData = {
        userId: userId,
        name: userName,
        email: userEmail,
        role: apiData.user.role || 'user',
        status: apiData.user.status || 'active',
        subscription: apiData.subscription || {},
        authentication: {
          sessionToken: apiData.authentication.sessionToken,
          refreshToken: apiData.authentication.refreshToken,
          expiresAt: apiData.authentication.expiresAt,
        },
      };

      await (window as any).electronAPI.user.updatePermanent(updateData);
      console.log('✅ Permanent tables updated');

      // Save session and redirect
      await (window as any).electronAPI.session.save({
        userId: userId,
        email: userEmail,
        name: userName,
        role: apiData.user.role || 'user',
        subscriptionStatus: apiData.subscription?.status || 'trial',
      });

      toast({ title: 'Welcome back!', description: `Logged in as ${userEmail}` });
      navigate('/');
    } else {
      // ❌ New user or error - Proceed to onboarding
      const setupResult = await (window as any).electronAPI.user.storeCache(apiData);
      navigate('/onboarding');
    }
  }
}
```

---

## Registration Flow (Complete)

### 1️⃣ USER SUBMITS REGISTRATION FORM

**File:** [`nexus-frontend/src/pages/auth/Register.tsx`](nexus-frontend/src/pages/auth/Register.tsx)

```typescript
const handleRegister = async (e: React.FormEvent) => {
  e.preventDefault();
  
  const userData = {
    name: formData.name,
    email: formData.email,
    password: formData.password,
    consent: {
      termsAccepted: formData.termsAccepted,
      termsAcceptedAt: new Date().toISOString(),
      termsVersion: 'v1'
    }
  };
  
  // Call smartAuth.register (which routes to IPC or REST)
  await smartAuth.register(userData);
};
```

**Form Data:**
```json
{
  "name": "John Doe",
  "email": "john@example.com",
  "password": "securePassword123",
  "consent": {
    "termsAccepted": true,
    "termsAcceptedAt": "2026-02-27T10:00:00Z",
    "termsVersion": "v1"
  }
}
```

---

### 2️⃣ SMART AUTH ROUTES TO IPC

**File:** [`nexus-frontend/src/services/smartAuth.service.ts`](nexus-frontend/src/services/smartAuth.service.ts#L60-L90)

```typescript
export async function register(userData: { name: string; email: string; password: string }) {
  if (isElectron()) {
    // Call IPC handler
    const result = await (window as any).electronAPI!.auth.register(userData);
    if (!result.success) {
      throw new Error(result.error || 'Registration failed');
    }
    
    // Store auth data
    if (result.data.token) {
      localStorage.setItem('authToken', result.data.token);
    }
    if (result.data.user) {
      localStorage.setItem('authProfile', JSON.stringify({ user: result.data.user }));
    }
    
    return result.data;
  } else {
    return authService.register(userData);
  }
}
```

---

### 3️⃣ BACKEND HANDLER - CLOUD API REGISTRATION

**File:** [`nexus-electron/src/ipc/backend.handlers.ts`](nexus-electron/src/ipc/backend.handlers.ts#L65-L130)

```typescript
ipcMain.handle('backend:register', async (_event, userData) => {
  try {
    console.log('📝 Registering user:', userData.email);
    console.log('🔍 Consent data included:', !!userData.consent);

    // Build payload with consent
    const payload: any = {
      name: userData.name,
      email: userData.email,
      password: userData.password,
    };

    if (userData.consent) {
      payload.consent = {
        termsAccepted: userData.consent.termsAccepted,
        termsAcceptedAt: userData.consent.termsAcceptedAt || new Date().toISOString(),
        termsVersion: userData.consent.termsVersion || 'v1'
      };
      console.log('✅ Consent attached to payload');
    }
    
    // Cloud API call
    const response = await api.post('/auth/register', payload);

    console.log('✅ Registration successful');
    console.log('Response:', response.data);

    return {
      success: true,
      data: response.data.data,
    };
  } catch (error: any) {
    console.error('❌ Registration failed:', error.response?.data || error.message);
    
    return {
      success: false,
      error: error.response?.data?.error || { 
        message: error.message || 'Registration failed',
        code: 'UNKNOWN_ERROR'
      },
    };
  }
});
```

**Cloud API Response:**
```json
{
  "status": "success",
  "data": {
    "data": {
      "user": {
        "id": "usr_newuser",
        "name": "John Doe",
        "email": "john@example.com",
        "role": "user",
        "status": "active"
      },
      "authentication": {
        "sessionToken": "eyJhbGciOiJIUzI1NiIs...",
        "refreshToken": "ref_token_abc",
        "expiresAt": "2026-03-27T10:30:00Z"
      },
      "subscription": {
        "planId": "plan_free",
        "planName": "Free",
        "status": "active",
        "price_monthly": 0
      }
    }
  }
}
```

---

### 4️⃣ AUTH HANDLER - MULTI-STEP REGISTRATION FLOW

**File:** [`nexus-electron/src/ipc/auth.handlers.ts`](nexus-electron/src/ipc/auth.handlers.ts#L280-L350)

#### Step 1: Cloud Registration

```typescript
ipcMain.handle('auth:register', async (event, userData) => {
  try {
    console.log(`[Auth] Registration attempt for: ${userData.email}`);

    // Step 1: Try cloud backend registration first
    let cloudUser = null;
    let cloudAuth = null;
    
    try {
      const cloudResponse = await backendManager.handleAuth('register', userData);
      if (cloudResponse.success) {
        cloudUser = cloudResponse.data?.user;
        cloudAuth = cloudResponse.data?.authentication;
        console.log('[Auth] Cloud registration successful');
      }
    } catch (cloudError) {
      console.warn('[Auth] Cloud registration failed, proceeding with local:', cloudError);
    }

    // ... continue to next steps
```

#### Step 2: Register New User in Master Database

```typescript
    // Step 2: Register new user in local master database
    const userAccount = await userDbManager.registerUser(
      userData.name,
      userData.email,
      userData.password
    );
    // Returns: { id, email, name, db_filename }
```

**File:** [`nexus-electron/src/services/UserDatabaseManager.ts`](nexus-electron/src/services/UserDatabaseManager.ts#L200-L300)

```typescript
async registerUser(name: string, email: string, password: string): Promise<UserAccount> {
  // 1. Check if user already exists
  const existingUser = this.getMasterDbUser(email);
  if (existingUser) {
    throw new Error('User already registered with this email.');
  }

  // 2. Generate unique user ID
  const userId = `usr_${uuidv4().substring(0, 8)}`;

  // 3. Hash password
  const passwordHash = this.hashPassword(password);

  // 4. Generate unique database filename
  const dbFilename = `nexus-${userId}.db`;
  const dbPath = path.join(this.dbDirectory, dbFilename);

  // 5. Create new user's database file (empty, migrations will run)
  fs.writeFileSync(dbPath, '');

  // 6. Insert user account in master database
  const stmt = this.masterDb.prepare(`
    INSERT INTO user_accounts (
      id, name, email, password_hash, db_filename,
      avatar_path, is_active, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  stmt.run(
    userId,
    name,
    email,
    passwordHash,
    dbFilename,
    null,
    1,
    Date.now()
  );

  console.log('✅ User registered in master database:', email);

  return {
    id: userId,
    email: email,
    name: name,
    db_filename: dbFilename
  };
}
```

#### Step 3: Auto-Login New User

```typescript
    // Step 3: Automatically login the new user
    const session = await userDbManager.loginUser(userData.email, userData.password);
```

#### Step 4: Switch to New User's Database

```typescript
    // Step 4: Switch to new user's database
    await DatabaseConnection.initialize(session.dbPath);
    console.log(`[Auth] Created and switched to new user database: ${session.dbFilename}`);
```

#### Step 5: Re-initialize LocalBackendManager

```typescript
    // Step 5: Re-initialize LocalBackendManager with new database
    await backendManager.initialize();
```

#### Step 6: Initialize FREE Tier Entitlements

```typescript
    // Step 6: Initialize FREE tier entitlements for new user
    console.log('[Auth] 🟢 Initializing FREE tier entitlements...');
    const subscriptionRepo = SubscriptionRepository.getInstance();
    subscriptionRepo.initializeFreeTierEntitlements(userAccount.id);
    console.log('[Auth] ✅ FREE tier entitlements initialized');
```

#### Step 7: Store Cloud Tokens

```typescript
    // Step 7: Store cloud authentication tokens (if available)
    if (cloudAuth) {
      (backendManager as any).storedAuthToken = cloudAuth.sessionToken;
      (backendManager as any).storedAuthProfile = {
        user: cloudUser,
        authentication: cloudAuth
      };
    }
```

#### Step 8: Return Success Response

```typescript
    return {
      success: true,
      data: {
        user: cloudUser || {
          id: userAccount.id,
          email: userAccount.email,
          name: userAccount.name
        },
        authentication: cloudAuth || {
          sessionToken: `local_${userAccount.id}`,
          tokenType: 'Local',
          message: 'Offline mode - using local authentication'
        },
        local: {
          dbPath: session.dbPath,
          dbFilename: session.dbFilename
        },
        message: cloudAuth ? 'Registration successful (Online)' : 'Registration successful (Offline)'
      }
    };
```

---

### 5️⃣ RESPONSE PROCESSING & ONBOARDING

**File:** [`nexus-frontend/src/pages/auth/Register.tsx`](nexus-frontend/src/pages/auth/Register.tsx)

```typescript
if (result.success && result.data) {
  const apiData = result.data;

  console.log('✅ Registration successful');
  console.log('New user ID:', apiData.user.id);

  // Store temp user data in cache (for onboarding flow)
  await (window as any).electronAPI.user.storeCache({
    userId: apiData.user.id,
    name: apiData.user.name,
    email: apiData.user.email,
    role: apiData.user.role || 'user',
    subscription: apiData.subscription || {},
    authentication: apiData.authentication
  });

  // Redirect to onboarding
  navigate('/onboarding', { state: { userId: apiData.user.id } });
}
```

---

## Data Format Transformations

### Cloud API Response → Local Database Storage

```
CLOUD RESPONSE (snake_case, nested)
├── user { id, name, email, role, status }
├── authentication { sessionToken, refreshToken, expiresAt }
├── subscription { planId, planName, status, price, features }
└── entitlements { capabilities, limits, resources, ... }

                    ↓ Transform in auth.handlers.ts ↓

LOCAL DATABASE STORAGE (tailored for SQLite)
├── user_profile { id, name, email, role, status }
├── license_details { user_id, plan_id, plan_name, entitlement (JSON), ... }
├── user_entitlements { user_id, capabilities (JSON), limits (JSON), ... }
└── session.json { userId, accessToken, refreshToken, ... }
```

### Field Name Mapping

| Cloud Response | DBTable | Column | Format | Notes |
|---|---|---|---|---|
| `user.id` | user_profile | id | TEXT | Primary key |
| `user.name` | user_profile | name | TEXT | |
| `user.email` | user_profile | email | TEXT | Unique |
| `user.role` | user_profile | role | TEXT | 'user', 'admin' |
| `user.status` | user_profile | status | TEXT | 'active', 'suspended' |
| `subscription.planId` | license_details | plan_id | TEXT | |
| `subscription.planName` | license_details | plan_name | TEXT | |
| `subscription.price` | license_details | price | INTEGER | Stored as cents |
| `subscription.entitlements` | license_details | entitlement | JSON | Full object |
| `authentication.sessionToken` | session.json | accessToken | TEXT | Bearer token |
| `authentication.refreshToken` | session.json | refreshToken | TEXT | For token refresh |
| `authentication.expiresAt` | session.json | expiresAt | ISO String | Expiration time |

### JSON Fields Stored in Database

**license_details.entitlement:**
```json
{
  "capabilities": {
    "chat": true,
    "compare": false,
    "fileUpload": true,
    "webSearch": false
  },
  "limits": {
    "messages_per_day": 100,
    "file_size_mb": 50,
    "concurrent_chats": 5
  },
  "resources": {
    "maxTokens": 8000,
    "supportedModels": ["gpt4", "claude3"],
    "customKnowledgeBase": true
  },
  "deployment": {
    "offlineOnly": false,
    "cloudSync": true
  },
  "support": {
    "email": true,
    "chat": true,
    "priority": true
  },
  "valid_until": "2026-12-31T23:59:59Z",
  "offline_allowed": true
}
```

**user_entitlements.capabilities:**
```json
{
  "chat": true,
  "compare": false,
  "fileUpload": true,
  "webSearch": false,
  "customModels": true
}
```

---

## File Responsibility Map

### Frontend Layer

| File Path | Responsibility | Key Functions |
|-----------|---|---|
| [`nexus-frontend/src/pages/auth/Login.tsx`](nexus-frontend/src/pages/auth/Login.tsx) | Form input, validation, IPC call initiation | `handleSubmit()`, form state |
| [`nexus-frontend/src/pages/auth/Register.tsx`](nexus-frontend/src/pages/auth/Register.tsx) | New user registration form, consent handling | `handleRegister()`, consent checkbox |
| [`nexus-frontend/src/services/smartAuth.service.ts`](nexus-frontend/src/services/smartAuth.service.ts) | Routing logic (Electron IPC vs REST) | `isElectron()`, `login()`, `register()` |
| [`nexus-frontend/src/providers/AuthProvider.tsx`](nexus-frontend/src/providers/AuthProvider.tsx) | Auth context, user loading, state management | `refreshUser()`, `useAuth()` hook |
| [`nexus-frontend/src/services/auth.ts`](nexus-frontend/src/services/auth.ts) | localStorage token management, REST API fallback | `setAuthToken()`, `getAuthToken()`, `login()` (REST) |

### Backend IPC & Handlers

| File Path | Responsibility | Key Functions |
|-----------|---|---|
| [`nexus-electron/src/ipc/backend.handlers.ts`](nexus-electron/src/ipc/backend.handlers.ts) | Cloud API calls (login/register) | `backend:login`, `backend:register` |
| [`nexus-electron/src/ipc/auth.handlers.ts`](nexus-electron/src/ipc/auth.handlers.ts) | Multi-step auth flow (cloud + local) | `auth:login`, `auth:register` (8-step flow) |
| [`nexus-electron/src/ipc/user.handlers.ts`](nexus-electron/src/ipc/user.handlers.ts) | User data caching & permanent table migration | `user:checkExists`, `user:storeCache`, `user:updatePermanent` |
| [`nexus-electron/src/ipc/session.handlers.ts`](nexus-electron/src/ipc/session.handlers.ts) | Session save/load/clear | `session:save`, `session:load`, `session:clear` |

### Services & Managers

| File Path | Responsibility | Key Functions |
|-----------|---|---|
| [`nexus-electron/src/services/UserDatabaseManager.ts`](nexus-electron/src/services/UserDatabaseManager.ts) | User account creation, master DB management | `registerUser()`, `loginUser()` |
| [`nexus-electron/src/services/SessionManager.ts`](nexus-electron/src/services/SessionManager.ts) | Session persistence to file | `saveSession()`, `loadSession()`, `clearSession()` |
| [`nexus-electron/src/services/LocalBackendManager.ts`](nexus-electron/src/services/LocalBackendManager.ts) | Cloud API communication layer | `handleAuth()`, `handleLogin()`, `initialize()` |

### Database Layer

| File Path | Responsibility |
|-----------|---|
| [`nexus-electron/src/database/connection.ts`](nexus-electron/src/database/connection.ts) | Database initialization, migration runner |
| [`nexus-electron/src/database/repositories/UserProfileRepository.ts`](nexus-electron/src/database/repositories/UserProfileRepository.ts) | user_profile table CRUD |
| [`nexus-electron/src/database/repositories/SubscriptionRepository.ts`](nexus-electron/src/database/repositories/SubscriptionRepository.ts) | license_details, user_entitlements CRUD |
| [`nexus-electron/src/database/migrations/`](nexus-electron/src/database/migrations/) | SQL schema files (001_*.sql, 002_*.sql, etc.) |

---

## Database Tables & Storage

### Master Database (user-accounts.db)

**Location:** `{userData}/db/user-accounts.db`

**Table: user_accounts**
```sql
CREATE TABLE user_accounts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  db_filename TEXT NOT NULL,
  avatar_path TEXT,
  is_active INTEGER DEFAULT 1,
  last_login INTEGER,
  created_at INTEGER NOT NULL
);
```

---

### User Database (nexus-{userId}.db)

**Location:** `{userData}/db/nexus-usr_123abc.db`

**Table: user_profile**
```sql
CREATE TABLE user_profile (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT,
  bio TEXT,
  avatar_path TEXT,
  tags TEXT,  -- JSON array
  preferences TEXT,  -- JSON object
  created_at INTEGER,
  updated_at INTEGER
);

-- Example insertion after login:
INSERT INTO user_profile VALUES (
  'usr_123abc',
  'John Doe',
  'john@example.com',
  'Software developer',
  '/avatars/john.jpg',
  '["python","javascript"]',
  '{"theme":"dark","language":"en"}',
  1708867200000,
  1708867200000
);
```

**Table: license_details**
```sql
CREATE TABLE license_details (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  status TEXT,  -- 'active', 'expired', 'suspended'
  plan_id TEXT,
  plan_name TEXT,
  plan_slug TEXT,
  price INTEGER,  -- in cents
  currency TEXT,
  billing_period TEXT,  -- 'monthly', 'annual'
  entitlement TEXT,  -- JSON with capabilities, limits, resources
  features TEXT,  -- JSON array of features
  seats INTEGER,
  created_at INTEGER,
  updated_at INTEGER,
  FOREIGN KEY (user_id) REFERENCES user_profile(id)
);

-- Example PAID plan insertion:
INSERT INTO license_details VALUES (
  'lic_usr_123abc_1708867200000',
  'usr_123abc',
  'active',
  'plan_premium_123',
  'Premium',
  'premium',
  99900,  -- ₹999 stored as paise
  'INR',
  'monthly',
  '{"capabilities":{"chat":true,"compare":true},"limits":{"daily":100},...}',
  '["model1","model2","compare"]',
  1,
  1708867200000,
  1708867200000
);

-- Example FREE plan insertion:
INSERT INTO license_details VALUES (
  'lic_free_usr_456def_1708867200000',
  'usr_456def',
  'active',
  'plan_free',
  'Free',
  'free',
  0,
  'INR',
  'monthly',
  '{"capabilities":{"chat":true,"compare":false},"limits":{"daily":50},...}',
  '["model1"]',
  1,
  1708867200000,
  1708867200000
);
```

**Table: user_entitlements**
```sql
CREATE TABLE user_entitlements (
  user_id TEXT PRIMARY KEY,
  plan_id TEXT,
  plan_name TEXT,
  capabilities TEXT,  -- JSON object
  limits TEXT,  -- JSON object
  resources TEXT,  -- JSON object
  deployment TEXT,  -- JSON object
  support TEXT,  -- JSON object
  valid_until INTEGER,  -- timestamp or null
  offline_allowed INTEGER,  -- 1 or 0
  synced_at INTEGER,
  updated_at INTEGER,
  FOREIGN KEY (user_id) REFERENCES user_profile(id)
);

-- Example:
INSERT INTO user_entitlements VALUES (
  'usr_123abc',
  'plan_premium_123',
  'Premium',
  '{"chat":true,"compare":true,"fileUpload":true,...}',
  '{"messages_per_day":100,"file_size_mb":50,...}',
  '{"maxTokens":8000,"supportedModels":["gpt4","claude3"],...}',
  '{"offlineOnly":false,"cloudSync":true}',
  '{"email":true,"chat":true,"priority":true}',
  1735689600000,  -- 2025-01-01 (or null for free tier)
  1,
  1708867200000,
  1708867200000
);
```

---

### Session File

**Location:** `{userData}/config/session.json`

```json
{
  "userId": "usr_123abc",
  "email": "john@example.com",
  "name": "John Doe",
  "role": "user",
  "subscriptionStatus": "active",
  "planId": "plan_premium_123",
  "planName": "Premium",
  "validUntil": "2026-12-31T23:59:59Z",
  "stripeCustomerId": null,
  "stripeSubscriptionId": null,
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "refreshToken": "ref_token_xyz_abcdef",
  "expiresAt": "2026-03-27T10:30:00Z",
  "createdAt": "2026-02-27T10:30:00Z",
  "lastUsed": "2026-02-27T10:30:00Z"
}
```

---

## Cache vs Permanent Storage

### Temporary Cache (During Onboarding)

**Table: user_profile_cache** (in user-specific database)

Used during registration/onboarding BEFORE user completes setup.

```sql
CREATE TABLE user_profile_cache (
  id TEXT PRIMARY KEY,
  local_user_id TEXT NOT NULL,
  cloud_user_id TEXT,  -- NULL until cloud registration completes
  name TEXT,
  email TEXT,
  role TEXT,
  status TEXT,
  subscription_data TEXT,  -- JSON
  authentication_data TEXT,  -- JSON
  entitlements_data TEXT,  -- JSON
  created_at INTEGER,
  updated_at INTEGER
);
```

**When Cache is Used:**
1. New user registers → data stored in cache
2. User completes onboarding (picks models, sets preferences)
3. Onboarding handler migrates cache → permanent tables (user_profile, license_details, etc.)

---

### Permanent Storage (After Onboarding)

**Tables: user_profile, license_details, user_entitlements**

Used after onboarding completes. Data persists across sessions.

**Migration Flow:**
```
Registration Request
  ↓
auth:register IPC handler
  ├─ Creates user in master DB
  ├─ Creates user's database file
  ├─ Stores in user_profile_cache (temp)
  ↓
Onboarding Page
  ├─ user:storeCache IPC call
  ├─ Stores additional data in cache
  ↓
onboarding:complete IPC call
  ├─ Reads entire cache
  ├─ Inserts into user_profile (permanent)
  ├─ Inserts into license_details (permanent)
  ├─ Inserts into user_entitlements (permanent)
  ├─ Clears user_profile_cache
  ↓
Redirect to Chat
```

---

## Complete Example: Login Response Processing

### Step-by-Step with Real Data

#### 1. User submits form
```
Input:
  email: "john@example.com"
  password: "securePassword123"
```

#### 2. Smart Auth routes to Electron IPC
```typescript
// smartAuth.service.ts
isElectron() → true
Call: window.electronAPI.auth.login(credentials)
```

#### 3. Backend handler calls cloud API
```
API Request:
  POST https://api.nexusai.com/auth/login
  Body: { email: "john@example.com", password: "securePassword123" }
```

#### 4. Cloud API returns response
```json
{
  "status": "success",
  "data": {
    "data": {
      "user": {
        "id": "usr_630a1e2b",
        "name": "John Doe",
        "email": "john@example.com",
        "role": "user",
        "status": "active"
      },
      "authentication": {
        "sessionToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VyX2lkIjoicN...",
        "refreshToken": "ref_95f8c2d4a94e8f7c",
        "expiresAt": "2026-03-27T10:30:00Z",
        "tokenType": "Bearer"
      },
      "subscription": {
        "planId": "plan_premium_456",
        "planName": "Premium",
        "status": "active",
        "price_monthly": 999,
        "currency": "INR",
        "features": ["chat", "compare", "fileUpload"],
        "billing_period": "monthly"
      },
      "entitlements": {
        "capabilities": {
          "chat": true,
          "compare": true,
          "fileUpload": true,
          "webSearch": false,
          "customModels": false
        },
        "limits": {
          "messages_per_day": 100,
          "file_size_mb": 50,
          "concurrent_chats": 5
        },
        "resources": {
          "maxTokens": 8000,
          "supportedModels": ["mistral", "llama2"],
          "customKnowledgeBase": false
        },
        "valid_until": "2026-12-31T23:59:59Z",
        "offline_allowed": true
      }
    }
  }
}
```

#### 5. Auth handler processes response

**File:** `auth.handlers.ts` (Step 2 onwards)

```
a) loginUser() from master DB
   ✅ Found user "john@example.com"
   ✅ Password verified
   → Returns: { userId: "usr_630a1e2b", userEmail: "john@example.com", ... }

b) Initialize user database
   ✅ Loads nexus-usr_630a1e2b.db
   ✅ Runs migrations
   → Ready for data storage

c) Check plan type
   price_monthly = 999 (NOT 0)
   → PAID PLAN detected

d) Store entitlements
   Insert into license_details:
     user_id: "usr_630a1e2b"
     plan_id: "plan_premium_456"
     plan_name: "Premium"
     entitlement: <JSON serialized>
   
   Insert into user_entitlements:
     user_id: "usr_630a1e2b"
     capabilities: "{"chat":true,"compare":true,...}"
     limits: "{"messages_per_day":100,...}"

e) Save session
   Write to session.json:
     {
       "userId": "usr_630a1e2b",
       "email": "john@example.com",
       "accessToken": "eyJhbGciOi...",
       "refreshToken": "ref_95f8c2d4a94e8f7c",
       "expiresAt": "2026-03-27T10:30:00Z"
     }
```

#### 6. Response sent to frontend
```json
{
  "success": true,
  "data": {
    "user": { "id": "usr_630a1e2b", "name": "John Doe", ... },
    "authentication": { "sessionToken": "...", ... },
    "subscription": { "planName": "Premium", ... }
  }
}
```

#### 7. Frontend processes response
```typescript
// Login.tsx
const result = await electronAPI.backend.login(credentials);
// result.success = true

// Check if user exists in permanent tables
const exists = await electronAPI.user.checkExists("usr_630a1e2b");
// exists = true (because license_details was just created)

// Update permanent tables with fresh data
await electronAPI.user.updatePermanent({
  userId: "usr_630a1e2b",
  name: "John Doe",
  email: "john@example.com",
  subscription: { planName: "Premium", ... }
});

// Save session to Electron
await electronAPI.session.save({
  userId: "usr_630a1e2b",
  email: "john@example.com",
  name: "John Doe"
});

// Redirect
navigate('/');  // ✅ Dashboard
```

#### 8. Database state after login
```
user-accounts.db (Master):
  user_accounts table:
    id: "usr_630a1e2b"
    email: "john@example.com"
    name: "John Doe"
    last_login: 1708951200000 (updated)

nexus-usr_630a1e2b.db (User DB):
  user_profile table:
    id: "usr_630a1e2b"
    name: "John Doe"
    email: "john@example.com"
    
  license_details table:
    user_id: "usr_630a1e2b"
    plan_name: "Premium"
    plan_id: "plan_premium_456"
    price: 99900 (paise)
    entitlement: <JSON>
    
  user_entitlements table:
    user_id: "usr_630a1e2b"
    plan_name: "Premium"
    capabilities: <JSON>
    limits: <JSON>

config/session.json:
  userId: "usr_630a1e2b"
  accessToken: "eyJhbGciOi..."
  expiresAt: "2026-03-27T10:30:00Z"
```

---

## Complete Example: Registration Response Processing

### Step-by-Step with Real Data

#### 1. User submits registration form
```json
{
  "name": "Jane Smith",
  "email": "jane@example.com",
  "password": "NewSecurePass123",
  "consent": {
    "termsAccepted": true,
    "termsAcceptedAt": "2026-02-27T10:00:00Z",
    "termsVersion": "v1"
  }
}
```

#### 2. Backend handler calls cloud API
```
API Request:
  POST https://api.nexusai.com/auth/register
  Body: { name: "Jane Smith", email: "jane@example.com", password: "...", consent: {...} }
```

#### 3. Cloud API returns response
```json
{
  "status": "success",
  "data": {
    "data": {
      "user": {
        "id": "usr_new987xyz",
        "name": "Jane Smith",
        "email": "jane@example.com",
        "role": "user",
        "status": "active"
      },
      "authentication": {
        "sessionToken": "eyJhbGciOiJIUzI1NiIsInR5cCI...",
        "refreshToken": "ref_new987xyz",
        "expiresAt": "2026-03-27T10:30:00Z"
      },
      "subscription": {
        "planId": "plan_free",
        "planName": "Free",
        "status": "active",
        "price_monthly": 0,
        "currency": "INR"
      }
    }
  }
}
```

#### 4. Auth handler steps

```
a) Register in master DB (UserDatabaseManager)
   ✅ Check: email not exists
   ✅ Create: userId = "usr_new987xyz"
   ✅ Hash: password → password_hash
   ✅ Insert user_accounts row
   ✅ Create: nexus-usr_new987xyz.db file

b) Auto-login
   ✅ Verify password hash
   → Returns session object

c) Initialize user database
   ✅ Load nexus-usr_new987xyz.db
   ✅ Run migrations (001, 002, 003, 004)
   → Tables created: conversations, messages, user_profile, license_details, etc.

d) Initialize FREE tier (SubscriptionRepository)
   ✅ Plan is FREE (price = 0)
   ✅ Set entitlements to predefined FREE tier
   ✅ Insert into license_details:
     user_id: "usr_new987xyz"
     plan_id: "plan_free"
     plan_name: "Free"
     entitlement: <FREE tier JSON>
   
   ✅ Insert into user_entitlements with FREE capabilities

e) Save session
   Write session.json with tokens
```

#### 5. Response sent to frontend
```json
{
  "success": true,
  "data": {
    "user": { "id": "usr_new987xyz", "name": "Jane Smith", ... },
    "authentication": { "sessionToken": "...", ... },
    "local": { "dbPath": "...", "dbFilename": "nexus-usr_new987xyz.db" },
    "message": "Registration successful (Online)"
  }
}
```

#### 6. Frontend processes response
```typescript
// Register.tsx
const result = await smartAuth.register(userData);
// result.success = true

// Store in cache for onboarding
await electronAPI.user.storeCache({
  userId: "usr_new987xyz",
  name: "Jane Smith",
  email: "jane@example.com",
  subscription: { planName: "Free" },
  authentication: { sessionToken: "..." }
});

// Redirect to onboarding
navigate('/onboarding', { state: { userId: "usr_new987xyz" } });
```

#### 7. Database state after registration
```
user-accounts.db (Master):
  user_accounts table:
    NEW ROW:
      id: "usr_new987xyz"
      name: "Jane Smith"
      email: "jane@example.com"
      password_hash: "hashed_value"
      db_filename: "nexus-usr_new987xyz.db"
      created_at: 1708951200000

nexus-usr_new987xyz.db (User DB - NEW):
  user_profile table:
    (empty, will be filled during onboarding)
  
  license_details table:
    user_id: "usr_new987xyz"
    plan_id: "plan_free"
    plan_name: "Free"
    price: 0
    entitlement: <FREE TIER JSON>
    status: "active"
    
  user_entitlements table:
    user_id: "usr_new987xyz"
    plan_name: "Free"
    capabilities: {"chat":true,"compare":false,...}
    limits: {"messages_per_day":50,...}
    offline_allowed: 1

  user_profile_cache table:
    local_user_id: "usr_new987xyz"
    cloud_user_id: "usr_new987xyz"
    name: "Jane Smith"
    email: "jane@example.com"
    subscription_data: <JSON>
    (Will be migrated to user_profile after onboarding)
```

#### 8. Onboarding Flow
User progresses through onboarding:
- Step 1: Model selection
- Step 2: Preferences setup
- Step 3: Profile completion

```typescript
// onboarding:complete IPC call
const finalizeResult = await electronAPI.onboarding.complete({
  userId: "usr_new987xyz",
  preferences: { theme: "dark", language: "en" },
  selectedModels: ["mistral", "llama2"],
  // ... other setup data
});

// IPC handler migrates cache to permanent tables
// user_profile_cache → user_profile
// user_profile_cache → additional fields

// Returns success → User redirected to /
```

---

## Summary: Key Files & Their Roles

### When User Logs In:

1. **Frontend** → `Login.tsx` captures form
2. **Routing** → `smartAuth.service.ts` detects Electron
3. **Cloud API** → `backend.handlers.ts` calls `/auth/login`
4. **Auth Flow** → `auth.handlers.ts` executes 7-step flow:
   - Cloud authentication
   - Master DB user lookup
   - User DB initialization
   - Entitlements processing
   - Session saving
5. **Persistence** → Multiple repositories update:
   - `UserProfileRepository` (user_profile)
   - `SubscriptionRepository` (license_details, user_entitlements)
   - `SessionManager` (session.json)
6. **Response** → Frontend redirects to dashboard

### When User Registers:

1. **Frontend** → `Register.tsx` captures form + consent
2. **Cloud API** → `backend.handlers.ts` calls `/auth/register`
3. **Auth Flow** → `auth.handlers.ts` executes 8-step flow:
   - Cloud registration
   - Master DB user creation
   - User DB creation
   - Auto-login
   - FREE tier initialization
4. **Persistence** → Repositories initialize:
   - `user_accounts` in master DB
   - `license_details` with FREE tier
   - `user_entitlements` with FREE capabilities
5. **Response** → Frontend redirects to onboarding

---

## References

- Architecture: [copilot-instructions.md](../../.github/copilot-instructions.md)
- Entitlements: License management, plan types, capabilities
- Session: Token-based authentication with persistence
- Database: User isolation via separate database files
- IPC: Electron-based multi-process communication

---

**End of Document**

Generated: Feb 27, 2026
