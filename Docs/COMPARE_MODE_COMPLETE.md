# Compare Mode Implementation - Complete Guide

## 🎯 What's Implemented

✅ Frontend validation before sending messages  
✅ Compare mode data collection from Zustand store  
✅ Multi-layer logging (component → hook → service → backend)  
✅ JSON serialization of compare models  
✅ Toast error handling for missing models  

---

## 📁 Files Modified (5)

### 1. `src/components/chat/BaseChatInterface.tsx` - Validation & Logging
```typescript
// Validate before send
if (!selectedModel && !isComparing) {
  toast({ title: "No Model Selected", variant: "destructive" });
  return;
}

// Log with compare data
console.log('🔥 [BaseChatInterface] handleSend called:', {
  selectedModel,
  compareMode,
  isComparing,
  selectedModelsForComparison: isComparing 
    ? selectedModels.map(m => ({ id: m.id, name: m.name, display_name: m.display_name }))
    : null
});
```

### 2. `src/hooks/useChatMessaging.ts` - Data Collection
```typescript
import { useCompareStore } from "@/stores/useCompareStore";

const selectedModels = useCompareStore.getState().selectedModels;
const isComparing = selectedModels.length > 0;

await smartChat.postMessage(
  conversationId,
  text,
  selectedModel,
  attachedFiles,
  isComparing ? selectedModels : undefined  // Pass compare models
);

console.log('🔥 [useChatMessaging] About to save:', {
  model: selectedModel,
  isComparing,
  compareModels: isComparing ? selectedModels.map(...) : null
});
```

### 3. `src/services/smartChat.service.ts` - Transform & Send
```typescript
export async function postMessage(
  conversationId: string,
  content: string,
  model?: string,
  attachedFiles?: any[],
  compareModels?: any[]  // NEW parameter
) {
  const messageData = {
    conversation_id: conversationId,
    user_id: userId,
    sender: 'user',
    text: content,
    model: model || '',
    compare_mode: compareModels && compareModels.length > 0,
    compare_models: compareModels && compareModels.length > 0
      ? JSON.stringify(compareModels)
      : null,
    status: 'done'
  };

  console.log('🔥 [smartChat.postMessage] Calling IPC:', messageData);
  
  await window.electronAPI.send('message:create', messageData);
}
```

### 4. `src/ipc/message.handlers.ts` - Frontend IPC Handler
```typescript
// Browser-side IPC - receives response from backend
window.electronAPI.on('message:created', (data) => {
  console.log('✅ Message created:', data);
});
```

### 5. `nexus-electron/src/ipc/message.handlers.ts` - Backend IPC Handler
```typescript
ipcMain.handle('message:create', async (event, messageData) => {
  console.log('\n🟢🟢🟢 MESSAGE RECEIVED FROM FRONTEND 🟢🟢🟢');
  console.log('📨 MESSAGE DATA:', {
    text: messageData?.text?.substring(0, 100),
    model: messageData?.model,
    compare_mode: messageData?.compare_mode,
    compare_models: messageData?.compare_models
  });

  // Parse compare models if present
  if (messageData?.compare_models && typeof messageData.compare_models === 'string') {
    try {
      const parsedModels = JSON.parse(messageData.compare_models);
      console.log('🎯 PARSED COMPARE MODELS:', parsedModels);
    } catch (e) {
      console.log('⚠️ Failed to parse compare_models');
    }
  }

  // Save to database
  const result = await localBackendManager.createMessage(messageData);
  console.log('✅ MESSAGE CREATED:', result);
  
  return result;
});
```

---

## 📊 Data Structure

### Message Object Sent to Backend:
```typescript
{
  conversation_id: string,      // "conv-123"
  user_id: string,              // "desktop-user"
  sender: "user",               // Always "user" for user messages
  text: string,                 // Message content
  model: string,                // Selected main model (e.g., "gemma:2b")
  compare_mode: boolean,        // true if comparing, false otherwise
  compare_models: string|null,  // JSON stringified array of models (or null)
  status: "done",               // Message status
  attached_files?: string       // Optional: JSON stringified files array
}
```

### Parsed Compare Models Array:
```typescript
[
  {
    id: "ollama-gemma:2b",
    name: "gemma:2b",
    display_name: "Gemma 2B",
    category: "Local",
    provider: "ollama",
    performance_tier: "balanced",
    size: "2.5B"
  },
  {
    id: "ollama-llama:2.7b",
    name: "llama:2.7b",
    display_name: "Llama 2.7B",
    category: "Local",
    provider: "ollama",
    performance_tier: "balanced",
    size: "2.7B"
  }
  // ... more models
]
```

