/**
 * MCPService - Web Search via DuckDuckGo MCP
 * 
 * ✅ CORRECT IMPLEMENTATION:
 * Uses JSON-RPC over STDIN/STDOUT (not HTTP!)
 * 
 * MCP servers communicate via piped I/O:
 * - Process is spawned by MCPLifecycleManager
 * - We write JSON-RPC messages to stdin
 * - We read responses from stdout
 */

import { ChildProcess } from 'child_process';
import { MCPSearchRequest, MCPSearchResponse, WebSearchResult } from '../types/mcp';

export class MCPService {
  private mcpProcess: ChildProcess | null = null;
  private cacheMap = new Map<string, { data: MCPSearchResponse; time: number }>();
  private cacheTTL = 5 * 60 * 1000; // 5 minutes
  private isInitialized = false;
  private messageId = 1;
  private pendingRequests = new Map<number, {
    resolve: (value: any) => void;
    reject: (error: any) => void;
    timeout: NodeJS.Timeout;
  }>();

  constructor() {
    console.log('✅ MCPService initialized (JSON-RPC over STDIO)');
  }

  /**
   * Set the MCP process (passed from MCPLifecycleManager)
   * Initializes the JSON-RPC connection with proper initialization handshake
   */
  async setMCPProcess(process: ChildProcess): Promise<void> {
    this.mcpProcess = process;
    console.log('✅ MCP process attached to MCPService');

    // Setup stdout listener to handle responses
    if (this.mcpProcess.stdout) {
      this.mcpProcess.stdout.on('data', (data: Buffer) => {
        this.handleMCPResponse(data.toString());
      });
    }

    if (this.mcpProcess.stderr) {
      this.mcpProcess.stderr.on('data', (data: Buffer) => {
        console.warn('[MCP] stderr:', data.toString());
      });
    }

    // Initialize the MCP connection (required before calling tools)
    try {
      console.log('[MCP] Sending initialize request...');
      
      // 1️⃣ Send initialize request
      const initResult = await this.sendJSONRPC('initialize', {
        protocolVersion: '2024-11-05',
        capabilities: {},
        clientInfo: {
          name: 'nexus-ai',
          version: '1.0.0'
        }
      });
      
      console.log('[MCP] ✅ Initialize response received:', initResult);
      
      // 2️⃣ Send initialized notification (no id)
      await new Promise(resolve => setTimeout(resolve, 300));
      this.sendNotification('initialized', {});
      
      // 3️⃣ Wait a bit for initialization to complete
      await new Promise(resolve => setTimeout(resolve, 500));
      
      this.isInitialized = true;
      console.log('[MCP] ✅ MCP connection fully initialized and ready for tools');
    } catch (error) {
      console.error('[MCP] ❌ Initialization failed:', error);
      throw error;
    }
  }

  /**
   * Send JSON-RPC notification (no response expected)
   */
  private sendNotification(method: string, params: any = {}): void {
    if (!this.mcpProcess || !this.mcpProcess.stdin) {
      console.error('[MCP] Cannot send notification - process not available');
      return;
    }

    const notification = {
      jsonrpc: '2.0',
      method,
      params
    };

    const message = JSON.stringify(notification) + '\n';
    this.mcpProcess.stdin.write(message, (err) => {
      if (err) {
        console.error('[MCP] Failed to send notification:', err);
      } else {
        console.log(`[MCP] → Sent notification: ${method}`);
      }
    });
  }

