# 🚀 Production Flow - Complete Explanation

## Overview
This document explains the **complete end-to-end flow** of how the production build works, from user opening the app to chatting with Ollama.

---

## 📦 Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                        User's Computer                           │
│                                                                   │
│  ┌────────────────────────────────────────────────────────┐     │
│  │  NexusApp.exe (Electron Main Process)              │     │
│  │  - Runs Node.js backend                                │     │
│  │  - Manages database connections                        │     │
│  │  - Handles IPC communication                           │     │
│  │  - Integrates with Ollama CLI                          │     │
│  └──────────────┬─────────────────────────────────────────┘     │
│                 │                                                 │
│                 │ IPC Bridge (preload.ts)                        │
│                 │                                                 │
│  ┌──────────────▼─────────────────────────────────────────┐     │
│  │  React Frontend (Renderer Process)                     │     │
│  │  - User interface (TypeScript + Vite)                  │     │
│  │  - Chat UI, Profile, Dashboard                         │     │
│  │  - Calls window.electronAPI.* methods                  │     │
│  └────────────────────────────────────────────────────────┘     │
│                                                                   │
│  ┌────────────────────────────────────────────────────────┐     │
│  │  Local Storage (AppData)                               │     │
│  │  C:\Users\{user}\AppData\Roaming\NexusApp\         │     │
│  │  ├── data\nexus.sqlite                             │     │
│  │  ├── config\session.json                               │     │
│  │  └── storage\uploads\                                  │     │
│  └────────────────────────────────────────────────────────┘     │
│                                                                   │
│  ┌────────────────────────────────────────────────────────┐     │
│  │  Ollama (Separate Process)                             │     │
│  │  - Runs on localhost:11434                             │     │
│  │  - Manages LLM models                                  │     │
│  │  - Provides chat inference                             │     │
│  └────────────────────────────────────────────────────────┘     │
└───────────────────────────┬───────────────────────────────────┘
                             │
                             │ HTTP/HTTPS (if online)
                             │
                  ┌──────────▼──────────┐
                  │  Cloud Backend      │
                  │  (Optional)         │
                  │  - User auth        │
                  │  - Sync service     │
                  └─────────────────────┘
```

---

## 🎬 Complete User Journey

### **Step 1: User Installs App**

```
1. User downloads: NexusApp-Setup-1.0.0.exe
2. User double-clicks installer
3. Windows UAC prompt appears (requires admin)
4. Installer extracts to: C:\Program Files\NexusApp\
5. Installer creates shortcuts:
   - Desktop: NexusApp.exe
   - Start Menu: NexusApp
6. Installation complete (no data created yet)
```

---

### **Step 2: First App Launch**

```
1. User clicks NexusApp icon
   ↓
2. Windows launches: C:\Program Files\NexusApp\NexusApp.exe
   ↓
3. Electron starts (main.ts executes)
   ↓
4. main.ts initializes:
   ├── AppPaths.getInstance()
   │   └── Creates: %APPDATA%\NexusApp\data\
   │   └── Creates: %APPDATA%\NexusApp\config\
   │   └── Creates: %APPDATA%\NexusApp\storage\
   │
   ├── SessionManager.getInstance()
   │   └── Looks for: config\session.json
   │   └── Not found → User NOT logged in
   │
   └── registerIPCHandlers()
       ├── session.handlers.ts
       ├── auth.handlers.ts
       ├── profile.handlers.ts
       ├── chat.handlers.ts
       ├── models.handlers.ts
       ├── onboarding.handlers.ts
       └── files.handlers.ts
   ↓
5. BrowserWindow created (loads React app)
   ↓
6. React app loads from: resources\frontend\index.html
   ↓
7. App.tsx checks authentication:
   - Calls: window.electronAPI.session.get()
   - Returns: null (no session found)
   ↓
8. AuthProvider redirects to: /login
   ↓
9. User sees: Welcome/Login page
```

---

### **Step 3: User Registers Account**

**User Action:** Fills registration form

```
Frontend (Register.tsx):
1. User enters:
   - Name: "John Doe"
   - Email: "john@example.com"
   - Password: "SecurePass123"
   ↓
2. Frontend validates:
   ✅ Email format valid
   ✅ Password length ≥ 8
   ✅ Name not empty
   ↓
