# Database Schema Design - Complete Flow

## 📋 Project Context
- **Single-user Desktop App** (No organization role)
- **Data comes from**: Cloud API (login/register responses)
- **Data stored locally**: User creates locally in the app
- **Architecture**: Each user gets their own SQLite DB

---

## 🔴 MUST STORE (From Cloud API - Strictly Required)

### **1. User Profile (Core Identity)**
**Source**: Register/Login Response → `data.user`
```
✅ id
✅ name  
✅ email
✅ role
✅ status (active/inactive)
✅ createdAt
✅ lastSeen (optional - update on login/activity)
```

### **2. User Preferences (Behavior)**
**Source**: Login Response → `data.user.preferences`
```
✅ defaultModel (e.g., "gemma")
✅ offlineMode (true/false)
[Additional fields as needed]
```

### **3. User Tags (Categorization)**
**Source**: Login Response → `data.user.tags`
```
✅ tags (Array: ["new-user", "trial-user", etc.])
```

### **4. Onboarding Phase (User Progress)**
**Source**: Login Response → `data.user.onboardingPhase`
```
✅ onboardingPhase (e.g., "account_created", "payment_processing", etc.)
```

### **5. Authentication (Session Management)**
**Source**: Login/Register Response → `data.authentication`
```
✅ sessionToken (JWT - for offline auth)
✅ refreshToken (JWT - for token refresh)
✅ expiresAt (Token expiry timestamp)
✅ sessionDuration (e.g., "30 days", "90 days")
✅ sessionType (e.g., "trial", "paid")
```

### **6. Subscription Status (Billing State)**
**Source**: Login Response → `data.subscription`
```
✅ status (active/trial/expired)
✅ nextBillingDate (null if trial)
✅ trialEndsAt (null if paid)
✅ stripeSubscriptionId (Stripe ID)
```

### **7. Plan Details (Features & Limits)**
**Source**: Login Response → `data.subscription.plan`
```
✅ id (Plan ID from cloud)
✅ name (e.g., "Pro Plan")
✅ description
✅ price
✅ currency
✅ billingPeriod (monthly/yearly)
✅ features (Array of features)
✅ seats (number of users)
✅ maxModels (null = unlimited)
✅ offlineModelSizeLimit (null = unlimited)
✅ status (active/inactive)
```

---

## 🟢 ADDITIONALLY STORE (User Creates in App - Local Only)

### **1. Chat Data**
- Conversations (local history)
- Messages (conversation content)

### **2. Downloaded Models**
- Pulled/downloaded models tracking
- Model usage statistics

### **3. User Preferences (Local App Settings)**
- Theme (dark/light/system)
- Language
- Font size
- Auto-save preferences
- UI customization

### **4. Model Parameters**
- Per-model settings (temperature, top_p, etc.)
- Model favorites
- Usage statistics per model

### **5. External APIs**
- OpenAI/Claude API keys (encrypted)
- Custom model endpoints
- API credentials management

### **6. Files & Attachments**
- File uploads for chat context
- File parsing status
- File usage in conversations

### **7. Saved Prompts**
- User's custom prompts
- Prompt templates
- Categories/organization

---

## 📊 TABLE DESIGN (Total: 10 Tables)

### **TABLE 1: user_profile** (Cloud Data)
```sql
✅ STORES: User identity from API
✅ SYNCED: Yes (from cloud on login)

Columns:
- id (TEXT PRIMARY KEY) → API user.id
- name (TEXT) → API user.name
- email (TEXT) → API user.email
- role (TEXT) → API user.role
- status (TEXT) → API user.status (active/inactive)
- created_at (INTEGER) → API user.createdAt
- last_seen (INTEGER) → API user.lastSeen
- updated_at (INTEGER) → Local timestamp
```

### **TABLE 2: user_preferences** (Cloud Data + Local)
```sql
✅ STORES: User's preferences
✅ SYNCED: Partial (comes from cloud, updated locally)

Columns:
- id (TEXT PRIMARY KEY)
- user_id (TEXT) → FK to user_profile
- default_model (TEXT) → API preferences.defaultModel
- offline_mode (INTEGER) → API preferences.offlineMode
- theme (TEXT) → LOCAL: dark/light/system
- language (TEXT) → LOCAL: en/hi/etc
- auto_save_chats (INTEGER) → LOCAL
- created_at (INTEGER)
- updated_at (INTEGER)
```

### **TABLE 3: user_tags** (Cloud Data)
```sql
✅ STORES: User categorization tags
✅ SYNCED: Yes (from cloud)

Columns:
- id (TEXT PRIMARY KEY)
- user_id (TEXT) → FK to user_profile
- tag (TEXT) → "new-user", "trial-user", etc.
- created_at (INTEGER)
```

