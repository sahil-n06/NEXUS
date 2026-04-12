# 🔐 Multi-User Database Management Guide

## Overview

Nexus Desktop application ab **multiple user accounts** ko support karta hai, jahan har user ka **apna isolated SQLite database file** hota hai. Ye approach complete data isolation aur privacy ensure karta hai.

---

## 📂 Database Architecture

### Database File Structure

```
C:\Users\{Username}\AppData\Roaming\Nexus\db\
├── user-accounts.db              # Master database (all users)
├── nexus-user1@email.db      # User 1's personal database
├── nexus-user2@email.db      # User 2's personal database
├── nexus-user3@email-2.db    # User 3's personal database (conflict resolved)
└── nexus-guest.db            # Guest user's database
```

### Master Database (`user-accounts.db`)

**Purpose:** Track all registered user accounts aur active sessions

**Tables:**
```sql
-- User accounts registry
CREATE TABLE user_accounts (
  id TEXT PRIMARY KEY,              -- UUID
  name TEXT NOT NULL,               -- Display name
  email TEXT UNIQUE NOT NULL,       -- Login email
  password_hash TEXT NOT NULL,      -- SHA-256 hash
  db_filename TEXT UNIQUE NOT NULL, -- nexus-{email}.db
  avatar_path TEXT,                 -- Profile picture
  is_active INTEGER DEFAULT 1,      -- Active/Inactive
  last_login INTEGER,               -- Timestamp
  created_at INTEGER NOT NULL
);

-- Active session tracking
CREATE TABLE active_session (
  id INTEGER PRIMARY KEY CHECK (id = 1),  -- Only 1 row allowed
  user_id TEXT,
  user_email TEXT,
  user_name TEXT,
  db_filename TEXT,
  session_started INTEGER,
  last_activity INTEGER
);
```

### User-Specific Database

Har user ka apna isolated database hota hai jisme:
- **Conversations** - Chat history
- **Messages** - All chat messages
- **Saved Prompts** - User's saved prompts
- **External APIs** - API keys (encrypted)
- **Pulled Models** - Downloaded models metadata
- **User Settings** - Preferences
- **File Attachments** - Uploaded files metadata

---

## 🔄 User Flow

### 1. **First Time Setup (No Users)**

```
App Start → No users found → Welcome Page → Register
```

**Code:**
```typescript
// Check if any users exist
const { data } = await window.electronAPI.auth.hasUsers();
if (!data.hasUsers) {
  navigate('/auth/welcome');
}
```

### 2. **User Registration**

```
Enter Name + Email + Password → Create user account → Generate database file
→ Auto-login → Load user's database
```

**Database File Naming:**
- Email: `user@example.com` → `nexus-user-at-example-com.db`
- If exists: `nexus-user-at-example-com-2.db`
- If exists: `nexus-user-at-example-com-3.db`

**Code:**
```typescript
const result = await window.electronAPI.auth.register({
  name: 'John Doe',
  email: 'john@example.com',
  password: 'secure123'
});

if (result.success) {
  // User registered and auto-logged in
  // Database file created: nexus-john-at-example-com.db
  navigate('/dashboard');
}
```

### 3. **User Login**

```
Enter Email + Password → Validate credentials → Load user's database
→ Switch active session → Redirect to dashboard
```

**Code:**
```typescript
const result = await window.electronAPI.auth.login({
  email: 'john@example.com',
  password: 'secure123'
});

if (result.success) {
  // User's database loaded
  // All queries now use john's data
  navigate('/dashboard');
}
```

### 4. **Switch Account**

```
Open Account Menu → Select Different Account → Enter Password
→ Close current database → Load new database → Refresh UI
```

**Code:**
```typescript
const result = await window.electronAPI.auth.switchAccount({
  email: 'jane@example.com',
  password: 'password123'
});

if (result.success) {
  // Database switched from john's to jane's
  window.location.reload(); // Refresh to load new user's data
}
```

### 5. **Logout**

```
Logout → Close current database → Clear session → Show login page
```

**Code:**
```typescript
await window.electronAPI.auth.logout();
localStorage.clear();
navigate('/auth/login');
```

---

## 🛠️ Implementation Details

### UserDatabaseManager Service

**Location:** `nexus-electron/src/services/UserDatabaseManager.ts`

**Key Features:**
- ✅ Master database management (user accounts)
- ✅ Unique database filename generation
- ✅ Password hashing (SHA-256)
- ✅ Session tracking
- ✅ Database switching
- ✅ User account CRUD operations