---

## 🧪 Testing

### Test 1: Normal Mode
```
1. Select "gemma:2b" from header
2. Type: "Hello"
3. Send

Expected:
✅ Message appears in chat
✅ Browser console: compareMode: false, selectedModelsForComparison: null
✅ Electron console: compare_mode: false, compare_models: null
```

### Test 2: No Model (Error Case)
```
1. Don't select any model
2. Type: "Hello"
3. Try to send

Expected:
✅ TOAST ERROR: "No Model Selected"
✅ Message NOT sent
✅ NO logs in either console
```

### Test 3: Compare Mode
```
1. Select "gemma:2b"
2. Click "Compare" button
3. Add "llama:2.7b" from dropdown
4. Add "phi:latest" from dropdown
5. Type: "Compare models"
6. Send

Expected (Browser Console):
✅ compareMode: true
✅ isComparing: true
✅ selectedModelsForComparison: [3 models]

Expected (Electron Console):
✅ compare_mode: true
✅ compare_models: "[{...}, {...}, {...}]"
✅ PARSED COMPARE MODELS: [3 objects with id, name, display_name, etc]
```

---

## 🔍 Console Log Sequence

### Browser Console Output:
```
1. 🔥 [BaseChatInterface] handleSend called:
   - selectedModel: "gemma:2b"
   - compareMode: true/false
   - isComparing: true/false
   - selectedModelsForComparison: [...]

2. 🔥 [useChatMessaging] About to save user message:
   - model: "gemma:2b"
   - isComparing: true/false
   - compareModels: [...] or null

3. 🔥 [smartChat.postMessage] Called - USER MESSAGE:
   - text: "..."
   - model: "gemma:2b"
   - compare_mode: true/false

4. 🔥 [smartChat.postMessage] Calling IPC message:create with:
   - (All message data)
```

### Electron Console Output:
```
1. 🟢🟢🟢 MESSAGE RECEIVED FROM FRONTEND 🟢🟢🟢 (banner)

2. 📨 MESSAGE DATA:
   - text: "..." (first 100 chars)
   - model: "gemma:2b"
   - compare_mode: true/false
   - compare_models: "..." (JSON string)

3. 🎯 PARSED COMPARE MODELS: (if compare_mode: true)
   - Array of 1-3 model objects
   - Each has: id, name, display_name, category, provider, etc

4. ✅ MESSAGE CREATED:
   - success: true
   - data: { message object with all fields }

5. 🟢🟢🟢 (closing banner)
```

---

## 🚀 How to Test

```bash
# Terminal 1: Start Electron app
cd nexus-electron
npm start

# Browser: Press F12 for console
# Watch Electron terminal for backend logs

# Run Test 1, 2, 3 from Testing section above
# Verify console output matches expected patterns
```

---

## ✅ Verification Checklist

- [ ] Model validation works (no send without model)
- [ ] Normal mode: single model sent correctly
- [ ] Error case: toast appears when no model
- [ ] Compare mode: multiple models collected
- [ ] Browser console: all 4 log stages visible
- [ ] Electron console: receives and parses models
- [ ] Message appears in chat after send
- [ ] No errors in either console

---

## 📝 Next Steps

1. ✅ **Done**: Frontend validation & data collection
2. ✅ **Done**: Data flow through pipeline
3. ✅ **Done**: Backend reception & parsing
4. **Next**: Database schema updates
   - Add `compare_mode` boolean column
   - Add `compare_models` JSON column
5. **Next**: Backend routing to multiple models
6. **Next**: Response aggregation and display

---

## 📌 Key Points

| Stage | Location | Does What |
|-------|----------|-----------|
| **Validation** | BaseChatInterface | Checks if model selected |
| **Collection** | useChatMessaging | Gets models from Zustand store |
| **Transform** | smartChat.service | Creates message object with compare fields |
| **Send** | smartChat.service | Uses IPC to send to backend |
| **Receive** | message.handlers | Backend handler receives and logs |
| **Parse** | message.handlers | Parses JSON compare_models string |
| **Store** | localBackendManager | Saves to SQLite database |

---

## 🐛 Troubleshooting

| Issue | Check | Fix |
|-------|-------|-----|
| Models not in console | Zustand store | Add models to store first |
| No backend logs | Electron terminal | Check if electron app running |
| Message not sent | Browser console | Look for red error messages |
| Toast not showing | useToast hook | Verify import and provider |
| Compare models null | Store state | Ensure models selected before send |

---

**Status**: ✅ Implementation Complete | Ready for Testing | Awaiting Database Updates