### **TABLE 4: user_authentication** (Cloud Data + Local)
```sql
✅ STORES: Session tokens and auth info
✅ SYNCED: Yes (from cloud on login, updated locally on token refresh)

Columns:
- id (TEXT PRIMARY KEY)
- user_id (TEXT) → FK to user_profile
- session_token (TEXT ENCRYPTED) → API authentication.sessionToken
- refresh_token (TEXT ENCRYPTED) → API authentication.refreshToken
- token_expires_at (INTEGER) → API authentication.expiresAt
- session_duration (TEXT) → API authentication.sessionDuration
- session_type (TEXT) → trial/paid
- created_at (INTEGER)
- updated_at (INTEGER)
- is_active (INTEGER) → For logout tracking
```

### **TABLE 5: user_subscription** (Cloud Data)
```sql
✅ STORES: Subscription & billing info
✅ SYNCED: Yes (from cloud)

Columns:
- id (TEXT PRIMARY KEY)
- user_id (TEXT) → FK to user_profile
- status (TEXT) → active/trial/expired
- next_billing_date (INTEGER) → NULL if trial
- trial_ends_at (INTEGER) → NULL if paid
- stripe_subscription_id (TEXT) → Stripe ID
- created_at (INTEGER)
- updated_at (INTEGER)
```

### **TABLE 6: subscription_plan** (Cloud Data)
```sql
✅ STORES: Plan features and limits
✅ SYNCED: Yes (from cloud)

Columns:
- id (TEXT PRIMARY KEY) → API plan.id
- user_id (TEXT) → FK to user_profile
- plan_name (TEXT) → "Pro Plan", "Free", etc.
- description (TEXT)
- price (REAL)
- currency (TEXT)
- billing_period (TEXT) → monthly/yearly
- features (TEXT JSON) → Array of features
- seats (INTEGER)
- max_models (INTEGER) → NULL = unlimited
- offline_model_size_limit (TEXT) → NULL = unlimited
- status (TEXT) → active/inactive
- created_at (INTEGER)
- updated_at (INTEGER)
```

### **TABLE 7: onboarding_progress** (Cloud + Local)
```sql
✅ STORES: User's onboarding state
✅ SYNCED: Partial

Columns:
- id (TEXT PRIMARY KEY)
- user_id (TEXT) → FK to user_profile
- current_phase (TEXT) → API user.onboardingPhase
- completed_phases (TEXT JSON) → Array of completed phases
- next_action (TEXT)
- created_at (INTEGER)
- updated_at (INTEGER)
```

### **TABLE 8: user_settings** (Local Only - NEVER SYNCED)
```sql
✅ STORES: App configuration (never goes to cloud)
✅ SYNCED: No

Columns:
- id (TEXT PRIMARY KEY)
- user_id (TEXT) → FK to user_profile
- key (TEXT) → Setting key
- value (TEXT) → Setting value
- category (TEXT) → appearance/models/privacy/etc
- created_at (INTEGER)
- updated_at (INTEGER)
```

### **TABLE 9: pulled_models** (Local Only - NEVER SYNCED)
```sql
✅ STORES: Downloaded models tracking
✅ SYNCED: No

Columns:
- id (TEXT PRIMARY KEY)
- user_id (TEXT) → FK to user_profile
- model_id (TEXT)
- model_name (TEXT)
- local_path (TEXT)
- file_size (INTEGER)
- download_status (TEXT) → completed/downloading/failed
- pulled_at (INTEGER)
- usage_count (INTEGER)
- last_used (INTEGER)
```

### **TABLE 10: conversations** (Local Only - NEVER SYNCED)
```sql
✅ STORES: Chat conversations
✅ SYNCED: No

Columns:
- id (TEXT PRIMARY KEY)
- user_id (TEXT) → FK to user_profile
- title (TEXT)
- model_used (TEXT)
- last_message_id (TEXT)
- created_at (INTEGER)
- updated_at (INTEGER)
```

---

## 🔄 Data Flow Summary

### **On User Register**
```
API Response → Store in:
├── user_profile
├── user_preferences
├── user_tags
├── user_authentication
├── user_subscription
└── subscription_plan
```

### **On User Login**
```
API Response → Update in:
├── user_profile (lastSeen)
├── user_authentication (refresh tokens)
├── user_subscription (check status)
├── subscription_plan (update plan if changed)
└── onboarding_progress (update phase)
```

### **User Creates in App**
```
Local Data → Store in:
├── conversations (chat history)
├── pulled_models (downloaded models)
├── user_settings (app preferences)
└── user_preferences (update preferences)
```

---

## ✅ Benefits of This Design

1. **Clear Separation**: Cloud data vs Local data
2. **No Redundancy**: Each piece of data stored once
3. **Scalable**: Easy to add more tables
4. **Secure**: Tokens encrypted, no sync of local data
5. **Efficient**: Proper indexes for queries
6. **Maintainable**: Clear FK relationships

---

## 📝 Next Steps
1. Create migration file: `004_user_authentication_and_subscription.sql`
2. Update UserDatabaseManager with init logic for these tables
3. Create service layer for CRUD operations on each table
4. Implement token encryption/decryption
