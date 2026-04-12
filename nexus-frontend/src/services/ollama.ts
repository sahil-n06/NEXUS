import { api } from "@/lib/api";
import { getCurrentUserId } from "./smartChat.service";

/**
 * Stream callbacks for Ollama chat generation
 */
export type StreamCallbacks = {
  onChunk?: (text: string) => void;
  onClose?: (final?: { text?: string; messageId?: string; modelName?: string; conversation_id?: string }) => void;
  onError?: (err: any) => void;
  onMessageId?: (id: string) => void; // new: backend message id early
};

/**
 * Options for streaming generation
 */
export type StreamOptions = {
  prompt?: string;
  messages?: any[];
  modelId?: string;
  modelName?: string;
  conversationId?: string;
  signal?: AbortSignal;
  enableWebSearch?: boolean;
};

const API_BASE: string = (import.meta as any).env?.VITE_API_URL as string;

/**
 * Stream text generation from Ollama
 * Uses unified API layer in Electron mode, falls back to HTTP streaming in web mode
 */
/**
 * Check if running in Electron environment
 */
function isElectron(): boolean {
  return typeof window !== "undefined" && !!(window as any).electronAPI;
}

export async function streamGenerate(
  opts: StreamOptions,
  callbacks: StreamCallbacks = {}
): Promise<void> {
  const { prompt: content, messages, modelId: model, modelName, conversationId, signal, enableWebSearch } = opts;
  const { onChunk, onClose, onError, onMessageId } = callbacks;

  // ✅ Check if in Electron environment
  if (isElectron()) {
    console.log('[streamGenerate] 🖥️ Running in Electron environment, using IPC instead of REST');
    await streamGenerateViaIPC(opts, callbacks);
    return;
  }

  // ✅ Fallback to REST API for web mode
  console.log('[streamGenerate] 🌐 Running in web mode, using REST API');
  await streamGenerateViaREST(opts, callbacks);
}

/**
 * Stream generate via IPC (Electron only)
 */
async function streamGenerateViaIPC(
  opts: StreamOptions,
  callbacks: StreamCallbacks = {}
): Promise<void> {
  const { prompt: content, messages, modelId: model, modelName, conversationId, enableWebSearch } = opts;
  const { onChunk, onClose, onError, onMessageId } = callbacks;

  try {
    const electronAPI = (window as any).electronAPI;
    
    // Structure messages: use provided messages array or build from prompt
    const finalMessages = messages || [
      { role: 'user', content: content }
    ];

    console.log('[IPC-StreamGenerate] 📡 Calling unified chat via IPC:', {
      model,
      conversationId,
      messagesCount: finalMessages.length,
      enableWebSearch
    });

    const chatInvoker = typeof electronAPI?.modelEngine?.chat === 'function'
      ? electronAPI.modelEngine.chat
      : electronAPI?.ollama?.chat;

    const streamListener = typeof electronAPI?.modelEngine?.onStream === 'function'
      ? electronAPI.modelEngine.onStream
      : electronAPI?.ollama?.onStream;

    if (typeof chatInvoker !== 'function') {
      throw new Error('No IPC chat method found (modelEngine.chat / ollama.chat)');
    }

    if (typeof streamListener !== 'function') {
      throw new Error('No IPC stream listener found (modelEngine.onStream / ollama.onStream)');
    }

    // Call IPC handler to start streaming
    const result = await chatInvoker({
      conversationId,
      userId: getCurrentUserId(),
      model,
      messages: finalMessages,
      enableWebSearch
    });

    if (!result.success) {
      throw new Error(result.error || 'IPC chat request failed');
    }

    console.log('[IPC-StreamGenerate] ✅ Got channelId from IPC:', result.channelId);
    const channelId = result.channelId;
    let fullText = '';

    if (result.assistantMessageId) {
      onMessageId?.(result.assistantMessageId);
    }

    // Keep promise pending until stream explicitly completes/errors.
    await new Promise<void>((resolve, reject) => {
      let settled = false;

      const finalize = (error?: Error) => {
        if (settled) {
          return;
        }
        settled = true;

        try {
          unsubscribe?.();
        } catch {
          // Ignore cleanup errors
        }

        if (error) {
          onError?.(error);
          reject(error);
          return;
        }

        onClose?.({
          text: fullText,
          messageId: result.assistantMessageId,
          modelName: model,
          conversation_id: conversationId,
        });
        resolve();
      };

      const unsubscribe = streamListener(channelId, (data: any) => {
        console.log('[IPC-StreamGenerate] 📨 Received event:', {
          type: data?.type,
          status: data?.status,
          role: data?.role,
          contentLength: data?.content?.length || 0,
          isError: data?.isError
        });

        if (data?.isError || data?.role === 'error' || data?.type === 'error') {
          finalize(new Error(data?.content || data?.error || 'Stream error'));
          return;
        }

        if (data?.role === 'assistant') {
          const chunkText = data.content || '';
          fullText += chunkText;
          onChunk?.(chunkText);
          return;
        }

        if (data?.role === 'system') {
          console.log('[IPC-StreamGenerate] 📌 System message:', data.content);
          return;
        }

        if (data?.type === 'done' || data?.status === 'done') {
          if (data?.content && typeof data.content === 'string' && data.content.length >= fullText.length) {
            fullText = data.content;
          }
          finalize();
        }
      });

      if (opts.signal) {
        const abortHandler = () => finalize(new Error('Stream aborted'));
        if (opts.signal.aborted) {
          abortHandler();
        } else {
          opts.signal.addEventListener('abort', abortHandler, { once: true });
        }
      }
    });
    
  } catch (err) {
    console.error('[IPC-StreamGenerate] ❌ IPC error:', err);
    onError?.(err);
    throw err;
  }
}

