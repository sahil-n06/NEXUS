# 🐍 Python MCP Server Development Guide

**Project:** NexusAI MCP Adapters  
**Language:** Python 3.8+  
**Protocol:** Model Context Protocol (MCP) JSON-RPC 2.0  
**Target:** Hindi + English-speaking developers

---

## 📋 Quick Start

### MCP Server Template (15 Minutes)

```python
#!/usr/bin/env python3
"""
Generic MCP Server Template
Copy this to create new adapters quickly
"""

import sys
import json
from typing import Dict, Any, Optional
import logging

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    handlers=[logging.StreamHandler(sys.stderr)]  # Log to stderr, JSON-RPC on stdout
)
logger = logging.getLogger(__name__)


class MCPServer:
    """Base MCP Server implementing JSON-RPC 2.0 protocol"""
    
    def __init__(self, name: str, version: str):
        self.name = name
        self.version = version
        self.tools = []
        self.is_initialized = False
        
    def register_tool(self, tool_definition: Dict[str, Any]):
        """Register a tool that LLM can call"""
        self.tools.append(tool_definition)
        logger.info(f"Registered tool: {tool_definition['name']}")
    
    def handle_request(self, request: Dict) -> Dict:
        """Main request router"""
        method = request.get('method')
        params = request.get('params', {})
        
        logger.info(f"Received request: {method}")
        
        if method == 'initialize':
            return self.handle_initialize(params)
        elif method == 'initialized':
            self.is_initialized = True
            return {}  # Notification, no response needed
        elif method == 'tools/list':
            return self.handle_list_tools()
        elif method == 'tools/call':
            return self.handle_tool_call(params)
        else:
            return {
                'error': {
                    'code': -32601,
                    'message': f'Method not found: {method}'
                }
            }
    
    def handle_initialize(self, params: Dict) -> Dict:
        """Initialize MCP connection"""
        logger.info(f"Initializing server: {self.name} v{self.version}")
        return {
            'protocolVersion': '2024-11-05',
            'capabilities': {
                'tools': True,
                'context': False,  # Override in subclass if needed
                'prompts': False
            },
            'serverInfo': {
                'name': self.name,
                'version': self.version
            }
        }
    
    def handle_list_tools(self) -> Dict:
        """Return available tools"""
        return {'tools': self.tools}
    
    def handle_tool_call(self, params: Dict) -> Dict:
        """Route tool call to appropriate handler"""
        tool_name = params.get('name')
        tool_args = params.get('arguments', {})
        
        logger.info(f"Calling tool: {tool_name} with args: {tool_args}")
        
        # Override this method in subclass to handle tool calls
        return {
            'error': {
                'code': -32601,
                'message': f'Tool not implemented: {tool_name}'
            }
        }
    
    def run(self):
        """Main server loop: Read from stdin, write to stdout"""
        logger.info(f"Starting {self.name} server...")
        
        for line in sys.stdin:
            try:
                request = json.loads(line.strip())
                response = self.handle_request(request)
                
                # Build JSON-RPC response
                result = {
                    'jsonrpc': '2.0',
                    'id': request.get('id'),
                }
                
                if 'error' in response:
                    result['error'] = response['error']
                else:
                    result['result'] = response
                
                # Write to stdout (CRITICAL: Flush immediately)
                print(json.dumps(result), flush=True)
                
            except json.JSONDecodeError as e:
                logger.error(f"Invalid JSON: {e}")
            except Exception as e:
                logger.error(f"Server error: {e}", exc_info=True)
                error_response = {
                    'jsonrpc': '2.0',
                    'id': request.get('id') if 'request' in locals() else None,
                    'error': {
                        'code': -32603,
                        'message': str(e)
                    }
                }
                print(json.dumps(error_response), flush=True)


# Example Usage
if __name__ == '__main__':
    server = MCPServer(name='example-server', version='1.0.0')
    
    # Register example tool
    server.register_tool({
        'name': 'hello_world',
        'description': 'Returns a greeting',
        'inputSchema': {
            'type': 'object',
            'properties': {
                'name': {
                    'type': 'string',
                    'description': 'Name to greet'
                }
            },
            'required': ['name']
        }
    })
    
    server.run()
```

---

