# 📚 Plugin Integration - Complete Research Summary

**Project:** NexusAI MCP Plugin/Adapter System  
**Research Date:** February 16, 2026  
**Status:** ✅ Research Complete - Ready for Implementation  
**Language:** Hindi + English Mix

---

## 🎯 Executive Summary

### Kya Karna Hai?

**Goal:** NexusAI me plugin system banana jisme users apne Email, Outlook, Google Drive, aur other services ko connect kar sake aur AI se uske baare me baat kar sake.

**Example Use Cases:**
- "Show me unread emails from last week"
- "Summarize the email thread with John about the project"
- "What meetings do I have tomorrow?"
- "Search my emails for invoices from December"
- "Draft a reply to Sarah's email"

---

## 📁 Documents Created

### 1. **MCP_PLUGIN_ADAPTER_ARCHITECTURE.md** (Main Architecture Doc)
   
**Location:** `Docs/Features List/MCP_PLUGIN_ADAPTER_ARCHITECTURE.md`

**Contains:**
- ✅ Complete plugin system architecture
- ✅ Email adapter implementation (IMAP/SMTP) 
- ✅ Outlook adapter design (Microsoft Graph API)
- ✅ Database schema for 5 new tables
- ✅ Frontend UI components (React + Tailwind)
- ✅ Security patterns (encryption, OAuth2)
- ✅ 5-phase implementation roadmap
- ✅ Testing strategy
- ✅ Future vision (community marketplace)

**Key Sections:**
1. Current architecture analysis (what you already have)
2. MCP adapter patterns (tool-based vs context providers)
3. Proposed multi-adapter system
4. **Email adapter:** Complete Python server + Backend integration
5. **Outlook adapter:** Microsoft Graph + OAuth2 flow
6. Database migrations (plugins, credentials, cache, logs)
7. Frontend components (PluginManager, PluginCard, Auth dialogs)
8. Security (AES-256 encryption, OAuth2 manager)

**Read this first** to understand the big picture!

---

### 2. **MCP_PLUGIN_IMPLEMENTATION_ROADMAP.md** (Step-by-Step Guide)

**Location:** `Docs/Features List/MCP_PLUGIN_IMPLEMENTATION_ROADMAP.md`

**Contains:**
- ✅ Week-by-week breakdown (5 weeks total)
- ✅ Day-by-day tasks with exact file paths
- ✅ Code snippets for every file
- ✅ Verification steps after each task
- ✅ Checkpoints for progress tracking

**Phase Breakdown:**

```
Week 1: Infrastructure Setup
├─ Day 1-2: Database migrations + PluginRepository
├─ Day 3: EncryptionService (AES-256)
├─ Day 4-5: PluginAdapter base class + PluginRegistry
└─ Day 6-7: Frontend store + PluginsPage UI

Week 2-3: Email Adapter
├─ Python MCP server (IMAP/SMTP clients)
├─ EmailAdapter backend class
├─ IPC handlers registration
├─ Frontend authentication dialog
└─ End-to-end testing

Week 4: Outlook Adapter
├─ Python/Node server with Microsoft Graph
├─ OAuth2 flow implementation
├─ Calendar + Email tools
└─ Token refresh logic

Week 5: Chat Integration
├─ Context injection in conversations
├─ LLM tool calling
├─ Plugin data display in chat
└─ Per-conversation plugin toggle

Week 6: Polish & Deploy
├─ Error handling improvements
├─ Performance optimization
├─ PyInstaller packaging
└─ User documentation
```

**Use this** when you start coding - it's your implementation checklist!

---

### 3. **PYTHON_MCP_SERVER_GUIDE.md** (Developer Reference)

**Location:** `Docs/Features List/PYTHON_MCP_SERVER_GUIDE.md`

**Contains:**
- ✅ Python MCP server template (copy-paste ready)
- ✅ Complete email server implementation
- ✅ IMAP client code (fetch, search, mark as read)
- ✅ SMTP client code (send emails)
- ✅ Tool definitions (JSON schemas)
- ✅ PyInstaller build script
- ✅ Testing utilities (test-email-mcp.js)

