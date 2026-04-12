# 🎯 NEXT STEPS - ACTION PLAN

## 📊 CURRENT STATUS SCAN

### ✅ CREATED & READY
1. **factExtractor.service.ts** ✅ (332 lines)
   - Rule-based fact extraction
   - Returns: `ExtractedFacts` interface
   - Status: PRODUCTION READY

2. **intentDetector.service.ts** ✅ (261 lines)
   - Intent detection with 6 intents
   - Returns: `IntentResult` interface
   - Status: PRODUCTION READY

3. **contextBuilder.service.ts** ✅ (367 lines)
   - Intent-specific templates
   - Returns: `BuilderResult` interface
   - Status: PRODUCTION READY

### ❌ NOT INTEGRATED YET
- **useOllamaChatMessaging.ts** (558 lines)
  - Has STEP 1, 2, 3, 4a, 4b
  - ❌ Missing: STEP 4a (fact extraction)
  - ❌ Missing: STEP 4b (intent detection)
  - ❌ Missing: STEP 4c (context building)
  - ✅ Has: STEP 4 (system prompt) - but NEEDS REPLACEMENT

---

## 🚀 IMMEDIATE NEXT STEPS (4 SPECIFIC TASKS)

### **TASK 1️⃣: INTEGRATE 3 SERVICES INTO useOllamaChatMessaging.ts**

**File:** `src/hooks/useOllamaChatMessaging.ts` (Lines 347-365)

**What to do:**
Replace lines 347-365 (current STEP 4a/4b) with new pipeline:

```typescript
// ✅ STEP 4a: Extract facts from all messages
import { extractFactsFromMessages } from '@/services/context management/factExtractor.service';
import { detectIntent } from '@/services/context management/intentDetector.service';
import { buildContextMessage } from '@/services/context management/contextBuilder.service';

// ... existing code ...

// ❌ REMOVE THIS:
if (profile?.preferences?.systemPrompt?.enabled && profile.preferences.systemPrompt.content) {
  finalMessageHistory.push({
    role: "system",
    content: profile.preferences.systemPrompt.content
  });
  // ... rest of old code
}

// ✅ ADD THIS INSTEAD:
const extractedFacts = extractFactsFromMessages(messageHistory);
console.log('🔵 STEP 4a - Facts Extracted');
console.log('- Confidence:', extractedFacts.confidence);
console.log('- User:', extractedFacts.userName);
console.log('- Tasks:', extractedFacts.tasks.length);
console.log('\n');

// STEP 4b: Detect intent
const userMessage = messageHistory[messageHistory.length - 1]?.content || text;
const intentResult = detectIntent(userMessage);
console.log('🔵 STEP 4b - Intent Detected');
console.log('- Intent:', intentResult.intent);
console.log('- Confidence:', intentResult.confidence);
console.log('- Keywords:', intentResult.keywords);
console.log('\n');

// STEP 4c: Build context message
const contextResult = buildContextMessage(
  intentResult.intent,
  extractedFacts,
  { previousMessages: messageHistory, profile }
);
console.log('🔵 STEP 4c - Context Built');
console.log('- Template:', contextResult.template);
console.log('- Tokens:', contextResult.tokenEstimate);
console.log('- Fields included:', contextResult.fieldCount);
console.log('\n');

// STEP 4d: Add final system message
finalMessageHistory.push({
  role: "system",
  content: contextResult.systemMessage
});
```

**Acceptance Criteria:**
- ✅ All 3 services imported
- ✅ factExtractor logs show confidence > 0.8
- ✅ intentDetector logs show detected intent
- ✅ contextBuilder logs show tokens ~500
- ✅ Browser console shows all STEP 4a/4b/4c logs

---

### **TASK 2️⃣: ADD LOGGING TO ollamaChat.service.ts**

**File:** `src/services/ollamaChat.service.ts`

**What to do:**
Before sending to backend, log final message structure:

