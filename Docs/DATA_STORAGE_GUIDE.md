# 📁 Data Storage Locations - Development vs Production

## Overview
This guide explains exactly where all data is stored in both **development** and **production** modes.

---

## 🗂️ Storage Locations by Environment

### **DEVELOPMENT MODE (npm start)**

```
Project Root: C:\Users\{username}\DEV-SPC\NexusAI_Personal\

├── nexus-electron\
│   ├── src\          # Source TypeScript files
│   └── dist\         # Compiled JavaScript (not used for data)
│
└── User Data:        # Created at runtime
    C:\Users\{username}\AppData\Roaming\Electron\
    └── (Development data - cleared on rebuild)
```

**Development Database Location:**
```
C:\Users\{username}\AppData\Roaming\Electron\data\nexus.sqlite
```

---

### **PRODUCTION MODE (Built .exe)**

```
Installation Location: C:\Program Files\NexusApp\
├── NexusApp.exe          # Main executable
├── resources\
│   ├── app.asar              # Packaged code
│   ├── frontend\             # React build
│   └── database\
│       └── migrations\       # SQL migration files
│           ├── 001_initial.sql
│           ├── 002_desktop_user_profile.sql
│           └── 003_file_management.sql

User Data Location: C:\Users\{username}\AppData\Roaming\NexusApp\
├── data\                     # 📊 Database files (PERSISTENT)
│   ├── nexus.sqlite      # Main database
│   └── user-{userId}.sqlite  # User-specific databases
│
├── config\                   # ⚙️ Configuration files (PERSISTENT)
│   ├── session.json          # Session tokens (auto-login)
│   └── app-config.json       # App settings
│
└── storage\                  # 📦 User files (PERSISTENT)
    ├── uploads\              # Uploaded documents
    ├── cache\                # Cached assets
    └── avatars\              # User avatars
```

---

## 🔍 File Storage Details

### **1. Database Files (`data/`)**

| File | Purpose | Size | Persists After |
|------|---------|------|----------------|
| `nexus.sqlite` | Main app database | ~2-50 MB | App uninstall ✅ |
| `user-{id}.sqlite` | User-specific data | ~1-20 MB | App uninstall ✅ |

**Tables Created:**
- `conversations` - Chat history
- `messages` - All messages
- `saved_prompts` - User saved prompts
- `user_settings` - User preferences
- `user_profiles` - Profile data
- `pulled_models` - Downloaded Ollama models
- `file_manager` - Uploaded files metadata

**Automatic Creation:**
- ✅ Directory created on first app launch
- ✅ Database created if not exists
- ✅ Tables created via migrations OR fallback schema
- ✅ Default profile inserted automatically

---

### **2. Session File (`config/session.json`)**

**Location:** `%APPDATA%\NexusApp\config\session.json`

**Purpose:** Store authentication tokens for auto-login

**Structure:**
```json
{
  "userId": "user-abc123",
  "email": "john@example.com",
  "name": "John Doe",
  "role": "user",
  "accessToken": "eyJhbGc...",
  "refreshToken": "eyJhbGc...",
  "expiresAt": "2025-12-04T10:30:00.000Z",
  "createdAt": "2025-12-03T08:15:00.000Z",
  "lastUsed": "2025-12-03T09:45:00.000Z"
}
```

**Lifecycle:**
- ✅ Created on first login
- ✅ Updated on each app launch
- ✅ Deleted on logout
- ✅ Persists after app close/restart

---

### **3. Storage Files (`storage/`)**

| Folder | Purpose | File Types |
|--------|---------|------------|
| `uploads/` | User uploaded documents | `.pdf`, `.docx`, `.txt`, `.csv` |
| `cache/` | Branding assets, logos | `.png`, `.jpg`, `.svg` |
| `avatars/` | User profile pictures | `.png`, `.jpg` |

---

## 🔄 Data Flow - Production Build

### **User Registration/Login Flow**

```
1. User fills form on Login/Register page
   ↓
2. Frontend sends data via IPC
   window.electronAPI.backend.login({ email, password })
   ↓
3. Main Process (auth.handlers.ts) receives request
   ↓
4. Authenticate with cloud backend (if online)
   ↓
5. Save to SessionManager
   sessionManager.saveSession({
     user: { id, email, name, role },
     authentication: { accessToken, refreshToken, expiresAt }
   })
   ↓
6. SessionManager writes to disk
   fs.writeFileSync(
     'C:\Users\{you}\AppData\Roaming\NexusApp\config\session.json',
     JSON.stringify(sessionData)
   )
   ↓
7. Create/Load user database
   DatabaseConnection.initialize(
     'C:\Users\{you}\AppData\Roaming\NexusApp\data\user-{id}.sqlite'
   )
   ↓
8. Run migrations OR use fallback schema
   ↓
9. Insert default profile data
   INSERT INTO user_profiles (id, name, email, ...)
   ↓
10. Return success to frontend
    ↓
11. Frontend navigates to /chat
```

---

### **App Startup (With Existing Session)**

```
1. App launches → main.ts executes
   ↓
2. SessionManager.getInstance()
   - Reads C:\Users\{you}\AppData\Roaming\NexusApp\config\session.json
   ↓
3. Validate session
   - Check if expiresAt > now
   ↓
4. If valid:
   - Load user database from data/user-{id}.sqlite
   - Skip login page
   - Navigate directly to /chat
   ↓
5. If invalid/expired:
   - Show login page
```

---