**Key Files Provided:**
- `main.py` - MCP server entry point
- `imap_client.py` - Email fetching (250+ lines)
- `smtp_client.py` - Email sending (100+ lines)
- `tools.py` - Tool definitions for LLM
- `build.py` - Package as .exe
- `test-email-mcp.js` - Local testing script

**Use this** when building new MCP servers (email, outlook, drive, etc.)

---

## 🏗️ Architecture Overview

### Current State (What You Have ✅)

```
NexusAI (Before Plugins)
├─ MCP Infrastructure (DuckDuckGo web search)
│  ├─ MCPService.ts (JSON-RPC over STDIO)
│  ├─ MCPLifecycleManager.ts (Process spawning)
│  └─ Type definitions
│
├─ External API Management
│  ├─ external_apis table (encrypted keys)
│  ├─ ExternalApiRepository
│  └─ Integration UI components
│
├─ IPC Communication
│  ├─ 23+ registered handlers
│  └─ preload.ts exposes electronAPI
│
└─ Smart Routing (isElectron check)
   ├─ IPC for Electron mode
   └─ REST for web mode
```

### Future State (What We'll Build 🚀)

```
NexusAI (With Plugin System)
├─ Plugin Infrastructure (NEW)
│  ├─ PluginRegistry (manager for all adapters)
│  ├─ PluginAdapter base class
│  ├─ PluginLifecycleManager
│  ├─ PluginRepository (CRUD + credentials)
│  └─ EncryptionService (AES-256)
│
├─ Email Adapter (WEEK 2-3)
│  ├─ Python MCP server (IMAP/SMTP)
│  ├─ EmailAdapter.ts extends PluginAdapter
│  ├─ IPC handlers (authenticate, list, send)
│  └─ Frontend auth dialog
│
├─ Outlook Adapter (WEEK 4)
│  ├─ Python/Node server (Microsoft Graph)
│  ├─ OutlookAdapter.ts with OAuth2
│  ├─ Calendar + Email tools
│  └─ OAuth browser popup flow
│
├─ Database (5 NEW TABLES)
│  ├─ plugins (registry)
│  ├─ plugin_credentials (encrypted)
│  ├─ plugin_data_cache (emails/events)
│  ├─ plugin_usage_logs (tracking)
│  └─ plugin_conversation_context
│
└─ Frontend UI (NEW PAGES)
   ├─ /plugins (PluginsPage)
   ├─ PluginCard component
   ├─ PluginAuthDialog
   ├─ usePluginStore (Zustand)
   └─ Chat integration (context + tools)
```

---

## 🔑 Key Technical Decisions

### 1. **MCP Protocol Communication**

**Pattern:** JSON-RPC 2.0 over STDIN/STDOUT

```
Client (Electron)          MCP Server (Python)
      │                           │
      ├─── initialize ───────────→│
      │                           │
      ├─── tools/list ───────────→│
      │                           │
      ├─── tools/call ───────────→│
      │    {name, arguments}      │
      │                           │
      │←──── tool result ─────────┤
      │    {content, metadata}    │
```

**Why STDIN/STDOUT?**
- No network ports needed
- Secure (no external access)
- Standard MCP pattern
- Works offline

---

### 2. **Plugin Authentication Storage**

**Decision:** SQLite + AES-256 encryption

```typescript
// Encrypt credentials before saving
const encrypted = encryptionService.encrypt(
  JSON.stringify({
    email: 'user@gmail.com',
    password: 'app-password',
    imap_host: 'imap.gmail.com'
  })
);

// Save to database
pluginRepository.saveCredentials({
  id: uuidv4(),
  user_id: currentUserId,
  plugin_id: 'email-adapter',
  encrypted_credentials: encrypted,
  is_active: 1
});

// Later: Decrypt when needed
const decrypted = encryptionService.decrypt(encrypted);
```

**Why not OS Keychain?**
- Cross-platform consistency
- User owns data (can sync/backup)
- Easier migration to cloud sync

---

### 3. **Plugin Types**

**Two Categories:**

1. **Tool-based Adapters** (LLM calls functions)
   - Web search (existing DuckDuckGo)
   - Calculator
   - Code executor
   