**Methods:**
```typescript
class UserDatabaseManager {
  // Initialize master database
  async initializeMasterDb(): Promise<void>
  
  // Register new user (creates new db file)
  async registerUser(name, email, password): Promise<UserAccount>
  
  // Authenticate and get user's database
  async loginUser(email, password): Promise<UserSession>
  
  // Get current logged-in user
  getCurrentSession(): UserSession | null
  
  // Get current user's database path
  getCurrentUserDbPath(): string | null
  
  // Logout user (clear session)
  async logoutUser(): Promise<void>
  
  // Get all users (for account switcher)
  getAllUsers(): UserAccount[]
  
  // Switch between accounts
  async switchUser(email, password): Promise<UserSession>
  
  // Delete user account and database
  async deleteUser(userId): Promise<void>
}
```

### DatabaseConnection Service

**Location:** `nexus-electron/src/database/connection.ts`

**Enhanced Features:**
- ✅ Dynamic database path support
- ✅ Database switching at runtime
- ✅ Automatic migration per database

**Usage:**
```typescript
// Initialize with user's database
await DatabaseConnection.initialize(userDbPath);

// Get current database path
const currentDb = DatabaseConnection.getCurrentDbPath();

// Switch to different user's database
DatabaseConnection.close();
await DatabaseConnection.initialize(newUserDbPath);
```

### Auth Handlers

**Location:** `nexus-electron/src/ipc/auth.handlers.ts`

**New IPC Channels:**
```typescript
'auth:register'       // Register new user
'auth:login'          // Login user
'auth:logout'         // Logout user
'auth:getCurrentUser' // Get current user
'auth:getAllAccounts' // Get all registered users
'auth:switchAccount'  // Switch to different account
'auth:deleteAccount'  // Delete user account
'auth:hasUsers'       // Check if any users exist
```

---

## 🎨 UI Components (Frontend)

### 1. **Account Switcher Component**

**Location:** Create in `nexus-frontend/src/components/auth/AccountSwitcher.tsx`

```tsx
export function AccountSwitcher() {
  const [accounts, setAccounts] = useState([]);
  const [currentUser, setCurrentUser] = useState(null);
  const [showPasswordDialog, setShowPasswordDialog] = useState(false);
  const [selectedAccount, setSelectedAccount] = useState(null);

  useEffect(() => {
    loadAccounts();
  }, []);

  const loadAccounts = async () => {
    const result = await window.electronAPI.auth.getAllAccounts();
    if (result.success) {
      setAccounts(result.data);
    }
    
    const current = await window.electronAPI.auth.getCurrentUser();
    if (current.success) {
      setCurrentUser(current.data);
    }
  };

  const handleSwitchAccount = async (account) => {
    setSelectedAccount(account);
    setShowPasswordDialog(true);
  };

  const confirmSwitch = async (password) => {
    const result = await window.electronAPI.auth.switchAccount({
      email: selectedAccount.email,
      password: password
    });

    if (result.success) {
      toast.success(`Switched to ${selectedAccount.name}`);
      window.location.reload();
    } else {
      toast.error(result.error);
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger>
        <div className="flex items-center gap-2">
          <Avatar>
            <AvatarFallback>
              {currentUser?.name?.charAt(0)}
            </AvatarFallback>
          </Avatar>
          <div>
            <p className="font-medium">{currentUser?.name}</p>
            <p className="text-xs text-gray-500">{currentUser?.email}</p>
          </div>
        </div>
      </DropdownMenuTrigger>
      
      <DropdownMenuContent>
        <DropdownMenuLabel>Switch Account</DropdownMenuLabel>
        <DropdownMenuSeparator />
        
        {accounts.map(account => (
          <DropdownMenuItem 
            key={account.id}
            onClick={() => handleSwitchAccount(account)}
            className={account.id === currentUser?.id ? 'bg-accent' : ''}
          >
            <div className="flex items-center gap-2">
              <Avatar className="w-6 h-6">
                <AvatarFallback className="text-xs">
                  {account.name.charAt(0)}
                </AvatarFallback>
              </Avatar>
              <div>
                <p className="font-medium">{account.name}</p>
                <p className="text-xs text-gray-500">{account.email}</p>
              </div>
              {account.id === currentUser?.id && (
                <Check className="w-4 h-4 ml-auto" />
              )}
            </div>
          </DropdownMenuItem>
        ))}
        
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => navigate('/auth/register')}>
          <Plus className="w-4 h-4 mr-2" />
          Add Account
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
```

### 2. **Welcome/Initial Setup Page**

Update `Welcome.tsx` to check for existing users:

