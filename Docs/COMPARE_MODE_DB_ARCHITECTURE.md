# Compare Mode Database Architecture - Discussion

## 🔍 Current Messages Table Schema

```sql
CREATE TABLE IF NOT EXISTS messages (
  message_id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  sender TEXT NOT NULL CHECK(sender IN ('user', 'model')),
  prompt TEXT,
  text TEXT NOT NULL,
  model TEXT,              -- ⚠️ Single model only (string)
  model_name TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  error TEXT,
  usage_prompt_tokens INTEGER,
  usage_completion_tokens INTEGER,
  usage_total_tokens INTEGER,
  attached_files TEXT,     -- Already JSON (for multiple files)
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (conversation_id) REFERENCES conversations(conversation_id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES user_settings(user_id) ON DELETE CASCADE
);
```

**Current Limitations:**
- ❌ `model` field: Single string (only 1 model)
- ❌ `text` field: Single response (assistant can only reply once)
- ❌ No way to identify if this message is from compare mode
- ❌ No way to store multiple responses from multiple models
- ❌ When reopening app: Can't tell if chat was comparing or normal

---

## 💡 Your Proposed Solution

**Add `is_comparing` column to messages table:**

```typescript
// When is_comparing = false (Normal Mode):
{
  message_id: "msg-123",
  sender: "user",
  text: "Explain AI",
  model: "gemma:2b",           // String - single model
  is_comparing: false,
  // Later, assistant response:
  text: "AI is...",            // String - single response
  model_name: "gemma:2b"
}

// When is_comparing = true (Compare Mode):
{
  message_id: "msg-124",
  sender: "user",
  text: "Explain AI",
  model: JSON.stringify([      // Array - multiple models
    { id: "model1", name: "gemma:2b", display_name: "Gemma 2B" },
    { id: "model2", name: "llama:2.7b", display_name: "Llama 2.7B" },
    { id: "model3", name: "phi:latest", display_name: "Phi Latest" }
  ]),
  is_comparing: true,
  // Later, assistant responses (multiple):
  text: JSON.stringify([       // Array - multiple responses
    { model: "gemma:2b", response: "AI is a technology..." },
    { model: "llama:2.7b", response: "AI refers to..." },
    { model: "phi:latest", response: "Artificial Intelligence..." }
  ]),
  model_name: "gemma:2b|llama:2.7b|phi:latest"  // Pipe-separated for quick reference
}
```

---

## ✅ My Proposed Approach (RECOMMENDED)

I agree with your approach but with one addition:

### Modify MESSAGES table with 2 new columns:

```sql
ALTER TABLE messages ADD COLUMN is_comparing INTEGER DEFAULT 0;
ALTER TABLE messages ADD COLUMN response_models TEXT;  -- JSON array of response objects
```

### Column Details:

| Column | Type | Normal Mode | Compare Mode | Purpose |
|--------|------|-------------|--------------|---------|
| `model` | TEXT | "gemma:2b" | JSON stringified array | Single or multiple models |
| `model_name` | TEXT | "Gemma 2B" | "Model1\|Model2\|Model3" | Quick reference |
| `text` (assistant) | TEXT | Single string | JSON stringified array | Single response or multiple |
| `is_comparing` | INT | 0 | 1 | **NEW** - Flag to identify compare mode |
| `response_models` | TEXT | NULL | JSON array | **NEW** - Store model info with responses |

---

## 🗂️ Data Structure Examples

### Example 1: Normal Mode Message

**User Message:**
```json
{
  "message_id": "user-001",
  "conversation_id": "conv-123",
  "user_id": "desktop-user",
  "sender": "user",
  "text": "What is machine learning?",
  "model": "gemma:2b",
  "model_name": "Gemma 2B",
  "is_comparing": 0,
  "response_models": null,
  "status": "done",
  "created_at": 1705305600
}
```