  /**
   * Send JSON-RPC request to MCP server
   */
  private sendJSONRPC(method: string, params: any = {}): Promise<any> {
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

      // Setup timeout (30 seconds)
      const timeout = setTimeout(() => {
        this.pendingRequests.delete(id);
        reject(new Error(`MCP request timeout: ${method}`));
      }, 30000);

      // Store pending request
      this.pendingRequests.set(id, { resolve, reject, timeout });

      // Send to MCP process
      const message = JSON.stringify(request) + '\n';
      this.mcpProcess.stdin!.write(message, (err) => {
        if (err) {
          this.pendingRequests.delete(id);
          clearTimeout(timeout);
          reject(err);
        }
      });

      console.log(`[MCP] → Sent: ${method} (id: ${id})`);
    });
  }

  /**
   * Handle responses from MCP server
   */
  private handleMCPResponse(data: string): void {
    // MCP sends one JSON object per line
    const lines = data.split('\n').filter(line => line.trim());

    for (const line of lines) {
      try {
        const response = JSON.parse(line);

        // Handle notifications (no id)
        if (!response.id) {
          console.log('[MCP] Notification:', response.method);
          return;
        }

        // Handle responses with id
        const pending = this.pendingRequests.get(response.id);
        if (pending) {
          this.pendingRequests.delete(response.id);
          clearTimeout(pending.timeout);

          if (response.error) {
            pending.reject(new Error(response.error.message));
          } else {
            pending.resolve(response.result);
          }

          console.log(`[MCP] ← Received response for id: ${response.id}`);
        }
      } catch (error) {
        console.warn('[MCP] Failed to parse response:', line, error);
      }
    }
  }

  /**
   * Search via DuckDuckGo MCP
   */
  async search(request: MCPSearchRequest): Promise<MCPSearchResponse> {
    const cacheKey = `search:${request.query}`;

    // Check cache first
    const cached = this.cacheMap.get(cacheKey);
    if (cached && Date.now() - cached.time < this.cacheTTL) {
      console.log('📦 Cache hit for:', request.query);
      return { ...cached.data, cached: true };
    }

    try {
      console.log('🔍 Searching via DuckDuckGo MCP:', request.query);

      if (!this.isInitialized || !this.mcpProcess) {
        throw new Error('MCP process not initialized');
      }

      // Call DuckDuckGo search tool via JSON-RPC
      const result = await this.sendJSONRPC('tools/call', {
        name: 'search',
        arguments: {
          query: request.query,
          max_results: request.maxResults || 5
        }
      });

      // Parse result
      const searchResults: WebSearchResult[] = [];

      if (result && result.content) {
        // Result comes as text content
        const content = result.content[0]?.text || result.content;
        
        // Parse search results (format depends on MCP implementation)
        try {
          const parsed = typeof content === 'string' ? JSON.parse(content) : content;
          
          if (Array.isArray(parsed)) {
            searchResults.push(
              ...parsed.map((r: any) => ({
                title: r.title || r.name || '',
                url: r.url || r.link || '',
                body: r.body || r.snippet || r.content || '',
                source: 'DuckDuckGo'
              }))
            );
          }
        } catch (parseError) {
          // If not JSON, treat as text
          searchResults.push({
            title: 'Search Result',
            url: '',
            body: String(content),
            source: 'DuckDuckGo'
          });
        }
      }

      const searchResponse: MCPSearchResponse = {
        results: searchResults.slice(0, request.maxResults || 5),
        query: request.query,
        timestamp: Date.now(),
        cached: false
      };

      // Cache the results
      this.cacheMap.set(cacheKey, { data: searchResponse, time: Date.now() });
      console.log(`✅ Found ${searchResults.length} results`);
      return searchResponse;

    } catch (error) {
      console.error('❌ Web search failed:', error instanceof Error ? error.message : error);
      throw new Error(`Web search failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Format search results as context for Ollama
   */
  formatAsContext(searchResponse: MCPSearchResponse): string {
    const results = searchResponse.results
      .map(
        (r, i) =>
          `${i + 1}. **${r.title}**\n   Source: ${r.url}\n   ${r.body.substring(0, 150)}...`
      )
      .join('\n\n');

    return `
📚 **Web Search Context** (from ${searchResponse.results.length} sources):

${results}

---
*Results dated: ${new Date(searchResponse.timestamp).toISOString()}*
    `.trim();
  }

  /**
   * Clear cache
   */
  clearCache(): void {
    this.cacheMap.clear();
    console.log('🗑️ MCP cache cleared');
  }

  /**
   * Shutdown (called when app closes)
   */
  shutdown(): void {
    // Clean up pending requests
    for (const [id, { timeout }] of this.pendingRequests.entries()) {
      clearTimeout(timeout);
      this.pendingRequests.delete(id);
    }
    console.log('👋 MCPService shutdown');
  }
}

export const mcpService = new MCPService();
