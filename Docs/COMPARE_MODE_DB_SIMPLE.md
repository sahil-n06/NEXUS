# Compare Mode Database - Practical Implementation

## 📊 Current Database State (From Visual)

Looking at your actual messages table:

| message_id | sender | text | model | is_comparing | 
|---|---|---|---|---|
| 01597caa... | user | "Hello This is ..." | gemma:2b | 0 |
| 9ca07127... | model | "Hello! It's great to ..." | gemma:2b | 0 |
| bd294a1e... | user | "/read" | - | 0 |
| 27b3c5f1... | model | "**Tasks:**" | gemma:2b | 0 |

**Current Structure:**
- Single `model` field (string) - one model only
- Single `text` field (string) - one response only
- No way to identify compare mode chats
- Need to add: `is_comparing` column

---

## ✅ Proposed Solution (Simple & Practical)

### Step 1: Add ONE Column to MESSAGES Table

```sql
ALTER TABLE messages ADD COLUMN is_comparing INTEGER DEFAULT 0;
```

That's it! No need for `response_models` column. Everything goes into existing fields.

---

## 📋 Data Structure - Normal vs Compare Mode

### Normal Mode (Current - is_comparing = 0)

**User sends message:**
```json
{
  "message_id": "user-msg-001",
  "conversation_id": "conv-123",
  "sender": "user",
  "text": "What is machine learning?",
  "model": "gemma:2b",
  "is_comparing": 0,
  "status": "done"
}
```

**Assistant responds:**
```json
{
  "message_id": "asst-msg-001",
  "conversation_id": "conv-123",
  "sender": "model",
  "text": "Machine learning is a subset of AI that...",
  "model": "gemma:2b",
  "is_comparing": 0,
  "status": "done"
}
```

---

### Compare Mode (New - is_comparing = 1)

**User sends message (same text, but 3 models selected):**
```json
{
  "message_id": "user-msg-002",
  "conversation_id": "conv-124",
  "sender": "user",
  "text": "What is machine learning?",
  "model": "[{\"id\":\"ollama-gemma:2b\",\"name\":\"gemma:2b\",\"display_name\":\"Gemma 2B\",\"category\":\"Local\",\"provider\":\"ollama\"},{\"id\":\"ollama-llama:2.7b\",\"name\":\"llama:2.7b\",\"display_name\":\"Llama 2.7B\",\"category\":\"Local\",\"provider\":\"ollama\"},{\"id\":\"ollama-phi:latest\",\"name\":\"phi:latest\",\"display_name\":\"Phi Latest\",\"category\":\"Local\",\"provider\":\"ollama\"}]",
  "is_comparing": 1,
  "status": "done"
}
```

**Assistant responds (3 different responses):**
```json
{
  "message_id": "asst-msg-002",
  "conversation_id": "conv-124",
  "sender": "model",
  "text": "[{\"model\":\"gemma:2b\",\"model_display\":\"Gemma 2B\",\"response\":\"Machine learning is a type of AI...\"},{\"model\":\"llama:2.7b\",\"model_display\":\"Llama 2.7B\",\"response\":\"ML is a computational approach...\"},{\"model\":\"phi:latest\",\"model_display\":\"Phi Latest\",\"response\":\"Machine Learning refers to systems...\"}]",
  "model": "[{\"id\":\"ollama-gemma:2b\",\"name\":\"gemma:2b\",\"display_name\":\"Gemma 2B\",...},{...},{...}]",
  "is_comparing": 1,
  "status": "done"
}
```

---

## 🔄 Data Flow (Step by Step)

### Frontend Sending (Compare Mode)

1. **User types:** "What is AI?"
2. **User selects 3 models:** gemma, llama, phi
3. **Click Send:**
   ```typescript
   // BaseChatInterface.tsx - useChatMessaging hook
   const selectedModels = useCompareStore.getState().selectedModels;
   const isComparing = selectedModels.length > 0;
   
   // Save user message with compare flag
   await smartChat.postMessage(
     conversationId,
     "What is AI?",
     "gemma:2b",  // Primary model
     [],
     isComparing ? selectedModels : undefined  // Array of 3 models
   );
   ```

