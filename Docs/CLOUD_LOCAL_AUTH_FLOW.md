# 🔐 Cloud + Local Authentication Flow

## Complete Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                    Desktop Application                          │
│                                                                 │
│  ┌────────────────────────────────────────────────────────┐   │
│  │         Layer 1: Cloud Backend (Online)                │   │
│  │                                                         │   │
│  │  • JWT Authentication (sessionToken, refreshToken)     │   │
│  │  • User profile sync                                   │   │
│  │  • Organization data                                   │   │
│  │  • Subscription status                                 │   │
│  │  • Model catalog sync                                  │   │
│  └────────────────────────────────────────────────────────┘   │
│                          ↓                                      │
│  ┌────────────────────────────────────────────────────────┐   │
│  │         Layer 2: Local Master Database                 │   │
│  │                (user-accounts.db)                       │   │
│  │                                                         │   │
│  │  • User email → Database file mapping                  │   │
│  │  • Password hash for offline access                    │   │
│  │  • Active session tracking                             │   │
│  └────────────────────────────────────────────────────────┘   │
│                          ↓                                      │
│  ┌────────────────────────────────────────────────────────┐   │
│  │         Layer 3: User-Specific Database                │   │
│  │         (nexus-user@email.db)                       │   │
│  │                                                         │   │
│  │  • Conversations & Messages                            │   │
│  │  • Saved prompts                                       │   │
│  │  • External API keys                                   │   │
│  │  • User settings                                       │   │
│  │  • Downloaded models metadata                          │   │
│  └────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
```

---

## 🚀 Complete Login Flow

### **Scenario 1: First Time Login (Online)**

```
┌────────────────────────────────────────────────────────────┐
│ Step 1: User enters credentials                           │
│ Email: ashutosh@gmail.com                                  │
│ Password: secure123                                        │
└────────────────────────────────────────────────────────────┘
                           ↓
┌────────────────────────────────────────────────────────────┐
│ Step 2: Desktop app calls Cloud Backend API               │
│ POST /api/v1/auth/login                                    │
│ { email, password }                                        │
└────────────────────────────────────────────────────────────┘
                           ↓
┌────────────────────────────────────────────────────────────┐
│ Step 3: Cloud Backend Response                            │
│ {                                                          │
│   user: {                                                  │
│     id: "6920345081eb1d133f194f14",                       │
│     name: "Ashutosh Maurya",                              │
│     email: "ashutosh@gmail.com",                          │
│     subscriptionStatus: "none"                            │
│   },                                                       │
│   authentication: {                                        │
│     sessionToken: "eyJhbGc...",                           │
│     refreshToken: "eyJhbGc...",                           │
│     expiresAt: "2025-12-25T..."                           │
│   }                                                        │
│ }                                                          │
└────────────────────────────────────────────────────────────┘
                           ↓
┌────────────────────────────────────────────────────────────┐
│ Step 4: Check Local Master Database (user-accounts.db)    │
│ Query: SELECT * FROM user_accounts                         │
│        WHERE email = 'ashutosh@gmail.com'                  │
│                                                            │
│ Result: NOT FOUND (First time user)                       │
└────────────────────────────────────────────────────────────┘
                           ↓
┌────────────────────────────────────────────────────────────┐
│ Step 5: Register User Locally                             │
│ INSERT INTO user_accounts (                               │
│   id: "6920345081eb1d133f194f14",                         │
│   email: "ashutosh@gmail.com",                            │
│   name: "Ashutosh Maurya",                                │
│   password_hash: SHA256("secure123"),                     │
│   db_filename: "nexus-ashutosh-at-gmail-com.db" ⭐    │
│ )                                                          │
└────────────────────────────────────────────────────────────┘
                           ↓
┌────────────────────────────────────────────────────────────┐
│ Step 6: Create User's Database File                       │
│ Create: C:\Users\...\db\nexus-ashutosh-at-gmail-com.db│
│ Run migrations: Create tables (conversations, messages...) │
└────────────────────────────────────────────────────────────┘
                           ↓
┌────────────────────────────────────────────────────────────┐
│ Step 7: Update Active Session                             │
│ INSERT INTO active_session (                              │
│   user_id: "6920345081eb1d133f194f14",                    │
│   user_email: "ashutosh@gmail.com",                       │
│   db_filename: "nexus-ashutosh-at-gmail-com.db" ⭐    │
│ )                                                          │
└────────────────────────────────────────────────────────────┘
                           ↓