## 📧 Email MCP Server (Complete Example)

### Project Structure

```
email-mcp-server/
├── main.py              # Entry point
├── imap_client.py       # IMAP connection
├── smtp_client.py       # SMTP sending
├── tools.py             # Tool definitions
├── requirements.txt     # Dependencies
└── build.py             # PyInstaller script
```

---

### requirements.txt

```
# Email libraries
imaplib2==3.6
smtplib2  # Built-in, no install needed

# OAuth2 (for Gmail)
google-auth==2.25.2
google-auth-oauthlib==1.2.0

# Utilities
python-dotenv==1.0.0
```

---

### tools.py

```python
"""Tool definitions for email operations"""

TOOLS = [
    {
        'name': 'list_emails',
        'description': 'Fetch emails from inbox with optional filters',
        'inputSchema': {
            'type': 'object',
            'properties': {
                'folder': {
                    'type': 'string',
                    'enum': ['INBOX', 'Sent', 'Drafts', 'Trash'],
                    'default': 'INBOX',
                    'description': 'Email folder to fetch from'
                },
                'limit': {
                    'type': 'integer',
                    'default': 20,
                    'minimum': 1,
                    'maximum': 100,
                    'description': 'Number of emails to return'
                },
                'unread_only': {
                    'type': 'boolean',
                    'default': False,
                    'description': 'Only return unread emails'
                },
                'from_date': {
                    'type': 'string',
                    'description': 'Filter emails from this date (YYYY-MM-DD)'
                }
            },
            'required': []
        }
    },
    {
        'name': 'search_emails',
        'description': 'Search emails by subject, sender, or content',
        'inputSchema': {
            'type': 'object',
            'properties': {
                'query': {
                    'type': 'string',
                    'description': 'Search query string'
                },
                'field': {
                    'type': 'string',
                    'enum': ['subject', 'from', 'body', 'all'],
                    'default': 'all',
                    'description': 'Which field to search in'
                },
                'limit': {
                    'type': 'integer',
                    'default': 10
                }
            },
            'required': ['query']
        }
    },
    {
        'name': 'get_email_content',
        'description': 'Get full content of a specific email including attachments info',
        'inputSchema': {
            'type': 'object',
            'properties': {
                'email_id': {
                    'type': 'string',
                    'description': 'Email message ID or UID'
                }
            },
            'required': ['email_id']
        }
    },
    {
        'name': 'send_email',
        'description': 'Send an email to one or more recipients',
        'inputSchema': {
            'type': 'object',
            'properties': {
                'to': {
                    'type': 'array',
                    'items': {'type': 'string'},
                    'description': 'Recipient email addresses'
                },
                'subject': {
                    'type': 'string',
                    'description': 'Email subject line'
                },
                'body': {
                    'type': 'string',
                    'description': 'Email body (plain text or HTML)'
                },
                'cc': {
                    'type': 'array',
                    'items': {'type': 'string'},
                    'description': 'CC recipients (optional)'
                },
                'content_type': {
                    'type': 'string',
                    'enum': ['text', 'html'],
                    'default': 'text'
                }
            },
            'required': ['to', 'subject', 'body']
        }
    },
    {
        'name': 'mark_as_read',
        'description': 'Mark an email as read',
        'inputSchema': {
            'type': 'object',
            'properties': {
                'email_id': {
                    'type': 'string',
                    'description': 'Email message ID'
                }
            },
            'required': ['email_id']
        }
    }
]
```

---

### imap_client.py