## 🎯 Common Scenarios

### **Scenario 1: User Installs App First Time**

```
1. User runs NexusApp-Setup-1.0.0.exe
2. Installer creates:
   - C:\Program Files\NexusApp\
   - Start menu shortcut
   - Desktop shortcut

3. User launches app
4. App creates:
   ✅ C:\Users\{you}\AppData\Roaming\NexusApp\data\
   ✅ C:\Users\{you}\AppData\Roaming\NexusApp\config\
   ✅ C:\Users\{you}\AppData\Roaming\NexusApp\storage\

5. User sees Welcome/Login page (no session.json exists)

6. User registers/logs in
7. App creates:
   ✅ session.json with tokens
   ✅ nexus.sqlite with tables
   ✅ Default user profile

8. User navigates to chat
9. User closes app

10. User reopens app
    ✅ Auto-login (session.json found & valid)
    ✅ Chat history restored
    ✅ All data intact
```

---

### **Scenario 2: User Uninstalls App**

```
1. User runs uninstaller

2. Uninstaller removes:
   ❌ C:\Program Files\NexusApp\ (deleted)
   ❌ Start menu shortcut (deleted)
   ❌ Desktop shortcut (deleted)

3. User data KEPT:
   ✅ C:\Users\{you}\AppData\Roaming\NexusApp\ (KEPT!)
      ├── data\nexus.sqlite (KEPT!)
      ├── config\session.json (KEPT!)
      └── storage\* (KEPT!)

4. User reinstalls app

5. App starts and finds existing data:
   ✅ Loads session.json → Auto-login ✅
   ✅ Loads nexus.sqlite → Chat history intact ✅
   ✅ All preferences restored ✅
```

---

### **Scenario 3: User Updates App**

```
1. User downloads new version: NexusApp-Setup-1.1.0.exe

2. Installer:
   - Overwrites C:\Program Files\NexusApp\
   - Updates executable and resources

3. User data remains:
   ✅ C:\Users\{you}\AppData\Roaming\NexusApp\ unchanged
   ✅ session.json unchanged
   ✅ nexus.sqlite unchanged
   ✅ All data intact

4. New version starts:
   - Runs new migrations (if any)
   - Auto-login with existing session
   - All features work
```

---

## 🛠️ Manual Data Management

### **How to Completely Reset User Data**

```cmd
# Close app first
taskkill /f /im NexusApp.exe

# Delete all user data
rmdir /s /q "%APPDATA%\NexusApp"

# Reopen app - fresh start
start "" "C:\Program Files\NexusApp\NexusApp.exe"
```

### **How to Backup User Data**

```cmd
# Create backup folder
mkdir "C:\Users\{you}\Documents\NexusApp_Backup"

# Copy all data
xcopy "%APPDATA%\NexusApp" "C:\Users\{you}\Documents\NexusApp_Backup" /E /I
```

### **How to Restore Backup**

```cmd
# Close app
taskkill /f /im NexusApp.exe

# Restore data
xcopy "C:\Users\{you}\Documents\NexusApp_Backup" "%APPDATA%\NexusApp" /E /I

# Reopen app
start "" "C:\Program Files\NexusApp\NexusApp.exe"
```

---

## 📊 Storage Size Estimates

| Data Type | Typical Size | Max Size |
|-----------|-------------|----------|
| Fresh install | 1-5 MB | 10 MB |
| After 1 month use | 20-50 MB | 200 MB |
| After 1 year use | 100-500 MB | 2 GB |
| Heavy user (2+ years) | 500 MB - 2 GB | 10 GB |

---

## 🔐 Security Considerations

### **Current Implementation**
- ✅ Files stored in user-specific AppData (other users can't access)
- ✅ Windows file permissions protect data
- ⚠️ session.json stored as plain JSON (development)

### **Production Recommendations**
1. **Encrypt session.json:**
   ```typescript
   import { safeStorage } from 'electron';
   const encrypted = safeStorage.encryptString(JSON.stringify(session));
   ```

2. **Use Windows Credential Manager:**
   ```typescript
   import keytar from 'keytar';
   await keytar.setPassword('NexusApp', userEmail, accessToken);
   ```

3. **Database encryption:**
   - Use SQLCipher for encrypted SQLite
   - Or encrypt data before storing

---

## 📝 Debugging Storage Issues

### **Check if data directory exists:**
```cmd
dir "%APPDATA%\NexusApp"
```

### **Check database file:**
```cmd
dir "%APPDATA%\NexusApp\data\nexus.sqlite"
```

### **Check session file:**
```cmd
type "%APPDATA%\NexusApp\config\session.json"
```

### **View database content:**
```cmd
# Install SQLite CLI
# Then:
sqlite3 "%APPDATA%\NexusApp\data\nexus.sqlite"
.tables
SELECT * FROM user_profiles;
.exit
```

---

## ✅ Summary

| Question | Answer |
|----------|--------|
| Where is database in dev? | `%APPDATA%\Electron\data\nexus.sqlite` |
| Where is database in prod? | `%APPDATA%\NexusApp\data\nexus.sqlite` |
| Where is session stored? | `%APPDATA%\NexusApp\config\session.json` |
| Does data survive app restart? | ✅ YES |
| Does data survive app uninstall? | ✅ YES |
| Does data survive app update? | ✅ YES |
| Is auto-login working? | ✅ YES (via session.json) |
| Are migrations applied? | ✅ YES (on first launch) |

---

**Last Updated:** December 3, 2025
