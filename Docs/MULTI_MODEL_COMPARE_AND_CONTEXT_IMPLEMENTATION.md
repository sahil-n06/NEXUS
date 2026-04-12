# 🎯 Multi-Model Compare & Chat Context Implementation Guide

**Version:** 1.0  
**Created:** December 8, 2025  
**Status:** 📋 Planning Phase

---

## 📋 TABLE OF CONTENTS

1. [Overview](#overview)
2. [Feature 1: Multi-Model Compare](#feature-1-multi-model-compare)
3. [Feature 2: Previous Chats as Context](#feature-2-previous-chats-as-context)
4. [Architecture & Design](#architecture--design)
5. [Database Schema Changes](#database-schema-changes)
6. [Implementation Plan](#implementation-plan)
7. [Professional Best Practices](#professional-best-practices)

---

## 🎯 OVERVIEW

### Current Status Analysis

**Tumhare app mein already hai:**
- ✅ Basic Compare UI components (`CompareBar`, `ModelBadge`, `AddModelDialog`)
- ✅ Compare Store with Zustand (`useCompareStore`)
- ✅ Conversation & Message management
- ✅ Local SQLite database
- ✅ Ollama integration for local models
- ✅ Multi-model support (downloaded + API models)

**Jo implement karna hai:**
- ❌ Actual multi-model comparison functionality (parallel responses)
- ❌ Chat history as context system
- ❌ Context selection UI
- ❌ Database schema for context management

---

## 🔥 FEATURE 1: Multi-Model Compare

### What is Multi-Model Compare?

**User Experience:**
```
User types: "Explain quantum computing"

┌─────────────────────────────────────────────────────────┐
│  GPT-4                  │  Claude 3           │  Gemini │
├─────────────────────────┼─────────────────────┼─────────┤
│  Quantum computing      │  Quantum computing  │ Quantum │
│  uses quantum bits...   │  leverages quantum  │ comp... │
│  [Response streaming]   │  [Response stream]  │ [...]   │
└─────────────────────────┴─────────────────────┴─────────┘
```

### Current Implementation Status

**Already Built (70%):**
1. ✅ `useCompareStore` - Store for managing compare state
2. ✅ `CompareBar` - UI bar showing selected models
3. ✅ `ModelBadge` - Individual model chips
4. ✅ `AddModelDialog` - Dialog to add models for comparison
5. ✅ Compare toggle button in `ChatHeader`

**Missing (30%):**
1. ❌ Split-screen layout component
2. ❌ Parallel message sending logic
3. ❌ Individual response streaming per model
4. ❌ Response saving with model association

### How Professional Apps Implement This

**Example: Poe.ai, ChatHub**

```typescript
// Architecture Pattern
1. User Interface Layer
   └─> Split Pane Component (2-4 columns)
       └─> Each pane has its own chat container
       
2. State Management Layer
   └─> Compare Session State
       ├─> Selected Models []
       ├─> Shared User Message
       └─> Individual Model Responses {}
       
3. Message Processing Layer
   └─> Parallel Request Handler
       ├─> Send to Model A (Promise)
       ├─> Send to Model B (Promise)
       └─> Send to Model C (Promise)
       └─> Stream responses independently
       
4. Database Layer
   └─> Store all responses with model_id tag
```

### Technical Implementation Design

#### 1. Split Layout Component

**File:** `nexus-frontend/src/components/Compare/CompareSplitView.tsx`

```typescript
interface CompareSplitViewProps {
  selectedModels: CompareModel[];
  userMessage: string;
  onSendMessage: (message: string) => void;
}

// Layout Strategy:
// - 2 models: 50-50 split
// - 3 models: 33-33-33 split
// - 4 models: 25-25-25-25 split
// - Responsive: Stack vertically on mobile
```

#### 2. Parallel Message Handler

**File:** `nexus-frontend/src/hooks/useCompareMessaging.ts`

```typescript
interface CompareMessagingHook {
  sendCompareMessage: (text: string, models: string[]) => Promise<void>;
  compareResponses: Map<string, StreamingResponse>;
  isAnyStreaming: boolean;
  abortAll: () => void;
}

// Implementation Pattern:
// 1. Create one user message
// 2. For each selected model:
//    - Start independent streaming
//    - Track response state separately
//    - Store with model_id association
// 3. All responses share same conversation_id
```

#### 3. Database Schema for Compare

**Existing Schema (Already Good):**
```sql
-- messages table already supports model association
CREATE TABLE messages (
  message_id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL,
  sender TEXT CHECK(sender IN ('user', 'model')),
  model TEXT,              -- ✅ Already stores model ID
  model_name TEXT,         -- ✅ Already stores display name
  text TEXT NOT NULL,
  -- ... other fields
);
```

**No schema change needed!** Existing structure already supports:
- Multiple model responses for same conversation
- Model identification via `model` field

---

## 🧠 FEATURE 2: Previous Chats as Context

### What is Chat Context?

**User Experience:**
```
User in Chat A: "Explain machine learning"
Bot responds...

Later, User creates Chat B:
[Context Selector Opens]
☐ Chat A - "Explain machine learning" (2 messages)
☐ Chat C - "Python tutorial" (5 messages)
☑ Chat D - "Data science basics" (10 messages)

User: "Now explain neural networks"
Bot gets:
- Full conversation from Chat D as context
- Current message
- Responds with awareness of Chat D context
```

### Professional Implementation Pattern

**Example: ChatGPT Projects, Claude Projects**

```typescript
// Architecture Pattern
1. Context Selection UI
   └─> Show list of previous conversations
   └─> Multi-select with preview
   └─> Token count estimation
   
2. Context Retrieval System
   └─> Fetch selected conversation messages
   └─> Format as conversation history
   └─> Merge with current prompt
   
3. Token Management
   └─> Calculate total context tokens
   └─> Warn if exceeding model limits
   └─> Auto-trim if needed
   
4. Database Schema
   └─> conversation_context table
       ├─> Links conversations together
       └─> Tracks context relationships
```

### Technical Implementation Design

#### 1. Context Selector Component

**File:** `nexus-frontend/src/components/chat/ContextSelector.tsx`

```typescript
interface ContextSelectorProps {
  currentConversationId: string;
  onContextSelect: (conversationIds: string[]) => void;
}

// Features:
// - List all user conversations
// - Show preview (title + message count)
// - Multi-select checkbox
// - Token count indicator
// - Search/filter conversations
```

#### 2. Context Manager Service

**File:** `nexus-electron/src/services/ConversationContextManager.ts`

```typescript
class ConversationContextManager {
  // Get messages from selected conversations
  getContextMessages(conversationIds: string[]): Message[]
  
  // Format messages for model context
  formatAsPromptContext(messages: Message[]): string
  
  // Estimate token count
  estimateTokenCount(messages: Message[]): number
  
  // Save context relationship
  saveContextLink(
    currentConvId: string, 
    contextConvIds: string[]
  ): void
}
```

#### 3. Database Schema for Context

**New Table Needed:**

```sql
-- Track which conversations are used as context
CREATE TABLE conversation_context (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  conversation_id TEXT NOT NULL,      -- Current conversation
  context_conversation_id TEXT NOT NULL, -- Referenced conversation
  created_at INTEGER NOT NULL,
  FOREIGN KEY (conversation_id) REFERENCES conversations(conversation_id),
  FOREIGN KEY (context_conversation_id) REFERENCES conversations(conversation_id),
  UNIQUE(conversation_id, context_conversation_id)
);

-- Index for fast lookup
CREATE INDEX idx_conversation_context 
ON conversation_context(conversation_id);
```

**Additional Fields in conversations table:**

```sql
-- Add metadata column for context settings
ALTER TABLE conversations 
ADD COLUMN context_metadata TEXT; -- JSON string
-- Example: {"includesContext": true, "contextIds": ["conv1", "conv2"]}
```

---

## 🏗️ ARCHITECTURE & DESIGN

### Overall System Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    FRONTEND (React)                          │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  ┌──────────────────────────────────────────────────────┐  │
│  │         Chat Interface (BaseChatInterface)           │  │
│  │                                                       │  │
│  │  ┌─────────────┐  ┌──────────────────────────────┐  │  │
│  │  │ Normal Mode │  │   Compare Mode               │  │  │
│  │  │             │  │                               │  │  │
│  │  │ Single      │  │  ┌─────┐ ┌─────┐ ┌─────┐   │  │  │
│  │  │ Response    │  │  │ M1  │ │ M2  │ │ M3  │   │  │  │
│  │  │ Stream      │  │  └─────┘ └─────┘ └─────┘   │  │  │
│  │  └─────────────┘  └──────────────────────────────┘  │  │
│  │                                                       │  │
│  │  ┌──────────────────────────────────────────────┐   │  │
│  │  │      Context Selector Drawer                 │   │  │
│  │  │  ☑ Conversation A (10 msgs)                  │   │  │
│  │  │  ☐ Conversation B (5 msgs)                   │   │  │
│  │  │  [Apply Context]                             │   │  │
│  │  └──────────────────────────────────────────────┘   │  │
│  └──────────────────────────────────────────────────────┘  │
│                                                              │
├─────────────────────────────────────────────────────────────┤
│                    STATE MANAGEMENT                          │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  • useCompareStore (already exists)                          │
│    └─> selectedModels, isComparing                          │
│                                                              │
│  • useContextStore (NEW - to create)                         │
│    └─> selectedContextConversations                         │
│    └─> contextMessages                                      │
│                                                              │
│  • useConversationStore (existing)                           │
│  • useMessageStore (existing)                                │
│                                                              │
├─────────────────────────────────────────────────────────────┤
│                    HOOKS & SERVICES                          │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  • useCompareMessaging (NEW - to create)                     │
│    └─> Handles parallel model requests                      │
│                                                              │
│  • useContextMessaging (NEW - to create)                     │
│    └─> Injects context into prompts                         │
│                                                              │
├─────────────────────────────────────────────────────────────┤
│                    ELECTRON BACKEND                          │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  • ConversationContextManager (NEW)                          │
│    └─> Manages context relationships                        │
│                                                              │
│  • IPC Handlers (UPDATE existing)                            │
│    └─> conversation:getWithContext                          │
│    └─> context:save                                         │
│    └─> context:load                                         │
│                                                              │
│  • Database (SQLite)                                         │
│    └─> conversation_context table (NEW)                     │
│    └─> conversations.context_metadata (NEW column)          │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

### Data Flow Diagrams

#### Compare Mode Flow

```
User types message
      │
      ▼
CompareBar shows selected models [M1, M2, M3]
      │
      ▼
useCompareMessaging.sendCompareMessage()
      │
      ├─────────────┬─────────────┬─────────────┐
      ▼             ▼             ▼             ▼
   Send to M1   Send to M2   Send to M3
      │             │             │
      ▼             ▼             ▼
   Stream R1     Stream R2     Stream R3
      │             │             │
      └─────────────┴─────────────┴─────────────┘
                    │
                    ▼
          Save all responses to DB
          (same conversation_id, different model fields)
```

#### Context Mode Flow

```
User opens ContextSelector
      │
      ▼
Load all conversations from DB
      │
      ▼
User selects: [Conv A, Conv C]
      │
      ▼
ConversationContextManager.getContextMessages([A, C])
      │
      ▼
Format messages as context:
  "Previous conversation (A):
   User: ...
   Assistant: ...
   
   Previous conversation (C):
   User: ...
   Assistant: ...
   
   Current conversation:
   User: [NEW MESSAGE]"
      │
      ▼
Send to model with full context
      │
      ▼
Save context relationship in conversation_context table
```

---

## 📊 DATABASE SCHEMA CHANGES

### New Migration File

**File:** `nexus-electron/src/database/migrations/004_compare_context.sql`

```sql
-- ========================================
-- Migration 004: Compare & Context Features
-- ========================================

-- Table for tracking conversation context relationships
CREATE TABLE IF NOT EXISTS conversation_context (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  conversation_id TEXT NOT NULL,
  context_conversation_id TEXT NOT NULL,
  order_index INTEGER DEFAULT 0,        -- Order of context application
  tokens_estimated INTEGER,             -- Estimated token count
  created_at INTEGER NOT NULL,
  
  FOREIGN KEY (conversation_id) 
    REFERENCES conversations(conversation_id) 
    ON DELETE CASCADE,
  FOREIGN KEY (context_conversation_id) 
    REFERENCES conversations(conversation_id) 
    ON DELETE CASCADE,
    
  UNIQUE(conversation_id, context_conversation_id)
);

-- Index for fast context lookup
CREATE INDEX IF NOT EXISTS idx_conversation_context_lookup 
ON conversation_context(conversation_id);

-- Index for reverse lookup (which conversations use this as context)
CREATE INDEX IF NOT EXISTS idx_conversation_context_reverse 
ON conversation_context(context_conversation_id);

-- Add metadata column to conversations for context settings
-- Note: SQLite doesn't support ALTER COLUMN, so we use ADD COLUMN
-- This is safe as the column will be NULL for existing rows
ALTER TABLE conversations 
ADD COLUMN context_metadata TEXT;
-- Stores JSON: {"includesContext": true, "contextConvIds": [...], "maxTokens": 4000}

-- Add compare_session column to track compare mode conversations
ALTER TABLE conversations 
ADD COLUMN is_compare_session INTEGER DEFAULT 0;
-- 0 = normal conversation, 1 = compare mode conversation

-- View for easy context retrieval
CREATE VIEW IF NOT EXISTS conversation_with_context AS
SELECT 
  c.*,
  GROUP_CONCAT(cc.context_conversation_id) as context_ids
FROM conversations c
LEFT JOIN conversation_context cc ON c.conversation_id = cc.conversation_id
GROUP BY c.conversation_id;

-- ========================================
-- Verification Queries
-- ========================================

-- Verify tables created
SELECT name FROM sqlite_master 
WHERE type='table' 
AND name IN ('conversation_context');

-- Verify indexes created
SELECT name FROM sqlite_master 
WHERE type='index' 
AND name LIKE 'idx_conversation_context%';
```

---

## 🚀 IMPLEMENTATION PLAN

### Phase 1: Database & Backend Setup (Day 1)

**Tasks:**

1. **Create Migration File**
   - File: `004_compare_context.sql`
   - Add new tables and columns
   - Run migration on app startup

2. **Create Context Manager Service**
   - File: `nexus-electron/src/services/ConversationContextManager.ts`
   - Methods:
     - `saveContextLink()`
     - `getContextMessages()`
     - `removeContextLink()`
     - `getContextConversations()`

3. **Create Context Repository**
   - File: `nexus-electron/src/database/repositories/ConversationContextRepository.ts`
   - CRUD operations for conversation_context table

4. **Add IPC Handlers**
   - File: `nexus-electron/src/ipc/context.handlers.ts`
   - Handlers:
     - `context:save`
     - `context:load`
     - `context:delete`
     - `context:getMessages`

5. **Update Preload**
   - File: `nexus-electron/src/preload.ts`
   - Expose context APIs to frontend

**Expected Output:**
- ✅ Database migration completed
- ✅ Backend services ready
- ✅ IPC communication established

---

### Phase 2: Frontend State Management (Day 2)

**Tasks:**

1. **Create Context Store**
   - File: `nexus-frontend/src/stores/useContextStore.ts`
   - State:
     ```typescript
     {
       selectedContexts: string[],
       contextMessages: Message[],
       isContextEnabled: boolean,
       maxContextTokens: number,
       addContext: (conversationId: string) => void,
       removeContext: (conversationId: string) => void,
       loadContextMessages: () => Promise<void>,
       clearContexts: () => void
     }
     ```

2. **Update Compare Store** (if needed)
   - File: `nexus-frontend/src/stores/useCompareStore.ts`
   - Add compare messaging state

3. **Create API Service**
   - File: `nexus-frontend/src/lib/api.ts`
   - Add context endpoints:
     ```typescript
     context: {
       save: (conversationId, contextIds) => Promise,
       load: (conversationId) => Promise,
       getMessages: (contextIds) => Promise
     }
     ```

**Expected Output:**
- ✅ State management ready
- ✅ API layer configured

---

### Phase 3: Context UI Components (Day 3)

**Tasks:**

1. **Create ContextSelector Component**
   - File: `nexus-frontend/src/components/chat/ContextSelector.tsx`
   - Features:
     - List all conversations
     - Multi-select with checkboxes
     - Preview (title + message count)
     - Token estimation display
     - Search/filter

2. **Create ContextBadge Component**
   - File: `nexus-frontend/src/components/chat/ContextBadge.tsx`
   - Shows active context conversations
   - Remove button

3. **Create ContextDrawer Component**
   - File: `nexus-frontend/src/components/chat/ContextDrawer.tsx`
   - Slide-in drawer from right
   - Wraps ContextSelector

4. **Add Context Button to ChatHeader**
   - File: `nexus-frontend/src/components/chat/ChatHeader.tsx`
   - Button to open ContextDrawer

**Expected Output:**
- ✅ Context selection UI complete
- ✅ User can select conversations as context

---

### Phase 4: Context Integration (Day 4)

**Tasks:**

1. **Create useContextMessaging Hook**
   - File: `nexus-frontend/src/hooks/useContextMessaging.ts`
   - Merges context messages with current prompt
   - Token counting logic
   - Context formatting

2. **Update Chat Messaging Hooks**
   - Files: 
     - `useChatMessaging.ts`
     - `useOllamaChatMessaging.ts`
   - Inject context before sending to model

3. **Update BaseChatInterface**
   - File: `nexus-frontend/src/components/chat/BaseChatInterface.tsx`
   - Integrate ContextDrawer
   - Show active context badges
   - Pass context to messaging hooks

**Expected Output:**
- ✅ Context injection working
- ✅ Models receive context with prompts

---

### Phase 5: Compare UI Components (Day 5)

**Tasks:**

1. **Create CompareSplitView Component**
   - File: `nexus-frontend/src/components/Compare/CompareSplitView.tsx`
   - Split screen layout (2-4 columns)
   - Responsive design
   - Individual chat containers per model

2. **Create CompareMessagePane Component**
   - File: `nexus-frontend/src/components/Compare/CompareMessagePane.tsx`
   - Shows messages for one model
   - Streaming indicator
   - Model header

3. **Update CompareBar**
   - File: `nexus-frontend/src/components/Compare/CompareBar.tsx`
   - Add "Start Compare" button
   - Rearrange layout

**Expected Output:**
- ✅ Compare UI layout complete
- ✅ Multi-column display working

---

### Phase 6: Compare Logic Implementation (Day 6)

**Tasks:**

1. **Create useCompareMessaging Hook**
   - File: `nexus-frontend/src/hooks/useCompareMessaging.ts`
   - Parallel message sending
   - Individual streaming per model
   - Error handling per model

2. **Update BaseChatInterface for Compare Mode**
   - File: `nexus-frontend/src/components/chat/BaseChatInterface.tsx`
   - Conditional rendering: Normal vs Compare view
   - Route messages to appropriate hook

3. **Test Parallel Streaming**
   - Send to multiple models simultaneously
   - Verify independent streaming
   - Check database storage

**Expected Output:**
- ✅ Parallel model requests working
- ✅ Independent streaming functional

---

### Phase 7: Polish & Testing (Day 7)

**Tasks:**

1. **UI/UX Polish**
   - Loading states
   - Error states
   - Empty states
   - Animations

2. **Token Counting**
   - Estimate context tokens
   - Warn on limit exceed
   - Auto-trim options

3. **Testing**
   - Test compare with 2-4 models
   - Test context with multiple conversations
   - Test combined (compare + context)
   - Edge cases

4. **Documentation**
   - User guide
   - Developer docs
   - API docs

**Expected Output:**
- ✅ Production-ready features
- ✅ Documentation complete

---

## 💎 PROFESSIONAL BEST PRACTICES

### Code Organization

```
1. Component Structure
   ├─> Smart Components (connected to stores)
   └─> Dumb Components (pure UI, props only)

2. Hook Patterns
   ├─> Custom hooks for business logic
   ├─> Hooks for API calls
   └─> Hooks for complex state

3. Service Layer
   ├─> Business logic in services
   ├─> Database operations in repositories
   └─> IPC handlers thin (delegate to services)

4. Type Safety
   ├─> TypeScript interfaces for all data
   ├─> Zod for runtime validation
   └─> Type guards for external data
```

### Performance Optimization

```typescript
// 1. Memo expensive components
const CompareSplitView = React.memo(({ models }) => {
  // ...
});

// 2. Use useCallback for handlers
const handleSendMessage = useCallback((text: string) => {
  // ...
}, [dependencies]);

// 3. Virtual scrolling for long context lists
import { useVirtualizer } from '@tanstack/react-virtual';

// 4. Debounce search inputs
const debouncedSearch = useDebouncedCallback(
  (query) => setSearchQuery(query),
  300
);

// 5. Lazy load context messages
const loadContextMessages = async (conversationIds: string[]) => {
  // Only load when needed
};
```

### Error Handling

```typescript
// 1. Try-catch in async operations
try {
  await sendCompareMessage(text, models);
} catch (error) {
  toast({
    title: "Failed to send message",
    description: error.message,
    variant: "destructive"
  });
  // Log to monitoring service
  logError(error);
}

// 2. Graceful degradation
if (modelA fails) {
  // Continue with modelB and modelC
  // Show error for modelA only
}

// 3. User feedback
// Always show loading states
// Always show error messages
// Always provide retry options
```

### Testing Strategy

```typescript
// 1. Unit Tests
// Test hooks independently
describe('useCompareMessaging', () => {
  it('sends messages to multiple models in parallel', async () => {
    // ...
  });
});

// 2. Integration Tests
// Test components with stores
describe('CompareSplitView', () => {
  it('renders correct number of panes', () => {
    // ...
  });
});

// 3. E2E Tests
// Test full user flows
test('user can compare 3 models', async () => {
  // 1. Select 3 models
  // 2. Type message
  // 3. Verify 3 responses appear
});
```

---

## 🎯 SUCCESS CRITERIA

### Feature 1: Multi-Model Compare

- [ ] User can select 2-4 models for comparison
- [ ] User can send one message to all selected models
- [ ] All models respond in parallel with independent streaming
- [ ] Responses display in split-screen layout
- [ ] All responses saved to database with model association
- [ ] User can remove models from comparison
- [ ] Responsive design works on different screen sizes

### Feature 2: Previous Chats as Context

- [ ] User can open context selector
- [ ] User can select multiple previous conversations
- [ ] Selected conversations show as context badges
- [ ] Context messages merged into prompt correctly
- [ ] Token count estimation displayed
- [ ] Warning shown if exceeding model limits
- [ ] Context saved to database
- [ ] Context persists across app restarts

### Combined Features

- [ ] User can use both features together (compare + context)
- [ ] Context applies to all models in comparison
- [ ] Performance remains smooth with context + compare
- [ ] Error handling works correctly in all scenarios

---

## 📝 NOTES

### Token Management

```typescript
// Example token estimation
function estimateTokens(text: string): number {
  // Rough estimation: 1 token ≈ 4 characters
  return Math.ceil(text.length / 4);
}

// Model limits (examples)
const MODEL_LIMITS = {
  'gpt-4': 8192,
  'gpt-3.5-turbo': 4096,
  'claude-3': 100000,
  'llama2': 4096
};
```

### Context Formatting

```typescript
// Example context formatting
function formatContextForPrompt(
  contextMessages: Message[], 
  currentMessage: string
): string {
  const contextPart = contextMessages
    .map(msg => `${msg.role}: ${msg.content}`)
    .join('\n\n');
    
  return `
Previous conversation context:
${contextPart}

Current message:
${currentMessage}
`;
}
```

---

## 🔗 RELATED DOCUMENTATION

- [ARCHITECTURE_DIAGRAM.md](./ARCHITECTURE_DIAGRAM.md)
- [USER_FLOW_AND_ARCHITECTURE.md](./USER_FLOW_AND_ARCHITECTURE.md)
- [DATA_STORAGE_GUIDE.md](./DATA_STORAGE_GUIDE.md)
- [SESSION_MANAGEMENT_GUIDE.md](./SESSION_MANAGEMENT_GUIDE.md)

---

**End of Implementation Guide**

Yeh complete guide hai dono features ke liye. Ready ho toh proceed karte hain implementation pe! 🚀