```python
"""IMAP email client for fetching emails"""

import imaplib
import email
from email.header import decode_header
from typing import List, Dict, Optional
from datetime import datetime, timedelta
import logging

logger = logging.getLogger(__name__)


class IMAPClient:
    """IMAP client for email operations"""
    
    def __init__(self, host: str, port: int = 993, use_ssl: bool = True):
        self.host = host
        self.port = port
        self.use_ssl = use_ssl
        self.connection: Optional[imaplib.IMAP4_SSL] = None
        self.email_address = None
        
    def connect(self, email_address: str, password: str) -> bool:
        """Connect to IMAP server and authenticate"""
        try:
            if self.use_ssl:
                self.connection = imaplib.IMAP4_SSL(self.host, self.port)
            else:
                self.connection = imaplib.IMAP4(self.host, self.port)
            
            self.connection.login(email_address, password)
            self.email_address = email_address
            logger.info(f"✅ Connected to IMAP: {email_address}")
            return True
            
        except imaplib.IMAP4.error as e:
            logger.error(f"IMAP auth failed: {e}")
            return False
        except Exception as e:
            logger.error(f"IMAP connection error: {e}")
            return False
    
    def list_emails(
        self,
        folder: str = 'INBOX',
        limit: int = 20,
        unread_only: bool = False,
        from_date: Optional[str] = None
    ) -> List[Dict]:
        """Fetch emails from folder"""
        if not self.connection:
            raise Exception("Not connected to IMAP server")
        
        try:
            # Select folder
            status, _ = self.connection.select(folder)
            if status != 'OK':
                raise Exception(f"Failed to select folder: {folder}")
            
            # Build search criteria
            search_criteria = []
            
            if unread_only:
                search_criteria.append('UNSEEN')
            
            if from_date:
                date_obj = datetime.fromisoformat(from_date)
                date_str = date_obj.strftime('%d-%b-%Y')
                search_criteria.append(f'SINCE {date_str}')
            
            criteria = ' '.join(search_criteria) if search_criteria else 'ALL'
            
            # Search emails
            status, message_numbers = self.connection.search(None, criteria)
            if status != 'OK':
                return []
            
            email_ids = message_numbers[0].split()
            
            # Get latest N emails
            recent_ids = email_ids[-limit:] if len(email_ids) > limit else email_ids
            
            results = []
            for email_id in reversed(recent_ids):  # Newest first
                email_data = self._fetch_email_summary(email_id)
                if email_data:
                    results.append(email_data)
            
            logger.info(f"Fetched {len(results)} emails from {folder}")
            return results
            
        except Exception as e:
            logger.error(f"Failed to list emails: {e}")
            return []
    
    def get_email_content(self, email_id: str) -> Optional[Dict]:
        """Get full content of specific email"""
        if not self.connection:
            raise Exception("Not connected to IMAP server")
        
        try:
            status, msg_data = self.connection.fetch(email_id, '(RFC822)')
            
            if status != 'OK':
                return None
            
            for response_part in msg_data:
                if isinstance(response_part, tuple):
                    msg = email.message_from_bytes(response_part[1])
                    
                    return {
                        'id': email_id,
                        'subject': self._decode_header(msg['Subject']),
                        'from': self._decode_header(msg['From']),
                        'to': self._decode_header(msg['To']),
                        'date': msg['Date'],
                        'body': self._get_email_body(msg),
                        'attachments': self._get_attachments(msg)
                    }
            
            return None
            
        except Exception as e:
            logger.error(f"Failed to get email content: {e}")
            return None
    
    def mark_as_read(self, email_id: str) -> bool:
        """Mark email as read"""
        if not self.connection:
            return False
        
        try:
            self.connection.store(email_id, '+FLAGS', '\\Seen')
            return True
        except Exception as e:
            logger.error(f"Failed to mark as read: {e}")
            return False
    
    def _fetch_email_summary(self, email_id: bytes) -> Optional[Dict]:
        """Fetch email headers and preview"""
        try:
            status, msg_data = self.connection.fetch(email_id, '(RFC822.HEADER BODY[TEXT]<0.500>)')
            
            if status != 'OK':
                return None
            
            for response_part in msg_data:
                if isinstance(response_part, tuple):
                    msg = email.message_from_bytes(response_part[1])
                    
                    subject = self._decode_header(msg['Subject'])
                    from_addr = self._decode_header(msg['From'])
                    date = msg['Date']
                    
                    # Get body preview (first 200 chars)
                    body_preview = self._get_body_preview(msg)
                    
                    return {
                        'id': email_id.decode(),
                        'subject': subject,
                        'from': from_addr,
                        'date': date,
                        'body_preview': body_preview[:200],
                        'has_attachments': self._has_attachments(msg)
                    }
            
            return None
            
        except Exception as e:
            logger.error(f"Failed to fetch email summary: {e}")
            return None
    
    def _decode_header(self, header: Optional[str]) -> str:
        """Decode email header"""
        if not header:
            return ''
        
        decoded_parts = decode_header(header)
        result = ''
        
        for text, encoding in decoded_parts:
            if isinstance(text, bytes):
                result += text.decode(encoding or 'utf-8', errors='ignore')
            else:
                result += str(text)
        
        return result
    
    def _get_body_preview(self, msg) -> str:
        """Get email body preview"""
        body = ''
        
        if msg.is_multipart():
            for part in msg.walk():
                if part.get_content_type() == 'text/plain':
                    payload = part.get_payload(decode=True)
                    if payload:
                        body = payload.decode(errors='ignore')
                        break
        else:
            payload = msg.get_payload(decode=True)
            if payload:
                body = payload.decode(errors='ignore')
        
        return body.strip()
    
    def _get_email_body(self, msg) -> str:
        """Get full email body"""
        return self._get_body_preview(msg)
    
    def _has_attachments(self, msg) -> bool:
        """Check if email has attachments"""
        for part in msg.walk():
            if part.get_content_disposition() == 'attachment':
                return True
        return False
    
    def _get_attachments(self, msg) -> List[Dict]:
        """Get attachment metadata"""
        attachments = []
        
        for part in msg.walk():
            if part.get_content_disposition() == 'attachment':
                filename = part.get_filename()
                if filename:
                    attachments.append({
                        'filename': self._decode_header(filename),
                        'content_type': part.get_content_type(),
                        'size': len(part.get_payload(decode=True) or b'')
                    })
        
        return attachments
    
    def disconnect(self):
        """Disconnect from IMAP server"""
        if self.connection:
            try:
                self.connection.logout()
                logger.info("✅ Disconnected from IMAP")
            except:
                pass
            self.connection = None


# Test function
if __name__ == '__main__':
    # Test IMAP connection
    client = IMAPClient('imap.gmail.com')
    
    # Replace with your credentials
    if client.connect('your-email@gmail.com', 'your-app-password'):
        emails = client.list_emails(limit=5)
        print(f"Found {len(emails)} emails")
        for email_data in emails:
            print(f"- {email_data['subject']} from {email_data['from']}")
        client.disconnect()
```

