# 🔌 NexusAI - MCP Plugin/Adapter Architecture Guide

**Status:** Research & Design Phase  
**Date:** February 16, 2026  
**Purpose:** Complete architecture for integrating Email, Outlook, and other MCP adapters  
**Language:** Hindi-English Mix for clarity

---

## 📋 Table of Contents

1. [Executive Summary](#executive-summary)
2. [Current Architecture Analysis](#current-architecture-analysis)
3. [MCP Adapter Patterns](#mcp-adapter-patterns)
4. [Plugin Architecture Design](#plugin-architecture-design)
5. [Email Adapter Implementation](#email-adapter-implementation)
6. [Outlook Adapter Implementation](#outlook-adapter-implementation)
7. [Database Schema Changes](#database-schema-changes)
8. [Frontend UI Components](#frontend-ui-components)
9. [Security & Authentication](#security-authentication)
10. [Implementation Roadmap](#implementation-roadmap)

---

## 🎯 Executive Summary

### What We Want to Build

**Goal:** Users ko apne NexusAI me plugins connect karne ki ability dena jese:
- 📧 **Email Adapter** - Gmail, Yahoo, custom SMTP
- 📨 **Outlook Adapter** - Microsoft Outlook emails + calendar
- 📁 **Google Drive Adapter** - Files access
- 📊 **Notion Adapter** - Workspace content
- 🗓️ **Calendar Adapter** - Schedule management
- 🔍 **More MCP Tools** - Extensible architecture

### Key Features

✅ **Unified Plugin Manager** - Single UI for all adapters  
✅ **Authentication Flow** - OAuth2 + API Keys support  
✅ **Permission Management** - Granular access control  
✅ **Chat Context Enhancement** - MCP data in conversations  
✅ **Real-time Sync** - Background data fetching  
✅ **Offline Support** - Cached data accessibility

---

## 🏗️ Current Architecture Analysis

### What You Already Have (✅ Working)

```
┌─────────────────────────────────────────────────────────┐
│                    Current MCP Setup                     │
├─────────────────────────────────────────────────────────┤
│                                                          │
│  ✅ MCPService.ts                                       │
│     └─ JSON-RPC over STDIN/STDOUT                      │
│     └─ DuckDuckGo web search integration               │
│     └─ Message queuing and response handling           │
│                                                          │
│  ✅ MCPLifecycleManager.ts                             │
│     └─ Process spawning (Python MCP servers)           │
│     └─ Health checks and restart logic                 │
│     └─ Dev/Prod mode handling                          │
│                                                          │
│  ✅ IPC Communication Layer                            │
│     └─ preload.ts exposes electronAPI.mcp              │
│     └─ Frontend → IPC → Main Process flow              │
│                                                          │
│  ✅ External API Management                            │
│     └─ API keys stored in external_apis table          │
│     └─ Provider validation (OpenAI, Google, etc.)      │
│     └─ Integration UI components ready                 │
│                                                          │
└─────────────────────────────────────────────────────────┘
```

### Architecture Strengths (Reuse Karne Layak)

| Component | Current Use | Reusable For Plugins? |
|-----------|-------------|----------------------|
| **MCPService** | Web search | ✅ YES - Base class for all MCP adapters |
| **MCPLifecycleManager** | Subprocess management | ✅ YES - Manage multiple MCP servers |
| **external_apis table** | API keys storage | ✅ YES - Store plugin credentials |
| **Integration UI** | Provider management | ✅ YES - Plugin configuration UI |
| **IPC Handlers** | Communication layer | ✅ YES - Add plugin-specific handlers |

---

## 🔌 MCP Adapter Patterns

### Understanding MCP Protocol

**MCP = Model Context Protocol**

```
┌─────────────────────────────────────────────────────────┐
│     MCP Protocol Communication Pattern                  │
├─────────────────────────────────────────────────────────┤
│                                                          │
│  Client (NexusAI)          MCP Server (Python/Node) │
│       │                                    │            │
│       ├──────── initialize ───────────────→│            │
│       │        (handshake)                 │            │
│       │←───── initialized ─────────────────┤            │
│       │                                    │            │
│       ├──────── tools/list ───────────────→│            │
│       │        (available tools?)          │            │
│       │←───── tool definitions ────────────┤            │
│       │        [{name, schema}]            │            │
│       │                                    │            │
│       ├──────── tools/call ───────────────→│            │
│       │        {name, arguments}           │            │
│       │←───── tool result ─────────────────┤            │
│       │        {content, metadata}         │            │
│       │                                    │            │
└─────────────────────────────────────────────────────────┘
```

### Types of MCP Adapters

#### 1. **Tool-based Adapters** (Like DuckDuckGo)
- Expose tools/functions to LLM
- LLM calls tool with arguments
- Tool returns results
- **Examples:** Web search, calculator, code executor

#### 2. **Context Providers** (New for Email/Outlook)
- Provide ongoing context to conversations
- Background data fetching
- Update conversation memory
- **Examples:** Email threads, calendar events, documents

#### 3. **Hybrid Adapters** (Best for Our Use)
- Tools + Context both
- LLM can query + access recent data
- **Examples:** 
  - Email: List emails (tool) + Recent inbox (context)
  - Outlook: Search meetings (tool) + Today's calendar (context)

---

## 🎨 Plugin Architecture Design

### Proposed Multi-Adapter System

```
┌─────────────────────────────────────────────────────────────────┐
│                  NexusAI Plugin Architecture                │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  Frontend Layer                                                  │
│  ├── PluginManager.tsx (UI for managing plugins)               │
│  ├── PluginCard.tsx (Shows status, config)                     │
│  ├── PluginAuthFlow.tsx (OAuth/API key capture)                │
│  └── PluginSettings.tsx (Per-plugin configuration)             │
│                                                                  │
│  State Management (Zustand)                                     │
│  ├── usePluginStore.ts (Plugin list, status, data)             │
│  └── Integration with useMessageStore (context injection)      │
│                                                                  │
│  IPC Bridge (preload.ts)                                        │
│  ├── electronAPI.plugins.list()                                │
│  ├── electronAPI.plugins.install(pluginId)                     │
│  ├── electronAPI.plugins.authenticate(pluginId, credentials)   │
│  ├── electronAPI.plugins.call(pluginId, tool, args)            │
│  └── electronAPI.plugins.getContext(pluginId, conversationId)  │
│                                                                  │
│  Backend Layer (Electron Main Process)                          │
│  ├── PluginRegistry (Available & installed plugins)            │
│  ├── PluginLifecycleManager (Start/stop MCP servers)           │
│  ├── PluginAdapter (Base class for all adapters)               │
│  │   ├── EmailAdapter extends PluginAdapter                    │
│  │   ├── OutlookAdapter extends PluginAdapter                  │
│  │   ├── DriveAdapter extends PluginAdapter                    │
│  │   └── [...more adapters]                                    │
│  ├── PluginRepository (Database CRUD)                          │
│  └── PluginAuthManager (OAuth flows, token refresh)            │
│                                                                  │
│  Database Layer (SQLite)                                        │
│  ├── plugins (Plugin metadata)                                 │
│  ├── plugin_credentials (Encrypted auth data)                  │
│  ├── plugin_data_cache (Cached email/calendar entries)         │
│  └── plugin_usage_logs (Track tool calls)                      │
│                                                                  │
│  MCP Servers (Python/Node subprocesses)                        │
│  ├── email-mcp-server (IMAP/SMTP client)                       │
│  ├── outlook-mcp-server (Microsoft Graph API)                  │
│  ├── drive-mcp-server (Google Drive API)                       │
│  └── [Package as .exe for production]                          │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

### Core Classes & Interfaces

#### Base Plugin Adapter

```typescript
// nexus-electron/src/services/PluginAdapter.ts

export interface PluginMetadata {
  id: string;
  name: string;
  version: string;
  description: string;
  author: string;
  icon: string;
  category: 'email' | 'calendar' | 'storage' | 'productivity' | 'other';
  authType: 'oauth2' | 'api_key' | 'credentials' | 'none';
  capabilities: {
    tools: boolean;          // Exposes callable tools
    context: boolean;        // Provides conversation context
    realtime: boolean;       // Real-time updates
  };
}

export interface PluginTool {
  name: string;
  description: string;
  parameters: Record<string, any>;  // JSON Schema
}

export interface PluginContext {
  conversationId: string;
  contextData: Record<string, any>;
  timestamp: number;
  cached: boolean;
}

export abstract class PluginAdapter {
  protected mcpProcess: ChildProcess | null = null;
  protected metadata: PluginMetadata;
  protected isAuthenticated: boolean = false;
  
  constructor(metadata: PluginMetadata) {
    this.metadata = metadata;
  }
  
  // Lifecycle methods
  abstract initialize(): Promise<void>;
  abstract authenticate(credentials: any): Promise<boolean>;
  abstract start(): Promise<boolean>;
  abstract stop(): Promise<void>;
  abstract getHealth(): Promise<{ healthy: boolean; message?: string }>;
  
  // Tool methods (if capabilities.tools = true)
  abstract listTools(): Promise<PluginTool[]>;
  abstract callTool(toolName: string, args: any): Promise<any>;
  
  // Context methods (if capabilities.context = true)
  abstract getContext(conversationId: string): Promise<PluginContext>;
  abstract refreshContext(conversationId: string): Promise<void>;
  
  // Metadata
  getMetadata(): PluginMetadata {
    return this.metadata;
  }
  
  getId(): string {
    return this.metadata.id;
  }
}
```

---

## 📧 Email Adapter Implementation

### Overview

**Purpose:** Give users access to their email inbox through chat conversations.  
**Use Cases:**
- "Show me unread emails from last 3 days"
- "Summarize this email thread about project X"
- "Draft a reply to John's email about the meeting"
- "Search emails with attachment named 'invoice.pdf'"

### Technical Approach

#### Option 1: Python MCP Server (Recommended ✅)

**Why Python?**
- IMAP/SMTP libraries well-established (`imaplib`, `smtplib`)
- OAuth2 flows easier with `requests_oauthlib`
- Consistent with existing DuckDuckGo MCP pattern
- Easy to package as executable with PyInstaller

**Architecture:**

```
┌─────────────────────────────────────────────────────────┐
│                Email MCP Server (Python)                 │
├─────────────────────────────────────────────────────────┤
│                                                          │
│  email-mcp-server/                                      │
│  ├── main.py (STDIO JSON-RPC server entry)             │
│  ├── imap_client.py (IMAP connection handler)          │
│  ├── smtp_client.py (Send emails)                      │
│  ├── oauth_provider.py (Gmail OAuth2)                  │
│  └── tools.py (Tool definitions)                       │
│      ├── list_emails                                   │
│      ├── get_email_content                             │
│      ├── search_emails                                 │
│      ├── send_email                                    │
│      └── mark_as_read/unread                           │
│                                                          │
│  Context Providing:                                     │
│  └── On conversation start → Fetch recent 50 emails   │
│      └── Store in cache → Inject as context          │
│                                                          │
└─────────────────────────────────────────────────────────┘
```

**Tool Definitions:**

```python
# email-mcp-server/tools.py

TOOLS = [
    {
        "name": "list_emails",
        "description": "Fetch emails from user's inbox with optional filters",
        "inputSchema": {
            "type": "object",
            "properties": {
                "folder": {
                    "type": "string",
                    "enum": ["inbox", "sent", "drafts", "trash"],
                    "default": "inbox"
                },
                "limit": {
                    "type": "integer",
                    "default": 20,
                    "maximum": 100
                },
                "unread_only": {
                    "type": "boolean",
                    "default": False
                },
                "from_date": {
                    "type": "string",
                    "description": "ISO date (e.g., 2026-02-10)"
                }
            },
            "required": []
        }
    },
    {
        "name": "search_emails",
        "description": "Search emails by subject, sender, or body content",
        "inputSchema": {
            "type": "object",
            "properties": {
                "query": {
                    "type": "string",
                    "description": "Search query"
                },
                "field": {
                    "type": "string",
                    "enum": ["subject", "from", "body", "all"],
                    "default": "all"
                },
                "limit": {
                    "type": "integer",
                    "default": 10
                }
            },
            "required": ["query"]
        }
    },
    {
        "name": "get_email_content",
        "description": "Get full content of a specific email including attachments",
        "inputSchema": {
            "type": "object",
            "properties": {
                "email_id": {
                    "type": "string",
                    "description": "Email message ID"
                }
            },
            "required": ["email_id"]
        }
    },
    {
        "name": "send_email",
        "description": "Send an email to recipients",
        "inputSchema": {
            "type": "object",
            "properties": {
                "to": {
                    "type": "array",
                    "items": {"type": "string"},
                    "description": "Recipient email addresses"
                },
                "subject": {
                    "type": "string"
                },
                "body": {
                    "type": "string",
                    "description": "Email body (plain text or HTML)"
                },
                "cc": {
                    "type": "array",
                    "items": {"type": "string"}
                }
            },
            "required": ["to", "subject", "body"]
        }
    }
]
```

**IMAP Connection Implementation:**

```python
# email-mcp-server/imap_client.py

import imaplib
import email
from email.header import decode_header
import json
from typing import List, Dict, Optional
from datetime import datetime, timedelta

class IMAPClient:
    def __init__(self, host: str, port: int = 993):
        self.host = host
        self.port = port
        self.connection: Optional[imaplib.IMAP4_SSL] = None
        
    def connect(self, email_address: str, password: str) -> bool:
        try:
            self.connection = imaplib.IMAP4_SSL(self.host, self.port)
            self.connection.login(email_address, password)
            return True
        except Exception as e:
            print(f"IMAP connection failed: {e}")
            return False
    
    def list_emails(
        self, 
        folder: str = "INBOX", 
        limit: int = 20,
        unread_only: bool = False,
        from_date: Optional[str] = None
    ) -> List[Dict]:
        if not self.connection:
            raise Exception("Not connected to IMAP server")
        
        self.connection.select(folder)
        
        # Build search criteria
        criteria = "ALL"
        if unread_only:
            criteria = "UNSEEN"
        if from_date:
            date_obj = datetime.fromisoformat(from_date)
            criteria = f'(SINCE "{date_obj.strftime("%d-%b-%Y")}")'
        
        status, messages = self.connection.search(None, criteria)
        email_ids = messages[0].split()
        
        # Get latest N emails
        recent_ids = email_ids[-limit:] if len(email_ids) > limit else email_ids
        
        results = []
        for email_id in reversed(recent_ids):  # Newest first
            status, msg_data = self.connection.fetch(email_id, "(RFC822)")
            
            for response_part in msg_data:
                if isinstance(response_part, tuple):
                    msg = email.message_from_bytes(response_part[1])
                    
                    # Decode subject
                    subject = self._decode_header(msg["Subject"])
                    from_addr = self._decode_header(msg["From"])
                    date = msg["Date"]
                    
                    # Get body preview
                    body_preview = self._get_body_preview(msg)
                    
                    results.append({
                        "id": email_id.decode(),
                        "subject": subject,
                        "from": from_addr,
                        "date": date,
                        "body_preview": body_preview[:200],  # First 200 chars
                        "has_attachments": self._has_attachments(msg)
                    })
        
        return results
    
    def _decode_header(self, header: str) -> str:
        if not header:
            return ""
        decoded = decode_header(header)
        result = ""
        for text, encoding in decoded:
            if isinstance(text, bytes):
                result += text.decode(encoding or "utf-8", errors="ignore")
            else:
                result += text
        return result
    
    def _get_body_preview(self, msg) -> str:
        body = ""
        if msg.is_multipart():
            for part in msg.walk():
                if part.get_content_type() == "text/plain":
                    body = part.get_payload(decode=True).decode(errors="ignore")
                    break
        else:
            body = msg.get_payload(decode=True).decode(errors="ignore")
        return body
    
    def _has_attachments(self, msg) -> bool:
        for part in msg.walk():
            if part.get_content_disposition() == "attachment":
                return True
        return False
    
    def disconnect(self):
        if self.connection:
            self.connection.logout()
```

**Main MCP Server Entry:**

```python
# email-mcp-server/main.py

import sys
import json
from typing import Dict, Any
from imap_client import IMAPClient
from smtp_client import SMTPClient
import os

class EmailMCPServer:
    def __init__(self):
        self.imap: Optional[IMAPClient] = None
        self.smtp: Optional[SMTPClient] = None
        self.credentials = {}
        
    def handle_request(self, request: Dict) -> Dict:
        method = request.get("method")
        params = request.get("params", {})
        
        if method == "initialize":
            return {
                "protocolVersion": "2024-11-05",
                "capabilities": {
                    "tools": True,
                    "context": True
                },
                "serverInfo": {
                    "name": "email-mcp-server",
                    "version": "1.0.0"
                }
            }
        
        elif method == "tools/list":
            from tools import TOOLS
            return {"tools": TOOLS}
        
        elif method == "tools/call":
            tool_name = params.get("name")
            tool_args = params.get("arguments", {})
            
            if tool_name == "list_emails":
                return self._list_emails(tool_args)
            elif tool_name == "search_emails":
                return self._search_emails(tool_args)
            elif tool_name == "get_email_content":
                return self._get_email_content(tool_args)
            elif tool_name == "send_email":
                return self._send_email(tool_args)
            else:
                return {"error": f"Unknown tool: {tool_name}"}
        
        elif method == "authenticate":
            return self._authenticate(params)
        
        return {"error": "Unknown method"}
    
    def _authenticate(self, params: Dict) -> Dict:
        email_address = params.get("email")
        password = params.get("password")
        imap_host = params.get("imap_host", "imap.gmail.com")
        smtp_host = params.get("smtp_host", "smtp.gmail.com")
        
        # Connect IMAP
        self.imap = IMAPClient(imap_host)
        if not self.imap.connect(email_address, password):
            return {"success": False, "error": "IMAP authentication failed"}
        
        # Connect SMTP
        self.smtp = SMTPClient(smtp_host)
        if not self.smtp.connect(email_address, password):
            return {"success": False, "error": "SMTP authentication failed"}
        
        self.credentials = {
            "email": email_address,
            "imap_host": imap_host,
            "smtp_host": smtp_host
        }
        
        return {"success": True}
    
    def _list_emails(self, args: Dict) -> Dict:
        if not self.imap:
            return {"error": "Not authenticated"}
        
        try:
            emails = self.imap.list_emails(
                folder=args.get("folder", "INBOX"),
                limit=args.get("limit", 20),
                unread_only=args.get("unread_only", False),
                from_date=args.get("from_date")
            )
            return {"content": [{"type": "text", "text": json.dumps(emails, indent=2)}]}
        except Exception as e:
            return {"error": str(e)}
    
    def run(self):
        """Main loop: Read JSON-RPC from stdin, write to stdout"""
        for line in sys.stdin:
            try:
                request = json.loads(line.strip())
                response = self.handle_request(request)
                
                result = {
                    "jsonrpc": "2.0",
                    "id": request.get("id"),
                    "result": response
                }
                
                print(json.dumps(result), flush=True)
            except Exception as e:
                error_response = {
                    "jsonrpc": "2.0",
                    "id": request.get("id") if 'request' in locals() else None,
                    "error": {
                        "code": -32603,
                        "message": str(e)
                    }
                }
                print(json.dumps(error_response), flush=True)

if __name__ == "__main__":
    server = EmailMCPServer()
    server.run()
```

### Backend Integration (Electron)

```typescript
// nexus-electron/src/services/adapters/EmailAdapter.ts

import { PluginAdapter, PluginMetadata, PluginTool, PluginContext } from '../PluginAdapter';
import { spawn, ChildProcess } from 'child_process';
import path from 'path';

export class EmailAdapter extends PluginAdapter {
  private messageId = 1;
  private pendingRequests = new Map<number, any>();
  
  constructor() {
    const metadata: PluginMetadata = {
      id: 'email-adapter',
      name: 'Email Adapter',
      version: '1.0.0',
      description: 'Access and manage email accounts (Gmail, IMAP)',
      author: 'NexusAI',
      icon: '📧',
      category: 'email',
      authType: 'credentials',
      capabilities: {
        tools: true,
        context: true,
        realtime: false
      }
    };
    super(metadata);
  }
  
  async initialize(): Promise<void> {
    console.log('[EmailAdapter] Initializing...');
    
    // Path to Python MCP server executable
    const serverPath = path.join(
      __dirname,
      '../../mcp-servers/email-mcp-server.exe'
    );
    
    this.mcpProcess = spawn(serverPath, [], {
      stdio: ['pipe', 'pipe', 'pipe']
    });
    
    // Setup response handling
    this.mcpProcess.stdout?.on('data', (data) => {
      this.handleResponse(data.toString());
    });
    
    this.mcpProcess.stderr?.on('data', (data) => {
      console.error('[EmailAdapter] Error:', data.toString());
    });
    
    // Initialize MCP connection
    await this.sendRequest('initialize', {
      protocolVersion: '2024-11-05',
      capabilities: {},
      clientInfo: {
        name: 'nexus-ai',
        version: '1.0.0'
      }
    });
    
    console.log('[EmailAdapter] ✅ Initialized');
  }
  
  async authenticate(credentials: {
    email: string;
    password: string;
    imap_host?: string;
    smtp_host?: string;
  }): Promise<boolean> {
    try {
      const result = await this.sendRequest('authenticate', credentials);
      this.isAuthenticated = result.success === true;
      return this.isAuthenticated;
    } catch (error) {
      console.error('[EmailAdapter] Authentication failed:', error);
      return false;
    }
  }
  
  async start(): Promise<boolean> {
    if (!this.isAuthenticated) {
      console.error('[EmailAdapter] Cannot start - not authenticated');
      return false;
    }
    return true;
  }
  
  async stop(): Promise<void> {
    if (this.mcpProcess) {
      this.mcpProcess.kill();
      this.mcpProcess = null;
    }
  }
  
  async getHealth(): Promise<{ healthy: boolean; message?: string }> {
    if (!this.mcpProcess) {
      return { healthy: false, message: 'Process not running' };
    }
    if (!this.isAuthenticated) {
      return { healthy: false, message: 'Not authenticated' };
    }
    return { healthy: true };
  }
  
  async listTools(): Promise<PluginTool[]> {
    const result = await this.sendRequest('tools/list', {});
    return result.tools || [];
  }
  
  async callTool(toolName: string, args: any): Promise<any> {
    return await this.sendRequest('tools/call', {
      name: toolName,
      arguments: args
    });
  }
  
  async getContext(conversationId: string): Promise<PluginContext> {
    // Fetch recent emails as context
    const result = await this.callTool('list_emails', {
      limit: 20,
      unread_only: false
    });
    
    return {
      conversationId,
      contextData: {
        recentEmails: result.content || [],
        provider: 'email-adapter'
      },
      timestamp: Date.now(),
      cached: false
    };
  }
  
  async refreshContext(conversationId: string): Promise<void> {
    // Refresh cache
    await this.getContext(conversationId);
  }
  
  // Internal JSON-RPC communication
  private sendRequest(method: string, params: any): Promise<any> {
    return new Promise((resolve, reject) => {
      if (!this.mcpProcess || !this.mcpProcess.stdin) {
        reject(new Error('MCP process not available'));
        return;
      }
      
      const id = this.messageId++;
      const request = {
        jsonrpc: '2.0',
        id,
        method,
        params
      };
      
      const timeout = setTimeout(() => {
        this.pendingRequests.delete(id);
        reject(new Error('Request timeout'));
      }, 30000);
      
      this.pendingRequests.set(id, { resolve, reject, timeout });
      
      this.mcpProcess.stdin.write(JSON.stringify(request) + '\n');
    });
  }
  
  private handleResponse(data: string): void {
    const lines = data.split('\n').filter(line => line.trim());
    
    for (const line of lines) {
      try {
        const response = JSON.parse(line);
        const pending = this.pendingRequests.get(response.id);
        
        if (pending) {
          this.pendingRequests.delete(response.id);
          clearTimeout(pending.timeout);
          
          if (response.error) {
            pending.reject(new Error(response.error.message));
          } else {
            pending.resolve(response.result);
          }
        }
      } catch (error) {
        console.error('[EmailAdapter] Failed to parse response:', line);
      }
    }
  }
}
```

---

## 📨 Outlook Adapter Implementation

### Approach: Microsoft Graph API

**Why Graph API instead of IMAP?**
- Outlook/Office 365 users prefer native integration
- Access to Calendar + Contacts + OneDrive in one API
- Better performance and reliability
- OAuth2 authentication standard

### Required Setup

1. **Azure AD App Registration**
   - Create app in Azure Portal
   - Get Client ID + Client Secret
   - Configure redirect URI
   - Required permissions:
     - `Mail.Read`
     - `Mail.ReadWrite`
     - `Mail.Send`
     - `Calendars.Read`
     - `Calendars.ReadWrite`

2. **OAuth2 Flow**
   - User clicks "Connect Outlook"
   - Opens browser → Microsoft login
   - User consents to permissions
   - Redirect back with authorization code
   - Exchange code for access token
   - Refresh token stored encrypted in DB

### MCP Server Architecture

```
outlook-mcp-server/
├── main.py (JSON-RPC server)
├── graph_client.py (Microsoft Graph SDK wrapper)
├── oauth_handler.py (OAuth2 flow management)
└── tools.py (Tool definitions)
    ├── list_emails
    ├── get_email
    ├── send_email
    ├── list_calendar_events
    ├── create_calendar_event
    └── search_all (unified search)
```

**Tool Definitions:**

```python
# outlook-mcp-server/tools.py

TOOLS = [
    {
        "name": "list_outlook_emails",
        "description": "Fetch emails from Outlook/Office 365 inbox",
        "inputSchema": {
            "type": "object",
            "properties": {
                "folder": {
                    "type": "string",
                    "enum": ["inbox", "sent", "drafts", "archive"],
                    "default": "inbox"
                },
                "limit": {"type": "integer", "default": 20},
                "unread_only": {"type": "boolean", "default": False},
                "from_date": {"type": "string"}
            }
        }
    },
    {
        "name": "list_calendar_events",
        "description": "Get calendar events from Outlook calendar",
        "inputSchema": {
            "type": "object",
            "properties": {
                "start_date": {
                    "type": "string",
                    "description": "ISO date (e.g., 2026-02-16)"
                },
                "end_date": {
                    "type": "string",
                    "description": "ISO date"
                },
                "limit": {"type": "integer", "default": 50}
            }
        }
    },
    {
        "name": "create_outlook_event",
        "description": "Create a new calendar event in Outlook",
        "inputSchema": {
            "type": "object",
            "properties": {
                "subject": {"type": "string"},
                "body": {"type": "string"},
                "start": {"type": "string", "description": "ISO datetime"},
                "end": {"type": "string", "description": "ISO datetime"},
                "attendees": {
                    "type": "array",
                    "items": {"type": "string"}
                }
            },
            "required": ["subject", "start", "end"]
        }
    }
]
```

**Graph API Client:**

```python
# outlook-mcp-server/graph_client.py

import requests
from typing import List, Dict, Optional
from datetime import datetime, timedelta

class GraphAPIClient:
    BASE_URL = "https://graph.microsoft.com/v1.0"
    
    def __init__(self, access_token: str):
        self.access_token = access_token
        self.headers = {
            "Authorization": f"Bearer {access_token}",
            "Content-Type": "application/json"
        }
    
    def list_emails(
        self, 
        folder: str = "inbox",
        limit: int = 20,
        unread_only: bool = False,
        from_date: Optional[str] = None
    ) -> List[Dict]:
        endpoint = f"{self.BASE_URL}/me/mailFolders/{folder}/messages"
        
        params = {
            "$top": limit,
            "$select": "subject,from,receivedDateTime,bodyPreview,hasAttachments,isRead",
            "$orderby": "receivedDateTime DESC"
        }
        
        if unread_only:
            params["$filter"] = "isRead eq false"
        
        if from_date:
            date_filter = f"receivedDateTime ge {from_date}"
            params["$filter"] = params.get("$filter", "") + f" and {date_filter}"
        
        response = requests.get(endpoint, headers=self.headers, params=params)
        response.raise_for_status()
        
        data = response.json()
        return data.get("value", [])
    
    def get_email(self, email_id: str) -> Dict:
        endpoint = f"{self.BASE_URL}/me/messages/{email_id}"
        params = {"$select": "subject,from,to,receivedDateTime,body,hasAttachments"}
        
        response = requests.get(endpoint, headers=self.headers, params=params)
        response.raise_for_status()
        
        return response.json()
    
    def send_email(self, to: List[str], subject: str, body: str, cc: List[str] = []) -> bool:
        endpoint = f"{self.BASE_URL}/me/sendMail"
        
        payload = {
            "message": {
                "subject": subject,
                "body": {
                    "contentType": "HTML",
                    "content": body
                },
                "toRecipients": [{"emailAddress": {"address": addr}} for addr in to],
                "ccRecipients": [{"emailAddress": {"address": addr}} for addr in cc]
            }
        }
        
        response = requests.post(endpoint, headers=self.headers, json=payload)
        response.raise_for_status()
        
        return True
    
    def list_calendar_events(
        self,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        limit: int = 50
    ) -> List[Dict]:
        endpoint = f"{self.BASE_URL}/me/calendar/events"
        
        params = {
            "$top": limit,
            "$select": "subject,start,end,location,attendees,isAllDay",
            "$orderby": "start/dateTime"
        }
        
        if start_date:
            params["$filter"] = f"start/dateTime ge '{start_date}'"
        if end_date:
            filter_clause = f"end/dateTime le '{end_date}'"
            params["$filter"] = params.get("$filter", "") + f" and {filter_clause}"
        
        response = requests.get(endpoint, headers=self.headers, params=params)
        response.raise_for_status()
        
        data = response.json()
        return data.get("value", [])
    
    def create_calendar_event(self, event_data: Dict) -> Dict:
        endpoint = f"{self.BASE_URL}/me/calendar/events"
        
        response = requests.post(endpoint, headers=self.headers, json=event_data)
        response.raise_for_status()
        
        return response.json()
```

---

## 🗄️ Database Schema Changes

### New Tables

```sql
-- =====================================================
-- MIGRATION 005: Plugin System Tables
-- =====================================================

-- 1. Plugin Registry (Available plugins)
CREATE TABLE IF NOT EXISTS plugins (
  plugin_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  version TEXT NOT NULL,
  description TEXT,
  author TEXT,
  icon TEXT,
  category TEXT NOT NULL,
  auth_type TEXT NOT NULL,  -- 'oauth2' | 'api_key' | 'credentials' | 'none'
  capabilities_json TEXT,  -- {tools, context, realtime}
  is_installed INTEGER DEFAULT 0,
  is_active INTEGER DEFAULT 0,
  config_json TEXT,  -- Plugin-specific configuration
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

-- 2. Plugin Credentials (Encrypted storage)
CREATE TABLE IF NOT EXISTS plugin_credentials (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  plugin_id TEXT NOT NULL,
  provider TEXT,  -- 'gmail', 'outlook', etc.
  encrypted_credentials TEXT NOT NULL,  -- JSON encrypted with app key
  refresh_token TEXT,
  token_expires_at INTEGER,
  is_active INTEGER DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES user_settings(user_id) ON DELETE CASCADE,
  FOREIGN KEY (plugin_id) REFERENCES plugins(plugin_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_plugin_credentials_user ON plugin_credentials(user_id);
CREATE INDEX IF NOT EXISTS idx_plugin_credentials_plugin ON plugin_credentials(plugin_id);

-- 3. Plugin Data Cache (Email/calendar cache)
CREATE TABLE IF NOT EXISTS plugin_data_cache (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  plugin_id TEXT NOT NULL,
  data_type TEXT NOT NULL,  -- 'email', 'calendar_event', 'file', etc.
  data_id TEXT NOT NULL,  -- External ID (email_id, event_id)
  data_json TEXT NOT NULL,  -- Full data payload
  metadata_json TEXT,  -- Searchable metadata
  cached_at INTEGER NOT NULL,
  expires_at INTEGER,
  FOREIGN KEY (user_id) REFERENCES user_settings(user_id) ON DELETE CASCADE,
  FOREIGN KEY (plugin_id) REFERENCES plugins(plugin_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_plugin_cache_user_plugin ON plugin_data_cache(user_id, plugin_id);
CREATE INDEX IF NOT EXISTS idx_plugin_cache_type ON plugin_data_cache(data_type);
CREATE INDEX IF NOT EXISTS idx_plugin_cache_external_id ON plugin_data_cache(data_id);

-- 4. Plugin Usage Logs (Track tool calls)
CREATE TABLE IF NOT EXISTS plugin_usage_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  plugin_id TEXT NOT NULL,
  tool_name TEXT NOT NULL,
  arguments_json TEXT,
  result_summary TEXT,
  success INTEGER NOT NULL,
  error_message TEXT,
  execution_time_ms INTEGER,
  called_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES user_settings(user_id) ON DELETE CASCADE,
  FOREIGN KEY (plugin_id) REFERENCES plugins(plugin_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_plugin_logs_user ON plugin_usage_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_plugin_logs_plugin ON plugin_usage_logs(plugin_id);
CREATE INDEX IF NOT EXISTS idx_plugin_logs_called_at ON plugin_usage_logs(called_at DESC);

-- 5. Plugin Context Links (Connect plugins to conversations)
CREATE TABLE IF NOT EXISTS plugin_conversation_context (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL,
  plugin_id TEXT NOT NULL,
  context_data_json TEXT,  -- Snapshot of plugin data for this conversation
  last_refreshed_at INTEGER NOT NULL,
  FOREIGN KEY (conversation_id) REFERENCES conversations(conversation_id) ON DELETE CASCADE,
  FOREIGN KEY (plugin_id) REFERENCES plugins(plugin_id) ON DELETE CASCADE,
  UNIQUE(conversation_id, plugin_id)
);

CREATE INDEX IF NOT EXISTS idx_plugin_context_conv ON plugin_conversation_context(conversation_id);
```

---

## 🎨 Frontend UI Components

### Plugin Manager Page

**Location:** `nexus-frontend/src/pages/PluginsPage.tsx`

```tsx
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, Plus, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { usePluginStore } from '@/stores/usePluginStore';
import { PluginCard } from '@/components/plugins/PluginCard';
import { PluginAuthDialog } from '@/components/plugins/PluginAuthDialog';
import { toast } from 'sonner';

export default function PluginsPage() {
  const navigate = useNavigate();
  const [selectedPlugin, setSelectedPlugin] = useState<string | null>(null);
  
  const {
    availablePlugins,
    installedPlugins,
    fetchAvailablePlugins,
    installPlugin,
    uninstallPlugin,
    refreshPluginStatus,
    isLoading
  } = usePluginStore();

  useEffect(() => {
    fetchAvailablePlugins();
  }, [fetchAvailablePlugins]);

  const handleInstall = async (pluginId: string) => {
    try {
      await installPlugin(pluginId);
      toast.success('Plugin installed successfully');
      setSelectedPlugin(pluginId);  // Open auth dialog
    } catch (error: any) {
      toast.error(error.message || 'Failed to install plugin');
    }
  };

  const handleUninstall = async (pluginId: string) => {
    try {
      await uninstallPlugin(pluginId);
      toast.success('Plugin uninstalled');
    } catch (error: any) {
      toast.error(error.message || 'Failed to uninstall plugin');
    }
  };

  return (
    <div className="container mx-auto py-8 px-4 max-w-6xl">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div className="flex items-center gap-4">
          <Button 
            variant="ghost" 
            size="icon"
            onClick={() => navigate(-1)}
            className="rounded-full"
          >
            <ChevronLeft className="h-6 w-6" />
          </Button>
          <div>
            <h1 className="text-3xl font-bold">Plugins & Adapters</h1>
            <p className="text-muted-foreground">
              Connect external services to enhance your AI experience
            </p>
          </div>
        </div>
        
        <Button 
          variant="outline" 
          size="icon"
          onClick={refreshPluginStatus}
          disabled={isLoading}
        >
          <RefreshCw className={`h-5 w-5 ${isLoading ? 'animate-spin' : ''}`} />
        </Button>
      </div>

      {/* Installed Plugins */}
      {installedPlugins.length > 0 && (
        <section className="mb-8">
          <h2 className="text-2xl font-semibold mb-4">Active Plugins</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {installedPlugins.map((plugin) => (
              <PluginCard
                key={plugin.plugin_id}
                plugin={plugin}
                isInstalled={true}
                onUninstall={() => handleUninstall(plugin.plugin_id)}
                onConfigure={() => setSelectedPlugin(plugin.plugin_id)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Available Plugins */}
      <section>
        <h2 className="text-2xl font-semibold mb-4">Available Plugins</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {availablePlugins
            .filter(p => !installedPlugins.find(ip => ip.plugin_id === p.plugin_id))
            .map((plugin) => (
              <PluginCard
                key={plugin.plugin_id}
                plugin={plugin}
                isInstalled={false}
                onInstall={() => handleInstall(plugin.plugin_id)}
              />
            ))}
        </div>
      </section>

      {/* Authentication Dialog */}
      {selectedPlugin && (
        <PluginAuthDialog
          pluginId={selectedPlugin}
          onClose={() => setSelectedPlugin(null)}
        />
      )}
    </div>
  );
}
```

### Plugin Card Component

```tsx
// nexus-frontend/src/components/plugins/PluginCard.tsx

import { useState } from 'react';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Settings, AlertCircle, CheckCircle } from 'lucide-react';

interface PluginCardProps {
  plugin: {
    plugin_id: string;
    name: string;
    description: string;
    icon: string;
    category: string;
    status?: 'active' | 'inactive' | 'error';
  };
  isInstalled: boolean;
  onInstall?: () => void;
  onUninstall?: () => void;
  onConfigure?: () => void;
}

export function PluginCard({ plugin, isInstalled, onInstall, onUninstall, onConfigure }: PluginCardProps) {
  const [isLoading, setIsLoading] = useState(false);

  const handleAction = async (action: () => void) => {
    setIsLoading(true);
    try {
      await action();
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Card className="relative">
      <CardHeader>
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <span className="text-3xl">{plugin.icon}</span>
            <div>
              <CardTitle>{plugin.name}</CardTitle>
              <Badge variant="secondary" className="mt-1">
                {plugin.category}
              </Badge>
            </div>
          </div>
          
          {isInstalled && plugin.status && (
            <div className="flex items-center gap-1">
              {plugin.status === 'active' && (
                <CheckCircle className="h-5 w-5 text-green-500" />
              )}
              {plugin.status === 'error' && (
                <AlertCircle className="h-5 w-5 text-red-500" />
              )}
            </div>
          )}
        </div>
      </CardHeader>
      
      <CardContent>
        <CardDescription>{plugin.description}</CardDescription>
      </CardContent>
      
      <CardFooter className="gap-2">
        {isInstalled ? (
          <>
            <Button 
              variant="outline" 
              size="sm"
              onClick={onConfigure}
              disabled={isLoading}
            >
              <Settings className="h-4 w-4 mr-1" />
              Configure
            </Button>
            <Button 
              variant="destructive" 
              size="sm"
              onClick={() => handleAction(onUninstall!)}
              disabled={isLoading}
            >
              {isLoading ? 'Removing...' : 'Remove'}
            </Button>
          </>
        ) : (
          <Button 
            className="w-full"
            onClick={() => handleAction(onInstall!)}
            disabled={isLoading}
          >
            {isLoading ? 'Installing...' : 'Install'}
          </Button>
        )}
      </CardFooter>
    </Card>
  );
}
```

### Plugin Auth Dialog

```tsx
// nexus-frontend/src/components/plugins/PluginAuthDialog.tsx

import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { usePluginStore } from '@/stores/usePluginStore';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';

interface PluginAuthDialogProps {
  pluginId: string;
  onClose: () => void;
}

export function PluginAuthDialog({ pluginId, onClose }: PluginAuthDialogProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  
  const { getPluginById, authenticatePlugin } = usePluginStore();
  
  const plugin = getPluginById(pluginId);

  const handleAuthenticate = async () => {
    setIsAuthenticating(true);
    
    try {
      const credentials = {
        email,
        password,
        imap_host: 'imap.gmail.com',
        smtp_host: 'smtp.gmail.com'
      };
      
      await authenticatePlugin(pluginId, credentials);
      toast.success('Authentication successful!');
      onClose();
    } catch (error: any) {
      toast.error(error.message || 'Authentication failed');
    } finally {
      setIsAuthenticating(false);
    }
  };

  if (!plugin) return null;

  return (
    <Dialog open={true} onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Connect {plugin.name}</DialogTitle>
          <DialogDescription>
            Enter your credentials to connect this plugin
          </DialogDescription>
        </DialogHeader>
        
        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              placeholder="your.email@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          
          <div className="space-y-2">
            <Label htmlFor="password">Password / App Password</Label>
            <Input
              id="password"
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          
          <div className="bg-blue-50 dark:bg-blue-950 p-3 rounded-md text-sm">
            <p className="text-blue-800 dark:text-blue-200">
              💡 <strong>For Gmail users:</strong> Use an App Password instead of your regular password.
              Generate one at: <a href="https://myaccount.google.com/apppasswords" target="_blank" className="underline">myaccount.google.com/apppasswords</a>
            </p>
          </div>
        </div>
        
        <div className="flex gap-2 justify-end">
          <Button 
            variant="outline" 
            onClick={onClose}
            disabled={isAuthenticating}
          >
            Cancel
          </Button>
          <Button 
            onClick={handleAuthenticate}
            disabled={!email || !password || isAuthenticating}
          >
            {isAuthenticating && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            Connect
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
```

---

## 🔒 Security & Authentication

### Encryption Strategy

**Problem:** Store sensitive credentials (passwords, OAuth tokens) securely

**Solution:** Encrypt with app-specific key using AES-256

```typescript
// nexus-electron/src/services/EncryptionService.ts

import crypto from 'crypto';
import { app } from 'electron';
import fs from 'fs';
import path from 'path';

export class EncryptionService {
  private algorithm = 'aes-256-gcm';
  private keyPath: string;
  private key: Buffer;

  constructor() {
    this.keyPath = path.join(app.getPath('userData'), '.encryption-key');
    this.key = this.loadOrCreateKey();
  }

  private loadOrCreateKey(): Buffer {
    if (fs.existsSync(this.keyPath)) {
      return fs.readFileSync(this.keyPath);
    }
    
    // Generate new key
    const key = crypto.randomBytes(32);
    fs.writeFileSync(this.keyPath, key, { mode: 0o600 });  // Read/write for owner only
    return key;
  }

  encrypt(data: string): string {
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv(this.algorithm, this.key, iv);
    
    let encrypted = cipher.update(data, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    
    const authTag = cipher.getAuthTag();
    
    // Combine IV + encrypted data + auth tag
    return iv.toString('hex') + ':' + encrypted + ':' + authTag.toString('hex');
  }

  decrypt(encryptedData: string): string {
    const parts = encryptedData.split(':');
    const iv = Buffer.from(parts[0], 'hex');
    const encrypted = parts[1];
    const authTag = Buffer.from(parts[2], 'hex');
    
    const decipher = crypto.createDecipheriv(this.algorithm, this.key, iv);
    decipher.setAuthTag(authTag);
    
    let decrypted = decipher.update(encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    
    return decrypted;
  }
}

export const encryptionService = new EncryptionService();
```

### OAuth2 Flow (for Outlook)

```typescript
// nexus-electron/src/services/OAuth2Manager.ts

import { BrowserWindow } from 'electron';
import axios from 'axios';
import { parse } from 'url';

interface OAuth2Config {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  authUrl: string;
  tokenUrl: string;
  scopes: string[];
}

export class OAuth2Manager {
  async startOAuth2Flow(config: OAuth2Config): Promise<string> {
    // Build authorization URL
    const params = new URLSearchParams({
      client_id: config.clientId,
      response_type: 'code',
      redirect_uri: config.redirectUri,
      scope: config.scopes.join(' '),
      response_mode: 'query'
    });
    
    const authUrl = `${config.authUrl}?${params.toString()}`;
    
    // Open browser window
    const authWindow = new BrowserWindow({
      width: 600,
      height: 700,
      show: true,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true
      }
    });
    
    authWindow.loadURL(authUrl);
    
    // Wait for redirect
    return new Promise((resolve, reject) => {
      authWindow.webContents.on('will-redirect', (event, url) => {
        const urlParts = parse(url, true);
        
        if (urlParts.query.code) {
          authWindow.close();
          resolve(urlParts.query.code as string);
        } else if (urlParts.query.error) {
          authWindow.close();
          reject(new Error(urlParts.query.error as string));
        }
      });
      
      authWindow.on('closed', () => {
        reject(new Error('Authentication window closed'));
      });
    });
  }

  async exchangeCodeForToken(
    code: string,
    config: OAuth2Config
  ): Promise<{ access_token: string; refresh_token: string; expires_in: number }> {
    const response = await axios.post(config.tokenUrl, {
      grant_type: 'authorization_code',
      code,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: config.redirectUri
    });
    
    return response.data;
  }

  async refreshAccessToken(
    refreshToken: string,
    config: OAuth2Config
  ): Promise<{ access_token: string; expires_in: number }> {
    const response = await axios.post(config.tokenUrl, {
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
      client_id: config.clientId,
      client_secret: config.clientSecret
    });
    
    return response.data;
  }
}

export const oauthManager = new OAuth2Manager();
```

---

## 📊 Implementation Roadmap

### Phase 1: Foundation (Week 1)

**Goal:** Setup plugin infrastructure

✅ **Backend:**
- Create `PluginAdapter` base class
- Create `PluginLifecycleManager` (extends MCPLifecycleManager)
- Database migration for plugin tables
- Create `PluginRepository` for CRUD operations
- Implement `EncryptionService` for credentials

✅ **Frontend:**
- Create `usePluginStore` (Zustand)
- Create basic PluginsPage layout
- Add navigation link in sidebar
- Create PluginCard component

✅ **Testing:**
- Unit tests for PluginAdapter
- Database schema validation
- Encryption/decryption tests

---

### Phase 2: Email Adapter (Week 2-3)

**Goal:** Fully functional email plugin

✅ **Python MCP Server:**
- Create `email-mcp-server` project
- Implement IMAP client (Gmail support)
- Implement SMTP client (sending emails)
- Define tools (list, search, send, get_content)
- Package as `.exe` with PyInstaller

✅ **Backend Integration:**
- Create `EmailAdapter extends PluginAdapter`
- IPC handlers for email operations
- Register handlers in main.ts
- Add to PluginRegistry

✅ **Frontend:**
- Email authentication dialog
- Plugin status indicator
- Test UI for calling email tools

✅ **Testing:**
- End-to-end: Install → Auth → List emails → Send email
- Error handling (wrong password, connection issues)
- Performance benchmarks

---

### Phase 3: Outlook Adapter (Week 4)

**Goal:** Microsoft Graph API integration

✅ **Python/Node MCP Server:**
- Create `outlook-mcp-server`
- Implement GraphAPIClient
- OAuth2 flow integration
- Calendar + Email tools

✅ **Backend:**
- Create `OutlookAdapter extends PluginAdapter`
- Implement `OAuth2Manager`
- Token refresh logic
- IPC handlers

✅ **Frontend:**
- OAuth2 browser popup flow
- Calendar event display in chat
- Meeting suggestions from AI

✅ **Testing:**
- OAuth flow (happy path + errors)
- Token refresh handling
- Calendar event creation

---

### Phase 4: Chat Integration (Week 5)

**Goal:** Plugins enhance conversations

✅ **Context Injection:**
- Modify `ContextWindowService` to include plugin data
- Add "Include email context" checkbox in chat
- Auto-fetch recent emails when enabled
- Token management for large contexts

✅ **Tool Calling:**
- LLM can trigger plugin tools
- Parse tool call intent from LLM response
- Execute tool → Inject result → Continue conversation
- Show "Fetching emails..." loader

✅ **UI Enhancements:**
- Show active plugins in chat header
- Badge: "📧 Email connected"
- Plugin data preview in chat (expandable)
- Disable specific plugins per conversation

---

### Phase 5: Additional Adapters (Week 6+)

**Goal:** Expand plugin ecosystem

✅ **Google Drive Adapter:**
- File search, download, upload
- Share links in chat
- AI can read document content

✅ **Notion Adapter:**
- Fetch workspace pages
- Create/update pages from chat
- Search notes

✅ **Slack Adapter:**
- Send messages to channels
- Read recent conversations
- Create threads

✅ **Calendar Adapter (Generic):**
- Support multiple providers (Google, Apple, CalDAV)
- Meeting scheduling suggestions
- Availability checking

---

## 🎯 Key Technical Decisions

### 1. **Why Python for MCP Servers?**
- **Pros:**
  - Rich libraries for IMAP/SMTP, OAuth2, APIs
  - Easy to package with PyInstaller
  - Consistent with existing DuckDuckGo MCP
  - Large community for debugging
- **Cons:**
  - Additional runtime dependency
  - Slightly slower than Node.js for I/O
- **Decision:** ✅ Python (consistency wins)

### 2. **Store Credentials in SQLite or OS Keychain?**
- **SQLite + Encryption:** Easy to sync across devices, backup-friendly
- **OS Keychain:** More secure but platform-dependent
- **Decision:** ✅ SQLite + AES-256 encryption (cross-platform, user-owned data)

### 3. **Real-time Updates or Polling?**
- **Real-time:** WebSocket/SSE from email server (complex)
- **Polling:** Fetch every N minutes (simple)
- **Decision:** ✅ Polling (V1), Real-time (V2 optional)

### 4. **Context Injection: Auto or Manual?**
- **Auto:** Always include plugin data in every message (token-heavy)
- **Manual:** User enables per conversation
- **Decision:** ✅ Manual toggle (user control + cost efficiency)

---

## 🔍 Testing Strategy

### Unit Tests
```typescript
// Test PluginAdapter lifecycle
describe('EmailAdapter', () => {
  it('should initialize MCP process', async () => {
    const adapter = new EmailAdapter();
    await adapter.initialize();
    expect(adapter.getHealth()).resolves.toMatchObject({ healthy: true });
  });

  it('should authenticate with valid credentials', async () => {
    const adapter = new EmailAdapter();
    await adapter.initialize();
    const result = await adapter.authenticate({
      email: 'test@gmail.com',
      password: 'app-password'
    });
    expect(result).toBe(true);
  });

  it('should list emails', async () => {
    // ... setup ...
    const result = await adapter.callTool('list_emails', { limit: 5 });
    expect(result.content).toBeDefined();
  });
});
```

### Integration Tests
```typescript
// Test full flow: Frontend → IPC → Backend → MCP Server
describe('Email Plugin Integration', () => {
  it('should complete end-to-end email fetch', async () => {
    // 1. Install plugin
    await electronAPI.plugins.install('email-adapter');
    
    // 2. Authenticate
    await electronAPI.plugins.authenticate('email-adapter', credentials);
    
    // 3. Call tool
    const result = await electronAPI.plugins.call('email-adapter', 'list_emails', { limit: 10 });
    
    expect(result.success).toBe(true);
    expect(result.data.length).toBeGreaterThan(0);
  });
});
```

---

## 📚 Next Steps

### Immediate Actions (Do These First)

1. **Read Existing Documentation:**
   - Review [DUCKDUCKGO_MCP_IMPLEMENTATION_GUIDE.md](./DUCKDUCKGO_MCP_IMPLEMENTATION_GUIDE.md)
   - Understand current MCP pattern

2. **Create Prototype:**
   - Build standalone Python email MCP server
   - Test with `test-email-mcp.js` (similar to `test-ddg-mcp.js`)
   - Verify IMAP connection works

3. **Database Migration:**
   - Create `005_plugin_tables.sql`
   - Run migration locally
   - Test CRUD operations

4. **UI Mockup:**
   - Design PluginsPage layout in Figma/whiteboard
   - Get user feedback
   - Iterate before coding

### Resources to Create

1. **Python Email MCP Server Package:**
   - GitHub repo: `nexus-ai/email-mcp-server`
   - PyPI distribution (optional for community)

2. **Documentation:**
   - `EMAIL_ADAPTER_IMPLEMENTATION.md` (detailed step-by-step)
   - `OUTLOOK_ADAPTER_IMPLEMENTATION.md`
   - `PLUGIN_DEVELOPER_GUIDE.md` (for community plugins)

3. **Video Tutorials:**
   - "How to Connect Gmail to NexusAI"
   - "Building Your First MCP Plugin"

---

## 🤝 Community Plugin Marketplace (Future V2)

### Vision
Allow third-party developers to create plugins for NexusAI.

**Key Features:**
- Plugin manifest format (JSON)
- Sandboxed execution (security)
- Plugin review process
- Marketplace UI in-app
- Revenue sharing (paid plugins)

**Example Manifest:**
```json
{
  "id": "slack-adapter",
  "name": "Slack Integration",
  "version": "1.0.0",
  "author": "community-developer",
  "icon": "💬",
  "mcp_server": {
    "type": "python",
    "entry": "slack_server.py",
    "dependencies": ["slack-sdk"]
  },
  "auth_type": "oauth2",
  "oauth_config": {
    "provider": "slack",
    "scopes": ["channels:read", "chat:write"]
  },
  "tools": [
    {
      "name": "send_slack_message",
      "description": "Send message to Slack channel"
    }
  ]
}
```

---

## 📝 Summary

This document provides:
✅ Complete architecture for multi-plugin system  
✅ Detailed Email adapter implementation (IMAP/SMTP)  
✅ Outlook adapter design (Microsoft Graph API)  
✅ Database schema for plugin storage  
✅ Frontend UI components (React + Tailwind)  
✅ Security patterns (encryption, OAuth2)  
✅ 5-phase implementation roadmap  
✅ Testing strategy  
✅ Future vision (community marketplace)

**Ready to start coding?** Begin with Phase 1 (Foundation) or test the Email MCP server prototype first!

---

**Document Maintained By:** NexusAI Research Team  
**Last Updated:** February 16, 2026  
**Status:** ✅ Ready for Implementation