**Assistant Response:**
```json
{
  "message_id": "asst-001",
  "conversation_id": "conv-123",
  "user_id": "desktop-user",
  "sender": "model",
  "text": "Machine learning is a subset of AI...",
  "model": "gemma:2b",
  "model_name": "Gemma 2B",
  "is_comparing": 0,
  "response_models": null,
  "status": "done",
  "created_at": 1705305610
}
```

---

### Example 2: Compare Mode Messages

**User Message:**
```json
{
  "message_id": "user-002",
  "conversation_id": "conv-124",
  "user_id": "desktop-user",
  "sender": "user",
  "text": "What is machine learning?",
  "model": "[{\"id\":\"ollama-gemma:2b\",\"name\":\"gemma:2b\",\"display_name\":\"Gemma 2B\",\"category\":\"Local\",\"provider\":\"ollama\"},{\"id\":\"ollama-llama:2.7b\",\"name\":\"llama:2.7b\",\"display_name\":\"Llama 2.7B\",\"category\":\"Local\",\"provider\":\"ollama\"},{\"id\":\"ollama-phi:latest\",\"name\":\"phi:latest\",\"display_name\":\"Phi Latest\",\"category\":\"Local\",\"provider\":\"ollama\"}]",
  "model_name": "Gemma 2B|Llama 2.7B|Phi Latest",
  "is_comparing": 1,
  "response_models": null,
  "status": "done",
  "created_at": 1705305700
}
```

**Assistant Response (Multiple):**
```json
{
  "message_id": "asst-002",
  "conversation_id": "conv-124",
  "user_id": "desktop-user",
  "sender": "model",
  "text": "[{\"model\":\"gemma:2b\",\"model_display\":\"Gemma 2B\",\"response\":\"Machine learning is a type of artificial intelligence...\"},{\"model\":\"llama:2.7b\",\"model_display\":\"Llama 2.7B\",\"response\":\"Machine Learning (ML) refers to systems that learn...\"},{\"model\":\"phi:latest\",\"model_display\":\"Phi Latest\",\"response\":\"Machine learning is a computational approach...\"}]",
  "model": "[{\"id\":\"ollama-gemma:2b\",\"name\":\"gemma:2b\",...},{...},{...}]",  // Same as user message
  "model_name": "Gemma 2B|Llama 2.7B|Phi Latest",
  "is_comparing": 1,
  "response_models": "[{\"model\":\"gemma:2b\",\"model_display\":\"Gemma 2B\",\"response\":\"...\"},{\"model\":\"llama:2.7b\",\"model_display\":\"Llama 2.7B\",\"response\":\"...\"},{\"model\":\"phi:latest\",\"model_display\":\"Phi Latest\",\"response\":\"...\"}]",
  "status": "done",
  "created_at": 1705305720
}
```

---

## 📋 Implementation Plan

### Step 1: Create Migration (Modify 001_app_foundation.sql)

**Add these columns to MESSAGES table:**
```sql
CREATE TABLE IF NOT EXISTS messages (
  -- ... existing columns ...
  is_comparing INTEGER DEFAULT 0,      -- 0 = normal, 1 = compare mode
  response_models TEXT,                -- JSON array of {model, model_display, response}
  -- ... rest of columns ...
);
```

### Step 2: Backend Handler Updates

**File**: `src/ipc/message.handlers.ts`

```typescript
ipcMain.handle('message:create', async (event, messageData) => {
  // messageData now includes:
  // - is_comparing: boolean flag
  // - model: string OR JSON stringified array
  // - compare_models: if is_comparing=true, this is array of models
  
  const dataToStore = {
    // ... existing fields ...
    is_comparing: messageData.compare_models?.length > 0 ? 1 : 0,
    response_models: null,  // Set when assistant responds
    // For compare mode, store full model details in 'model' field as JSON
    model: messageData.compare_models?.length > 0 
      ? JSON.stringify(messageData.compare_models)
      : messageData.model,
    model_name: messageData.compare_models?.length > 0
      ? messageData.compare_models.map(m => m.display_name).join('|')
      : messageData.model_name
  };
});
```

