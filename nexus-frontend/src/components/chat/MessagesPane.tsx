import React, { useCallback, forwardRef } from "react";
import AssistantSkeleton from "./AssistantSkeleton";
import { FileAttachmentDisplay } from "./FileAttachmentDisplay";
import { SearchSources } from "./SearchSources";
import {
  Copy,
  Edit2,
  BookmarkPlus,
  RefreshCcw,
  ThumbsUp,
  ThumbsDown,
  Check,
  X,
  BookmarkCheck,
  Lock,
} from "lucide-react";
import { useState, useEffect, useRef } from "react";
import ReactMarkdown from "react-markdown";
import { beautifyContent } from "@/utils/codeBeautifier";
import { useEntitlement } from "@/hooks/useEntitlement";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { useNavigate } from "react-router-dom";

interface AttachedFile {
  path: string;
  name: string;
  size: number;
  mimeType: string;
  content?: string;
}

// Extended message type used within chat UI layer
export type ChatMessage = {
  _id?: string; // backend id
  id?: string; // local temp id
  sender: "user" | "assistant" | string;
  text: string;
  createdAt?: string | number | Date;
  isSkeleton?: boolean; // show placeholder skeleton instead of real content
  isStreaming?: boolean; // actively receiving stream chunks
  saved?: boolean; // whether this message is saved as prompt
  modelName?: string; // model name that generated this message
  attachedFiles?: AttachedFile[]; // attached files for this message
  status?: "streaming" | "done" | "error" | "finalizing"; // message status
  error?: string; // error message if status is error
  feedback?: "up" | "down"; // user feedback
  is_comparing?: number; // compare mode flag (0 or 1)
  modelMetadata?: string; // ✅ Elaborated model info as JSON string for compare mode

  // Web search fields
  web_search_context?: any;
  searchStatus?: {
    text: string;
    status: 'searching' | 'complete' | 'error' | 'warning';
  };
};

interface Props {
  messages: ChatMessage[];
  userId?: string;
  status?: "idle" | "sending-user" | "creating-conversation" | "streaming-assistant" | "finalizing" | "done" | "error";
  compareMessageComponent?: React.ComponentType<any>; // ✅ For rendering inline compare tabs
  onEditMessage?: (id: string, newContent: string) => void;
  onSavePrompt?: (id: string, content: string) => Promise<void>;
  onRegenerate?: (id: string, content: string) => void;
  onFeedback?: (id: string, value: "up" | "down") => void;
  onCopy?: (content: string) => void;
}

