/**
 * ========================================
 * OLLAMA SERVICE - Local LLM Communication
 * ========================================
 * 
 * Handles communication with Ollama for local LLM inference
 * Supports streaming responses and model management
 */

import { BrowserWindow } from 'electron';
import * as path from 'path';

/**
 * Safe IPC send — no-ops silently if the window or webContents has been destroyed.
 * Prevents "TypeError: Object has been destroyed" when navigation or reload
 * happens mid-stream.
 */
function safeSend(window: BrowserWindow, channel: string, payload: any): void {
  try {
    if (!window || window.isDestroyed() || !window.webContents || window.webContents.isDestroyed()) return;
    window.webContents.send(channel, payload);
  } catch {
    // Silently swallow — window was torn down between guard and send
  }
}

export interface OllamaMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface OllamaGenerateRequest {
  model: string;
  prompt: string;
  system?: string;
  stream?: boolean;
  options?: {
    temperature?: number;
    top_p?: number;
    top_k?: number;
    num_ctx?: number;
    max_tokens?: number;
  };
}

export interface OllamaChatRequest {
  model: string;
  messages: OllamaMessage[];
  stream?: boolean;
  options?: {
    temperature?: number;
    top_p?: number;
    top_k?: number;
    num_ctx?: number;
    max_tokens?: number;
  };
}

export interface OllamaStreamChunk {
  model: string;
  created_at: string;
  message?: {
    role: string;
    content: string;
  };
  done: boolean;
  total_duration?: number;
  load_duration?: number;
  prompt_eval_count?: number;
  eval_count?: number;
  eval_duration?: number;
}

export interface OllamaModel {
  name: string;
  modified_at: string;
  size: number;
  digest: string;
  details?: {
    format: string;
    family: string;
    families: string[];
    parameter_size: string;
    quantization_level: string;
  };
}

/**
 * OllamaService - Manages communication with local Ollama instance
 */
export class OllamaService {
  private baseUrl: string;
  private timeout: number;

  constructor(baseUrl: string = 'http://localhost:11434', timeout: number = 30000) {
    this.baseUrl = baseUrl;
    this.timeout = timeout;
  }

  /**
   * Get potential paths for Ollama binary based on OS
   */
  private getBinaryPaths(): string[] {
    const isMac = process.platform === 'darwin';
    const isWin = process.platform === 'win32';
    
    if (isMac) {
      return [
        'ollama',
        '/usr/local/bin/ollama',
        '/usr/bin/ollama',
        '/Applications/Ollama.app/Contents/Resources/ollama'
      ];
    }
    
    if (isWin) {
      const localAppData = process.env.LOCALAPPDATA || '';
      return [
        'ollama.exe',
        path.join(localAppData, 'Ollama', 'ollama.exe'),
        path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Ollama', 'ollama.exe')
      ];
    }
    
    return ['ollama'];
  }

  /**
   * Check if Ollama is installed by running CLI command
   */
  async isInstalled(): Promise<{ installed: boolean; version: string | null }> {
    const { execFile } = await import('child_process');
    const { promisify } = await import('util');
    const execFileAsync = promisify(execFile);
    
    const possiblePaths = this.getBinaryPaths();
    
    for (const binPath of possiblePaths) {
      try {
        // Try to run 'ollama -v' command with the specific path
        const { stdout } = await execFileAsync(binPath, ['-v'], { timeout: 3000 });
        const version = stdout.trim();
        console.log(`[Ollama] CLI detected at ${binPath}, version:`, version);
        return { installed: true, version };
      } catch (error: any) {
        // Continue to next path if this one fails
        continue;
      }
    }
    
    console.log('[Ollama] CLI not detected in any common paths');
    return { installed: false, version: null };
  }

  /**
   * Try to start the Ollama service if it's not running
   */
  async startService(): Promise<boolean> {
    const { spawn } = await import('child_process');
    const isMac = process.platform === 'darwin';
    
    try {
      if (isMac) {
        // On Mac, we can use 'open -a Ollama' to start the app which starts the service
        spawn('open', ['-a', 'Ollama'], { detached: true, stdio: 'ignore' });
        return true;
      } else {
        // On Windows, try to run the executable directly in background
        const paths = this.getBinaryPaths();
        for (const binPath of paths) {
          if (binPath !== 'ollama' && binPath !== 'ollama.exe') {
            spawn(binPath, ['serve'], { detached: true, stdio: 'ignore' }).unref();
            return true;
          }
        }
      }
      return false;
    } catch (error) {
      console.error('[Ollama] Failed to start service:', error);
      return false;
    }
  }