3. Frontend calls IPC:
   window.electronAPI.backend.register({
     name: "John Doe",
     email: "john@example.com",
     password: "SecurePass123"
   })

Main Process (auth.handlers.ts):
4. IPC handler receives request
   ↓
5. Check internet connectivity:
   if (online) {
     // Cloud registration
     response = await fetch('https://api.nexus.com/auth/register', {
       method: 'POST',
       body: JSON.stringify({ name, email, password })
     })
     
     if (response.ok) {
       userData = await response.json()
       // { id, email, name, role, accessToken, refreshToken }
     }
   } else {
     // Offline registration
     userId = generateUUID()
     userData = {
       id: userId,
       email: email,
       name: name,
       role: 'user',
       accessToken: generateLocalToken(),
       refreshToken: generateLocalToken()
     }
   }
   ↓
6. Save session to disk:
   sessionManager.saveSession({
     user: {
       id: userData.id,
       email: userData.email,
       name: userData.name,
       role: userData.role
     },
     authentication: {
       accessToken: userData.accessToken,
       refreshToken: userData.refreshToken,
       expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) // 7 days
     }
   })
   
   // Creates: %APPDATA%\NexusApp\config\session.json
   ↓
7. Initialize user database:
   dbPath = path.join(
     app.getPath('userData'),
     'data',
     `user-${userData.id}.sqlite`
   )
   
   DatabaseConnection.initialize(dbPath)
   ↓
8. Run migrations:
   try {
     // Try 4 different paths for migrations
     runMigrations([
       path.join(__dirname, '../database/migrations'),
       path.join(process.resourcesPath, 'database/migrations'),
       path.join(app.getAppPath(), 'database/migrations'),
       path.join(process.cwd(), 'database/migrations')
     ])
   } catch (error) {
     // Fallback: Create schema programmatically
     createTablesDirectly()
   }
   ↓
9. Insert default profile:
   db.run(`
     INSERT INTO user_profiles (
       id, name, email, avatar_url, created_at
     ) VALUES (?, ?, ?, NULL, CURRENT_TIMESTAMP)
   `, [userData.id, userData.name, userData.email])
   ↓
10. Return success to frontend:
    return {
      success: true,
      user: userData,
      message: "Registration successful"
    }

Frontend (Register.tsx):
11. Receives success response
    ↓
12. AuthProvider updates state:
    setUser(userData)
    setIsAuthenticated(true)
    ↓
13. Navigate to: /chat
    ↓
14. User sees: Chat interface ✅
```

---

### **Step 4: User Opens Chat**

```
Frontend (Chat.tsx):
1. Component mounts
   ↓
2. useEffect hook runs:
   - Calls: window.electronAPI.profile.get()
   - Calls: window.electronAPI.models.list()
   - Calls: window.electronAPI.chat.getConversations()
   ↓
3. Main Process responds:
   Profile Handler:
   - Queries: SELECT * FROM user_profiles WHERE id = ?
   - Returns: { id, name, email, avatar, created_at }
   
   Models Handler:
   - Queries: SELECT * FROM pulled_models
   - Calls Ollama: GET http://localhost:11434/api/tags
   - Merges results and returns list
   
   Chat Handler:
   - Queries: SELECT * FROM conversations ORDER BY updated_at DESC
   - Returns: [{ id, title, created_at, updated_at }]
   ↓
4. Frontend renders:
   - Left sidebar: Conversation list
   - Center: Chat interface
   - Right: Model selector
   ↓
5. User sees: "No conversations yet. Start chatting!"
```

---

### **Step 5: User Checks Ollama (Onboarding)**

**User Action:** Clicks "Setup Ollama" or navigates to dashboard

```
Frontend (OnboardingPage.tsx):
1. Component mounts
   ↓
2. Check Ollama status:
   window.electronAPI.ollama.checkStatus()
   ↓
Main Process (ollama.handlers.ts):
3. Try to ping Ollama:
   try {
     response = await fetch('http://localhost:11434/api/tags')
     if (response.ok) {
       return { installed: true, running: true }
     }
   } catch (error) {
     // Check if Ollama is installed but not running
     const ollamaPath = which('ollama')
     if (ollamaPath) {
       return { installed: true, running: false }
     } else {
       return { installed: false, running: false }
     }
   }
   ↓