4. **smartChat.postMessage creates:**
   ```typescript
   const messageData = {
     conversation_id: "conv-124",
     user_id: "desktop-user",
     sender: "user",
     text: "What is AI?",
     model: isComparing ? JSON.stringify(selectedModels) : "gemma:2b",
     is_comparing: isComparing ? 1 : 0,
     status: "done"
   };
   
   // Sends to backend via IPC
   await window.electronAPI.send('message:create', messageData);
   ```

5. **Backend receives and saves:**
   ```typescript
   // message.handlers.ts
   ipcMain.handle('message:create', async (event, messageData) => {
     const result = await localBackendManager.createMessage({
       message_id: generateId(),
       conversation_id: messageData.conversation_id,
       user_id: messageData.user_id,
       sender: messageData.sender,
       text: messageData.text,
       model: messageData.model,  // Could be string OR JSON string
       is_comparing: messageData.is_comparing,
       status: messageData.status
     });
     return result;
   });
   ```

---

### Backend Sending Response (Compare Mode)

When backend sends response from 3 models:

```typescript
// Backend service (future implementation)
const responses = {
  "gemma:2b": "Machine learning is a type of AI...",
  "llama:2.7b": "ML is a computational approach...",
  "phi:latest": "Machine Learning refers to systems..."
};

// Create response message
const responseMessage = {
  message_id: generateId(),
  conversation_id: "conv-124",
  user_id: "desktop-user",
  sender: "model",
  text: JSON.stringify([
    { model: "gemma:2b", model_display: "Gemma 2B", response: responses["gemma:2b"] },
    { model: "llama:2.7b", model_display: "Llama 2.7B", response: responses["llama:2.7b"] },
    { model: "phi:latest", model_display: "Phi Latest", response: responses["phi:latest"] }
  ]),
  model: JSON.stringify([...models array...]),  // Same as user message
  is_comparing: 1,
  status: "done"
};

// Save to database
await localBackendManager.createMessage(responseMessage);
```

---

## 🎨 Frontend Display Logic

### When Fetching Messages

```typescript
// BaseChatInterface.tsx or MessagesPane.tsx
async function displayMessage(messageData) {
  if (messageData.is_comparing === 1) {
    // COMPARE MODE - Show tabs view
    const modelList = JSON.parse(messageData.model);  // Get model names for tabs
    
    if (messageData.sender === "user") {
      // User message - show once
      showUserMessage(messageData.text);
    } else if (messageData.sender === "model") {
      // Assistant response - show as tabs
      const responses = JSON.parse(messageData.text);  // [{ model, model_display, response }, ...]
      
      return (
        <CompareChatView
          responses={responses}
          tabHeaders={modelList}  // Use display_name from model array
        />
      );
    }
  } else {
    // NORMAL MODE - Show single response
    if (messageData.sender === "user") {
      showUserMessage(messageData.text);
    } else {
      showAssistantMessage(messageData.text, messageData.model);
    }
  }
}
```

---

## 📝 Code Changes Required

### 1. Update Migration (001_app_foundation.sql)

Add this to MESSAGES table:
```sql
CREATE TABLE IF NOT EXISTS messages (
  message_id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  sender TEXT NOT NULL CHECK(sender IN ('user', 'model')),
  prompt TEXT,
  text TEXT NOT NULL,
  model TEXT,
  model_name TEXT,
  is_comparing INTEGER DEFAULT 0,      -- ✅ NEW COLUMN
  status TEXT NOT NULL DEFAULT 'pending',
  error TEXT,
  usage_prompt_tokens INTEGER,
  usage_completion_tokens INTEGER,
  usage_total_tokens INTEGER,
  attached_files TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (conversation_id) REFERENCES conversations(conversation_id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES user_settings(user_id) ON DELETE CASCADE
);
```

### 2. Update Backend IPC Handler

```typescript
// nexus-electron/src/ipc/message.handlers.ts
ipcMain.handle('message:create', async (event, messageData) => {
  const result = await localBackendManager.createMessage({
    message_id: messageData.message_id,
    conversation_id: messageData.conversation_id,
    user_id: messageData.user_id,
    sender: messageData.sender,
    text: messageData.text,
    model: messageData.model,
    is_comparing: messageData.is_comparing || 0,  // Add this
    status: messageData.status
  });
  return result;
});
```

