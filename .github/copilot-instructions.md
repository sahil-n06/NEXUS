# 🤖 Copilot Instructions for SovereignAI Codebase

This document guides AI agents (GitHub Copilot, Claude, etc.) through the architecture, patterns, and conventions of the SovereignAI codebase. Use these instructions when implementing features, fixing bugs, or refactoring code.

---

## 📋 Quick Reference

| Aspect | Technology | Key Pattern |
|--------|-----------|------------|
| **Frontend** | React 18 + Vite + TailwindCSS | Component → Hook → Service → Store |
| **Backend** | Electron + Node.js + SQLite3 | IPC Handler → Repository → Database |
| **State Management** | Zustand | Store synced with DB via IPC |
| **Local LLM** | Ollama (localhost:11434) | HTTP polling with streaming |
| **Communication** | IPC (Electron) or REST API | Dual-path routing with `isElectron()` |
| **Database** | SQLite3 (better-sqlite3 in Electron) | Migration system with SQL files |

---

## 🏗️ System Architecture

### Big Picture
```
┌─────────────────────────────────────────────┐
│     React Frontend (Renderer Process)        │
│     - Pages, Components, Hooks               │
│     - Zustand Stores for state               │
└──────────────────┬──────────────────────────┘
                   │
             IPC Bridge (preload.ts)
                   │
┌──────────────────▼──────────────────────────┐
│    Electron Main Process (Node.js)           │
│    - IPC Handlers (23+ registered)           │
│    - Repositories (Message, Conversation)    │
│    - Services (Ollama, Context Window)       │
│    - SQLite Database                         │
└─────────────────────────────────────────────┘
                   │
        ┌──────────┴──────────┐
        ▼                     ▼
    Ollama CLI            Cloud APIs
  (localhost:11434)   (Google, OpenAI, etc.)
```

### Data Flow Pattern

**User Message → Completion Response:**
```
1. Frontend (React)
   └─> useMessageStore.createMessage()
   
2. IPC Call (preload.ts)
   └─> window.electronAPI.message.create()
   
3. Main Process Handler (message.handlers.ts)
   └─> messageRepository.create()
   
4. Database (SQLite)
   └─> INSERT INTO messages
   
5. Backend Service (OllamaService)
   └─> Ollama HTTP API (localhost:11434)
   
6. Streaming Response
   └─> Frontend receives chunks
   └─> Store appends to streaming message
   
7. Final Update
   └─> messageRepository.update()
   └─> Database persisted
   └─> UI updated
```

---

## 🎯 Core Patterns

### 1. **Smart Routing Pattern** ⭐ CRITICAL

All frontend services detect runtime environment and route accordingly:

```typescript
// In any service file (smartChat.service.ts, ollama.ts, etc.)
export const isElectron = (): boolean => {
  return typeof window !== 'undefined' && (window as any).electronAPI !== undefined;
};

// Usage in service functions:
export async function sendMessage(conversationId: string, text: string) {
  if (isElectron()) {
    // Use IPC → Local SQLite
    return await (window as any).electronAPI.message.create({
      conversation_id: conversationId,
      text: text,
      sender: 'user'
    });
  } else {
    // Use REST API → Cloud Backend
    return await api.post('/messages', { conversationId, text });
  }
}
```

**Key Points:**
- ✅ Same frontend code works in Electron AND web
- ✅ `isElectron()` check determines data source
- ✅ No hardcoded URLs in frontend
- ❌ Never assume Electron or web — always check first

### 2. **IPC Communication Pattern**

**Frontend → Main Process:**
```typescript
// Frontend (renderer process)
const result = await (window as any).electronAPI.conversation.create('My Chat');

// Returns: { success: boolean, data?: T, error?: string }
if (!result.success) {
  console.error('Failed:', result.error);
}
```

**Main Process Handler (conversation.handlers.ts):**
```typescript
export function registerConversationHandlers() {
  ipcMain.handle('conversation:create', async (event, userId, title) => {
    try {
      const conversationId = conversationRepository.create(userId, title);
      return {
        success: true,
        data: { conversation_id: conversationId, title }
      };
    } catch (error) {
      return {
        success: false,
        error: error.message
      };
    }
  });
}
```

