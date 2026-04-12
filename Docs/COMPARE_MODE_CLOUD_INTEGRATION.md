# Compare Mode Implementation - Cloud Backend Integration

## 📊 Understanding the Response Structure

From your Postman test, the endpoint returns multiple events:

```
Event 1: compare_complete
{
  "requestId": "test-123",
  "totalModels": 2,
  "completedModels": 2
}

Event 2-N: model_response (one per model)
{
  "requestId": "test-123",
  "modelId": "gemini-2.5-flash",
  "provider": "google",
  "response": {
    "provider": "google",
    "model": "gemini",
    "message": {
      "role": "assistant",
      "content": "AI is..."
    },
    "usage": {
      "promptTokens": 11,
      "completionTokens": 49,
      "totalTokens": 311
    },
    "finishReason": "STOP"
  },
  "latency": 2728
}
```

---

## 🔄 Implementation Flow

### Frontend → Backend → Cloud

1. **User clicks Send in Compare Mode:**
   - Selected Models: [google/gemini, perplexity/sonar]
   - Message: "What is AI?"

2. **Frontend sends to backend:**
   ```typescript
   {
     mode: "compare",
     messages: [{role: "user", content: "What is AI?"}],
     models: [
       {provider: "google", model: "gemini-2.5-flash", apiKey: "..."},
       {provider: "perplexity", model: "sonar", apiKey: "..."}
     ]
   }
   ```

3. **Backend forwards to cloud endpoint:**
   - Cloud endpoint processes both models in parallel
   - Sends back responses as events

4. **Frontend receives responses:**
   - Collects all model_response events
   - When compare_complete arrives, all responses are ready
   - Stores in database with `is_comparing = 1`
   - Displays in tabs

---

## 📁 Files to Modify/Create

### 1. `src/services/compareChat.service.ts` (NEW)
- Handle compare mode requests
- Parse cloud endpoint responses
- Format for database storage

### 2. `src/hooks/useChatMessaging.ts` (UPDATE)
- Detect compare mode
- Call compare endpoint instead of single model
- Collect responses and save to database

### 3. `src/services/apiChat.service.ts` (UPDATE)
- Add compare mode endpoint call
- Listen for model_response events

---

## 💾 Database Storage Format

When compare responses arrive, store as:

```json
{
  "message_id": "asst-msg-002",
  "conversation_id": "conv-124",
  "sender": "model",
  "text": "[{\"model\":\"gemini-2.5-flash\",\"model_display\":\"Gemini 2.5 Flash\",\"response\":\"AI is...\"},{\"model\":\"sonar\",\"model_display\":\"Perplexity Sonar\",\"response\":\"AI refers to...\"}]",
  "model": "[{\"id\":\"google_gemini-2.5-flash\",\"name\":\"gemini-2.5-flash\",\"provider\":\"google\",\"display_name\":\"Gemini 2.5 Flash\"},{\"id\":\"perplexity_sonar\",\"name\":\"sonar\",\"provider\":\"perplexity\",\"display_name\":\"Perplexity Sonar\"}]",
  "is_comparing": 1,
  "status": "done"
}
```

---

## 🎯 Implementation Steps

1. Create `compareChat.service.ts` with:
   - `sendCompareMessage()` - send to cloud endpoint
   - `parseCompareResponses()` - format responses

2. Update `useChatMessaging.ts`:
   - Detect compare mode
   - Call compare endpoint
   - Wait for all responses
   - Save to database with is_comparing=1

3. Update `CompareChatView.tsx`:
   - Receive is_comparing=1 messages
   - Parse response array
   - Show in tabs

---

## ✅ Ready to Implement

Once confirmed, I'll create:
1. Complete `compareChat.service.ts`
2. Updated `useChatMessaging.ts` compare mode logic
3. Updated database save with proper response formatting