---

### smtp_client.py

```python
"""SMTP client for sending emails"""

import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from typing import List
import logging

logger = logging.getLogger(__name__)


class SMTPClient:
    """SMTP client for sending emails"""
    
    def __init__(self, host: str, port: int = 587, use_tls: bool = True):
        self.host = host
        self.port = port
        self.use_tls = use_tls
        self.connection: Optional[smtplib.SMTP] = None
        self.email_address = None
    
    def connect(self, email_address: str, password: str) -> bool:
        """Connect to SMTP server and authenticate"""
        try:
            self.connection = smtplib.SMTP(self.host, self.port)
            
            if self.use_tls:
                self.connection.starttls()
            
            self.connection.login(email_address, password)
            self.email_address = email_address
            logger.info(f"✅ Connected to SMTP: {email_address}")
            return True
            
        except smtplib.SMTPException as e:
            logger.error(f"SMTP auth failed: {e}")
            return False
        except Exception as e:
            logger.error(f"SMTP connection error: {e}")
            return False
    
    def send_email(
        self,
        to: List[str],
        subject: str,
        body: str,
        cc: List[str] = None,
        content_type: str = 'text'
    ) -> bool:
        """Send an email"""
        if not self.connection or not self.email_address:
            raise Exception("Not connected to SMTP server")
        
        try:
            msg = MIMEMultipart()
            msg['From'] = self.email_address
            msg['To'] = ', '.join(to)
            msg['Subject'] = subject
            
            if cc:
                msg['Cc'] = ', '.join(cc)
            
            # Attach body
            if content_type == 'html':
                msg.attach(MIMEText(body, 'html'))
            else:
                msg.attach(MIMEText(body, 'plain'))
            
            # Send
            recipients = to + (cc or [])
            self.connection.send_message(msg)
            
            logger.info(f"✅ Email sent to {', '.join(recipients)}")
            return True
            
        except Exception as e:
            logger.error(f"Failed to send email: {e}")
            return False
    
    def disconnect(self):
        """Disconnect from SMTP server"""
        if self.connection:
            try:
                self.connection.quit()
                logger.info("✅ Disconnected from SMTP")
            except:
                pass
            self.connection = None
```