Frontend (OnboardingPage.tsx):
4. Auto-polling starts (every 3 seconds):
   useEffect(() => {
     if (!ollamaStatus.installed) {
       interval = setInterval(async () => {
         const status = await window.electronAPI.ollama.checkStatus()
         if (status.installed) {
           setOllamaStatus(status)
           clearInterval(interval)
         }
       }, 3000)
     }
     return () => clearInterval(interval)
   }, [ollamaStatus.installed])
   ↓
5. If not installed, show:
   "Ollama not detected. Please install from ollama.ai"
   [Download Ollama] button
   ↓
6. User clicks button:
   - Opens: https://ollama.ai/download
   - User downloads and installs Ollama
   ↓
7. Auto-polling detects installation:
   - Updates UI: "Ollama detected! ✅"
   - Shows: "Start Ollama Service" button
   ↓
8. User clicks "Start Ollama":
   window.electronAPI.ollama.start()
   ↓
Main Process:
9. Executes command:
   exec('ollama serve', { detached: true })
   ↓
10. Auto-polling detects running service:
    - Updates UI: "Ollama is running! ✅"
    - Shows: Model download section
```

---

### **Step 6: User Downloads Model**

```
Frontend (OnboardingPage.tsx):
1. User selects model: "llama2:7b"
   ↓
2. User clicks "Download Model"
   ↓
3. Frontend calls:
   window.electronAPI.models.pull('llama2:7b')
   ↓
Main Process (models.handlers.ts):
4. Execute Ollama pull:
   const process = spawn('ollama', ['pull', 'llama2:7b'])
   
   process.stdout.on('data', (data) => {
     // Stream download progress
     const progress = parseProgress(data)
     mainWindow.webContents.send('model-download-progress', {
       model: 'llama2:7b',
       progress: progress // e.g., "45%"
     })
   })
   ↓
Frontend (OnboardingPage.tsx):
5. Auto-polling for models (every 5 seconds):
   useEffect(() => {
     if (downloadInProgress) {
       interval = setInterval(async () => {
         const models = await window.electronAPI.models.list()
         const newModel = models.find(m => m.name === 'llama2:7b')
         if (newModel) {
           setDownloadComplete(true)
           clearInterval(interval)
         }
       }, 5000)
     }
     return () => clearInterval(interval)
   }, [downloadInProgress])
   ↓
6. Progress updates shown in UI:
   "Downloading llama2:7b... 45%"
   ↓
7. Download completes:
   - Model saved to: ~/.ollama/models/
   - Database updated: INSERT INTO pulled_models
   ↓
8. Auto-polling detects completion:
   - Updates UI: "Model ready! ✅"
   - Shows: "Go to Chat" button
   ↓
9. User clicks "Go to Chat"
   ↓
10. Navigate to: /chat
    ↓
11. Model selector shows: "llama2:7b ✅"
```

---

### **Step 7: User Sends First Message**

```
Frontend (Chat.tsx):
1. User types: "Hello, how are you?"
   ↓
2. User clicks Send button
   ↓
3. Frontend calls:
   window.electronAPI.chat.sendMessage({
     conversationId: null, // New conversation
     message: "Hello, how are you?",
     model: "llama2:7b"
   })
   ↓
Main Process (chat.handlers.ts):
4. Create new conversation:
   conversationId = generateUUID()
   
   db.run(`
     INSERT INTO conversations (id, title, created_at, updated_at)
     VALUES (?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
   `, [conversationId, "New Chat"])
   ↓
5. Save user message:
   userMessageId = generateUUID()
   
   db.run(`
     INSERT INTO messages (id, conversation_id, role, content, created_at)
     VALUES (?, ?, 'user', ?, CURRENT_TIMESTAMP)
   `, [userMessageId, conversationId, "Hello, how are you?"])
   ↓
6. Call Ollama for inference:
   response = await fetch('http://localhost:11434/api/chat', {
     method: 'POST',
     body: JSON.stringify({
       model: 'llama2:7b',
       messages: [
         { role: 'user', content: 'Hello, how are you?' }
       ],
       stream: true
     })
   })
   ↓
