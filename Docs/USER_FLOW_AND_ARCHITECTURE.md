# 🎯 NEXUS - USER FLOW & ARCHITECTURE GUIDE

**Version:** 1.0  
**Last Updated:** November 25, 2025  
**Status:** ✅ Ready for Implementation

---

## 📋 TABLE OF CONTENTS

1. [Overview](#overview)
2. [Current Architecture Analysis](#current-architecture-analysis)
3. [User Journey Flows](#user-journey-flows)
4. [Rules & Policies](#rules--policies)
5. [Implementation Plan](#implementation-plan)
6. [Remaining Tasks](#remaining-tasks)

---

## 🎯 OVERVIEW

### Application Purpose
Nexus is a **desktop-first Electron application** that provides:
- **On-premises AI model execution** (Ollama integration)
- **Multi-user account management** (separate databases per user)
- **Cloud backend synchronization** (optional online features)
- **Complete data privacy** (local-first architecture)

### Core Principles
1. **Desktop-First**: Primary platform is Windows/Mac/Linux desktop
2. **Multi-User Support**: Each user gets isolated database and conversations
3. **Hybrid Architecture**: Cloud authentication + Local data storage
4. **Privacy-Focused**: All sensitive data stays on user's machine
5. **Offline-Capable**: Works without internet (local auth fallback)

---

## 🏗️ CURRENT ARCHITECTURE ANALYSIS

### Technology Stack

#### Backend (Electron Main Process)
```
nexus-electron/
├── src/
│   ├── main.ts                          # Electron entry point
│   ├── database/
│   │   └── connection.ts                # SQLite (sql.js) connection manager
│   ├── services/
│   │   ├── UserDatabaseManager.ts       # ✅ Multi-user database management
│   │   ├── LocalBackendManager.ts       # Cloud API integration
│   │   ├── ConfigManager.ts             # App configuration
│   │   └── StorageManager.ts            # File storage
│   └── ipc/
│       ├── auth.handlers.ts             # ✅ Authentication handlers
│       ├── network.handlers.ts          # ✅ Network connectivity checks
│       ├── backend.handlers.ts          # ✅ Cloud API handlers
│       └── [other handlers]
```

#### Frontend (React + Vite)
```
nexus-frontend/
├── src/
│   ├── App.tsx                          # Main app router
│   ├── pages/
│   │   ├── auth/
│   │   │   ├── Welcome.tsx              # ✅ Landing page
│   │   │   ├── Login.tsx                # ✅ Login page
│   │   │   ├── Register.tsx             # ✅ Registration page
│   │   │   └── PlansPage.tsx            # ✅ Subscription plans
│   │   ├── UserChat.tsx                 # Main chat interface
│   │   ├── Dashboard.tsx                # User dashboard
│   │   └── Profile.tsx                  # User profile
│   ├── components/
│   │   ├── CustomTitleBar.tsx           # ✅ Window controls + status
│   │   └── auth/
│   │       └── [Future: AccountSwitcher]
│   └── hooks/
│       ├── useNetworkStatus.ts          # ✅ Network monitoring
│       └── [other hooks]
```

### Database Architecture

#### Master Database (`user-accounts.db`)
```sql
-- Stores all user accounts registry
CREATE TABLE user_accounts (
  id TEXT PRIMARY KEY,              -- UUID
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,      -- SHA-256 hash for offline auth
  db_filename TEXT UNIQUE NOT NULL, -- e.g., "nexus-user@email.db"
  avatar_path TEXT,
  is_active INTEGER DEFAULT 1,
  last_login INTEGER,
  created_at INTEGER NOT NULL
);

-- Tracks currently logged-in user
CREATE TABLE active_session (
  id INTEGER PRIMARY KEY CHECK (id = 1), -- Always 1 (single session)
  user_id TEXT,
  user_email TEXT,
  user_name TEXT,
  db_filename TEXT,
  session_started INTEGER,
  last_activity INTEGER,
  FOREIGN KEY (user_id) REFERENCES user_accounts(id)
);
```

#### Per-User Databases (`nexus-{email}.db`)
```sql
-- Each user gets their own database with:
- conversations table (chat history)
- messages table (individual messages)
- saved_prompts table (user's saved prompts)
- models table (user's model preferences)
- settings table (user-specific settings)
```

### Authentication Flow

#### Cloud + Local Hybrid Authentication
```
┌─────────────────────────────────────────────────────────────┐
│                    AUTHENTICATION FLOW                       │
└─────────────────────────────────────────────────────────────┘

1. USER REGISTRATION/LOGIN
   ↓
2. TRY CLOUD BACKEND (if online)
   ├── Success → Get JWT token + user profile
   └── Fail → Proceed with local auth only
   ↓
3. CHECK LOCAL MASTER DB
   ├── User exists → Verify local password
   └── User doesn't exist → Register locally
   ↓
4. LOAD USER'S DATABASE
   ├── Switch DatabaseConnection to user's .db file
   └── Initialize LocalBackendManager with new DB
   ↓
5. CREATE SESSION
   ├── Store in active_session table
   └── Return session token
```

---

## 🚀 USER JOURNEY FLOWS

### Flow 1: FIRST-TIME USER (Fresh Installation)

```
┌──────────────────────────────────────────────────────────────┐
│  STEP 1: APP DOWNLOAD & INSTALLATION                         │
└──────────────────────────────────────────────────────────────┘

User downloads: "Nexus-App-Setup-1.0.0.exe" (Windows)
                "Nexus-App-1.0.0.dmg" (Mac)
                "Nexus-App-1.0.0.AppImage" (Linux)

Installation creates:
  %AppData%/Roaming/Nexus/           (Windows)
  ~/Library/Application Support/Nexus/ (Mac)
  ~/.config/Nexus/                    (Linux)

Directory structure:
  ├── db/
  │   └── [empty - will be created on first user]
  ├── config.json
  └── logs/

┌──────────────────────────────────────────────────────────────┐
│  STEP 2: FIRST APP LAUNCH                                     │
└──────────────────────────────────────────────────────────────┘

main.ts initializes:
  ✅ Environment variables (.env)
  ✅ UserDatabaseManager (creates master db if not exists)
  ✅ Checks hasUsers() → Returns false (no users yet)

Frontend loads:
  ✅ App.tsx → BrowserRouter
  ✅ Route: "/" → WelcomePage.tsx

┌──────────────────────────────────────────────────────────────┐
│  STEP 3: WELCOME PAGE                                         │
└──────────────────────────────────────────────────────────────┘

User sees:
  📺 Hero section with Nexus branding
  📺 Key features (Privacy, Governance, Workspace, On-Prem)
  📺 Two main CTAs:
     ┌─────────────────────────────────┐
     │  [Create Account] (Primary)     │
     │  [Sign In] (Secondary)          │
     └─────────────────────────────────┘

Logic:
  - First time: Both buttons available
  - Returning user: Can click "Sign In"

┌──────────────────────────────────────────────────────────────┐
│  STEP 4A: USER CLICKS "CREATE ACCOUNT"                        │
└──────────────────────────────────────────────────────────────┘

Navigate to: /auth/register

RegisterPage.tsx shows:
  📝 Form fields:
     - Name (required)
     - Email (required, validated)
     - Password (required, min 8 chars, complexity check)
     - Confirm Password (must match)
  📝 Checkbox: "I agree to Terms & Privacy Policy"
  📝 Button: [Create Account]

User fills form and submits

┌──────────────────────────────────────────────────────────────┐
│  STEP 5: REGISTRATION PROCESS                                 │
└──────────────────────────────────────────────────────────────┘

Frontend calls:
  window.electronAPI.auth.register({ name, email, password })

Backend (auth.handlers.ts):
  1. Try cloud registration:
     POST http://localhost:3000/api/auth/register
     ├── Success: Get user profile + JWT token
     └── Fail: Continue with local-only registration

  2. UserDatabaseManager.registerUser():
     ├── Check email not already exists
     ├── Generate unique db filename: "nexus-user-at-email-com.db"
     ├── Hash password (SHA-256)
     ├── Insert into user_accounts table
     ├── Create empty user database file
     └── Return user account object

  3. Auto-login new user:
     ├── UserDatabaseManager.loginUser()
     ├── Create session in active_session table
     └── Switch DatabaseConnection to user's db

  4. Initialize user's database schema:
     ├── Create conversations table
     ├── Create messages table
     ├── Create saved_prompts table
     └── Create models table

Success Response:
  {
    success: true,
    data: {
      user: { id, name, email },
      authentication: { sessionToken, tokenType },
      message: "Registration successful"
    }
  }

┌──────────────────────────────────────────────────────────────┐
│  STEP 6: POST-REGISTRATION FLOW                               │
└──────────────────────────────────────────────────────────────┘

Frontend receives success:
  ✅ Store user data in React Context (AuthProvider)
  ✅ Store session token in localStorage
  ✅ Show success toast: "Welcome, {name}!"

Navigate to: /auth/plans (Subscription Selection)

┌──────────────────────────────────────────────────────────────┐
│  STEP 7: PLANS PAGE (SUBSCRIPTION SELECTION)                  │
└──────────────────────────────────────────────────────────────┘

PlansPage.tsx shows:
  📺 Three plan cards:
     ┌──────────────┬──────────────┬──────────────┐
     │ Free Trial   │ Pro Plan     │ Enterprise   │
     │ $0/month     │ $19/month    │ $99/month    │
     │ 14 days      │ Most Popular │ Best Value   │
     └──────────────┴──────────────┴──────────────┘

User selections:
  - Click [Start Free Trial] → No payment required
  - Click [Choose Pro] → Redirect to payment (future)
  - Click [Contact Sales] → Opens email/form

After plan selection:
  ✅ Store plan in local database
  ✅ Create subscription record (if online, sync to cloud)

Navigate to: /onboarding (One-time setup)

┌──────────────────────────────────────────────────────────────┐
│  STEP 8: ONBOARDING PAGE                                      │
└──────────────────────────────────────────────────────────────┘

OnboardingPage.tsx guides user through:

  Step 1: Ollama Installation Check
    ┌─────────────────────────────────────────┐
    │ ⚙️ Checking Ollama installation...      │
    │                                          │
    │ [Ollama not found]                       │
    │ We need Ollama to run AI models locally │
    │                                          │
    │ [Download Ollama] [I already have it]   │
    └─────────────────────────────────────────┘

  Step 2: Model Download
    ┌─────────────────────────────────────────┐
    │ 📥 Recommended Models                    │
    │                                          │
    │ □ Llama 3.1 (8GB) - General purpose     │
    │ □ Mistral (4GB) - Fast & efficient      │
    │ □ CodeLlama (7GB) - Code generation     │
    │                                          │
    │ [Download Selected] [Skip for now]      │
    └─────────────────────────────────────────┘

  Step 3: Preferences
    ┌─────────────────────────────────────────┐
    │ 🎨 Personalize Your Experience           │
    │                                          │
    │ Theme: ● Light ○ Dark ○ System          │
    │ Default Model: [Dropdown]                │
    │ Auto-sync: [Toggle ON]                   │
    │                                          │
    │ [Complete Setup]                         │
    └─────────────────────────────────────────┘

Navigate to: /chat (Main Application)

┌──────────────────────────────────────────────────────────────┐
│  STEP 9: MAIN CHAT INTERFACE                                  │
└──────────────────────────────────────────────────────────────┘

UserChat.tsx:
  ✅ User is logged in
  ✅ Database loaded (nexus-user@email.db)
  ✅ Can start conversations
  ✅ All data saved to user's database

🎉 FIRST-TIME USER FLOW COMPLETE!
```

---

### Flow 2: RETURNING USER (Subsequent Launches)

```
┌──────────────────────────────────────────────────────────────┐
│  STEP 1: APP LAUNCH                                           │
└──────────────────────────────────────────────────────────────┘

main.ts initializes:
  ✅ UserDatabaseManager.initializeMasterDb()
  ✅ Check active_session table:
     SELECT * FROM active_session WHERE id = 1

Case A: Session Exists (User didn't logout)
  ├── Load session: { userId, userEmail, dbFilename }
  ├── Switch to user's database: nexus-{email}.db
  ├── Initialize LocalBackendManager
  └── Frontend: Navigate to /chat (skip login)

Case B: No Session (User logged out)
  ├── Frontend: Show WelcomePage
  └── User must login again

┌──────────────────────────────────────────────────────────────┐
│  STEP 2: LOGIN PAGE (If no active session)                   │
└──────────────────────────────────────────────────────────────┘

LoginPage.tsx:
  📝 Email field
  📝 Password field
  📝 [Remember me] checkbox
  📝 [Forgot password?] link
  📝 [Sign In] button

User submits credentials

Backend (auth.handlers.ts):
  1. Try cloud login (if online):
     POST http://localhost:3000/api/auth/login
     ├── Success: Get JWT token
     └── Fail: Continue with local auth

  2. UserDatabaseManager.loginUser(email, password):
     ├── Find user in user_accounts table
     ├── Verify password hash
     ├── Update last_login timestamp
     ├── Create session in active_session table
     └── Return session object

  3. Switch to user's database
  4. Initialize LocalBackendManager

Success:
  ✅ Navigate to /chat
  ✅ Load conversation history
  ✅ User can resume work

🎉 RETURNING USER FLOW COMPLETE!
```

---

### Flow 3: MULTI-USER SCENARIO (Multiple Users on Same Desktop)

```
┌──────────────────────────────────────────────────────────────┐
│  SCENARIO: Two users share same computer                      │
└──────────────────────────────────────────────────────────────┘

Users:
  👤 Alice (alice@company.com) → nexus-alice-at-company-com.db
  👤 Bob (bob@company.com) → nexus-bob-at-company-com.db

┌──────────────────────────────────────────────────────────────┐
│  STEP 1: ALICE REGISTERS FIRST                                │
└──────────────────────────────────────────────────────────────┘

1. Alice installs app
2. Creates account: alice@company.com
3. Master DB created with Alice's entry:
   user_accounts:
     id: uuid-alice
     email: alice@company.com
     db_filename: nexus-alice-at-company-com.db

4. Alice's database created and initialized
5. Alice works, then logs out

┌──────────────────────────────────────────────────────────────┐
│  STEP 2: BOB REGISTERS ON SAME MACHINE                        │
└──────────────────────────────────────────────────────────────┘

1. Bob opens app (Alice logged out, so Welcome page shows)
2. Bob clicks "Create Account"
3. Registers: bob@company.com
4. Master DB updated:
   user_accounts:
     id: uuid-alice, email: alice@company.com, db_filename: nexus-alice...
     id: uuid-bob, email: bob@company.com, db_filename: nexus-bob...

5. Bob's separate database created: nexus-bob-at-company-com.db
6. Bob logs in automatically after registration

Database Directory:
  %AppData%/Roaming/Nexus/db/
    ├── user-accounts.db                      (Master registry)
    ├── nexus-alice-at-company-com.db     (Alice's data)
    └── nexus-bob-at-company-com.db       (Bob's data)

┌──────────────────────────────────────────────────────────────┐
│  STEP 3: SWITCHING BETWEEN USERS                              │
└──────────────────────────────────────────────────────────────┘

Option A: Manual Logout + Login
  1. Bob clicks [Logout] (in profile menu)
  2. App shows WelcomePage
  3. Alice clicks [Sign In]
  4. Enters her credentials
  5. Backend switches database to Alice's file
  6. Alice sees her conversations

Option B: Account Switcher Component (Future)
  1. User clicks profile picture/menu
  2. Dropdown shows:
     ┌────────────────────────────────┐
     │ 👤 Bob (Current)               │
     │ ──────────────────────────     │
     │ Switch Account:                │
     │ 👤 Alice (alice@company.com)  │
     │ ➕ Add Account                 │
     │ 🚪 Logout                      │
     └────────────────────────────────┘
  3. Click Alice → Shows password prompt
  4. Enter Alice's password
  5. Backend switches database
  6. Alice's workspace loads

Data Isolation:
  ✅ Alice's conversations: Only in her database
  ✅ Bob's conversations: Only in his database
  ✅ No data leakage between users
  ✅ Each user has separate models/settings
```

---

## 📜 RULES & POLICIES

### 1. DATABASE RULES

#### Master Database (`user-accounts.db`)
```
✅ MUST: Only one master database per installation
✅ MUST: Store only authentication data (no conversations)
✅ MUST: Email must be unique (prevents duplicate accounts)
✅ MUST: active_session table can only have 1 row (id=1)
✅ MUST: Password hashes use SHA-256 (consistent hashing)
⛔ NEVER: Store plain-text passwords
⛔ NEVER: Store user conversations in master db
```

#### Per-User Databases
```
✅ MUST: Generate unique filenames (handle conflicts with -2, -3)
✅ MUST: Initialize schema on first creation
✅ MUST: Close previous database before switching users
✅ MUST: All user data (conversations, prompts, settings) stays in their db
⛔ NEVER: Share database files between users
⛔ NEVER: Keep multiple databases open simultaneously
```

### 2. AUTHENTICATION RULES

#### Registration
```
✅ MUST: Validate email format before registration
✅ MUST: Check password strength (min 8 chars, complexity)
✅ MUST: Check email uniqueness in master database
✅ MUST: Hash password before storing (SHA-256)
✅ MUST: Auto-login user after successful registration
✅ SHOULD: Try cloud registration first (if online)
⛔ NEVER: Allow registration with existing email
⛔ NEVER: Store password in localStorage/sessionStorage
```

#### Login
```
✅ MUST: Try cloud authentication first (if online)
✅ MUST: Fallback to local authentication if cloud fails
✅ MUST: Verify password hash matches stored hash
✅ MUST: Update last_login timestamp on success
✅ MUST: Create session in active_session table
✅ MUST: Switch to user's database file
⛔ NEVER: Return password hash to frontend
⛔ NEVER: Allow login with is_active = 0
```

#### Logout
```
✅ MUST: Clear active_session table (DELETE FROM active_session)
✅ MUST: Close user's database connection
✅ MUST: Clear frontend auth state (React Context, localStorage)
✅ SHOULD: Save any pending changes before logout
⛔ NEVER: Delete user's database on logout
⛔ NEVER: Keep session token after logout
```

### 3. ACCOUNT SWITCHING RULES

```
✅ MUST: Logout current user before switching
✅ MUST: Prompt for new user's password (security)
✅ MUST: Close current database before opening new one
✅ MUST: Re-initialize LocalBackendManager with new database
✅ MUST: Clear previous user's React state/context
⛔ NEVER: Switch databases without authentication
⛔ NEVER: Keep previous user's data in memory
```

### 4. ACCOUNT DELETION RULES

```
✅ MUST: Prevent deletion of currently logged-in account
✅ MUST: Show confirmation dialog (with password prompt)
✅ MUST: Delete user record from master database
✅ MUST: Delete user's database file from filesystem
✅ SHOULD: Create backup before deletion (optional feature)
⛔ NEVER: Allow deleting active user
⛔ NEVER: Soft delete (must physically remove files)
```

### 5. FIRST-TIME USER EXPERIENCE RULES

```
✅ MUST: Show WelcomePage on first launch
✅ MUST: Guide through registration/login before app access
✅ MUST: Show onboarding flow for new users
✅ MUST: Check Ollama installation during onboarding
✅ SHOULD: Offer model download recommendations
✅ SHOULD: Allow skipping optional steps
⛔ NEVER: Allow app access without authentication
⛔ NEVER: Auto-create default user (users must register)
```

### 6. NETWORK & CLOUD SYNC RULES

```
✅ MUST: Work offline (local authentication + storage)
✅ MUST: Try cloud sync when online (best effort)
✅ MUST: Handle network failures gracefully
✅ MUST: Show clear online/offline status indicator
✅ SHOULD: Retry failed cloud operations (with exponential backoff)
✅ SHOULD: Cache cloud responses locally
⛔ NEVER: Block app functionality on network failure
⛔ NEVER: Lose local data if cloud sync fails
```

### 7. SECURITY POLICIES

```
✅ MUST: Hash passwords with SHA-256
✅ MUST: Validate all user inputs (XSS, SQL injection prevention)
✅ MUST: Use parameterized queries (no string concatenation in SQL)
✅ MUST: Sanitize email for filename generation
✅ MUST: Store JWT tokens securely (not in localStorage)
✅ SHOULD: Implement session timeout (auto-logout after inactivity)
✅ SHOULD: Encrypt database files at rest (future enhancement)
⛔ NEVER: Trust frontend data without validation
⛔ NEVER: Expose internal database paths to frontend
⛔ NEVER: Log sensitive data (passwords, tokens)
```

### 8. DATA PRIVACY RULES

```
✅ MUST: Keep all conversation data local-first
✅ MUST: Isolate user data in separate database files
✅ MUST: Never share user data between accounts
✅ MUST: Respect user's privacy settings
✅ SHOULD: Allow data export (backup feature)
✅ SHOULD: Implement data retention policies
⛔ NEVER: Send conversation content to cloud without consent
⛔ NEVER: Log user conversations to console
⛔ NEVER: Share database files across network
```

---

## 🛠️ IMPLEMENTATION PLAN

### Phase 1: COMPLETED ✅

**Status:** All core backend functionality implemented

- ✅ UserDatabaseManager service (multi-user support)
- ✅ Master database schema (user_accounts, active_session)
- ✅ Per-user database file generation (unique filenames)
- ✅ Authentication handlers (register, login, logout)
- ✅ Account management (getAllAccounts, switchAccount, deleteAccount, hasUsers)
- ✅ Cloud + Local hybrid authentication
- ✅ Network handlers (simplified, clean implementation)
- ✅ Environment configuration (.env files merged and cleaned)
- ✅ Database switching mechanism
- ✅ Password hashing (SHA-256)

**Files Created/Modified:**
```
✅ nexus-electron/src/services/UserDatabaseManager.ts
✅ nexus-electron/src/ipc/auth.handlers.ts
✅ nexus-electron/src/ipc/network.handlers.ts
✅ nexus-electron/src/ipc/backend.handlers.ts
✅ nexus-electron/src/database/connection.ts
✅ nexus-electron/src/config/paths.ts
✅ nexus-electron/.env (merged with .env.development)
✅ Documentation: MULTI_USER_DATABASE_GUIDE.md
✅ Documentation: CLOUD_LOCAL_AUTH_FLOW.md
```

---

### Phase 2: FRONTEND UI COMPONENTS ⚠️ (In Progress)

**Goal:** Implement user-facing authentication and account management UI

#### 2.1 Update WelcomePage ⚠️
**File:** `nexus-frontend/src/pages/auth/Welcome.tsx`

**Current State:**
- ✅ Static welcome page with branding
- ✅ Two CTAs: "Create Account" and "Sign In"
- ✅ Features showcase

**Required Changes:**
```tsx
// Add logic to check if users exist
useEffect(() => {
  const checkUsers = async () => {
    if (window.electronAPI) {
      const result = await window.electronAPI.auth.hasUsers();
      if (result.success && result.data?.hasUsers) {
        // Show "Sign In" prominently (existing users)
        setHasExistingUsers(true);
      } else {
        // Show "Get Started" prominently (first-time users)
        setHasExistingUsers(false);
      }
    }
  };
  checkUsers();
}, []);

// Conditional rendering:
// If hasExistingUsers: Emphasize "Sign In" button
// If !hasExistingUsers: Emphasize "Create Account" button
```

**Priority:** HIGH  
**Estimated Time:** 2 hours

---

#### 2.2 Create AccountSwitcher Component 🆕
**File:** `nexus-frontend/src/components/auth/AccountSwitcher.tsx`

**Purpose:** Allow users to switch between multiple accounts on same machine

**Design:**
```tsx
// Dropdown component in header/profile menu
<DropdownMenu>
  <DropdownMenuTrigger>
    <Avatar>
      <AvatarImage src={currentUser.avatar} />
      <AvatarFallback>{currentUser.initials}</AvatarFallback>
    </Avatar>
  </DropdownMenuTrigger>
  
  <DropdownMenuContent>
    {/* Current User */}
    <DropdownMenuLabel>
      {currentUser.name}
      <span className="text-xs text-gray-500">{currentUser.email}</span>
    </DropdownMenuLabel>
    
    <DropdownMenuSeparator />
    
    {/* Other Accounts */}
    <DropdownMenuLabel>Switch Account</DropdownMenuLabel>
    {otherAccounts.map(account => (
      <DropdownMenuItem onClick={() => handleSwitchAccount(account)}>
        <Avatar size="sm">
          <AvatarFallback>{account.initials}</AvatarFallback>
        </Avatar>
        <div>
          <p>{account.name}</p>
          <p className="text-xs text-gray-500">{account.email}</p>
        </div>
      </DropdownMenuItem>
    ))}
    
    <DropdownMenuSeparator />
    
    <DropdownMenuItem onClick={() => navigate('/auth/register')}>
      <PlusCircle className="w-4 h-4 mr-2" />
      Add Account
    </DropdownMenuItem>
    
    <DropdownMenuItem onClick={handleLogout}>
      <LogOut className="w-4 h-4 mr-2" />
      Logout
    </DropdownMenuItem>
  </DropdownMenuContent>
</DropdownMenu>

// Password prompt dialog when switching
<Dialog open={showPasswordPrompt}>
  <DialogContent>
    <DialogHeader>
      <DialogTitle>Switch to {selectedAccount.name}</DialogTitle>
      <DialogDescription>Enter password to continue</DialogDescription>
    </DialogHeader>
    <form onSubmit={handlePasswordSubmit}>
      <Input type="password" placeholder="Password" />
      <Button type="submit">Switch Account</Button>
    </form>
  </DialogContent>
</Dialog>
```

**API Calls:**
```typescript
// Get all accounts
const { data } = await window.electronAPI.auth.getAllAccounts();

// Switch account
const result = await window.electronAPI.auth.switchAccount({
  email: selectedAccount.email,
  password: enteredPassword
});

if (result.success) {
  // Reload app state
  window.location.href = '/chat';
}
```

**Priority:** MEDIUM  
**Estimated Time:** 4 hours

---

#### 2.3 Improve Login Page ⚠️
**File:** `nexus-frontend/src/pages/auth/Login.tsx`

**Required Enhancements:**
```tsx
// Add email suggestions (if multiple users exist)
<Combobox>
  {previousUsers.map(user => (
    <ComboboxOption value={user.email}>
      {user.name} ({user.email})
    </ComboboxOption>
  ))}
</Combobox>

// Show offline indicator if cloud auth fails
{!isOnline && (
  <Alert variant="warning">
    <WifiOff className="w-4 h-4" />
    <AlertDescription>
      Working offline - using local authentication
    </AlertDescription>
  </Alert>
)}

// Remember me checkbox (persist email, not password)
<Checkbox 
  id="remember" 
  checked={rememberEmail}
  onCheckedChange={setRememberEmail}
/>
```

**Priority:** LOW  
**Estimated Time:** 2 hours

---

#### 2.4 Profile Page Enhancements ⚠️
**File:** `nexus-frontend/src/pages/Profile.tsx`

**Add Account Management Section:**
```tsx
<Card>
  <CardHeader>
    <CardTitle>Account Management</CardTitle>
  </CardHeader>
  <CardContent>
    {/* Change Password */}
    <Button onClick={openChangePasswordDialog}>
      Change Password
    </Button>
    
    {/* Delete Account (with confirmation) */}
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="destructive">Delete Account</Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
          <AlertDialogDescription>
            This will permanently delete your account and all associated data.
            This action cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <Input 
          type="password" 
          placeholder="Enter your password to confirm" 
        />
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={handleDeleteAccount}>
            Delete Account
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </CardContent>
</Card>
```

**Priority:** MEDIUM  
**Estimated Time:** 3 hours

---

### Phase 3: ONBOARDING IMPROVEMENTS ⚠️

**Goal:** Enhance first-time user experience

#### 3.1 Ollama Setup Assistant
**File:** `nexus-frontend/src/pages/OnboardingPage.tsx`

**Current State:**
- ✅ Basic onboarding flow exists
- ⚠️ Needs better Ollama detection
- ⚠️ Needs model download progress tracking

**Enhancements:**
```tsx
// Step 1: Detect Ollama installation
const checkOllama = async () => {
  const result = await window.electronAPI.ollama.getStatus();
  if (result.installed) {
    setStep(2); // Go to model download
  } else {
    setShowOllamaInstallGuide(true);
  }
};

// Step 2: Download recommended models
<div>
  <h3>Recommended Models</h3>
  {recommendedModels.map(model => (
    <Card key={model.name}>
      <CardHeader>
        <CardTitle>{model.name}</CardTitle>
        <CardDescription>
          {model.size} • {model.description}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {downloadProgress[model.name] ? (
          <Progress value={downloadProgress[model.name]} />
        ) : (
          <Button onClick={() => downloadModel(model.name)}>
            Download
          </Button>
        )}
      </CardContent>
    </Card>
  ))}
</div>
```

**Priority:** HIGH  
**Estimated Time:** 4 hours

---

### Phase 4: TESTING & VALIDATION ⚠️

**Goal:** Ensure multi-user system works flawlessly

#### 4.1 Manual Testing Scenarios

**Scenario 1: Fresh Installation**
```
1. Install app on clean machine
2. Launch app
3. Verify Welcome page shows
4. Register first user: alice@test.com
5. Verify database files created:
   - user-accounts.db
   - nexus-alice-at-test-com.db
6. Complete onboarding
7. Create conversation and save prompt
8. Logout
9. Verify active_session is cleared
```

**Scenario 2: Second User Registration**
```
1. Launch app (after Alice logged out)
2. Register second user: bob@test.com
3. Verify new database created: nexus-bob-at-test-com.db
4. Create different conversation
5. Logout Bob
6. Login as Alice
7. Verify Alice's conversations are intact (Bob's not visible)
```

**Scenario 3: Account Switching**
```
1. Login as Alice
2. Open AccountSwitcher
3. Click Bob's account
4. Enter Bob's password
5. Verify database switches to Bob's
6. Verify conversations are Bob's (Alice's not visible)
7. Switch back to Alice
8. Verify Alice's workspace restored
```

**Scenario 4: Offline Mode**
```
1. Disconnect internet
2. Launch app
3. Login with local credentials
4. Verify app works offline
5. Create conversations (stored locally)
6. Reconnect internet
7. Verify cloud sync attempts (if implemented)
```

**Scenario 5: Account Deletion**
```
1. Register test user: temp@test.com
2. Create some conversations
3. Logout
4. Login as different user
5. Go to Profile → Delete temp@test.com account
6. Verify database file deleted
7. Verify user removed from master db
8. Attempt to login as temp@test.com (should fail)
```

**Priority:** HIGH  
**Estimated Time:** 6 hours (comprehensive testing)

---

### Phase 5: POLISH & OPTIMIZATION ⚠️

#### 5.1 Session Management
```
✅ Implement auto-logout after inactivity (30 minutes)
✅ Show session expiry warning
✅ Implement "Keep me logged in" option
✅ Handle session timeout gracefully
```

#### 5.2 Error Handling
```
✅ Improve error messages (user-friendly)
✅ Add retry mechanisms for network failures
✅ Handle database corruption gracefully
✅ Implement automatic backups
```

#### 5.3 Performance Optimization
```
✅ Lazy load user databases (only on demand)
✅ Implement database connection pooling
✅ Optimize SQL queries (indexes)
✅ Reduce memory footprint
```

#### 5.4 Accessibility
```
✅ Keyboard navigation (Tab, Enter, Esc)
✅ Screen reader support (ARIA labels)
✅ High contrast mode
✅ Focus indicators
```

**Priority:** MEDIUM  
**Estimated Time:** 8 hours

---

## 📝 REMAINING TASKS

### Backend Tasks (Electron Main Process)

#### High Priority
- [ ] **Implement session timeout logic**
  - Auto-logout after 30 minutes of inactivity
  - Update `last_activity` in `active_session` table on user actions
  - Background timer to check session expiry

- [ ] **Add database backup mechanism**
  - Auto-backup before account deletion
  - Manual backup/export functionality
  - Restore from backup

- [ ] **Improve error handling in auth.handlers.ts**
  - More specific error messages
  - Retry logic for network failures
  - Graceful degradation

#### Medium Priority
- [ ] **Add email validation utility**
  - Regex validation
  - DNS MX record check (optional)
  - Disposable email detection

- [ ] **Implement password strength checker**
  - Min 8 characters
  - At least 1 uppercase, 1 lowercase, 1 number
  - Special character recommended

- [ ] **Add avatar storage support**
  - Store avatar path in `user_accounts` table
  - Copy avatar file to user's directory
  - Serve avatar to frontend

#### Low Priority
- [ ] **Add logging system**
  - Log authentication events
  - Log database operations
  - Rotate logs (max size/age)

- [ ] **Implement database encryption**
  - Encrypt database files at rest
  - Use user's password as encryption key
  - Decrypt on database load

---

### Frontend Tasks (React)

#### High Priority
- [ ] **Update WelcomePage.tsx** (2 hours)
  - Add `hasUsers()` check
  - Conditional CTA rendering
  - First-time user vs returning user flow

- [ ] **Create AccountSwitcher.tsx** (4 hours)
  - Dropdown component
  - Password prompt dialog
  - Account switching logic
  - Integration with header/profile menu

- [ ] **Improve OnboardingPage.tsx** (4 hours)
  - Better Ollama detection
  - Model download progress tracking
  - Skip options for advanced users

#### Medium Priority
- [ ] **Enhance LoginPage.tsx** (2 hours)
  - Email suggestions/autocomplete
  - Offline mode indicator
  - Remember email checkbox

- [ ] **Update Profile.tsx** (3 hours)
  - Change password section
  - Delete account with confirmation
  - Account management UI

- [ ] **Add session timeout UI** (2 hours)
  - Warning dialog before timeout
  - "Extend Session" button
  - Auto-redirect to login on timeout

#### Low Priority
- [ ] **Add keyboard shortcuts** (2 hours)
  - Ctrl+L: Logout
  - Ctrl+Shift+A: Account Switcher
  - Ctrl+,: Settings/Profile

- [ ] **Improve accessibility** (3 hours)
  - ARIA labels
  - Keyboard navigation
  - Focus management

---

### Testing Tasks

#### High Priority
- [ ] **Manual testing** (6 hours)
  - Test all 5 scenarios (see Phase 4.1)
  - Test on Windows, Mac, Linux
  - Document bugs and edge cases

- [ ] **User acceptance testing** (4 hours)
  - Get feedback from real users
  - Identify UX pain points
  - Prioritize improvements

#### Medium Priority
- [ ] **Unit tests** (8 hours)
  - Test UserDatabaseManager methods
  - Test authentication handlers
  - Test database operations

- [ ] **Integration tests** (6 hours)
  - Test registration → login flow
  - Test account switching
  - Test offline mode

---

### Documentation Tasks

#### High Priority
- [x] **User Flow & Architecture Guide** ✅ (This document)
- [ ] **User Manual** (4 hours)
  - How to register/login
  - How to switch accounts
  - How to use account switcher
  - Troubleshooting guide

#### Medium Priority
- [ ] **Developer Onboarding Guide** (3 hours)
  - Project setup instructions
  - Architecture overview
  - Coding standards
  - Contribution guidelines

- [ ] **API Documentation** (4 hours)
  - Document all IPC handlers
  - Request/response schemas
  - Error codes and messages

---

## 🎯 IMPLEMENTATION PRIORITY MATRIX

### URGENT & IMPORTANT (Do First)
```
1. ✅ Backend multi-user system (COMPLETED)
2. ⚠️ Update WelcomePage (hasUsers check)
3. ⚠️ Create AccountSwitcher component
4. ⚠️ Improve OnboardingPage (Ollama setup)
5. ⚠️ Manual testing (all scenarios)
```

### IMPORTANT BUT NOT URGENT (Schedule)
```
6. Enhance LoginPage (email suggestions, offline mode)
7. Update Profile page (account management)
8. Implement session timeout
9. Add database backups
10. Unit tests
```

### URGENT BUT NOT IMPORTANT (Delegate or Quick Win)
```
11. Improve error messages
12. Add keyboard shortcuts
13. Logging system
```

### NOT URGENT & NOT IMPORTANT (Nice to Have)
```
14. Database encryption
15. Advanced accessibility features
16. Developer documentation
```

---

## 📊 ESTIMATED TIMELINE

### Week 1: Frontend UI Implementation
- Day 1-2: Update WelcomePage + AccountSwitcher component (6 hours)
- Day 3-4: Improve OnboardingPage + LoginPage (6 hours)
- Day 5: Profile page enhancements (3 hours)

**Total:** 15 hours (~2 work days)

### Week 2: Testing & Bug Fixes
- Day 1-2: Manual testing all scenarios (6 hours)
- Day 3: User acceptance testing + feedback (4 hours)
- Day 4-5: Bug fixes and iterations (6 hours)

**Total:** 16 hours (~2 work days)

### Week 3: Polish & Documentation
- Day 1: Session timeout + error handling (4 hours)
- Day 2: Database backups + logging (4 hours)
- Day 3-4: User manual + API documentation (8 hours)
- Day 5: Final testing and release prep (4 hours)

**Total:** 20 hours (~2.5 work days)

---

## 🚀 DEPLOYMENT CHECKLIST

### Pre-Release
- [ ] All high-priority tasks completed
- [ ] Manual testing passed on all platforms
- [ ] No critical bugs in issue tracker
- [ ] Documentation complete and reviewed
- [ ] Version number updated (package.json, electron-builder.yml)
- [ ] Changelog prepared

### Build Process
- [ ] Run `npm run compile` (TypeScript)
- [ ] Run `npm run build` (Frontend)
- [ ] Run `npm run dist` (Electron Builder)
- [ ] Test installers on clean machines

### Release
- [ ] Upload installers to distribution server
- [ ] Tag release in Git (v1.0.0)
- [ ] Update release notes
- [ ] Announce release to users

---

## 📞 SUPPORT & TROUBLESHOOTING

### Common Issues

#### Issue 1: "Email already registered"
**Cause:** User tried to register with existing email  
**Solution:** Use login instead, or register with different email

#### Issue 2: "Cannot connect to backend"
**Cause:** Network offline or backend server down  
**Solution:** App works offline, use local authentication

#### Issue 3: "Invalid password"
**Cause:** Wrong password entered  
**Solution:** Reset password or check credentials

#### Issue 4: "Database file not found"
**Cause:** User's database file deleted or moved  
**Solution:** Re-initialize user database (restore from backup if available)

---

## 🎉 CONCLUSION

This document provides a **complete roadmap** for implementing multi-user functionality in Nexus. Follow the implementation plan phase by phase, prioritizing high-impact features first.

**Current Status:**
- ✅ Backend Architecture: 100% Complete
- ⚠️ Frontend UI: 60% Complete
- ⚠️ Testing: 20% Complete
- ⚠️ Documentation: 80% Complete

**Next Immediate Steps:**
1. Update WelcomePage with `hasUsers()` check
2. Create AccountSwitcher component
3. Test registration → login → account switching flow
4. Fix any bugs discovered during testing

---

**Document Version:** 1.0  
**Last Updated:** November 25, 2025  
**Maintained By:** Nexus Development Team