┌────────────────────────────────────────────────────────────┐
│ Step 8: Load User's Database                              │
│ DatabaseConnection.initialize(                            │
│   "C:\Users\...\db\nexus-ashutosh-at-gmail-com.db"    │
│ )                                                          │
└────────────────────────────────────────────────────────────┘
                           ↓
┌────────────────────────────────────────────────────────────┐
│ Step 9: Store Cloud Tokens                                │
│ localStorage.setItem('authToken', sessionToken)           │
│ localStorage.setItem('refreshToken', refreshToken)        │
│ localStorage.setItem('cloudUser', JSON.stringify(user))   │
└────────────────────────────────────────────────────────────┘
                           ↓
┌────────────────────────────────────────────────────────────┐
│ Step 10: Login Successful! 🎉                             │
│ User can now:                                              │
│ - Access local database (offline mode)                    │
│ - Sync with cloud (online mode)                           │
│ - Use cloud APIs with sessionToken                        │
└────────────────────────────────────────────────────────────┘
```

---

### **Scenario 2: Returning User Login (Online)**

```
User enters: ashutosh@gmail.com + secure123
    ↓
Cloud API call → Success (JWT tokens received)
    ↓
Check master DB: SELECT * WHERE email = 'ashutosh@gmail.com'
    ↓
Found: { 
  db_filename: "nexus-ashutosh-at-gmail-com.db" ⭐
}
    ↓
Verify local password: SHA256(secure123) == stored_hash ✓
    ↓
Update active_session → Point to ashutosh's db
    ↓
Load Database: nexus-ashutosh-at-gmail-com.db
    ↓
Store cloud tokens in localStorage
    ↓
Login Successful! User's conversations/messages loaded
```

---

### **Scenario 3: Offline Login (No Internet)**

```
User enters: ashutosh@gmail.com + secure123
    ↓
Cloud API call → FAILED (No internet) ⚠️
    ↓
Fallback to Local Authentication
    ↓
Check master DB: SELECT * WHERE email = 'ashutosh@gmail.com'
    ↓
Found: { password_hash, db_filename }
    ↓
Verify password: SHA256(secure123) == password_hash ✓
    ↓
Load Database: nexus-ashutosh-at-gmail-com.db
    ↓
Login Successful (Offline Mode)! 
Warning: "Working offline. Some features may be limited."
```

---

### **Scenario 4: Multiple Users on Same Desktop**

```
Desktop has 2 users:
├── User 1: ashutosh@gmail.com → nexus-ashutosh-at-gmail-com.db
└── User 2: john@test.com      → nexus-john-at-test-com.db

── User 1 Login ──
Email: ashutosh@gmail.com
    ↓
Master DB lookup → db_filename: "nexus-ashutosh-at-gmail-com.db"
    ↓
Load: ashutosh's database
    ↓
Dashboard shows: Ashutosh's conversations, prompts, settings

── User 1 Logout ──
Close: nexus-ashutosh-at-gmail-com.db
Clear: active_session

── User 2 Login ──
Email: john@test.com
    ↓
Master DB lookup → db_filename: "nexus-john-at-test-com.db"
    ↓
Load: john's database (completely isolated!)
    ↓