7. Stream response chunks:
   for await (const chunk of response.body) {
     const text = chunk.toString()
     const data = JSON.parse(text)
     
     // Send to frontend immediately
     mainWindow.webContents.send('chat-stream-chunk', {
       conversationId: conversationId,
       chunk: data.message.content
     })
     
     fullResponse += data.message.content
   }
   ↓
8. Save assistant response:
   assistantMessageId = generateUUID()
   
   db.run(`
     INSERT INTO messages (id, conversation_id, role, content, created_at)
     VALUES (?, ?, 'assistant', ?, CURRENT_TIMESTAMP)
   `, [assistantMessageId, conversationId, fullResponse])
   ↓
9. Update conversation title:
   title = fullResponse.substring(0, 50) + "..."
   
   db.run(`
     UPDATE conversations
     SET title = ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = ?
   `, [title, conversationId])
   ↓
Frontend (Chat.tsx):
10. Receives streaming chunks:
    useEffect(() => {
      window.electronAPI.on('chat-stream-chunk', (data) => {
        setMessages(prev => {
          const last = prev[prev.length - 1]
          if (last.role === 'assistant' && last.isStreaming) {
            return [
              ...prev.slice(0, -1),
              { ...last, content: last.content + data.chunk }
            ]
          } else {
            return [
              ...prev,
              { role: 'assistant', content: data.chunk, isStreaming: true }
            ]
          }
        })
      })
    }, [])
    ↓
11. User sees response typing in real-time:
    "Hello! I'm doing well, thank you for asking..."
    ↓
12. Stream completes:
    - Message finalized
    - Conversation appears in sidebar
    - User can continue chatting
```

---

### **Step 8: User Closes App**

```
1. User clicks X button (or Alt+F4)
   ↓
2. Electron window.on('close') event fires
   ↓
3. main.ts cleanup:
   - SessionManager.updateLastUsed()
     (Updates session.json with lastUsed timestamp)
   
   - DatabaseConnection.close()
     (Saves database to disk)
   
   - Kill any background processes
   ↓
4. App closes
   ↓
5. Data persisted:
   ✅ session.json (tokens saved)
   ✅ nexus.sqlite (all chats saved)
   ✅ user preferences saved
```

---

### **Step 9: User Reopens App (Auto-Login)**

```
1. User clicks NexusApp icon
   ↓
2. main.ts starts
   ↓
3. SessionManager.getInstance():
   - Reads: %APPDATA%\NexusApp\config\session.json
   - Found session: { userId, accessToken, expiresAt }
   ↓
4. Validate session:
   if (expiresAt > Date.now()) {
     // Valid session
     session = loadSession()
   } else {
     // Expired session
     session = null
   }
   ↓
5. If valid:
   - Load user database: data\user-{userId}.sqlite
   - Skip login page
   - Navigate to: /chat
   ↓
6. Frontend loads:
   - AuthProvider calls: window.electronAPI.session.get()
   - Returns: { userId, email, name, role }
   - Sets user state automatically
   ↓
7. User sees: Chat interface immediately (no login required) ✅
   ↓
8. All previous conversations loaded:
   - Sidebar shows chat history
   - User can resume any conversation
   - All data intact
```

---

## 🔄 Data Synchronization Flow (Online Mode)

```
1. User makes changes locally:
   - Sends chat message
   - Creates conversation
   - Updates profile
   ↓
2. Changes saved to local database immediately:
   ✅ INSERT INTO messages (...)
   ✅ UPDATE user_profiles (...)
   ↓
3. Background sync service checks internet:
   if (navigator.onLine) {
     syncQueue.push({
       action: 'create_message',
       data: messageData,
       timestamp: Date.now()
     })
   }
   ↓
4. Sync service sends to cloud:
   await fetch('https://api.nexus.com/sync', {
     method: 'POST',
     headers: {
       'Authorization': `Bearer ${accessToken}`
     },
     body: JSON.stringify(syncQueue)
   })
   ↓
5. Cloud responds:
   {
     synced: true,
     conflicts: [],
     serverUpdates: [...]
   }
   ↓
6. Apply server updates locally:
   for (const update of serverUpdates) {
     db.run(`UPDATE ... WHERE id = ?`, update)
   }
   ↓
7. Mark sync complete:
   syncQueue.clear()
   lastSyncTime = Date.now()