/**
 * Stream generate via REST API (Web mode)
 */
async function streamGenerateViaREST(
  opts: StreamOptions,
  callbacks: StreamCallbacks = {}
): Promise<void> {
  const { prompt: content, modelId: model, modelName, conversationId, signal, enableWebSearch } = opts;
  const { onChunk, onClose, onError, onMessageId } = callbacks;

  const url = `${API_BASE.replace(/\/$/, "")}/api/models/generate/stream`;
  const token =
    localStorage.getItem("authToken") || localStorage.getItem("token");

  try {
    const requestBody = {
      modelId: model,
      modelName,
      prompt: content,
      ...(conversationId && { conversationId }),
      ...(enableWebSearch !== undefined && { enableWebSearch }),
    };

    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      credentials: "include",
      body: JSON.stringify(requestBody),
      signal,
    });

    if (!res.ok) {
      const text = await res.text();
      throw new Error(text || res.statusText || "Stream request failed");
    }

    if (!res.body) {
      const text = await res.text();
      onChunk?.(text);
      onClose?.();
      return;
    }

    // SSE parser: accumulate text and split by double-newline
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let parts = buffer.split("\n\n");
      // Keep the last partial chunk in buffer
      buffer = parts.pop() || "";

      for (const part of parts) {
        const lines = part.split(/\r?\n/).map((l) => l.trim());
        let event = "message";
        let dataLines: string[] = [];
        for (const line of lines) {
          if (!line) continue;
          if (line.startsWith("event:")) event = line.slice(6).trim();
          else if (line.startsWith("data:"))
            dataLines.push(line.slice(5).trim());
        }
        if (dataLines.length > 0) {
          const dataStr = dataLines.join("\n");
          try {
            const obj = JSON.parse(dataStr);
            // if payload has { chunk }
            if (obj && typeof obj.chunk === "string") {
              onChunk?.(obj.chunk);
            } else if (event === "message_id" && obj.message_id) {
              onMessageId?.(obj.message_id);
            } else if (event === "done") {
              // final event includes full text
              onClose?.({ text: obj.text, messageId: obj.message_id, modelName: obj.model_name, conversation_id: obj.conversation_id });
            } else {
              // fallback: stringify entire obj
              onChunk?.(JSON.stringify(obj));
            }
          } catch (e) {
            // not json: pass raw
            onChunk?.(dataStr);
          }
        }
        if (event === "done" && !dataLines.length) onClose?.();
        if (event === "error") onError?.(new Error("Stream error from server"));
      }
    }

    // If stream ends without explicit done event
    if (buffer.trim()) {
      // try process last buffered chunk
      const lines = buffer.split(/\r?\n/).map((l) => l.trim());
      let dataLines: string[] = [];
      for (const line of lines)
        if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
      if (dataLines.length > 0) {
        try {
          const obj = JSON.parse(dataLines.join("\n"));
          if (obj && typeof obj.chunk === "string") onChunk?.(obj.chunk);
          else onChunk?.(JSON.stringify(obj));
        } catch (e) {
          onChunk?.(dataLines.join("\n"));
        }
      }
    }

    onClose?.();
  } catch (err) {
    onError?.(err);
    throw err;
  }
}

// Convenience helper to return full generated text (non-streaming) by collecting chunks
export async function generateText(
  content: string,
  model?: string,
  signal?: AbortSignal
) {
  let text = "";
  await streamGenerate(
    { prompt: content, modelId: model, signal },
    {
      onChunk: (c) => (text += c),
    }
  );
  return text;
}