  /**
   * Check if Ollama is running and accessible
   */
  async isAvailable(): Promise<boolean> {
    try {
      const response = await fetch(`${this.baseUrl}/api/tags`, {
        method: 'GET',
        signal: AbortSignal.timeout(5000),
      });
      return response.ok;
    } catch (error) {
      console.error('[Ollama] Service not available:', error);
      return false;
    }
  }

  /**
   * Get list of available models
   */
  async listModels(): Promise<OllamaModel[]> {
    try {
      const response = await fetch(`${this.baseUrl}/api/tags`, {
        method: 'GET',
        signal: AbortSignal.timeout(10000),
      });

      if (!response.ok) {
        throw new Error(`Failed to list models: ${response.statusText}`);
      }

      const data = await response.json() as { models?: OllamaModel[] };
      return data.models || [];
    } catch (error) {
      console.error('[Ollama] Failed to list models:', error);
      throw error;
    }
  }

  /**
   * Generate completion with streaming
   * Sends chunks back to renderer via IPC events
   */
  async generateStream(
    request: OllamaGenerateRequest,
    window: BrowserWindow,
    channelId: string
  ): Promise<void> {
    try {
      const response = await fetch(`${this.baseUrl}/api/generate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ...request,
          stream: true,
        }),
      });

      if (!response.ok) {
        throw new Error(`Ollama request failed: ${response.statusText}`);
      }

      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error('No response body reader available');
      }

      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.trim()) {
            try {
              const chunk = JSON.parse(line);
              
              // Send chunk to renderer
              safeSend(window,`ollama:stream:${channelId}`, {
                type: 'chunk',
                data: chunk,
              });

              if (chunk.done) {
                safeSend(window,`ollama:stream:${channelId}`, {
                  type: 'done',
                  data: chunk,
                });
              }
            } catch (parseError) {
              console.error('[Ollama] Failed to parse chunk:', parseError);
            }
          }
        }
      }
    } catch (error) {
      console.error('[Ollama] Stream error:', error);
      safeSend(window,`ollama:stream:${channelId}`, {
        type: 'error',
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      throw error;
    }
  }

  /**
   * Chat completion with streaming
   * Sends chunks back to renderer via IPC events AND calls onChunk callback for DB updates
   */
  async chatStream(
    request: OllamaChatRequest,
    window: BrowserWindow,
    channelId: string,
    callbacks?: {
      onChunk?: (content: string, fullText: string) => void;
      onComplete?: (data: any) => void;
      onError?: (error: string) => void;
    }
  ): Promise<void> {
    try {
      console.log('[Ollama] 🚀 Starting chat stream with request:', {
        model: request.model,
        messageCount: request.messages?.length,
        stream: true,
        lastMessage: request.messages?.[request.messages.length - 1]
      });
      
      const requestBody = {
        model: request.model,
        messages: request.messages,
        stream: true,
        options: request.options
      };
      
      console.log('[Ollama] 📡 Sending POST to:', `${this.baseUrl}/api/chat`);
      console.log('[Ollama] 📦 Full request body:', JSON.stringify(requestBody, null, 2));
      
      const response = await fetch(`${this.baseUrl}/api/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody),
      });

      console.log('[Ollama] 📨 Response received:', {
        status: response.status,
        statusText: response.statusText,
        ok: response.ok
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('[Ollama] ❌ Chat request failed:', {
          status: response.status,
          statusText: response.statusText,
          body: errorText
        });
        throw new Error(`Ollama chat request failed: ${response.statusText} - ${errorText}`);
      }

      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error('No response body reader available');
      }

      const decoder = new TextDecoder();
      let buffer = '';
      let accumulatedText = '';

      console.log('[Ollama] Stream started, reading chunks...');
      