### 3. Update Frontend Message Saving

```typescript
// src/services/smartChat.service.ts
export async function postMessage(
  conversationId: string,
  content: string,
  model?: string,
  attachedFiles?: any[],
  compareModels?: any[]
) {
  const isComparing = compareModels && compareModels.length > 0;
  
  const messageData = {
    conversation_id: conversationId,
    user_id: "desktop-user",
    sender: 'user',
    text: content,
    model: isComparing ? JSON.stringify(compareModels) : model || '',
    is_comparing: isComparing ? 1 : 0,  // Add this
    status: 'done'
  };

  await window.electronAPI.send('message:create', messageData);
}
```

### 4. Update Message Display

```typescript
// src/components/chat/MessagesPane.tsx or CompareChatView.tsx
function renderMessage(message: any) {
  if (message.is_comparing === 1) {
    // Parse and show as tabs
    const models = JSON.parse(message.model);
    const responses = JSON.parse(message.text);
    
    return (
      <TabView
        tabs={models.map(m => m.display_name)}
        responses={responses}
      />
    );
  } else {
    // Show normally
    return <NormalMessage text={message.text} model={message.model} />;
  }
}
```

---

## 🧪 Database Examples (Real Data)

### Normal Mode (is_comparing = 0)
```
User message:
├── message_id: "user-001"
├── sender: "user"
├── text: "Hello This is ..."
├── model: "gemma:2b"
├── is_comparing: 0
└── created_at: 1763308072647

Assistant response:
├── message_id: "asst-001"
├── sender: "model"
├── text: "Hello! It's great to ..."
├── model: "gemma:2b"
├── is_comparing: 0
└── created_at: 1763308081769
```

### Compare Mode (is_comparing = 1)
```
User message:
├── message_id: "user-002"
├── sender: "user"
├── text: "Compare these models"
├── model: "[{\"id\":\"ollama-gemma:2b\",\"name\":\"gemma:2b\",\"display_name\":\"Gemma 2B\",...},{\"id\":\"ollama-llama:2.7b\",...},{\"id\":\"ollama-phi:latest\",...}]"
├── is_comparing: 1
└── created_at: 1763308090000

Assistant response:
├── message_id: "asst-002"
├── sender: "model"
├── text: "[{\"model\":\"gemma:2b\",\"model_display\":\"Gemma 2B\",\"response\":\"...\"},{\"model\":\"llama:2.7b\",\"model_display\":\"Llama 2.7B\",\"response\":\"...\"},{\"model\":\"phi:latest\",\"model_display\":\"Phi Latest\",\"response\":\"...\"}]"
├── model: "[{\"id\":\"ollama-gemma:2b\",...},{...},{...}]"
├── is_comparing: 1
└── created_at: 1763308100000
```

---

## ✅ Summary

**What we're doing:**
1. ✅ Add single `is_comparing` column (0 or 1)
2. ✅ Store model array as JSON in `model` field (when comparing)
3. ✅ Store response array as JSON in `text` field (when comparing)
4. ✅ Frontend checks `is_comparing` flag
5. ✅ If 1: Parse and show tabs, extract model names from array
6. ✅ If 0: Show normally (backward compatible)

**Benefits:**
- ✅ Minimal schema change (1 column only)
- ✅ Backward compatible (existing data works as is)
- ✅ Clear identifier (`is_comparing` flag)
- ✅ Scalable (can support N models)
- ✅ App reopens show compare chats correctly
- ✅ Simple to query: `WHERE is_comparing = 1`

---

## 🎯 Immediate Next Steps

Ready to modify:
1. **001_app_foundation.sql** - Add `is_comparing` column
2. **smartChat.service.ts** - Send `is_comparing` flag
3. **message.handlers.ts** - Store `is_comparing` in database
4. **CompareChatView.tsx** - Parse and display tabs using `is_comparing` flag

**Confirm and I'll implement these 4 files!** ✅