2. **Context Providers** (Background data fetching)
   - Email adapter (inbox context)
   - Calendar adapter (upcoming meetings)
   - File adapter (recent documents)

**Hybrid Approach:**
- Email adapter = Tools (search, send) + Context (recent inbox)
- Outlook adapter = Tools (create meeting) + Context (today's calendar)

---

### 4. **Chat Integration Pattern**

**User enables plugin per conversation:**

```tsx
// Chat interface
<div className="chat-header">
  <Button onClick={() => setShowPluginMenu(true)}>
    📧 Email Connected
  </Button>
</div>

// When user sends message:
1. Fetch plugin context (recent 20 emails)
2. Build context window:
   - System prompt
   - Plugin context (emails)
   - Conversation history
   - User message
3. Send to LLM
4. LLM response may include tool calls
5. Execute tools → Inject results → Continue
```

---

## 🗄️ Database Schema (New Tables)

```sql
-- 1. Plugin Registry
CREATE TABLE plugins (
  plugin_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  version TEXT,
  description TEXT,
  icon TEXT,
  category TEXT,
  auth_type TEXT,
  is_installed INTEGER DEFAULT 0,
  is_active INTEGER DEFAULT 0,
  config_json TEXT,
  created_at INTEGER,
  updated_at INTEGER
);

-- 2. Encrypted Credentials
CREATE TABLE plugin_credentials (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  plugin_id TEXT NOT NULL,
  encrypted_credentials TEXT NOT NULL,
  refresh_token TEXT,
  token_expires_at INTEGER,
  is_active INTEGER DEFAULT 1,
  created_at INTEGER,
  updated_at INTEGER,
  FOREIGN KEY (user_id) REFERENCES user_settings(user_id),
  FOREIGN KEY (plugin_id) REFERENCES plugins(plugin_id)
);

-- 3. Plugin Data Cache (emails, events)
CREATE TABLE plugin_data_cache (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  plugin_id TEXT NOT NULL,
  data_type TEXT NOT NULL,  -- 'email', 'calendar_event'
  data_id TEXT NOT NULL,     -- External ID
  data_json TEXT NOT NULL,   -- Full payload
  cached_at INTEGER NOT NULL,
  expires_at INTEGER,
  FOREIGN KEY (user_id) REFERENCES user_settings(user_id),
  FOREIGN KEY (plugin_id) REFERENCES plugins(plugin_id)
);

-- 4. Usage Logs
CREATE TABLE plugin_usage_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  plugin_id TEXT NOT NULL,
  tool_name TEXT NOT NULL,
  arguments_json TEXT,
  success INTEGER NOT NULL,
  error_message TEXT,
  execution_time_ms INTEGER,
  called_at INTEGER NOT NULL
);

-- 5. Conversation Context Links
CREATE TABLE plugin_conversation_context (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL,
  plugin_id TEXT NOT NULL,
  context_data_json TEXT,
  last_refreshed_at INTEGER NOT NULL,
  UNIQUE(conversation_id, plugin_id)
);
```

---

## 📊 Implementation Timeline

### Realistic Estimate

**Total Time:** 5-6 weeks (full-time) or 10-12 weeks (part-time)

| Phase | Duration | Key Deliverables |
|-------|----------|------------------|
| **Phase 1: Infrastructure** | 1 week | Database, base classes, UI shell |
| **Phase 2: Email Adapter** | 2 weeks | Python server, backend, frontend, testing |
| **Phase 3: Outlook Adapter** | 1 week | Graph API, OAuth2, calendar tools |
| **Phase 4: Chat Integration** | 1 week | Context injection, tool calling |
| **Phase 5: Polish** | 1 week | Bug fixes, optimization, docs |

### Quick Wins (Minimum Viable Product)

If you want faster results, do **Phase 1 + Phase 2 only:**
- Week 1: Infrastructure
- Week 2-3: Email adapter
- **Result:** Users can connect Gmail and search emails in chat

Later add Outlook, Drive, etc.

---

## 🧪 Testing Strategy

### Unit Tests

```typescript
// Test PluginAdapter
describe('EmailAdapter', () => {
  it('should initialize MCP process', async () => {
    const adapter = new EmailAdapter();
    await adapter.initialize();
    expect(adapter.isReady()).toBe(false);  // Not authenticated yet
  });

  it('should authenticate with valid credentials', async () => {
    const adapter = new EmailAdapter();
    await adapter.initialize();
    const result = await adapter.authenticate({
      email: 'test@gmail.com',
      password: 'app-password'
    });
    expect(result).toBe(true);
    expect(adapter.isReady()).toBe(true);
  });
});
```

### Integration Tests

```typescript
// Test full flow: UI → IPC → MCP → Response
describe('Email Plugin E2E', () => {
  it('should fetch emails from inbox', async () => {
    // 1. Install plugin
    await usePluginStore.getState().installPlugin('email-adapter');
    
    // 2. Authenticate
    await usePluginStore.getState().authenticatePlugin('email-adapter', {
      email: 'test@gmail.com',
      password: 'app-password'
    });
    
    // 3. Call tool via IPC
    const result = await (window as any).electronAPI.plugins.callTool(
      'email-adapter',
      'list_emails',
      { limit: 10 }
    );
    
    expect(result.success).toBe(true);
    expect(result.data).toHaveLength(10);
  });
});
```

### Manual Testing Checklist

**After Phase 2 (Email Adapter):**
- [ ] Install email plugin from UI
- [ ] Authenticate with Gmail (app password)
- [ ] List inbox emails (should show 20 recent)
- [ ] Search emails by subject
- [ ] Send test email to yourself
- [ ] Mark email as read
- [ ] Uninstall plugin → credentials deleted
- [ ] Reinstall → re-authenticate works

---

## 🔒 Security Considerations

### 1. **Credential Storage**
- ✅ AES-256-GCM encryption
- ✅ Encryption key stored in user data folder (600 permissions)
- ✅ Never expose plaintext credentials to frontend
- ✅ Decrypt only when needed in backend

### 2. **OAuth2 Tokens**
- ✅ Refresh tokens encrypted and stored
- ✅ Access tokens never written to disk
- ✅ Auto-refresh before expiry

### 3. **MCP Server Sandboxing**
- ✅ Subprocess isolation (no network access except API calls)
- ✅ No direct file system access
- ✅ All communication through STDIN/STDOUT

### 4. **Data Privacy**
- ✅ Email content cached locally (not sent to cloud)
- ✅ User can clear cache at any time
- ✅ Plugin uninstall deletes all data

---

## 🚀 Getting Started

### Step 1: Read Documents in Order

1. **MCP_PLUGIN_ADAPTER_ARCHITECTURE.md** (understand the system)
2. **MCP_PLUGIN_IMPLEMENTATION_ROADMAP.md** (know the steps)
3. **PYTHON_MCP_SERVER_GUIDE.md** (learn MCP server patterns)

### Step 2: Setup Development Environment

```bash
# Backend (Python for MCP servers)
python -m venv mcp-env
source mcp-env/bin/activate  # Windows: mcp-env\Scripts\activate
pip install imaplib2 smtplib email google-auth python-dotenv

# Frontend (already setup)
cd nexus-frontend
npm install

# Electron (already setup)
cd nexus-electron
npm install
```

### Step 3: Prototype First

**Before full implementation, build a standalone test:**

```bash
# Create test folder
mkdir test-email-mcp
cd test-email-mcp

# Copy template from PYTHON_MCP_SERVER_GUIDE.md
# Test with: node test-email-mcp.js
```

### Step 4: Start Phase 1

**Follow the roadmap day-by-day:**
- Day 1: Database migration
- Day 2: PluginRepository
- Day 3: EncryptionService
- ...

---

## 📚 Additional Resources

### MCP Protocol
- **Official Spec:** https://modelcontextprotocol.io/specification
- **Examples:** https://github.com/modelcontextprotocol/servers

### Email APIs
- **Gmail IMAP:** https://support.google.com/mail/answer/7126229
- **App Passwords:** https://myaccount.google.com/apppasswords
- **Microsoft Graph:** https://docs.microsoft.com/en-us/graph/overview

### Electron Security
- **Context Isolation:** https://www.electronjs.org/docs/latest/tutorial/context-isolation
- **IPC Security:** https://www.electronjs.org/docs/latest/tutorial/security

---

## 🎯 Success Metrics

### After Phase 2 (Email Adapter):
✅ User can install Email plugin in < 2 clicks  
✅ Authentication takes < 30 seconds  
✅ Listing 20 emails takes < 3 seconds  
✅ LLM can access email context in chat  
✅ No crashes or unhandled errors

### After Phase 4 (Chat Integration):
✅ User asks "Show me unread emails" → LLM responds with list  
✅ User asks "Summarize email from John" → LLM reads + summarizes  
✅ Context window includes email data seamlessly  
✅ Users report productivity boost from email access

---

## ❓ FAQs

### Q: Will this work with Outlook.com (not Outlook desktop)?
**A:** Yes! Outlook adapter uses Microsoft Graph API which works with Outlook.com, Office 365, and Exchange Online.

### Q: Can users connect multiple email accounts?
**A:** Yes! The `plugin_credentials` table supports multiple entries per user. Just install the email plugin multiple times with different credentials.

### Q: Is Gmail the only email provider supported?
**A:** No! The IMAP/SMTP implementation works with any provider:
- Gmail (imap.gmail.com)
- Yahoo (imap.mail.yahoo.com)
- Outlook.com (outlook.office365.com)
- Custom SMTP/IMAP servers

### Q: How much data is cached locally?
**A:** Configurable per plugin. Default:
- Email adapter: Last 50 emails
- Calendar adapter: Next 30 days of events
- Cache expires after 24 hours

### Q: Will plugins work in web mode (non-Electron)?
**A:** Not initially. Plugins require subprocess spawning (Electron only). Web mode would need a backend server to run MCP servers.

### Q: Can community developers create plugins?
**A:** Phase 1-5 = Internal plugins only. Future v2 will add:
- Plugin manifest format (JSON)
- Marketplace UI
- Plugin review process
- Sandboxed execution

---

## 📝 Next Steps

### Immediate Actions (This Week)

1. **Review all 3 documents** (2 hours)
2. **Setup Python environment** (30 min)
3. **Test standalone email MCP server** (1 hour)
4. **Create Phase 1 branch in Git** (10 min)
5. **Start Day 1: Database migration** (2 hours)

### Milestone Checkpoints

**Week 1 End:**
- [ ] All Phase 1 files created
- [ ] Database tables verified
- [ ] Basic UI showing "No plugins installed"

**Week 3 End:**
- [ ] Email plugin functional
- [ ] User can authenticate and list emails
- [ ] No critical bugs

**Week 5 End:**
- [ ] Chat integration working
- [ ] LLM can access email context
- [ ] Outlook adapter (optional)

**Week 6 End:**
- [ ] Production build tested
- [ ] User documentation written
- [ ] Ready for beta release

---

## 🏆 Final Thoughts

### What Makes This Powerful?

**Traditional AI assistants:**
- Have no access to your personal data
- Can't search your emails
- Can't create calendar events
- Limited to public knowledge

**NexusAI with Plugins:**
- ✅ Access YOUR emails, calendar, files
- ✅ LLM can reason about YOUR data
- ✅ Everything local (privacy preserved)
- ✅ Extensible (add any service)

### Vision: Employee co-pilot AI jisme Personal data bhe included hai local environment me

"Show me all contracts expiring this month"  
→ Searches your emails + Drive + Calendar

"Remind me to follow up with clients I haven't contacted in 3 weeks"  
→ Analyzes email threads + creates reminders

"Draft a response to the budget proposal email"  
→ Reads thread context + generates reply

**This is the future we're building!** 🚀

---

## 📞 Support

**Questions during implementation?**
- Re-read the architecture doc
- Check Python MCP server guide
- Test with standalone prototype first
- Ask specific questions with error logs

**Found a bug in documentation?**
- Create GitHub issue
- Submit PR with fix
- Help improve docs for community

---

**Research Completed By:** NexusAI Research Team  
**Documents Location:** `Docs/Features List/`  
**Status:** ✅ Ready for Development  
**Next Step:** Begin Phase 1, Day 1

---

**Happy Coding! 🎉**