```typescript
export const sendOllamaChat = async (messages: any[], profile: any) => {
  console.log('\n🔵 ollamaChat.sendMessage');
  console.log('- Total messages:', messages.length); // Should be 2
  console.log('- Message structure:');
  
  messages.forEach((msg, idx) => {
    const tokens = Math.ceil(msg.content.length / 4);
    console.log(`  [${idx}] ${msg.role}: ${tokens} tokens, ${msg.content.length} chars`);
    if (msg.role === 'system') {
      console.log(`      Preview: ${msg.content.substring(0, 100)}...`);
    }
  });
  
  const totalTokens = messages.reduce((sum, msg) => sum + Math.ceil(msg.content.length / 4), 0);
  console.log('- Total tokens:', totalTokens);
  console.log('\n');
  
  // ... rest of existing code ...
};
```

**Acceptance Criteria:**
- ✅ Console shows "Total messages: 2"
- ✅ Shows system message ~400-500 tokens
- ✅ Shows user message ~10 tokens
- ✅ Total tokens ~500

---

### **TASK 3️⃣: TEST IN BROWSER**

**Steps:**
1. Open app in browser
2. Go to `/chat` page
3. Type message: `"Summarize my work for EOD"`
4. Look at console - should show:
   - STEP 4a logs (facts extracted)
   - STEP 4b logs (intent detected: SUMMARIZE)
   - STEP 4c logs (context built)
   - ollamaChat logs (final message array)

**Expected Output:**
```
🔵 STEP 4a - Facts Extracted
- Confidence: 0.XX
- User: [name if found]
- Tasks: [number]

🔵 STEP 4b - Intent Detected
- Intent: summarize
- Confidence: 0.95
- Keywords: [...detected keywords...]

🔵 STEP 4c - Context Built
- Template: summarize
- Tokens: 487
- Fields included: 5

🔵 ollamaChat.sendMessage
- Total messages: 2
- [0] system: 487 tokens
- [1] user: 8 tokens
- Total tokens: 495
```

---

### **TASK 4️⃣: VALIDATE MODEL RESPONSE**

**Check:**
1. Ollama model receives message successfully
2. Response quality is better than before
3. No errors in backend console

**Expected:**
- ✅ Response appears in chat within 2-4 seconds
- ✅ Quality is structured (bullet points, organized)
- ✅ References to user's work (from extracted facts)
- ✅ No "context window" errors

---

## 📋 DETAILED FILE CHANGES NEEDED

### File 1: `src/hooks/useOllamaChatMessaging.ts`

**Location:** Lines 339-365 (Inside the Ollama flow)

**Current Code:**
```typescript
// ✅ STEP 4: Prepend System Prompt if enabled (FIRST position)
const finalMessageHistory: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [];

if (profile?.preferences?.systemPrompt?.enabled && profile.preferences.systemPrompt.content) {
  finalMessageHistory.push({
    role: "system",
    content: profile.preferences.systemPrompt.content
  });
  console.log('🔵 STEP 4a - System Prompt Added for Ollama');
  console.log('System prompt enabled:', true);
  console.log('System prompt length:', profile.preferences.systemPrompt.content.length, 'chars');
  console.log('\n');
} else {
  console.log('🔵 STEP 4a - System Prompt NOT enabled');
  console.log('\n');
}

// Add message history
messageHistory.forEach((msg) => {
  finalMessageHistory.push(msg);
});

console.log('🔵 STEP 4b - Final Message History Built');
console.log('Total messages in final array:', finalMessageHistory.length);
```