Dashboard shows: John's conversations, prompts, settings
(NO ACCESS to ashutosh's data!)
```

---

## 📊 Database File Mapping Table

| User Email             | Password Hash | Database File                           | Status |
|------------------------|---------------|----------------------------------------|--------|
| ashutosh@gmail.com     | SHA256(...)   | nexus-ashutosh-at-gmail-com.db     | Active |
| john@test.com          | SHA256(...)   | nexus-john-at-test-com.db          | Active |
| jane@company.com       | SHA256(...)   | nexus-jane-at-company-com.db       | Active |
| ashutosh@work.com      | SHA256(...)   | nexus-ashutosh-at-work-com.db      | Active |

---

## 🔑 Key Questions Answered

### **Q1: Database file ko kaise identify karte hai?**

**Answer:** 
```typescript
// Master database me email → db_filename mapping stored hai
const stmt = masterDb.prepare(
  'SELECT db_filename FROM user_accounts WHERE email = ?'
);
stmt.bind(['ashutosh@gmail.com']);
stmt.step();
// Returns: "nexus-ashutosh-at-gmail-com.db"
```

### **Q2: Cloud backend response me kya expect karte ho?**

**Current Response (✅ Good):**
```json
{
  "data": {
    "user": {
      "id": "6920345081eb1d133f194f14",
      "name": "Ashutosh Maurya",
      "email": "ashutoshworkspc@gmail.com",
      "role": "user",
      "status": "active",
      "subscriptionStatus": "none"
    },
    "authentication": {
      "sessionToken": "eyJhbGc...",
      "refreshToken": "eyJhbGc...",
      "expiresAt": "2025-12-25T06:44:59.403Z"
    }
  }
}
```

**Additional Helpful Fields (🆕 Nice to have):**
```json
{
  "data": {
    "user": {
      "id": "...",
      "name": "...",
      "email": "...",
      "organizationId": "org-123",      // 🆕 Organization linking
      "avatar": "https://...",          // 🆕 Profile picture
      "preferences": {
        "theme": "dark",                // 🆕 UI preferences
        "defaultModel": "gemma"
      }
    },
    "authentication": {
      "sessionToken": "...",
      "refreshToken": "...",
      "expiresAt": "...",
      "tokenType": "Bearer",            // 🆕 Token type
      "scope": ["read", "write"]        // 🆕 Token permissions
    },
    "sync": {                            // 🆕 Sync configuration
      "enabled": true,
      "interval": "15m",
      "lastSyncAt": null
    }
  }
}
```

### **Q3: Cloud ID vs Local ID conflict kaise handle karein?**

**Answer:**
```typescript
// Master database me CLOUD user ID store karo
const userAccount = {
  id: cloudUser.id,  // Use cloud ID as primary key ⭐
  email: cloudUser.email,
  name: cloudUser.name,
  db_filename: generateFilename(cloudUser.email),
  cloud_synced: true,
  cloud_user_id: cloudUser.id  // Backup reference
};
```

---

## 💡 Best Practices

### **1. Password Storage**
```typescript
// Store local password hash for offline access
// User can still login even without internet
password_hash: SHA256(password)  // In master DB
```

### **2. Token Management**
```typescript
// Store cloud tokens for API calls
localStorage.setItem('authToken', sessionToken);
localStorage.setItem('refreshToken', refreshToken);

// Use tokens for cloud API calls
headers: {
  'Authorization': `Bearer ${sessionToken}`
}
```

### **3. Offline Fallback**
```typescript
try {
  // Try cloud login first
  await cloudLogin(credentials);
} catch (error) {
  // Fallback to local authentication
  await localLogin(credentials);
  showWarning('Working in offline mode');
}
```

### **4. Data Sync Strategy**
```typescript
// Periodic sync when online
setInterval(async () => {
  if (navigator.onLine) {
    await syncUserData();
  }
}, 15 * 60 * 1000); // Every 15 minutes
```

---

## 🎯 Complete Code Example

```typescript
// Frontend: Login button click
async function handleLogin(email: string, password: string) {
  const result = await window.electronAPI.auth.login({ email, password });
  
  if (result.success) {
    // Store tokens
    localStorage.setItem('authToken', result.data.authentication.sessionToken);
    localStorage.setItem('refreshToken', result.data.authentication.refreshToken);
    localStorage.setItem('currentUser', JSON.stringify(result.data.user));
    
    // Check mode
    if (result.data.authentication.tokenType === 'Bearer') {
      console.log('✅ Online mode - Cloud synced');
    } else {
      console.log('⚠️  Offline mode - Local only');
    }
    
    // Navigate to dashboard
    navigate('/dashboard');
  } else {
    toast.error(result.error);
  }
}

// Backend: Auth handler (already implemented above)
ipcMain.handle('auth:login', async (event, credentials) => {
  // 1. Try cloud authentication
  // 2. Check/create local user
  // 3. Load user's database
  // 4. Return combined response
});
```

---

## 🚨 Edge Cases Handled

✅ **First time user** → Register in both cloud & local  
✅ **Returning user** → Lookup database file by email  
✅ **Offline login** → Use local password hash  
✅ **Multiple users** → Isolated database per user  
✅ **Same email, different users** → Auto-generate unique filenames  
✅ **Lost internet** → Graceful fallback to offline mode  
✅ **Token expiry** → Refresh token mechanism  
✅ **Database conflict** → Append -2, -3 to filename  

---

## 📝 Summary

**Your Doubts Answered:**

1. **Database file identification:**  
   → Master DB (user-accounts.db) me email → db_filename mapping stored hai

2. **Cloud login integration:**  
   → Current response perfect hai! Optionally add organizationId, avatar, sync config

**Flow:**
```
User Login → Cloud Auth (if online) → Local Master DB Lookup 
→ Load User's Database File → Store Tokens → Success!
```

**Benefits:**
- ✅ Works online & offline
- ✅ Complete data isolation per user
- ✅ Cloud sync when available
- ✅ Smooth user experience

Perfect! 🎉