export const MessagesPane = forwardRef<HTMLDivElement, Props>(({
  messages,
  userId,
  status,
  compareMessageComponent: CompareMessageComponent,
  onEditMessage,
  onSavePrompt,
  onRegenerate,
  onFeedback,
  onCopy,
}, ref) => {
  const { toast } = useToast();
  const navigate = useNavigate();
  const { canAccess } = useEntitlement();
  const hasPromptManagerAccess = canAccess('features.prompt_manager');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [feedbackMap, setFeedbackMap] = useState<
    Record<string, "up" | "down" | undefined>
  >({});
  // ✅ Track active tab model names for compare messages
  const [activeCompareModels, setActiveCompareModels] = useState<Record<string, string>>({});

  // 🔍 DEBUG: Log messages on every render (COMMENTED - runs on every render)
  // console.log('🟦 [MessagesPane] RENDER:', {
  //   totalMessages: messages.length,
  //   compareMessages: messages.filter(m => (m as any).is_comparing === 1).length,
  //   hasCompareComponent: !!CompareMessageComponent,
  //   messages: messages.map(m => ({
  //     id: m.id,
  //     sender: m.sender,
  //     is_comparing: (m as any).is_comparing,
  //     hasModelMetadata: !!(m as any).modelMetadata,
  //     isSkeleton: m.isSkeleton,
  //     isStreaming: m.isStreaming,
  //     contentLength: m.text?.length || 0
  //   }))
  // });

  // ✅ Memoize callback to prevent infinite loops
  const handleActiveTabChange = useCallback((messageId: string, modelName: string) => {
    setActiveCompareModels(prev => ({
      ...prev,
      [messageId]: modelName
    }));
  }, []);

  // Ref for auto-scrolling to bottom during streaming
  const messagesEndRef = useRef<HTMLDivElement>(null);



  // Auto-scroll to bottom when messages change or when streaming
  useEffect(() => {
    const hasStreamingMessage = messages.some((m) => m.isStreaming);

    if (hasStreamingMessage && messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({
        behavior: "smooth",
        block: "end"
      });
    }
  }, [messages]);

  // Also scroll to bottom when the component mounts and messages already exist
  useEffect(() => {
    if (messages.length > 0 && messagesEndRef.current) {
      const timer = setTimeout(() => {
        messagesEndRef.current?.scrollIntoView({
          behavior: "auto",
          block: "end"
        });
      }, 100);

      return () => clearTimeout(timer);
    }
  }, []);

  const startEdit = (id: string, current: string) => {
    setEditingId(id);
    setEditingValue(current);
  };
  const cancelEdit = () => {
    setEditingId(null);
    setEditingValue("");
  };
  const commitEdit = () => {
    if (editingId) onEditMessage?.(editingId, editingValue);
    cancelEdit();
  };

  const copyToClipboard = async (text: string, id?: string) => {
    try {
      if (onCopy) return onCopy(text);
      await navigator.clipboard.writeText(text);
      if (id) {
        setCopiedId(id);
        setTimeout(() => {
          setCopiedId((curr) => (curr === id ? null : curr));
        }, 2200);
      }
    } catch (_) { }
  };

  const savePrompt = async (id: string, text: string) => {
    try {
      if (onSavePrompt) {
        await onSavePrompt(id, text);
        // Note: setSavedIds is no longer called here. 
        // The save status is now managed via the store to avoid 
        // marking it as saved if the user cancels the dialog.
      }
    } catch (error) {
      console.error("Failed to save prompt:", error);
      // You could show a toast notification here
    }
  };

  const regenerate = (id: string, text: string) => {
    onRegenerate?.(id, text);
  };

  const feedback = (id: string, v: "up" | "down") => {
    setFeedbackMap((prev) => ({
      ...prev,
      [id]: prev[id] === v ? undefined : v,
    }));
    const final = feedbackMap[id] === v ? undefined : v;
    if (final) onFeedback?.(id, final);
  };

  // [UI-DIAG] Add diagnostic logging
  const containerRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const logDiagnostics = () => {
      if (containerRef.current && messagesContainerRef.current) {
        const containerRect = containerRef.current.getBoundingClientRect();
        const messagesRect = messagesContainerRef.current.getBoundingClientRect();
        const containerStyle = getComputedStyle(containerRef.current);
        const messagesStyle = getComputedStyle(messagesContainerRef.current);

        // console.log('[UI-DIAG] MessagesPane container rect:', {
        //   width: containerRect.width,
        //   height: containerRect.height,
        //   top: containerRect.top,
        //   bottom: containerRect.bottom
        // });
        // console.log('[UI-DIAG] MessagesPane container computed style:', {
        //   height: containerStyle.height,
        //   maxHeight: containerStyle.maxHeight,
        //   overflow: containerStyle.overflow,
        //   overflowY: containerStyle.overflowY,
        //   display: containerStyle.display,
        //   flex: containerStyle.flex,
        //   position: containerStyle.position
        // });
        // console.log('[UI-DIAG] Messages inner container:', {
        //   rect: messagesRect,
        //   style: {
        //     height: messagesStyle.height,
        //     maxHeight: messagesStyle.maxHeight,
        //     overflow: messagesStyle.overflow,
        //     overflowY: messagesStyle.overflowY
        //   },
        //   scrollHeight: messagesContainerRef.current.scrollHeight,
        //   clientHeight: messagesContainerRef.current.clientHeight
        // });
        // console.log('[UI-DIAG] Messages count:', messages.length);
      }
    };

    // Log on mount and when messages change
    logDiagnostics();

    // Log after a short delay to catch any async rendering
    const timer = setTimeout(logDiagnostics, 100);
    return () => clearTimeout(timer);
  }, [messages]);

  return (
    <div ref={ref} className="flex-1 flex flex-col min-h-0 p-4 w-full overflow-y-auto">
      <div className="space-y-4 w-full max-w-full flex-shrink-0">
        {messages.map((m, index) => {
          // Debug: Log file attachment info
          if (m.sender === "user" && m.attachedFiles && m.attachedFiles.length > 0) {
            console.log('[MessagesPane] 📎 Message with files:', m.id || m._id, {
              filesCount: m.attachedFiles?.length,
              files: m.attachedFiles,
              messageType: m.sender,
              firstFile: m.attachedFiles?.[0]
            });
          }

          // Use a stable key: prefer _id or id, fallback to index-based key
          const key = m._id || m.id || `msg-${index}-${m.sender}`;
          const isAssistant = m.sender === "assistant" || m.sender === "model";
          const mid = String(m.id || m._id || key);
          const saved = m.saved;
          const fb = feedbackMap[mid] || (m as any).feedback;
          const isEditing = editingId === m.id || editingId === m._id;

          return (
            <div
              key={key}
              className={`group flex items-start gap-3 w-full overflow-hidden ${isAssistant ? "justify-start" : "justify-end"
                }`}
            >
              {isAssistant && (
                <div className="w-8 h-8 flex-shrink-0 rounded-full bg-muted flex items-center justify-center text-xs font-medium select-none">
                  AI
                </div>
              )}

              <div
                className={`relative max-w-[90%] sm:max-w-[85%] md:max-w-[75%] lg:max-w-[72%] min-w-0 w-auto break-words rounded-xl px-4 py-3 bg-card shadow-sm border border-border/50 transition-colors ${isAssistant ? "rounded-tl-sm" : "rounded-tr-sm"
                  }`}
              >
                {/* FIXED: Separated conditions for better error handling */}
                {(() => {
                  // CASE 1: Show skeleton only if it's a skeleton/streaming AND not an error
                  // Also check parent status - if ChatStatusBar shows error and message is streaming, show error
                  const showSkeleton = (m.isSkeleton || (!m.text && m.isStreaming)) && m.status !== "error" && status !== "error";
                  
                  if (showSkeleton) {
                    return <AssistantSkeleton />;
                  }

                  // CASE 1.5: If parent status is "error" and message is streaming, show error immediately
                  if (status === "error" && (m.isSkeleton || m.isStreaming) && isAssistant && m.status !== "done") {
                    return (
                      <div className="bg-destructive/10 border border-destructive/30 rounded-lg p-3 not-prose">
                        <div className="flex items-center gap-2 text-destructive font-medium text-sm mb-1">
                          <X className="h-4 w-4" />
                          Error occurred
                        </div>
                        <div className="text-xs text-muted-foreground whitespace-pre-wrap">
                          {m.error || 'An error occurred while generating the response'}
                        </div>
                      </div>
                    );
                  }

                  // CASE 2: Show edit mode
                  if (isEditing) {
                    return (
                      <div className="space-y-2">
                        <textarea
                          className="w-full text-sm bg-background/60 border rounded-md p-2 focus:outline-none focus:ring-1 focus:ring-primary resize-y"
                          rows={3}
                          value={editingValue}
                          onChange={(e) => setEditingValue(e.target.value)}
                        />
                        <div
                          className="flex items-center gap-2 justify-end"
                          role="toolbar"
                          aria-label="Edit actions"
                        >
                          <button
                            onClick={commitEdit}
                            className="p-1.5 rounded-md bg-primary text-primary-foreground hover:opacity-90 text-xs flex items-center gap-1"
                            title="Save"
                          >
                            <Check className="h-4 w-4" /> Save
                          </button>
                          <button
                            onClick={cancelEdit}
                            className="p-1.5 rounded-md bg-muted hover:bg-muted/70 text-xs flex items-center gap-1"
                            title="Cancel"
                          >
                            <X className="h-4 w-4" /> Cancel
                          </button>
                        </div>
                      </div>
                    );
                  }

                  // CASE 3: Show error message if status is error
                  if (m.status === "error") {
                    return (
                      <div className="text-sm leading-relaxed prose prose-sm dark:prose-invert w-full max-w-full" style={{ overflowWrap: 'anywhere' }}>
                        <div className="bg-destructive/10 border border-destructive/30 rounded-lg p-3 not-prose">
                          <div className="flex items-center gap-2 text-destructive font-medium text-sm mb-1">
                            <X className="h-4 w-4" />
                            Failed to generate response
                          </div>
                          <div className="text-xs text-muted-foreground whitespace-pre-wrap">
                            {m.error || 'Unknown error occurred'}
                          </div>
                        </div>
                      </div>
                    );
                  }

                  // CASE 4: Regular message content
                  return (
                    <div className="text-sm leading-relaxed prose prose-sm dark:prose-invert w-full max-w-full prose-pre:bg-muted prose-pre:border prose-pre:border-border prose-pre:max-w-full prose-pre:overflow-x-auto prose-code:text-primary prose-code:bg-muted prose-code:px-1 prose-code:py-0.5 prose-code:rounded prose-code:before:content-none prose-code:after:content-none prose-strong:text-foreground prose-strong:font-semibold prose-em:text-foreground prose-headings:text-foreground prose-a:text-primary prose-a:no-underline hover:prose-a:underline prose-blockquote:border-l-primary prose-blockquote:text-muted-foreground prose-ul:list-disc prose-ol:list-decimal prose-li:marker:text-muted-foreground prose-img:max-w-full prose-img:h-auto prose-table:max-w-full" style={{ overflowWrap: 'anywhere' }}>
                      {/* ✅ Web Search Status & Results */}
                      {isAssistant && (m.searchStatus || m.web_search_context) && (
                        <SearchSources
                          status={m.searchStatus}
                          context={(() => {
                            try {
                              if (!m.web_search_context) return null;
                              return typeof m.web_search_context === 'string'
                                ? JSON.parse(m.web_search_context)
                                : m.web_search_context;
                            } catch (e) {
                              console.warn('[MessagesPane] Failed to parse web_search_context:', m.web_search_context, e);
                              return null;
                            }
                          })()}
                        />
                      )}

                      {/* Show attached files above the text content for user messages */}
                      {m.sender === "user" && 
                       Array.isArray(m.attachedFiles) && 
                       m.attachedFiles.length > 0 && (
                        <div className="mb-3 p-3 bg-muted/30 rounded-lg border border-border">
                          <div className="text-xs text-muted-foreground mb-2 font-medium">📎 Attached Files ({m.attachedFiles.length})</div>
                          <FileAttachmentDisplay
                            files={m.attachedFiles}
                            compact={true}
                          />
                        </div>
                      )}

                      {/* ✅ INLINE COMPARE MESSAGE - Show tabs for compare mode messages */}
                      {isAssistant && m.is_comparing === 1 && CompareMessageComponent ? (
                        <CompareMessageComponent
                          messageId={mid}
                          jsonContent={m.text}
                          modelMetadata={m.modelMetadata}
                          isStreaming={m.isStreaming}
                          isSkeleton={m.isSkeleton}
                          onActiveTabChange={(modelName) => handleActiveTabChange(mid, modelName)}
                        />
                      ) : (
                        /* Regular single-model message content */
                        <>
                          {/* Beautified markdown rendering for assistant/model messages */}
                          {isAssistant ? (
                            <div className="prose prose-sm dark:prose-invert max-w-full break-words">
                              <ReactMarkdown
                                components={{
                                  p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
                                  h1: ({ children }) => <h1 className="text-lg font-bold mb-2 mt-3">{children}</h1>,
                                  h2: ({ children }) => <h2 className="text-base font-bold mb-2 mt-3">{children}</h2>,
                                  h3: ({ children }) => <h3 className="text-sm font-bold mb-2 mt-2">{children}</h3>,
                                  ul: ({ children }) => <ul className="list-disc list-inside mb-2 space-y-1">{children}</ul>,
                                  ol: ({ children }) => <ol className="list-decimal list-inside mb-2 space-y-1">{children}</ol>,
                                  li: ({ children }) => <li className="text-sm">{children}</li>,
                                  code: ({ inline, children }: { inline?: boolean; children?: React.ReactNode }) =>
                                    inline ? (
                                      <code className="bg-muted text-primary px-1.5 py-0.5 rounded text-xs font-mono">{children}</code>
                                    ) : (
                                      <code className="block bg-muted text-primary p-3 rounded text-xs font-mono overflow-x-auto">{children}</code>
                                    ),
                                  pre: ({ children }) => (
                                    <pre className="bg-muted border border-border p-3 rounded mb-2 overflow-x-auto">
                                      {children}
                                    </pre>
                                  ),
                                  blockquote: ({ children }) => (
                                    <blockquote className="border-l-4 border-primary pl-4 italic text-muted-foreground my-2">
                                      {children}
                                    </blockquote>
                                  ),
                                  a: ({ href, children }) => (
                                    <a href={href} className="text-primary hover:underline" target="_blank" rel="noopener noreferrer">
                                      {children}
                                    </a>
                                  ),
                                  table: ({ children }) => (
                                    <table className="w-full border-collapse border border-border text-sm my-2">
                                      {children}
                                    </table>
                                  ),
                                  th: ({ children }) => (
                                    <th className="border border-border bg-muted px-3 py-2 text-left font-semibold">
                                      {children}
                                    </th>
                                  ),
                                  td: ({ children }) => (
                                    <td className="border border-border px-3 py-2">
                                      {children}
                                    </td>
                                  ),
                                  strong: ({ children }) => <strong className="font-bold text-foreground">{children}</strong>,
                                  em: ({ children }) => <em className="italic text-foreground">{children}</em>,
                                }}
                              >
                                {(() => {
                                  let cleanText = m.text;
                                  // Remove various file content patterns for cleaner display
                                  if (cleanText.includes('--- Attached Files ---')) {
                                    cleanText = cleanText.split('--- Attached Files ---')[0].trim();
                                  }
                                  if (cleanText.includes('\n\n**') && m.attachedFiles && m.attachedFiles.length > 0) {
                                    const lines = cleanText.split('\n');
                                    const cleanLines = [];
                                    let skipMode = false;
                                    for (const line of lines) {
                                      if (line.startsWith('**') && line.endsWith(':**')) {
                                        skipMode = true;
                                        continue;
                                      }
                                      if (!skipMode || line.trim() === '') {
                                        skipMode = false;
                                        cleanLines.push(line);
                                      }
                                    }
                                    cleanText = cleanLines.join('\n').trim();
                                  }
                                  return cleanText || m.text;
                                })()}
                              </ReactMarkdown>
                            </div>
                          ) : (
                            /* Plain text for user messages */
                            <div className="text-sm break-words whitespace-pre-wrap">
                              {m.text}
                            </div>
                          )}
                          {m.isStreaming && (
                            <span className="inline-block w-2 h-4 bg-primary/70 ml-1 align-baseline animate-pulse rounded-sm" />
                          )}
                        </>
                      )}
                    </div>
                  );
                })()}

                {/* Action Toolbar - Always show for assistant messages, even when skeleton */}
                {!isEditing && (isAssistant || !m.isSkeleton) && (
                  <div
                    className={`mt-2 flex items-center gap-1 transition-opacity duration-150 text-muted-foreground flex-wrap ${isAssistant ? "justify-start" : "justify-end"
                      }`}
                    role="toolbar"
                    aria-label={
                      isAssistant
                        ? "Assistant message actions"
                        : "User message actions"
                    }
                  >
                    {/* Show icons only for non-skeleton messages OR when text exists */}
                    {!m.isSkeleton && m.text && (
                      <>
                        {/* Shared: Copy */}
                        <button
                          onClick={() => copyToClipboard(m.text, mid)}
                          className="p-1.5 hover:bg-muted rounded-md transition-colors"
                          title={copiedId === mid ? "Copied" : "Copy"}
                          aria-label="Copy"
                        >
                          {copiedId === mid ? (
                            <Check className="h-4 w-4 text-primary" />
                          ) : (
                            <Copy className="h-4 w-4" />
                          )}
                        </button>
                      </>
                    )}

                    {isAssistant ? (
                      <>
                        {!m.isSkeleton && m.text && (
                          <>
                            <button
                              onClick={() =>
                                regenerate(String(m.id || m._id), m.text)
                              }
                              className="p-1.5 hover:bg-muted rounded-md"
                              title="Regenerate"
                              aria-label="Regenerate"
                            >
                              <RefreshCcw className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => feedback(mid, "up")}
                              className={`p-1.5 rounded-md hover:bg-muted ${fb === "up" ? "text-primary" : ""
                                }`}
                              title={fb === "up" ? "Undo like" : "Like"}
                              aria-label="Like"
                            >
                              <ThumbsUp className="h-4 w-4" />
                            </button>
                            {fb !== "up" && (
                              <button
                                onClick={() => feedback(mid, "down")}
                                className={`p-1.5 rounded-md hover:bg-muted ${fb === "down" ? "text-primary" : ""
                                  }`}
                                title={fb === "down" ? "Undo dislike" : "Dislike"}
                                aria-label="Dislike"
                              >
                                <ThumbsDown className="h-4 w-4" />
                              </button>
                            )}
                          </>
                        )}

                        {/* Model name badge - ALWAYS show for assistant messages when modelName exists */}
                        {/* ✅ For compare messages, show the active tab's model name */}
                        {(m.is_comparing === 1 ? activeCompareModels[mid] : m.modelName) && (
                          <span className="ml-2 inline-flex items-center gap-1 text-[10px] px-2 py-1 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/30 select-none font-medium">
                            {m.is_comparing === 1 ? activeCompareModels[mid] : m.modelName}
                          </span>
                        )}

                        {/* Show "error" badge instantly when parent status is error */}
                        {status === "error" && (m.isStreaming || m.isSkeleton) && isAssistant && (
                          <span className="ml-2 inline-flex items-center gap-1 text-[11px] px-2 py-1 rounded-full bg-destructive/10 text-destructive select-none font-medium">
                            error
                          </span>
                        )}

                        {/* Streaming indicator - ALWAYS show when streaming and no error */}
                        {(m.isStreaming || m.isSkeleton) && status !== "error" && (
                          <span className="ml-2 inline-flex items-center gap-1 text-[11px] px-2 py-1 rounded-full bg-primary/10 text-primary animate-pulse select-none">
                            <span className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce [animation-delay:0ms]" />
                            <span className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce [animation-delay:150ms]" />
                            <span className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce [animation-delay:300ms]" />
                            Generating
                          </span>
                        )}

                        {/* Status badge - show only when not streaming and has status */}
                        {!m.isStreaming && !m.isSkeleton && m.status && (
                          <span
                            className={`ml-2 inline-flex items-center gap-1 text-[11px] px-2 py-1 rounded-full border select-none ${m.status === "done"
                                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                                : m.status === "error"
                                  ? "bg-destructive/10 text-destructive border-destructive/30"
                                  : m.status === "finalizing"
                                    ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30"
                                    : "bg-primary/10 text-primary border-primary/30"
                              }`}
                            title={m.error || m.status}
                          >
                            {m.status === "error"
                              ? "Error"
                              : m.status === "done"
                                ? "Done"
                                : m.status === "finalizing"
                                  ? "Finalizing"
                                  : "Streaming"}
                          </span>
                        )}
                      </>
                    ) : (
                      <>
                        <button
                          onClick={() =>
                            startEdit(String(m.id || m._id), m.text)
                          }
                          className="p-1.5 hover:bg-muted rounded-md"
                          title="Edit"
                          aria-label="Edit"
                        >
                          <Edit2 className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => savePrompt(mid, m.text)}
                          className="p-1.5 hover:bg-muted rounded-md transition-colors"
                          title={saved ? "Saved" : "Save as Prompt"}
                          aria-label="Save as Prompt"
                          disabled={saved}
                        >
                          {saved ? (
                            <BookmarkCheck className="h-4 w-4 text-primary" />
                          ) : (
                            <BookmarkPlus className="h-4 w-4" />
                          )}
                        </button>
                      </>
                    )}
                  </div>
                )}

                {/* Show saved marker if user saved prompt (would require state tracking externally) */}
                {/* Example placeholder: <div className="absolute top-2 right-2 text-primary"><BookmarkCheck className="h-4 w-4"/></div> */}
              </div>
            </div>
          );
        })}

        {/* Invisible element at the end for auto-scrolling */}
        <div ref={messagesEndRef} className="pb-4" />
      </div>
    </div>
  );
});

MessagesPane.displayName = 'MessagesPane';