**New Code:**
```typescript
// ✅ STEP 4a: Extract facts from messages
const extractedFacts = extractFactsFromMessages(messageHistory);
console.log('🔵 STEP 4a - Facts Extracted');
console.log('- Confidence:', extractedFacts.confidence);
console.log('- User:', extractedFacts.userName || '(not found)');
console.log('- Tasks count:', extractedFacts.tasks.length);
console.log('- Constraints:', extractedFacts.constraints.length);
console.log('\n');

// ✅ STEP 4b: Detect intent from current message
const currentUserMessage = text || messageHistory[messageHistory.length - 1]?.content || '';
const intentResult = detectIntent(currentUserMessage);
console.log('🔵 STEP 4b - Intent Detected');
console.log('- Intent:', intentResult.intent);
console.log('- Confidence:', intentResult.confidence);
console.log('- Keywords:', intentResult.keywords.join(', '));
console.log('\n');

// ✅ STEP 4c: Build context message
const contextResult = buildContextMessage(
  intentResult.intent,
  extractedFacts,
  {
    previousMessages: messageHistory,
    profile: profile
  }
);
console.log('🔵 STEP 4c - Context Built');
console.log('- Template:', contextResult.template);
console.log('- Token estimate:', contextResult.tokenEstimate);
console.log('- Fields included:', contextResult.fieldCount);
console.log('\n');

// ✅ STEP 4d: Create final message array (system + user only)
const finalMessageHistory: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
  {
    role: "system",
    content: contextResult.systemMessage
  },
  {
    role: "user",
    content: text
  }
];

console.log('🔵 STEP 4d - Final Message Array Created');
console.log('Total messages:', finalMessageHistory.length);
console.log('Expected: 2 (System + User)');
```

**Top of file - add imports:**
```typescript
import { extractFactsFromMessages } from '@/services/context management/factExtractor.service';
import { detectIntent } from '@/services/context management/intentDetector.service';
import { buildContextMessage } from '@/services/context management/contextBuilder.service';
```

---

## 🎯 EXECUTION ORDER

```
1️⃣ TASK 1: Integrate services (5-10 minutes)
   └─ Add imports
   └─ Replace STEP 4a/4b code
   └─ Save file

2️⃣ TASK 2: Add logging (2-3 minutes)
   └─ Update ollamaChat.service.ts
   └─ Save file

3️⃣ TASK 3: Test (5 minutes)
   └─ Open browser
   └─ Type message
   └─ Check console logs

4️⃣ TASK 4: Validate (5-10 minutes)
   └─ Check response quality
   └─ Verify facts are included
   └─ Check token reduction (should be ~500 vs old 2000)
```

---

## ✅ SUCCESS CHECKLIST

- [ ] All 3 services imported in useOllamaChatMessaging.ts
- [ ] STEP 4a/4b/4c logs appear in console
- [ ] Browser shows messages compressed to 2 (system + user)
- [ ] Token count drops to ~500 (from ~2000)
- [ ] Model response appears within 2-4 seconds
- [ ] Response quality is structured & accurate
- [ ] No console errors

---

## 🔧 TROUBLESHOOTING

**Problem:** Import errors
**Solution:** Check file path: `src/services/context management/filename.service.ts`

**Problem:** "extractFactsFromMessages is not a function"
**Solution:** Make sure services export the function at the bottom

**Problem:** Still seeing 10+ messages
**Solution:** Verify finalMessageHistory only has 2 items before sending

**Problem:** System message too long
**Solution:** contextBuilder might be creating too large template - check tokenEstimate

---

## 🎓 KEY FILES REFERENCE

| File | Lines | Purpose | Status |
|------|-------|---------|--------|
| useOllamaChatMessaging.ts | 339-365 | **Integration point** | ❌ NEEDS UPDATE |
| ollamaChat.service.ts | Send method | Add logging | ❌ NEEDS UPDATE |
| factExtractor.service.ts | All | Extract facts | ✅ READY |
| intentDetector.service.ts | All | Detect intent | ✅ READY |
| contextBuilder.service.ts | All | Build context | ✅ READY |

---

## 📞 QUICK REFERENCE

**Copy-paste ready imports:**
```typescript
import { extractFactsFromMessages } from '@/services/context management/factExtractor.service';
import { detectIntent } from '@/services/context management/intentDetector.service';
import { buildContextMessage } from '@/services/context management/contextBuilder.service';
```

**Test message to use:**
```
"Summarize my work - I've been building API integration and fixing the database schema. Should be done by EOD."
```

**Expected console output pattern:**
```
🔵 STEP 4a - Facts Extracted
🔵 STEP 4b - Intent Detected
🔵 STEP 4c - Context Built
🔵 STEP 4d - Final Message Array Created
🔵 ollamaChat.sendMessage
```

---

**Last Updated:** January 9, 2026
**Priority:** HIGH - IMMEDIATE IMPLEMENTATION
**Estimated Time:** 15-30 minutes total