---

### main.py (Email MCP Server)

```python
#!/usr/bin/env python3
"""
Email MCP Server
Provides email access via Model Context Protocol
"""

import sys
import json
import logging
from typing import Dict, Any, Optional
from imap_client import IMAPClient
from smtp_client import SMTPClient
from tools import TOOLS

# Setup logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s',
    handlers=[logging.StreamHandler(sys.stderr)]
)
logger = logging.getLogger(__name__)


class EmailMCPServer:
    """MCP Server for email operations"""
    
    def __init__(self):
        self.imap: Optional[IMAPClient] = None
        self.smtp: Optional[SMTPClient] = None
        self.is_authenticated = False
        
    def handle_request(self, request: Dict) -> Dict:
        """Main request handler"""
        method = request.get('method')
        params = request.get('params', {})
        
        logger.info(f"Request: {method}")
        
        if method == 'initialize':
            return {
                'protocolVersion': '2024-11-05',
                'capabilities': {
                    'tools': True,
                    'context': True
                },
                'serverInfo': {
                    'name': 'email-mcp-server',
                    'version': '1.0.0'
                }
            }
        
        elif method == 'initialized':
            return {}  # Notification
        
        elif method == 'tools/list':
            return {'tools': TOOLS}
        
        elif method == 'tools/call':
            tool_name = params.get('name')
            tool_args = params.get('arguments', {})
            return self._call_tool(tool_name, tool_args)
        
        elif method == 'authenticate':
            return self._authenticate(params)
        
        else:
            return {
                'error': {
                    'code': -32601,
                    'message': f'Unknown method: {method}'
                }
            }
    
    def _authenticate(self, params: Dict) -> Dict:
        """Authenticate with email server"""
        email_address = params.get('email')
        password = params.get('password')
        imap_host = params.get('imap_host', 'imap.gmail.com')
        smtp_host = params.get('smtp_host', 'smtp.gmail.com')
        
        # Connect IMAP
        self.imap = IMAPClient(imap_host)
        if not self.imap.connect(email_address, password):
            return {'success': False, 'error': 'IMAP authentication failed'}
        
        # Connect SMTP
        self.smtp = SMTPClient(smtp_host)
        if not self.smtp.connect(email_address, password):
            return {'success': False, 'error': 'SMTP authentication failed'}
        
        self.is_authenticated = True
        return {'success': True}
    
    def _call_tool(self, tool_name: str, args: Dict) -> Dict:
        """Route tool calls"""
        if not self.is_authenticated:
            return {
                'error': {
                    'code': -32000,
                    'message': 'Not authenticated'
                }
            }
        
        try:
            if tool_name == 'list_emails':
                emails = self.imap.list_emails(
                    folder=args.get('folder', 'INBOX'),
                    limit=args.get('limit', 20),
                    unread_only=args.get('unread_only', False),
                    from_date=args.get('from_date')
                )
                return {
                    'content': [{
                        'type': 'text',
                        'text': json.dumps(emails, indent=2)
                    }]
                }
            
            elif tool_name == 'get_email_content':
                email_id = args.get('email_id')
                content = self.imap.get_email_content(email_id)
                return {
                    'content': [{
                        'type': 'text',
                        'text': json.dumps(content, indent=2) if content else 'Email not found'
                    }]
                }
            
            elif tool_name == 'send_email':
                success = self.smtp.send_email(
                    to=args.get('to'),
                    subject=args.get('subject'),
                    body=args.get('body'),
                    cc=args.get('cc'),
                    content_type=args.get('content_type', 'text')
                )
                return {
                    'content': [{
                        'type': 'text',
                        'text': 'Email sent successfully' if success else 'Failed to send email'
                    }]
                }
            
            elif tool_name == 'mark_as_read':
                email_id = args.get('email_id')
                success = self.imap.mark_as_read(email_id)
                return {
                    'content': [{
                        'type': 'text',
                        'text': 'Marked as read' if success else 'Failed to mark as read'
                    }]
                }
            
            else:
                return {
                    'error': {
                        'code': -32601,
                        'message': f'Unknown tool: {tool_name}'
                    }
                }
        
        except Exception as e:
            logger.error(f"Tool call failed: {e}", exc_info=True)
            return {
                'error': {
                    'code': -32603,
                    'message': str(e)
                }
            }
    
    def run(self):
        """Main server loop"""
        logger.info("🚀 Email MCP Server started")
        
        for line in sys.stdin:
            try:
                request = json.loads(line.strip())
                response = self.handle_request(request)
                
                result = {
                    'jsonrpc': '2.0',
                    'id': request.get('id'),
                }
                
                if 'error' in response:
                    result['error'] = response['error']
                else:
                    result['result'] = response
                
                print(json.dumps(result), flush=True)
                
            except Exception as e:
                logger.error(f"Server error: {e}", exc_info=True)
                error_response = {
                    'jsonrpc': '2.0',
                    'id': request.get('id') if 'request' in locals() else None,
                    'error': {
                        'code': -32603,
                        'message': str(e)
                    }
                }
                print(json.dumps(error_response), flush=True)


if __name__ == '__main__':
    server = EmailMCPServer()
    server.run()
```