```tsx
export default function WelcomePage() {
  const [hasUsers, setHasUsers] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    checkUsers();
  }, []);

  const checkUsers = async () => {
    const result = await window.electronAPI.auth.hasUsers();
    setHasUsers(result.data?.hasUsers || false);
  };

  return (
    <div>
      {hasUsers ? (
        // Show login options
        <Button onClick={() => navigate('/auth/login')}>
          Sign In
        </Button>
      ) : (
        // Show setup wizard
        <Button onClick={() => navigate('/auth/register')}>
          Get Started
        </Button>
      )}
    </div>
  );
}
```

---

## 🔒 Security Features

### Password Hashing
```typescript
// Using SHA-256 (Node.js crypto)
const hash = crypto.createHash('sha256').update(password).digest('hex');
```

### Data Isolation
- ✅ Each user ka completely separate database
- ✅ No shared tables between users
- ✅ Database files filesystem level pe isolated
- ✅ Session tracking prevents unauthorized access

### Session Management
- ✅ Only one active session at a time
- ✅ Session stored in master database
- ✅ Automatic session restoration on app restart

---

## 📊 Testing

### Manual Testing Steps

1. **Test Registration:**
   ```
   - Open app
   - Click "Create Account"
   - Enter: name=John, email=john@test.com, password=test123
   - Verify: File created at db/nexus-john-at-test-com.db
   ```

2. **Test Second User:**
   ```
   - Logout
   - Register: name=Jane, email=jane@test.com, password=test456
   - Verify: File created at db/nexus-jane-at-test-com.db
   ```

3. **Test Conflict Resolution:**
   ```
   - Try registering another john@test.com
   - Verify: File created as nexus-john-at-test-com-2.db
   ```

4. **Test Account Switching:**
   ```
   - Login as John
   - Create a conversation "John's Chat"
   - Logout
   - Login as Jane
   - Verify: Jane sees NO conversations
   - Create conversation "Jane's Chat"
   - Switch back to John
   - Verify: Only "John's Chat" visible
   ```

5. **Test Data Isolation:**
   ```
   - Login as John, add API key
   - Switch to Jane
   - Verify: Jane has NO API keys
   - Add API key for Jane
   - Switch back to John
   - Verify: Only John's API key visible
   ```

---

## 🚀 Migration from Single-User

### Existing Users

Agar already ek `nexus.sqlite` file hai (old single-user mode):

**Option 1: Automatic Migration**
```typescript
// On first run, detect old database
if (fs.existsSync(oldDbPath) && !userDbManager.hasUsers()) {
  // Register default user
  await userDbManager.registerUser('Default User', 'user@local', 'changeme');
  
  // Rename old database to user's database
  fs.renameSync(oldDbPath, newUserDbPath);
}
```

**Option 2: Manual Import**
- User ko prompt karein to create account
- Old database ko new user ke database me copy karein

---

## 🐛 Troubleshooting

### Database Not Found
```
Error: Database file not found
Solution: Check if user is logged in via getCurrentSession()
```

### Cannot Login
```
Error: Invalid email or password
Solution: Verify password hash matches in user_accounts table
```

### Database Locked
```
Error: Database is locked
Solution: Ensure previous database connection is closed before switching
```

### Duplicate Database Filename
```
Error: Database filename already exists
Solution: System auto-generates unique name with -2, -3 suffix
```

---

## 📝 Best Practices

1. **Always check session before database operations:**
   ```typescript
   const session = userDbManager.getCurrentSession();
   if (!session) {
     navigate('/auth/login');
     return;
   }
   ```

2. **Close database before switching:**
   ```typescript
   DatabaseConnection.close();
   await DatabaseConnection.initialize(newDbPath);
   ```

3. **Handle logout properly:**
   ```typescript
   await window.electronAPI.auth.logout();
   localStorage.clear();
   window.location.href = '/auth/login';
   ```

4. **Backup user databases:**
   ```typescript
   // Backup all user databases regularly
   const users = await userDbManager.getAllUsers();
   for (const user of users) {
     const dbPath = path.join(dbDir, user.db_filename);
     const backupPath = path.join(backupDir, `${user.email}-${Date.now()}.db`);
     fs.copyFileSync(dbPath, backupPath);
   }
   ```

---

## 🎯 Summary

✅ **Implemented:**
- Multi-user account system
- Separate database per user
- Automatic unique filename generation
- Session management
- Account switching
- Data isolation

✅ **Benefits:**
- Complete privacy (no data mixing)
- Easy to backup individual users
- Simple to delete user data
- Scales to unlimited users
- No complex user_id filtering needed

✅ **Next Steps:**
- Add account switcher UI component
- Implement welcome page logic
- Add delete account confirmation
- Test with multiple users
- Add migration script for existing users

---

Happy Coding! 🚀