### Step 3: Frontend Query Updates

**When fetching messages:**
```typescript
// Fetch message and check if comparing
const message = await db.getOne('messages', messageId);

if (message.is_comparing) {
  // Parse as array
  const models = JSON.parse(message.model);
  const responses = JSON.parse(message.response_models);
  // Display as comparison view
} else {
  // Parse as normal single response
  const model = message.model;
  const response = message.text;
  // Display as normal chat
}
```

---

## 🎯 Benefits of This Approach

| Aspect | Benefit |
|--------|---------|
| **Backward Compatible** | Normal mode still works as before (is_comparing=0) |
| **Identifier** | `is_comparing` flag clearly identifies compare mode chats |
| **Scalable** | Can support 1-N models without schema changes |
| **Queryable** | Can filter: `SELECT * FROM messages WHERE is_comparing=1` |
| **App Reopen** | When app reopens, can load compare chats correctly |
| **Migration Safe** | Only 2 new columns, all existing data preserved |
| **No Breaking Changes** | Existing code continues to work, new code handles is_comparing |

---

## ⚠️ Considerations

### 1. **Text Field - Single vs Multiple Responses**

**Option A** (Currently Planned):
- `text` field stores JSON array for compare mode:
```json
[
  { "model": "gemma:2b", "response": "..." },
  { "model": "llama:2.7b", "response": "..." },
  { "model": "phi:latest", "response": "..." }
]
```
- **Pro**: All responses in one record
- **Con**: Text field now has dual meaning (string or JSON)

**Option B** (Alternative):
- Keep `text` as single string for main response
- Use `response_models` for all responses
- **Pro**: Clear separation
- **Con**: More complex queries

**Current Plan**: Use Option A (what you suggested)

---

### 2. **Model Field - String vs JSON Array**

Currently planned:
- `model = JSON.stringify([...])` for compare mode
- `model = "gemma:2b"` for normal mode
- **Pro**: Clear differentiation
- **Con**: Always check `is_comparing` before parsing

---

## 🔄 Query Examples

### Query 1: Get all compare mode conversations
```sql
SELECT DISTINCT conversation_id 
FROM messages 
WHERE is_comparing = 1 
AND user_id = 'desktop-user';
```

### Query 2: Get all messages for a conversation with full details
```sql
SELECT * 
FROM messages 
WHERE conversation_id = 'conv-123' 
ORDER BY created_at ASC;
```

### Query 3: Get assistant responses from compare mode
```sql
SELECT 
  message_id,
  model,              -- Contains JSON array
  text,               -- Contains JSON array
  response_models,    -- Contains JSON array
  created_at
FROM messages 
WHERE conversation_id = 'conv-123' 
AND sender = 'model' 
AND is_comparing = 1;
```

---

## ✅ Decision Points

**Before I create the migration, please confirm:**

1. ✅ Add `is_comparing INTEGER DEFAULT 0` column? 
   - YES / NO

2. ✅ Add `response_models TEXT` column?
   - YES / NO

3. ✅ Store multiple responses in `text` as JSON array?
   - YES (use Option A) / NO (use Option B - keep separate)

4. ✅ Store compare mode models in `model` field as JSON string?
   - YES / NO

5. ✅ Use pipe-separated display names in `model_name` for compare?
   - YES (e.g., "Model1|Model2|Model3") / NO (use different format)

6. ✅ Ready to modify existing 001_app_foundation.sql?
   - YES / NO

---

**Once you confirm, I'll:**
1. ✅ Update the migration file (001_app_foundation.sql)
2. ✅ Update backend IPC handler (message.handlers.ts)
3. ✅ Update frontend message saving (smartChat.service.ts)
4. ✅ Update message display logic (BaseChatInterface.tsx)
5. ✅ Create document with new message structure & queries