---

## 📦 Packaging as .exe (PyInstaller)

### build.py

```python
"""Build email-mcp-server as executable"""

import PyInstaller.__main__
import os

PyInstaller.__main__.run([
    'main.py',
    '--onefile',
    '--name=email-mcp-server',
    '--add-data=tools.py:.',
    '--hidden-import=imap_client',
    '--hidden-import=smtp_client',
    '--hidden-import=imaplib',
    '--hidden-import=smtplib',
    '--hidden-import=email',
    '--console',
    '--clean'
])

print("✅ Build complete: dist/email-mcp-server.exe")
```

**Build commands:**
```bash
# Install PyInstaller
pip install pyinstaller

# Build
python build.py

# Test
./dist/email-mcp-server.exe
```

---

## 🧪 Testing MCP Server

### test-email-mcp.js

```javascript
/**
 * Test email MCP server locally
 * Run: node test-email-mcp.js
 */

const { spawn } = require('child_process');

const mcpServer = spawn('python', ['main.py'], {
  stdio: ['pipe', 'pipe', 'pipe']
});

let messageId = 1;

function sendRequest(method, params = {}) {
  const request = {
    jsonrpc: '2.0',
    id: messageId++,
    method,
    params
  };
  
  console.log('→ Sending:', method);
  mcpServer.stdin.write(JSON.stringify(request) + '\n');
}

mcpServer.stdout.on('data', (data) => {
  const lines = data.toString().split('\n').filter(l => l.trim());
  
  lines.forEach(line => {
    try {
      const response = JSON.parse(line);
      console.log('← Received:', JSON.stringify(response, null, 2));
    } catch (e) {
      console.log('← Raw:', line);
    }
  });
});

mcpServer.stderr.on('data', (data) => {
  console.error('[Server]', data.toString());
});

// Test flow
setTimeout(() => {
  sendRequest('initialize', {
    protocolVersion: '2024-11-05',
    capabilities: {},
    clientInfo: { name: 'test-client', version: '1.0.0' }
  });
}, 100);

setTimeout(() => {
  sendRequest('initialized', {});
}, 500);

setTimeout(() => {
  sendRequest('tools/list', {});
}, 1000);

setTimeout(() => {
  sendRequest('authenticate', {
    email: 'your-email@gmail.com',
    password: 'your-app-password',
    imap_host: 'imap.gmail.com',
    smtp_host: 'smtp.gmail.com'
  });
}, 1500);

setTimeout(() => {
  sendRequest('tools/call', {
    name: 'list_emails',
    arguments: { limit: 5 }
  });
}, 3000);

setTimeout(() => {
  console.log('\n✅ Test complete');
  mcpServer.kill();
  process.exit(0);
}, 5000);
```

---

## 📝 Summary

This guide provides:
✅ **Complete Python MCP server template**  
✅ **Email adapter with IMAP/SMTP**  
✅ **Tool definitions and implementations**  
✅ **PyInstaller build script**  
✅ **Testing utilities**

**Ready to build?** Start with the template and customize for your adapter!

---

**Document Maintained By:** NexusAI Development Team  
**Last Updated:** February 16, 2026