**Response Format (REQUIRED):**
```typescript
interface IPCResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
}
```

**Preload Registration (preload.ts):**
```typescript
const electronAPI = {
  conversation: {
    create: (userId: string, title?: string) => 
      ipcRenderer.invoke('conversation:create', userId, title),
  }
};

contextBridge.exposeInMainWorld('electronAPI', electronAPI);
```

**Key Points:**
- ✅ All IPC responses use `{ success, data, error }` format
- ✅ Preload must register every IPC call before frontend uses it
- ✅ Type safety: Define interfaces in both frontend and backend
- ❌ Never use IPC without preload registration

### 3. **Repository Pattern** (Data Access Layer)

Each domain has a repository: `MessageRepository`, `ConversationRepository`, `ExternalApiRepository`, etc.

**Repository Structure:**
```typescript
export class MessageRepository {
  private db = DatabaseConnection.getConnection();

  create(message: MessageInput): string {
    const id = uuidv4();
    const now = Date.now();
    
    this.db.prepare(`
      INSERT INTO messages (message_id, conversation_id, text, sender, created_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(id, message.conversation_id, message.text, message.sender, now);
    
    console.log('✅ Message created:', id);
    return id;
  }

  getByConversation(conversationId: string): Message[] {
    return this.db.prepare(`
      SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at ASC
    `).all(conversationId) as Message[];
  }

  delete(messageId: string): void {
    this.db.prepare('DELETE FROM messages WHERE message_id = ?').run(messageId);
  }
}
```

**Key Points:**
- ✅ One class per domain entity
- ✅ Methods: `create()`, `getById()`, `getByConversation()`, `update()`, `delete()`
- ✅ Return type safety (interfaces)
- ✅ Logging for debugging
- ❌ Never use raw SQL in handlers — go through repositories

### 4. **State Management Pattern** (Zustand Stores)

Stores sync with database via IPC:

```typescript
// openwebui-v1-frontend/src/stores/useMessageStore.ts
export const useMessageStore = create<MessageState>((set, get) => ({
  messagesByConversation: {},
  isLoading: false,

  loadMessages: async (conversationId: string) => {
    set({ isLoading: true });
    const messages = await api.message.getAll(conversationId);
    
    // Parse attached_files (can be JSON string or object)
    const parsed = messages.map(m => ({
      ...m,
      attachedFiles: typeof m.attached_files === 'string'
        ? JSON.parse(m.attached_files)
        : m.attached_files
    }));
    
    set({
      messagesByConversation: {
        ...get().messagesByConversation,
        [conversationId]: parsed
      },
      isLoading: false
    });
  },

  // Actions update store + trigger API/IPC
  createMessage: async (conversationId, data) => {
    const response = await api.message.create(conversationId, data);
    // Store auto-updates through loadMessages or real-time sync
    return response;
  }
}));
```

**Key Points:**
- ✅ Store actions call API/IPC, not direct DB access
- ✅ Messages grouped by `conversationId` for efficient lookups
- ✅ Parse JSON fields when loading (e.g., `attached_files`)
- ✅ Actions return promises for async operations
- ❌ Never mutate state directly — use `set()` only

### 5. **Message Format Convention**

**Database (snake_case):** 
```sql
CREATE TABLE messages (
  message_id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL,
  sender TEXT NOT NULL,  -- 'user' or 'model'
  text TEXT NOT NULL,
  model TEXT,
  is_comparing INTEGER DEFAULT 0,  -- 0=normal, 1=compare mode
  attached_files TEXT,  -- JSON string
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
```

**Frontend (camelCase):**
```typescript
interface Message {
  _id: string;
  conversation_id: string;
  sender: 'user' | 'assistant';
  text: string;
  model?: string;
  isComparing?: boolean;
  attachedFiles?: FileAttachment[];
  createdAt: string;
}
```

**Conversion (in repository/service):**
```typescript
// DB → Frontend
{
  message_id: 'abc123',
  sender: 'user',
  is_comparing: 1,
  attached_files: '[{"name":"file.txt"}]'  // JSON string
}

// Convert to:
{
  _id: 'abc123',
  id: 'abc123',
  sender: 'user',
  isComparing: true,
  attachedFiles: [{name: 'file.txt'}]  // Parsed object
}
```

**Key Points:**
- ✅ Rename `message_id` → `_id` or `id` for frontend compatibility
- ✅ Parse JSON fields like `attached_files`, `features` 
- ✅ Convert boolean integers: `is_comparing: 1` → `isComparing: true`
- ✅ Rename `sender: 'model'` → `sender: 'assistant'` for UI consistency
- ❌ Never expose snake_case to frontend

### 6. **Database Migration Pattern**

Migrations are SQL files in order:
```
soveriegn-electron/src/database/migrations/
├── 001_initial_schema.sql
├── 002_user_and_cloud.sql
├── 003_feature_x.sql
```

**Running migrations (connection.ts):**
```typescript
private runMigrations(): void {
  const migrationsDir = path.join(__dirname, 'migrations');
  const files = fs.readdirSync(migrationsDir).sort();
  
  for (const file of files) {
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    try {
      this.db.exec(sql);
      console.log(`✅ Migrated: ${file}`);
    } catch (error) {
      console.error(`❌ Migration failed: ${file}`);
      throw error;
    }
  }
}
```

**Adding New Migration:**
1. Create `004_my_feature.sql` in migrations folder
2. Add only new tables/columns (no destructive changes in prod)
3. Add verbose comments explaining each change
4. Test locally with fresh database

**Key Points:**
- ✅ Migrations run automatically on app startup
- ✅ Files execute in alphabetical order
- ✅ Each migration is cumulative
- ❌ Never alter existing migrations (they're immutable)

---

## 📁 File Structure Guide

### Frontend (`openwebui-v1-frontend/src/`)

```
pages/                    # Route pages (Chat.tsx, Settings.tsx)
components/
  ├── chat/              # Chat-specific components
  │   ├── BaseChatInterface.tsx   # Main chat component
  │   ├── MessagesPane.tsx        # Message list
  │   ├── FileAttachmentDisplay.tsx
  │   └── Composer.tsx            # Message input
  └── common/             # Reusable components
  
stores/                   # Zustand stores (SINGLE SOURCE OF TRUTH)
  ├── useMessageStore.ts          # Message state + IPC
  ├── useConversationStore.ts     # Conversation CRUD
  └── useAuthStore.ts             # Auth state
  
services/                 # Business logic
  ├── smartChat.service.ts        # 🌟 Main router (IPC vs REST)
  ├── conversation.ts             # Conversation REST API
  ├── contextWindow.service.ts    # Token management
  └── ollama.ts                   # Local LLM calls
  
hooks/                    # React hooks
  └── useChatMessaging.ts         # Message creation hook
  
lib/
  └── api.ts              # Axios instance, API endpoints
  
utils/                    # Helpers
  └── tokenCounter.ts     # Estimate tokens in text
```

**When to put code where:**
- **Pages**: Route components only (Auth.tsx, Chat.tsx)
- **Components**: UI rendering (never call IPC/API)
- **Services**: Business logic, routing, IPC calls
- **Stores**: State + async actions calling services
- **Hooks**: React logic (useState, useEffect) + store access
- **Utils**: Pure functions (tokenCount, formatDate)

### Backend (`soveriegn-electron/src/`)

```
main.ts                   # 🌟 Entry point - registers all IPC handlers

ipc/                      # IPC handler registration
  ├── conversation.handlers.ts
  ├── message.handlers.ts
  ├── subscription.handlers.ts    # 🟢 BUG FIX: Plan selection
  ├── ollama.handlers.ts
  └── [17+ other handlers]
  
database/
  ├── connection.ts              # Singleton, migration runner
  ├── repositories/              # Data access layer
  │   ├── MessageRepository.ts
  │   ├── ConversationRepository.ts
  │   ├── SubscriptionRepository.ts
  │   └── [10+ others]
  └── migrations/                # SQL schema files
      ├── 001_initial_schema.sql
      └── 002_user_and_cloud.sql
      
services/
  ├── OllamaService.ts           # Local LLM HTTP client
  ├── LocalBackendManager.ts     # Cloud sync + fallback
  ├── ContextWindowService.ts    # Token counting + pruning
  ├── SessionManager.ts          # User sessions
  └── [5+ others]
  
config/
  ├── environment.ts             # ENV_CONFIG singleton
  └── paths.ts                   # App directories
  
types/
  └── electron.d.ts              # Global type definitions
```

---

## 🔍 Critical Implementation Details

### Message Creation Flow (Complete)

**1. Frontend Component:**
```typescript
// BaseChatInterface.tsx
const handleSendMessage = async () => {
  const message = {
    text: inputValue,
    attachedFiles: selectedFiles
  };
  
  await useChatMessaging.sendMessage(conversationId, message);
};
```

**2. Hook:**
```typescript
// useChatMessaging.ts
export const sendMessage = async (conversationId, message) => {
  // Create optimistic message in store
  const tempId = uuidv4();
  useMessageStore.addStreamingMessage(conversationId, tempId);
  
  // Call service
  const result = await smartChat.createMessage(conversationId, message);
};
```

**3. Service Routing:**
```typescript
// smartChat.service.ts
export async function createMessage(conversationId, message) {
  if (isElectron()) {
    return await (window as any).electronAPI.message.create({
      conversation_id: conversationId,
      text: message.text,
      attached_files: JSON.stringify(message.attachedFiles)
    });
  } else {
    return await api.post('/messages', message);
  }
}
```

**4. IPC Handler:**
```typescript
// message.handlers.ts
ipcMain.handle('message:create', async (event, messageData) => {
  try {
    const messageId = messageRepository.create({
      conversation_id: messageData.conversation_id,
      user_id: getCurrentUserId(),
      text: messageData.text,
      attached_files: messageData.attached_files,
      sender: 'user',
      status: 'done'
    });
    
    return {
      success: true,
      data: { message_id: messageId }
    };
  } catch (error) {
    return {
      success: false,
      error: error.message
    };
  }
}
```

**5. Repository Layer:**
```typescript
// MessageRepository.ts
create(message: MessageInput): string {
  const id = uuidv4();
  const now = Date.now();
  
  this.db.prepare(`
    INSERT INTO messages (
      message_id, conversation_id, user_id, sender, text,
      attached_files, status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    message.conversation_id,
    message.user_id,
    message.sender,
    message.text,
    message.attached_files,
    message.status,
    now,
    now
  );
  
  return id;
}
```

**6. Database:**
```sql
-- messages table
INSERT INTO messages (...) VALUES (...)
```

---

## 🐛 Recent Bug Fixes (Learn From These)

### BUG #1: Purchase Plan Not Persisting

**Root Cause:** No IPC handler for selecting a plan. Plan selected in UI but never saved to `license_details` table.

**Fix Location:** `soveriegn-electron/src/ipc/subscription.handlers.ts`

```typescript
ipcMain.handle('subscription:selectPlan', async (event, userId, planData) => {
  try {
    // Check if user migrated (in user_profile) or still onboarding (in cache)
    const existingUser = userRepository.getById(userId);
    
    if (existingUser) {
      // User already migrated → update license_details
      subscriptionRepository.updatePlan(userId, planData);
    } else {
      // User still in onboarding → update cache
      const cached = userCacheRepository.getById(userId);
      cached.plan = planData;
      userCacheRepository.update(cached);
    }
    
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});
```

**Lesson:** If feature works in UI but doesn't persist in DB → missing IPC handler or repository method.

### BUG #2: Orphaned Messages After Conversation Delete

**Root Cause:** `ConversationRepository.delete()` removed conversation but didn't explicitly delete messages. Cascade delete not enforced.

**Fix Location:** `soveriegn-electron/src/database/repositories/ConversationRepository.ts`

```typescript
delete(conversationId: string): void {
  // Step 1: Delete all messages in this conversation
  const deleteMessagesStmt = this.db.prepare(
    'DELETE FROM messages WHERE conversation_id = ?'
  );
  const deleteResult = deleteMessagesStmt.run(conversationId);
  console.log(`✅ Deleted ${deleteResult.changes} messages`);
  
  // Step 2: Delete the conversation
  this.db.prepare('DELETE FROM conversations WHERE conversation_id = ?').run(conversationId);
}
```

**Lesson:** Always delete child records before parent. Add logging to verify counts.

### BUG #3: File Attachment Badge Not Displaying

**Root Cause:** `attached_files` stored as JSON string in DB but never parsed to object. UI component couldn't access file data.

**Fix Location:** `openwebui-v1-frontend/src/stores/useMessageStore.ts`

```typescript
loadMessages: async (conversationId: string) => {
  const messages = await api.message.getAll(conversationId);
  
  const parsed = messages.map(m => {
    // Parse attached_files (can be JSON string or object)
    let attachedFiles = undefined;
    if (m.attached_files) {
      try {
        attachedFiles = typeof m.attached_files === 'string'
          ? JSON.parse(m.attached_files)
          : m.attached_files;
      } catch (e) {
        console.warn('Failed to parse attached_files:', m.attached_files);
      }
    }
    
    return {
      ...m,
      attachedFiles  // Now object, ready for UI
    };
  });
}
```

**Also in:** `openwebui-v1-frontend/src/components/chat/BaseChatInterface.tsx`

```typescript
const messageData = {
  ...message,
  attachedFiles: message.attached_files  // Map to UI component prop
};

return <FileAttachmentDisplay files={messageData.attachedFiles} />;
```

**Lesson:** JSON fields in DB need parsing. Add defensive try-catch. Test with multiple data formats.

---

## 🛠️ Development Workflow

### Setup & Build
```bash
# Install dependencies
npm install  # in openwebui-v1-frontend/
npm install  # in soveriegn-electron/

# Development
npm run dev  # Frontend dev server
npm run electron:dev  # Electron with hot reload

# Build
npm run build
npm run electron:build  # Electron app
```

### Debugging
```typescript
// Frontend console (F12 in Electron)
console.log('Store state:', useMessageStore.getState());
console.log('Is Electron?', (window as any).electronAPI !== undefined);

// Backend console (Electron Dev Tools)
console.log('DB connection:', DatabaseConnection.getConnection());
console.log('Session:', SessionManager.getSession());

// Logging best practices:
console.log('✅ Success case');
console.log('❌ Error case');
console.log('🔥 Critical issue');
console.log('📍 Data point:', dataObj);
```

### Testing Data Flow
```typescript
// Frontend: Verify store action triggers IPC
const msg = await useMessageStore.createMessage(convId, { text: 'test' });
console.assert(msg._id, 'Message should have ID after creation');

// Backend: Verify repository persists
const message = messageRepository.getById(messageId);
console.assert(message !== null, 'Message should exist in DB');

// Cross-check: Reload messages and verify
const reloaded = useMessageStore.getMessages(conversationId);
console.assert(reloaded.length > 0, 'Messages should load from DB');
```

---

## ⚠️ Common Pitfalls & Solutions

### Problem 1: Frontend Can't Find `electronAPI`
```typescript
// ❌ WRONG - Crashes in web mode
const api = (window as any).electronAPI.message;

// ✅ CORRECT - Check first
if (isElectron()) {
  const api = (window as any).electronAPI.message;
}
```

### Problem 2: Message Lost After Reload
```typescript
// ❌ WRONG - Storing in memory only
let messages = [];

// ✅ CORRECT - Store uses persistent DB
useMessageStore.loadMessages(conversationId);
// Zustand + IPC + SQLite = persistent
```

### Problem 3: Type Mismatch Between DB and Frontend
```typescript
// ❌ WRONG - DB returns snake_case
{
  message_id: 'abc',
  is_comparing: 1,
  attached_files: '[{...}]'
}

// ✅ CORRECT - Convert in service/store
{
  _id: 'abc',
  isComparing: true,
  attachedFiles: [{...}]  // Parsed!
}
```

### Problem 4: Orphaned Data
```typescript
// ❌ WRONG - Delete parent only
conversationRepository.delete(convId);

// ✅ CORRECT - Delete children first
messageRepository.deleteByConversation(convId);
conversationRepository.delete(convId);
```

### Problem 5: Race Condition in Streaming
```typescript
// ❌ WRONG - Race between request and update
sendMessage();
updateUIImmediately();  // Message might not be in store yet

// ✅ CORRECT - Wait for async operation
await sendMessage();
updateUI();  // Now safe
```

---

## 📊 Key Metrics & Conventions

### Performance Targets
- **Message creation:** < 100ms (local DB)
- **Conversation load:** < 500ms (Ollama inference excluded)
- **Context window:** 3000-4000 tokens for optimal responses

### Token Estimation
```typescript
// Estimate 1 token per 4 characters
const estimateTokens = (text: string) => Math.ceil(text.length / 4);

// For context pruning, keep room for response
const MAX_CONTEXT_TOKENS = 4000;
const RESPONSE_BUFFER = 1000;
const AVAILABLE_FOR_HISTORY = MAX_CONTEXT_TOKENS - RESPONSE_BUFFER;
```

### Error Handling Standard
```typescript
// Every IPC handler should return standard format
{
  success: boolean;
  data?: T;
  error?: string;  // Human-readable error message
}

// Frontend should always check success:
if (!result.success) {
  showErrorToast(result.error || 'Unknown error');
  return;
}
```

---

## 🔐 Security Patterns

### IPC Security
- ✅ Use `contextBridge.exposeInMainWorld()` to limit exposed APIs
- ✅ Validate all IPC parameters in handlers
- ✅ Never expose raw database queries to frontend
- ❌ Don't use `nodeIntegration: true` (security risk)

### Data Validation
```typescript
// Handler must validate before DB operation
ipcMain.handle('message:create', async (event, data) => {
  // Validate
  if (!data.text || data.text.trim() === '') {
    return { success: false, error: 'Message cannot be empty' };
  }
  if (data.text.length > 10000) {
    return { success: false, error: 'Message too long' };
  }
  
  // Safe to use
  messageRepository.create(data);
});
```

---

## 📚 Related Documentation

After implementing changes, update these docs:
- `Docs/ARCHITECTURE_DIAGRAM.md` - System architecture overview
- `Docs/USER_FLOW_AND_ARCHITECTURE.md` - User journeys and flows
- `Docs/COMPLETE_IMPLEMENTATION_GUIDE.md` - Feature guides
- `FEATURES_LIST.md` - Completed features checklist

---

## 🎓 Learning Path

For AI agents new to this codebase, read in this order:

1. **This file** - Architecture and patterns
2. [ARCHITECTURE_DIAGRAM.md](../Docs/ARCHITECTURE_DIAGRAM.md) - Visual system design
3. [COMPLETE_IMPLEMENTATION_GUIDE.md](../Docs/COMPLETE_IMPLEMENTATION_GUIDE.md) - Implementation examples
4. **Source code:**
   - `soveriegn-electron/src/main.ts` - Entry point
   - `openwebui-v1-frontend/src/services/smartChat.service.ts` - Routing logic
   - `soveriegn-electron/src/database/repositories/MessageRepository.ts` - Repository pattern
   - `openwebui-v1-frontend/src/stores/useMessageStore.ts` - State management

---

## ✅ Before Submitting Code

**Pre-commit checklist:**
- [ ] Pattern follows existing code style (smart routing, repositories, stores)
- [ ] IPC handlers use `{ success, data, error }` format
- [ ] DB → Frontend conversion applied (snake_case → camelCase)
- [ ] JSON fields parsed (try-catch for safety)
- [ ] Type safety: Interfaces defined in both frontend + backend
- [ ] Logging: Critical paths have `console.log('✅')` or `console.error('❌')`
- [ ] Error handling: No unhandled promises
- [ ] No hardcoded URLs (use `smartChat` routing instead)
- [ ] Database: No orphaned records (delete children before parent)
- [ ] No `any` types (use strict TypeScript)

---

**Last Updated:** 2024
**Target Audience:** GitHub Copilot, Claude, and AI coding agents
**Maintenance:** Update when architecture changes or new patterns emerge