```

---

## 🛡️ Error Handling in Production

### **Database Error Handling**

```typescript
// Every database operation wrapped in try-catch
try {
  const result = db.prepare('SELECT * FROM messages WHERE id = ?').get(messageId)
  return { success: true, data: result }
} catch (error) {
  logger.error('Database query failed:', error)
  
  // Attempt recovery
  if (error.message.includes('no such table')) {
    // Recreate table
    await createTablesDirectly()
    
    // Retry query
    return db.prepare('SELECT * FROM messages WHERE id = ?').get(messageId)
  }
  
  // Return default data
  return { success: false, error: error.message }
}
```

### **Network Error Handling**

```typescript
async function authenticateWithCloud(credentials) {
  try {
    const response = await fetch('https://api.nexus.com/auth/login', {
      method: 'POST',
      body: JSON.stringify(credentials),
      timeout: 5000 // 5 second timeout
    })
    
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`)
    }
    
    return await response.json()
  } catch (error) {
    // Fallback to local authentication
    logger.warn('Cloud auth failed, using local auth:', error)
    return authenticateLocally(credentials)
  }
}
```

### **Ollama Error Handling**

```typescript
async function sendMessageToOllama(message, model) {
  try {
    // Check if Ollama is running
    const isRunning = await checkOllamaStatus()
    if (!isRunning) {
      // Try to start Ollama
      await startOllamaService()
      await sleep(2000) // Wait for startup
    }
    
    // Send request
    const response = await fetch('http://localhost:11434/api/chat', {
      method: 'POST',
      body: JSON.stringify({ model, messages: [{ role: 'user', content: message }] })
    })
    
    return response
  } catch (error) {
    logger.error('Ollama request failed:', error)
    
    // Return helpful error message
    return {
      error: true,
      message: 'Ollama is not running. Please start Ollama and try again.'
    }
  }
}
```

---

## 🎯 Performance Optimizations

### **Database Connection Pooling**

```typescript
// Singleton pattern ensures one database connection
class DatabaseConnection {
  private static instance: Database | null = null
  
  static getInstance() {
    if (!this.instance) {
      this.instance = new Database(AppPaths.database, { fileMustExist: false })
      this.instance.pragma('journal_mode = WAL') // Write-Ahead Logging
      this.instance.pragma('synchronous = NORMAL')
      this.instance.pragma('cache_size = 10000')
    }
    return this.instance
  }
}
```

### **IPC Message Batching**

```typescript
// Batch multiple IPC calls into one
const batchedOperations = []

function batchIPCCall(operation) {
  batchedOperations.push(operation)
  
  if (batchedOperations.length >= 10) {
    flushBatch()
  }
}

function flushBatch() {
  const results = db.transaction(() => {
    return batchedOperations.map(op => executeOperation(op))
  })()
  
  batchedOperations.length = 0
  return results
}
```

### **Lazy Loading**

```typescript
// Only load data when needed
useEffect(() => {
  if (isConversationVisible) {
    loadConversationMessages(conversationId)
  }
}, [isConversationVisible, conversationId])
```

---

## ✅ Summary

| Step | What Happens | Where Data Lives |
|------|-------------|------------------|
| **Installation** | Extracts files to Program Files | `C:\Program Files\NexusApp\` |
| **First Launch** | Creates AppData directories | `%APPDATA%\NexusApp\` |
| **Registration** | Creates session.json + database | `config\session.json`, `data\nexus.sqlite` |
| **Chat** | Saves messages to database | `data\user-{id}.sqlite` |
| **Ollama Setup** | Downloads models to Ollama | `~\.ollama\models\` |
| **Close App** | Saves all data to disk | All files persist |
| **Reopen App** | Loads session.json | Auto-login without credentials |
| **Sync** | Uploads to cloud (if online) | Both local + cloud |

---

**Key Takeaways:**
1. ✅ **Local-first:** All data stored locally, works offline
2. ✅ **Session persistence:** Auto-login via session.json
3. ✅ **Real-time updates:** Polling for Ollama/models
4. ✅ **Error handling:** Graceful fallbacks at every step
5. ✅ **Data safety:** All data survives app restart/uninstall

---

**Last Updated:** December 3, 2025