      while (true) {
        const { done, value } = await reader.read();
        
        if (done) {
          console.log('[Ollama] Stream finished');
          break;
        }

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.trim()) {
            try {
              const chunk: OllamaStreamChunk = JSON.parse(line);
              
              // Accumulate content for callback
              if (chunk.message?.content) {
                accumulatedText += chunk.message.content;
                
                // Call onChunk callback - this will be handled by IPC handler to emit to frontend
                if (callbacks?.onChunk) {
                  callbacks.onChunk(chunk.message.content, accumulatedText);
                }
              }

              if (chunk.done) {
                console.log('[Ollama] Stream marked as DONE');
                
                // Call onComplete callback - this will be handled by IPC handler to emit done event to frontend
                if (callbacks?.onComplete) {
                  callbacks.onComplete(chunk);
                }
              }
            } catch (parseError) {
              console.error('[Ollama] Failed to parse chunk:', parseError);
            }
          }
        }
      }
    } catch (error) {
      console.error('[Ollama] Chat stream error:', error);
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';

      // Call onError callback first (handles DB update)
      if (callbacks?.onError) {
        callbacks.onError(errorMessage);
      }

      // Guard: don't send IPC if the window was destroyed between stream start and error
      try {
        if (window && !window.isDestroyed() && window.webContents && !window.webContents.isDestroyed()) {
          safeSend(window,`ollama:stream:${channelId}`, {
            role: 'error',
            content: errorMessage,
            isError: true
          });
        }
      } catch {
        // Window gone — safe to ignore
      }
      throw error;
    }
  }

  /**
   * Chat with Web Search Context Injection
   * Enriches user query with web search results before sending to LLM
   */
  async streamChatWithWebSearch(
    request: OllamaChatRequest,
    window: BrowserWindow,
    channelId: string,
    enableWebSearch: boolean = false,
    callbacks?: {
      onChunk?: (content: string, fullText: string) => void;
      onComplete?: (data: any) => void;
      onError?: (error: string) => void;
      onSearch?: (context: any) => void;
    }
  ): Promise<void> {
    let contextInjectedMessages = [...request.messages];

    if (enableWebSearch && request.messages.length > 0) {
      try {
        const lastMsg = request.messages[request.messages.length - 1];

        if (lastMsg.role === 'user') {
          // Send status to frontend
          if (window?.webContents) {
            safeSend(window,`ollama:stream:${channelId}`, {
              type: 'status',
              content: '🔍 Searching web...',
              status: 'searching'
            });
          }

          // Dynamically import MCPService (to avoid circular deps)
          const { mcpService } = await import('./MCPService');
          const { extractSearchResultsFromMCP, buildUnifiedWebSearchPrompt } = await import('./webSearchContextBuilder');

          console.log('[Ollama] 🌐 Fetching web context for:', lastMsg.content);

          const searchResults = await mcpService.search({
            query: lastMsg.content,
            maxResults: 5
          });

          const webSearchContext = extractSearchResultsFromMCP(searchResults);
          
          // Send search results to frontend instantly
          if (window?.webContents) {
            safeSend(window,`ollama:stream:${channelId}`, {
              type: 'search_results',
              data: webSearchContext
            });
            
            // Update status
            safeSend(window,`ollama:stream:${channelId}`, {
              type: 'status',
              content: `✅ Found ${webSearchContext.resultCount} results. Generating answer...`,
              status: 'complete'
            });
          }

          // Call onSearch callback so handler can save to DB
          if (callbacks?.onSearch) {
            callbacks.onSearch(webSearchContext);
          }

          // 🎯 CREATE UNIFIED SYSTEM MESSAGE (Instructions + Search Results in ONE block)
          const unifiedSystemPrompt = buildUnifiedWebSearchPrompt({
            userQuery: lastMsg.content,
            searchContext: webSearchContext
          });

          // Replace ALL existing system messages with the unified one
          // Remove any existing system messages first
          contextInjectedMessages = contextInjectedMessages.filter(m => m.role !== 'system');
          
          // Add the unified system message at the beginning
          contextInjectedMessages.unshift({
            role: 'system',
            content: unifiedSystemPrompt
          });

          console.log('[Ollama] ✅ Unified web search context injected (single system message)');
        }
      } catch (error) {
        console.error('[Ollama] ⚠️ Web search failed, continuing without it:', error);
        
        if (window?.webContents) {
          safeSend(window,`ollama:stream:${channelId}`, {
            type: 'status',
            content: '⚠️ Web search failed, responding with local knowledge...',
            status: 'error'
          });
        }
      }
    }

    // Now use the normal chatStream with context-enriched messages
    await this.chatStream(
      {
        ...request,
        messages: contextInjectedMessages
      },
      window,
      channelId,
      callbacks
    );
  }

  /**
   * Non-streaming chat completion
   */
  async chat(request: OllamaChatRequest): Promise<any> {
    try {
      const response = await fetch(`${this.baseUrl}/api/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ...request,
          stream: false,
        }),
        signal: AbortSignal.timeout(this.timeout),
      });

      if (!response.ok) {
        throw new Error(`Ollama chat request failed: ${response.statusText}`);
      }

      return await response.json();
    } catch (error) {
      console.error('[Ollama] Chat error:', error);
      throw error;
    }
  }

  /**
   * Pull/download a model from Ollama registry
   */
  async pullModel(modelName: string, window: BrowserWindow, channelId: string, processTracker?: Map<string, any>): Promise<void> {
    const { spawn } = require('child_process');
    const shell = process.platform === 'win32' ? 'powershell.exe' : 'bash';

    let ollamaProcess: any = null;

    try {
      console.log(`[Ollama CLI] 🚀 Starting model pull: ${modelName}`);
      console.log(`[Ollama CLI] Using shell: ${shell}`);

      // Send initial status
      safeSend(window,`ollama:pull:${channelId}`, {
        type: 'progress',
        data: {
          status: 'Initializing pull request...',
          completed: 0,
          total: 0
        }
      });

      // Determine the command based on platform
      let args: string[];
      if (process.platform === 'win32') {
        // Windows: use powershell with -NoProfile for faster execution
        args = ['-NoProfile', '-Command', `ollama pull ${modelName}`];
      } else {
        // Mac/Linux: use bash
        args = ['-c', `ollama pull ${modelName}`];
      }

      // Spawn the ollama process
      ollamaProcess = spawn(shell, args, {
        stdio: ['pipe', 'pipe', 'pipe'],
        shell: false,
      });

      // Track this process for cleanup
      if (processTracker) {
        processTracker.set(channelId, ollamaProcess);
      }

      let outputBuffer = '';
      let pullCompleted = false;
      let lastUpdateTime = 0;

      // Listen for stdout data (real CLI output)
      if (ollamaProcess.stdout) {
        ollamaProcess.stdout.on('data', (data: Buffer) => {
          const output = data.toString('utf-8');
          outputBuffer += output;

          // Split by newlines and process each line
          const lines = outputBuffer.split('\n');
          outputBuffer = lines.pop() || ''; // Keep incomplete line in buffer

          for (const line of lines) {
            const trimmedLine = line.trim();
            if (trimmedLine) {
              const now = Date.now();
              // Throttle log updates: at most 10 updates per second (100ms)
              if (now - lastUpdateTime >= 100 || trimmedLine.toLowerCase().includes('success') || trimmedLine.toLowerCase().includes('pulling')) {
                console.log(`[Ollama CLI Output] ${trimmedLine}`);

                // Send raw CLI output to frontend
                safeSend(window,`ollama:pull:${channelId}`, {
                  type: 'progress',
                  data: {
                    status: trimmedLine,
                    completed: undefined,
                    total: undefined
                  }
                });
                lastUpdateTime = now;
              }

              // Check if pull was successful
              if (trimmedLine.toLowerCase().includes('success') || 
                  trimmedLine.toLowerCase().includes('pulling complete')) {
                pullCompleted = true;
              }
            }
          }
        });
      }

      // Listen for stderr (errors/warnings from ollama)
      if (ollamaProcess.stderr) {
        ollamaProcess.stderr.on('data', (data: Buffer) => {
          const error = data.toString('utf-8').trim();
          if (error) {
            console.error(`[Ollama CLI Error] ${error}`);
            safeSend(window,`ollama:pull:${channelId}`, {
              type: 'progress',
              data: {
                status: `⚠️ ${error}`,
                completed: undefined,
                total: undefined,
                isError: true
              }
            });
          }
        });
      }

      // Wait for process to exit
      return new Promise((resolve, reject) => {
        if (!ollamaProcess) {
          reject(new Error('Failed to spawn ollama process'));
          return;
        }

        ollamaProcess.on('close', (code: number) => {
          console.log(`[Ollama CLI] Process exited with code: ${code}`);

          // Clean up process tracker
          if (processTracker) {
            processTracker.delete(channelId);
          }

          if (code === 0) {
            // Success - send done event
            safeSend(window,`ollama:pull:${channelId}`, {
              type: 'progress',
              data: {
                status: `✅ Model '${modelName}' successfully downloaded!`,
                completed: undefined,
                total: undefined
              }
            });

            // Auto-run 'ollama list' to show available models
            console.log(`[Ollama CLI] Running 'ollama list' to verify installation...`);
            setTimeout(() => {
              this.runOllamaList(window, channelId);
            }, 500);

            // Send done event
            safeSend(window,`ollama:pull:${channelId}`, {
              type: 'done',
              data: {
                status: 'success',
                modelName: modelName
              }
            });

            resolve();
          } else {
            // Process exited with error
            const errorMsg = `Model pull failed with exit code ${code}`;
            console.error(`[Ollama CLI] ${errorMsg}`);

            safeSend(window,`ollama:pull:${channelId}`, {
              type: 'error',
              error: errorMsg,
              code: code
            });

            reject(new Error(errorMsg));
          }
        });

        ollamaProcess.on('error', (err: any) => {
          console.error(`[Ollama CLI] Process error:`, err);
          const errorMsg = err.message || 'Failed to execute ollama pull';

          // Clean up process tracker
          if (processTracker) {
            processTracker.delete(channelId);
          }

          safeSend(window,`ollama:pull:${channelId}`, {
            type: 'error',
            error: errorMsg
          });

          reject(err);
        });
      });
    } catch (error) {
      console.error('[Ollama] Pull model error:', error);

      // Clean up process tracker
      if (processTracker) {
        processTracker.delete(channelId);
      }

      safeSend(window,`ollama:pull:${channelId}`, {
        type: 'error',
        error: error instanceof Error ? error.message : 'Unknown error',
      });

      throw error;
    }
  }

  /**
   * Run 'ollama list' command and send output to frontend
   * This displays all available models after successful pull
   */
  private async runOllamaList(window: BrowserWindow, channelId: string): Promise<void> {
    const { spawn } = require('child_process');
    const shell = process.platform === 'win32' ? 'powershell.exe' : 'bash';

    try {
      console.log('[Ollama CLI] 📋 Executing: ollama list');

      let args: string[];
      if (process.platform === 'win32') {
        args = ['-NoProfile', '-Command', 'ollama list'];
      } else {
        args = ['-c', 'ollama list'];
      }

      const listProcess = spawn(shell, args, {
        stdio: ['pipe', 'pipe', 'pipe'],
        shell: false,
      });

      let outputBuffer = '';

      if (listProcess.stdout) {
        listProcess.stdout.on('data', (data: Buffer) => {
          const output = data.toString('utf-8');
          outputBuffer += output;

          const lines = outputBuffer.split('\n');
          outputBuffer = lines.pop() || '';

          for (const line of lines) {
            if (line.trim()) {
              console.log(`[Ollama List] ${line}`);
              safeSend(window,`ollama:pull:${channelId}`, {
                type: 'progress',
                data: {
                  status: line
                }
              });
            }
          }
        });
      }

      listProcess.on('close', (code: number) => {
        if (code === 0) {
          console.log('[Ollama CLI] ✅ ollama list completed');
        } else {
          console.error(`[Ollama CLI] ollama list exited with code: ${code}`);
        }
      });
    } catch (error) {
      console.error('[Ollama CLI] Failed to run ollama list:', error);
    }
  }

  /**
   * Delete a model
   */
  async deleteModel(modelName: string): Promise<void> {
    try {
      const response = await fetch(`${this.baseUrl}/api/delete`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ name: modelName }),
      });

      if (!response.ok) {
        throw new Error(`Failed to delete model: ${response.statusText}`);
      }
    } catch (error) {
      console.error('[Ollama] Delete model error:', error);
      throw error;
    }
  }

  /**
   * Show model information
   */
  async showModelInfo(modelName: string): Promise<any> {
    try {
      const response = await fetch(`${this.baseUrl}/api/show`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ name: modelName }),
      });

      if (!response.ok) {
        throw new Error(`Failed to get model info: ${response.statusText}`);
      }

      return await response.json();
    } catch (error) {
      console.error('[Ollama] Show model info error:', error);
      throw error;
    }
  }

  /**
   * Smart Chat with Context Window
   * Enhanced version of chatStream that automatically manages context window
   * 
   * Features:
   * - Automatic token counting
   * - Context prioritization (recent messages weighted higher)
   * - Graceful degradation (remove old messages if needed)
   * - Optional message summarization for large histories
   */
  async smartChatStream(
    model: string,
    messages: OllamaMessage[],
    window: BrowserWindow,
    channelId: string,
    options?: {
      temperature?: number;
      top_p?: number;
      top_k?: number;
      num_ctx?: number;
      maxMessages?: number;
      maxContextTokens?: number;
      callbacks?: {
        onChunk?: (content: string, fullText: string) => void;
        onComplete?: (data: any) => void;
        onError?: (error: string) => void;
      };
    }
  ): Promise<void> {
    try {
      console.log('[Ollama] 🧠 Starting smart chat with context window:', {
        model,
        messageCount: messages.length,
        maxMessages: options?.maxMessages || 20,
        maxContextTokens: options?.maxContextTokens || 4096,
      });

      // Extract and prioritize messages
      const optimizedMessages = this.optimizeContextWindow(
        messages,
        options?.maxContextTokens || 4096,
        options?.maxMessages || 20
      );

      console.log('[Ollama] 📊 Context window optimized:', {
        originalMessages: messages.length,
        optimizedMessages: optimizedMessages.length,
        tokensEstimated: this.estimateTotalTokens(optimizedMessages),
      });

      // Send optimized messages to Ollama
      const request: OllamaChatRequest = {
        model,
        messages: optimizedMessages,
        stream: true,
        options: {
          temperature: options?.temperature || 0.7,
          top_p: options?.top_p || 0.9,
          top_k: options?.top_k || 40,
          num_ctx: options?.num_ctx,
        },
      };

      await this.chatStream(request, window, channelId, options?.callbacks);
    } catch (error) {
      console.error('[Ollama] Smart chat error:', error);
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';

      if (options?.callbacks?.onError) {
        options.callbacks.onError(errorMessage);
      }

      safeSend(window,`ollama:stream:${channelId}`, {
        type: 'error',
        error: errorMessage,
      });

      throw error;
    }
  }

  /**
   * Optimize context window by prioritizing recent messages
   * and removing less important older messages if needed
   */
  private optimizeContextWindow(
    messages: OllamaMessage[],
    maxTokens: number,
    maxMessages: number
  ): OllamaMessage[] {
    if (messages.length === 0) return [];

    // Limit message count
    let optimized = messages.slice(-maxMessages);

    // Estimate tokens
    let totalTokens = this.estimateTotalTokens(optimized);

    // If over token limit, remove oldest non-system messages
    if (totalTokens > maxTokens) {
      const systemMessages = optimized.filter((m) => m.role === 'system');
      const otherMessages = optimized.filter((m) => m.role !== 'system');

      // Keep recent messages, remove old ones
      optimized = [
        ...systemMessages,
        ...otherMessages.slice(-Math.max(2, Math.floor(otherMessages.length * 0.7))),
      ];

      totalTokens = this.estimateTotalTokens(optimized);

      console.log('[Ollama] 🔄 Context window pruned:', {
        removedMessages: messages.length - optimized.length,
        currentTokens: totalTokens,
      });
    }

    return optimized;
  }

  /**
   * Estimate token count for messages
   * Uses rough approximation: ~1 token per 4 characters
   */
  private estimateTotalTokens(messages: OllamaMessage[]): number {
    let total = 0;
    for (const msg of messages) {
      // Rough estimation: ~1 token per 4 characters
      total += Math.ceil(msg.content.length / 4);
      // Add overhead for role (5 tokens per message)
      total += 5;
    }
    return total;
  }

  /**
   * Get context window statistics
   */
  getContextStatistics(
    messages: OllamaMessage[],
    maxTokens = 4096
  ): {
    totalMessages: number;
    estimatedTokens: number;
    percentageUsed: number;
    availableTokens: number;
  } {
    const totalTokens = this.estimateTotalTokens(messages);
    return {
      totalMessages: messages.length,
      estimatedTokens: totalTokens,
      percentageUsed: (totalTokens / maxTokens) * 100,
      availableTokens: Math.max(0, maxTokens - totalTokens),
    };
  }
}

// Singleton instance
export default new OllamaService();
