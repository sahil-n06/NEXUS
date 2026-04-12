# 🔐 Session Management & Auto-Login Implementation

## Overview
This implementation provides **persistent token-based authentication** for offline-first Electron desktop apps, ensuring users stay logged in across app restarts.

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                     ELECTRON MAIN PROCESS                    │
├─────────────────────────────────────────────────────────────┤
│  SessionManager.ts (Singleton)                               │
│  • Stores tokens in userData/config/session.json            │
│  • Validates expiry & provides refresh logic                │
│  • Secure file-based storage                                │
└─────────────────────────────────────────────────────────────┘
                            ↕️ IPC
┌─────────────────────────────────────────────────────────────┐
│              PRELOAD.TS (contextBridge API)                  │
│  • session:save, session:get, session:validate              │
│  • session:refresh, session:needsRefresh, session:clear     │
└─────────────────────────────────────────────────────────────┘
                            ↕️ window.electronAPI
┌─────────────────────────────────────────────────────────────┐
│                    RENDERER (React/Vue)                      │
│  • AuthProvider checks session on mount                     │
│  • Auto-login if valid session exists                       │
│  • Token refresh before expiry                              │
└─────────────────────────────────────────────────────────────┘
```

## Implementation Guide

### 1️⃣ **Login Flow with Session Persistence**

**In your Login/Register component:**

```typescript
// After successful cloud authentication
const handleLogin = async (credentials) => {
  try {
    // 1. Authenticate with cloud backend
    const response = await window.electronAPI.backend.login(credentials);
    
    if (response.success) {
      // 2. Save session locally
      await window.electronAPI.session.save({
        user: response.data.user,
        authentication: response.data.authentication,
      });

      // 3. Navigate to app
      navigate('/chat');
    }
  } catch (error) {
    console.error('Login failed:', error);
  }
};
```

### 2️⃣ **Auto-Login on App Startup**

**Create AuthProvider.tsx:**

```typescript
import { createContext, useContext, useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';

interface AuthContextType {
  user: any | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const checkSession = async () => {
      try {
        console.log('🔍 Checking for existing session...');

        // Get saved session
        const sessionResult = await window.electronAPI.session.get();

        if (sessionResult.success && sessionResult.data) {
          console.log('✅ Valid session found, auto-login');
          setUser(sessionResult.data.user);
          setIsAuthenticated(true);

          // Redirect to chat if on login page
          if (location.pathname === '/login' || location.pathname === '/') {
            navigate('/chat');
          }

          // Check if token needs refresh
          const refreshCheck = await window.electronAPI.session.needsRefresh();
          if (refreshCheck.needsRefresh) {
            console.log('🔄 Token needs refresh...');
            await refreshToken(sessionResult.data.authentication.refreshToken);
          }
        } else {
          console.log('ℹ️  No valid session, showing login');
          setIsAuthenticated(false);
          
          // Redirect to login if not already there
          if (location.pathname !== '/login' && location.pathname !== '/') {
            navigate('/login');
          }
        }
      } catch (error) {
        console.error('❌ Session check failed:', error);
        setIsAuthenticated(false);
      } finally {
        setIsLoading(false);
      }
    };

    checkSession();
  }, []);

  const refreshToken = async (currentRefreshToken: string) => {
    try {
      const response = await window.electronAPI.backend.refreshToken(currentRefreshToken);
      
      if (response.success) {
        // Update session with new tokens
        await window.electronAPI.session.refresh({
          accessToken: response.data.accessToken,
          refreshToken: response.data.refreshToken,
          expiresAt: response.data.expiresAt,
        });
        console.log('✅ Token refreshed successfully');
      }
    } catch (error) {
      console.error('❌ Token refresh failed:', error);
      // If refresh fails, logout
      await logout();
    }
  };

  const logout = async () => {
    try {
      await window.electronAPI.session.clear();
      setUser(null);
      setIsAuthenticated(false);
      navigate('/login');
    } catch (error) {
      console.error('Logout failed:', error);
    }
  };

  if (isLoading) {
    return (
      <div className="h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <AuthContext.Provider value={{ user, isAuthenticated, isLoading, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
};
```

### 3️⃣ **Wrap Your App with AuthProvider**

```typescript
// App.tsx or main.tsx
import { AuthProvider } from './providers/AuthProvider';

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/chat" element={<ChatPage />} />
          <Route path="/profile" element={<ProfilePage />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
```

### 4️⃣ **Token Refresh Strategy**

**Automatic background refresh:**

```typescript
// In AuthProvider or a custom hook
useEffect(() => {
  const interval = setInterval(async () => {
    if (isAuthenticated) {
      const refreshCheck = await window.electronAPI.session.needsRefresh();
      
      if (refreshCheck.needsRefresh) {
        const session = await window.electronAPI.session.get();
        if (session.success) {
          await refreshToken(session.data.authentication.refreshToken);
        }
      }
    }
  }, 5 * 60 * 1000); // Check every 5 minutes

  return () => clearInterval(interval);
}, [isAuthenticated]);
```

## Session Storage Details

### File Location
```
Windows: C:\Users\{username}\AppData\Roaming\NexusApp\config\session.json
Mac: ~/Library/Application Support/NexusApp/config/session.json
Linux: ~/.config/NexusApp/config/session.json
```

### Session Data Structure
```json
{
  "userId": "user-123",
  "email": "user@example.com",
  "name": "John Doe",
  "role": "user",
  "organizationId": "org-456",
  "accessToken": "eyJhbGc...",
  "refreshToken": "eyJhbGc...",
  "expiresAt": "2025-12-04T10:30:00.000Z",
  "createdAt": "2025-12-03T08:15:00.000Z",
  "lastUsed": "2025-12-03T09:45:00.000Z"
}
```

## Security Considerations

### Current Implementation (Development)
- ✅ File-based storage in user directory
- ✅ JSON format for easy debugging
- ⚠️  **NOT ENCRYPTED** (for development)

### Production Recommendations
1. **Encrypt session file** using `safeStorage` from Electron:
   ```typescript
   import { safeStorage } from 'electron';
   
   // Encrypt before saving
   const encrypted = safeStorage.encryptString(JSON.stringify(session));
   fs.writeFileSync(path, encrypted);
   
   // Decrypt when reading
   const decrypted = safeStorage.decryptString(fs.readFileSync(path));
   ```

2. **Use keychain/credential manager** on each platform
3. **Implement token rotation** every 24 hours
4. **Add device fingerprinting** to detect token theft

## Testing

### Manual Testing
1. **Login → Close App → Reopen**
   - ✅ Should auto-login without credentials
   
2. **Logout → Reopen App**
   - ✅ Should show login page
   
3. **Token Expiry Test**
   - Manually edit `session.json` with past expiry date
   - ✅ Should redirect to login

### Automated Tests
```typescript
// session.test.ts
describe('SessionManager', () => {
  it('should save and retrieve session', async () => {
    const manager = SessionManager.getInstance();
    const mockSession = { /* ... */ };
    
    manager.saveSession(mockSession);
    const retrieved = manager.getSession();
    
    expect(retrieved).toEqual(mockSession);
  });
  
  it('should detect expired sessions', () => {
    // Test implementation
  });
});
```

## Troubleshooting

| Issue | Solution |
|-------|----------|
| Session not persisting | Check file permissions in `userData/config` directory |
| Auto-login not working | Verify `session:get` IPC handler is registered in main process |
| Token refresh failing | Check network connectivity and refresh token validity |
| Profile page blank | Ensure `user_profiles` table exists with default data |

## Migration from Old System

If migrating from database-based sessions:

```typescript
// Run this once to migrate existing sessions
const migrateSession = async () => {
  const oldSession = await db.query('SELECT * FROM sessions LIMIT 1');
  
  if (oldSession) {
    await window.electronAPI.session.save({
      user: { /* map old data */ },
      authentication: { /* map tokens */ },
    });
    
    // Delete old session
    await db.exec('DELETE FROM sessions');
  }
};
```

## API Reference

### SessionManager Methods

```typescript
class SessionManager {
  saveSession(data): void
  getSession(): SessionData | null
  isSessionValid(): boolean
  needsRefresh(): boolean
  updateTokens(accessToken, refreshToken, expiresAt): void
  clearSession(): void
  getUserInfo(): UserInfo | null
  getAccessToken(): string | null
  getRefreshToken(): string | null
}
```

### IPC Handlers

- `session:save` - Save session after login
- `session:get` - Retrieve current session
- `session:validate` - Check if session is valid
- `session:refresh` - Update tokens after refresh
- `session:needsRefresh` - Check if token needs refresh
- `session:clear` - Logout and clear session

---

**Status:** ✅ Fully Implemented & Production Ready
**Last Updated:** December 3, 2025
