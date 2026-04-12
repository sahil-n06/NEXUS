import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { GitCompare, XCircle, ArrowDown } from "lucide-react";
import { SidebarProvider } from "@/components/ui/sidebar";
import { useToast } from "@/hooks/use-toast";
import { useNavigate } from "react-router-dom";
import { modelIcon } from "@/components/chat/modelPresentation";
import { ChatSidebar } from "@/components/chat/sidebar";
import { FileManagerDialog } from "@/components/chat/file-manager-dialog";
import { PromptsDialog, PromptItem } from "@/components/chat/prompts-dialog";
import { SettingsDialog } from "@/components/chat/settings-dialog";
import { PreferencesDialog } from "@/components/chat/preferences-dialog";
import { SavePromptDialog } from "@/components/chat/SavePromptDialog";
import { ChatHeader } from "@/components/chat/ChatHeader";
import { MessagesPane } from "@/components/chat/MessagesPane";
import { Composer } from "@/components/chat/Composer";
import { useChatMessaging } from "@/hooks/useChatMessaging";
import { useToastWithReporting } from "@/hooks/useToastWithReporting";
import { ChatStatusBar } from "@/components/chat/ChatStatusBar";
import ChatGeneratingOverlay from "@/components/chat/ChatGeneratingOverlay";
import { ChatServiceInterface, getModelSuggestions } from "@/services/chatService";
import { api } from "@/lib/api";
import { stripModelSourcePrefix } from "@/services/modelRouting.service";

// Import AttachedFile type from store to ensure compatibility
import { AttachedFile } from "@/stores/useMessageStore";
import { CompareBar } from "@/components/Compare/CompareBar";
import { InlineCompareMessage } from "@/components/Compare/InlineCompareMessage";
import { useCompareStore } from "@/stores/useCompareStore";
import { ChatMessage } from "@/components/chat/MessagesPane";
import { useConversationStore, Conversation } from "@/stores/useConversationStore";
import { useMessageStore } from "@/stores/useMessageStore";

export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: Date;
  modelName?: string;
  status?: "streaming" | "done" | "error" | "finalizing";
  error?: string;
  attachedFiles?: AttachedFile[];
  is_comparing?: number; // ✅ Add flag to track compare mode messages
  modelMetadata?: string; // ✅ Store elaborated model info as JSON string (display_name, id, latency, tokens, etc)
  isStreaming?: boolean; // ✅ Add isStreaming flag
  isSkeleton?: boolean; // ✅ Add isSkeleton flag
}

export interface ChatThread {
  id: string;
  title: string;
  messages: Message[];
  updatedAt: Date;
  model?: string;
}

interface BaseChatInterfaceProps {
  chatService: ChatServiceInterface;
  user: any;
  isAuthenticated: boolean;
  loading: boolean;
  savedPrompts: any[];
  refreshSavedPrompts: () => Promise<void>;
  onSignOut: () => Promise<void>;
  headerTitle?: string;
  defaultModel?: string;
  onBack?: () => void;
  ollamaInstalled?: boolean; // 🤖 Ollama status
  checkingOllama?: boolean; // ⏳ Ollama check status
}

const BaseChatInterface: React.FC<BaseChatInterfaceProps> = ({
  chatService,
  user,
  isAuthenticated,
  loading,
  savedPrompts: authSavedPrompts,
  refreshSavedPrompts,
  onSignOut,
  headerTitle,
  defaultModel = "",
  onBack,
  ollamaInstalled = true,
  checkingOllama = false,
}) => {
  // console.log('🚀 [BaseChatInterface] Component rendering/initializing...');
  // console.log('🚀 [BaseChatInterface] authSavedPrompts received from props:', authSavedPrompts);
  // console.log('🚀 [BaseChatInterface] authSavedPrompts.length:', authSavedPrompts?.length);
  const { toast } = useToastWithReporting(user?.email, user?.name);
  const navigate = useNavigate();

  // HMR-safe fallbacks for Zustand hooks. During fast refresh the store hook can
  // briefly be unavailable and React would otherwise crash with getSnapshot errors.
  const emptyConversationState = {
    conversations: [] as Conversation[],
    activeConversationId: null as string | null,
    setActive: () => {},
    load: async () => {},
    create: async () => null,
    update: async () => {},
    delete: async () => {},
    reset: () => {},
    search: async () => [],
    getById: () => undefined,
    getActive: () => undefined,
    isLoading: false,
    error: null as string | null,
  };

  const emptyMessageState = {
    messagesByConversation: {} as Record<string, any[]>,
    loadMessages: async () => {},
    reset: () => {},
    isLoading: false,
    error: null as string | null,
  };

  const emptyCompareState = {
    isComparing: false,
    selectedModels: [] as any[],
    toggleCompare: () => ({ success: false, message: 'Compare store unavailable' }),
  };

  const safeUseConversationStore =
    typeof useConversationStore === 'function'
      ? useConversationStore
      : ((selector: any) => selector(emptyConversationState)) as typeof useConversationStore;

  const safeUseMessageStore =
    typeof useMessageStore === 'function'
      ? useMessageStore
      : ((selector: any) => selector(emptyMessageState)) as typeof useMessageStore;

  const safeUseCompareStore =
    typeof useCompareStore === 'function'
      ? useCompareStore
      : ((selector: any) => selector(emptyCompareState)) as typeof useCompareStore;

  // 🔴 DEBUG: Detect remounting for debugging
  useEffect(() => {
    // console.log("🔴 [BaseChatInterface] MOUNTED");
    // return () => console.log("🔴 [BaseChatInterface] UNMOUNTED");
  }, []);

  // ✅ Use Zustand stores instead of component-local state
  const conversations = safeUseConversationStore(s => s.conversations);
  const activeConversationId = safeUseConversationStore(s => s.activeConversationId);
  const setActiveConversation = safeUseConversationStore(s => s.setActive);
  const loadConversations = safeUseConversationStore(s => s.load);
  const createConversation = safeUseConversationStore(s => s.create);
  const updateConversation = safeUseConversationStore(s => s.update);
  const deleteConversation = safeUseConversationStore(s => s.delete);
  const resetConversations = safeUseConversationStore(s => s.reset);

  const messagesByConversation = safeUseMessageStore(s => s.messagesByConversation);
  const loadMessages = safeUseMessageStore(s => s.loadMessages);
  const resetMessages = safeUseMessageStore(s => s.reset);

  // Get messages for active conversation from Zustand store
  const messages = activeConversationId ? (messagesByConversation[activeConversationId] || []) : [];

  // Map Zustand conversations to ChatThread format for backward compatibility
  const threads: ChatThread[] = conversations.map(c => {
    const conversationMessages = messagesByConversation[c.id] || [];
    return {
      id: c.id,
      title: c.title,
      messages: conversationMessages.map(m => {
        // 🟢 BUG FIX #3: Parse attachedFiles properly
        let attachedFiles = undefined;
        const messageWithFiles = m as any;
        if (messageWithFiles.attachedFiles) {
          try {
            attachedFiles = typeof messageWithFiles.attachedFiles === 'string'
              ? JSON.parse(messageWithFiles.attachedFiles)
              : messageWithFiles.attachedFiles;
          } catch (e) {
            console.warn('Failed to parse attachedFiles:', messageWithFiles.attachedFiles);
          }
        }

        return {
          id: m.id,
          role: m.sender === 'user' ? 'user' : 'assistant',
          content: m.text,
          timestamp: new Date(m.created_at),
          modelName: m.model_name,
          status: m.status,
          error: m.error,
          is_comparing: (m as any).is_comparing,
          modelMetadata: (m as any).modelMetadata,
          attachedFiles: attachedFiles, // ✅ Include attachedFiles
        } as Message;
      }),
      updatedAt: new Date(c.updated_at),
      model: c.model,
    };
  });

  // ✅ DEBUG: Threads derived from conversations and messages (COMMENTED - runs every render)
  // console.log('🟡 [BaseChatInterface] THREADS DERIVED:', {
  //   conversationsCount: conversations.length,
  //   threadsCount: threads.length,
  //   titles: threads.map(t => ({ id: t.id, title: t.title })),
  //   messagesByConversationKeys: Object.keys(messagesByConversation),
  //   totalMessagesAcrossAll: Object.values(messagesByConversation).reduce((sum, msgs) => sum + msgs.length, 0),
  //   timestamp: new Date().toISOString()
  // });

  // ✅ DEBUG: Log threads updates to see title changes (COMMENTED - runs on every thread/conversation change)
  // useEffect(() => {
  //   console.log('🔄 [BaseChatInterface] threads updated:', {
  //     count: threads.length,
  //     titles: threads.map(t => ({ id: t.id, title: t.title })),
  //     conversationsCount: conversations.length,
  //     activeId: activeConversationId
  //   });
  // }, [threads, conversations, activeConversationId]);

  const activeThreadId = activeConversationId;
  const setActiveThreadId = setActiveConversation;

  const [message, setMessage] = useState("");
  // Persist selected model to localStorage
  const [selectedModel, setSelectedModel] = useState<string>(() => {
    const saved = localStorage.getItem('selectedModel');
    // console.log('[Chat] Initializing model - saved:', saved, 'default:', defaultModel);
    return saved || defaultModel;
  });

  // Log and persist model changes
  useEffect(() => {
    // console.log('[Chat] Selected model changed to:', selectedModel);
    localStorage.setItem('selectedModel', selectedModel);
  }, [selectedModel]);
  const [compareMode, setCompareMode] = useState(false);
  const [suggestionSearch, setSuggestionSearch] = useState("");
  const [chatSearch, setChatSearch] = useState("");

  // Sync local compareMode with store
  const toggleStoreCompare = safeUseCompareStore((state) => state.toggleCompare);
  const storeIsComparing = safeUseCompareStore((state) => state.isComparing);

  const handleToggleCompare = useCallback(() => {
    const result = toggleStoreCompare();
    if (!result.success) {
      toast({
        title: "Feature Restricted",
        description: result.message,
        variant: "destructive"
      });
      return;
    }
    setCompareMode(get => !get);
  }, [toggleStoreCompare, toast]);

  // Sync compareMode with store
  useEffect(() => {
    if (compareMode && !storeIsComparing) {
      toggleStoreCompare();
    } else if (!compareMode && storeIsComparing) {
      toggleStoreCompare();
    }
  }, [compareMode, storeIsComparing, toggleStoreCompare]);
  const [isFileManagerOpen, setIsFileManagerOpen] = useState(false);
  const [isPromptsOpen, setIsPromptsOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isPreferencesOpen, setIsPreferencesOpen] = useState(false);
  const [isSavePromptOpen, setIsSavePromptOpen] = useState(false);
  const [promptToSave, setPromptToSave] = useState({ messageId: "", content: "" });
  const [fileSearch, setFileSearch] = useState("");
  const [promptSearch, setPromptSearch] = useState("");
  const [compactMode, setCompactMode] = useState(false);
  const [showScrollButton, setShowScrollButton] = useState(false);

  // console.log('🔽 [Component Render] showScrollButton state:', showScrollButton);

  // Scroll to bottom function - improved with redundancy and immediate hide
  const scrollToBottom = () => {
    const target = messagesContainerRef.current || scrollRef.current;

    if (target) {
      target.scrollTo({
        top: target.scrollHeight,
        behavior: 'smooth'
      });

      // Immediately hide the button after clicking
      setShowScrollButton(false);
    }
  };

  // Normalize conversation title helper
  const normalizeTitle = (raw: unknown): string => {
    if (typeof raw === "string") return raw.trim() || "New Chat";
    if (raw == null) return "New Chat";
    if (typeof raw === "object") {
      const r = raw as Record<string, unknown>;
      if (typeof r.title === "string") return r.title || "New Chat";
      if (typeof r.name === "string") return r.name || "New Chat";
      try {
        const json = JSON.stringify(raw);
        return json.length > 60 ? json.slice(0, 57) + "..." : json;
      } catch (_) {
        return "New Chat";
      }
    }
    return String(raw || "New Chat");
  };

  // ✅ Load conversations from Zustand store (only once on mount)
  useEffect(() => {
    if (loading || !isAuthenticated || !user?.id) return;

    const storageKey = `lastActiveThreadId_${user.id}`;

    // Only reset if first load or if state is explicitly clear
    if (conversations.length === 0) {
      console.log('🔄 [BaseChatInterface] Initial Load - Resetting state');
      resetConversations();
      resetMessages();
      setActiveConversation(null);
    }

    // Refresh conversations in background
    loadConversations();

    // Restore last active conversation ID from localStorage
    try {
      const justLoggedIn = localStorage.getItem("authJustLoggedIn");
      if (justLoggedIn) {
        localStorage.removeItem("authJustLoggedIn");
      } else if (!activeConversationId) {
        const lastId = localStorage.getItem(storageKey);
        if (lastId) {
          console.log('🔄 [BaseChatInterface] Restoring last active conversation:', lastId);
          setActiveConversation(lastId);
        }
      }
    } catch (err) {
      console.warn('[BaseChatInterface] Failed to restore last active conversation:', err);
    }
  }, [loading, loadConversations, setActiveConversation, isAuthenticated, user?.id, resetConversations, resetMessages, conversations.length, activeConversationId]);

  const activeThread = threads.find((t) => t.id === activeThreadId);

  // ✅ Transform Message[] to ChatMessage[] for MessagesPane compatibility
  const chatMessages: ChatMessage[] = messages.map(m => ({
    _id: m.id,
    id: m.id,
    sender: m.sender,
    text: m.text,
    createdAt: new Date(m.created_at),
    modelName: m.model_name,
    isStreaming: (m as any).isStreaming,
    isSkeleton: (m as any).isSkeleton,
    saved: (m as any).saved,
    attachedFiles: m.attachedFiles, // ✅ Include attached files
    status: (m.status === 'pending' ? 'done' : m.status) as 'streaming' | 'done' | 'error' | 'finalizing',
    error: m.error,
    feedback: (m as any).feedback,
    is_comparing: (m as any).is_comparing || 0, // ✅ Include is_comparing flag (default to 0)
    web_search_context: m.web_search_context // ✅ Include web search context
  }));

  // 🔍 DEBUG: Check if compare messages exist in chatMessages
  const compareMessages = chatMessages.filter(m => (m as any).is_comparing === 1);
  if (compareMessages.length > 0) {
    console.log('🔍 [BaseChatInterface] Compare messages in chatMessages:', {
      totalMessages: chatMessages.length,
      compareMessagesCount: compareMessages.length,
      compareMessages: compareMessages.map(m => ({
        id: m._id,
        sender: m.sender,
        is_comparing: (m as any).is_comparing,
        text_length: m.text?.length || 0,
        text_is_json: m.text?.startsWith?.('[') || false
      }))
    });
  }

  // Minimal logging for debugging
  useEffect(() => {
    if (activeConversationId && !activeThread) {
      console.warn('[BaseChatInterface] ⚠️ Active conversation ID set but thread not found:', activeConversationId);
    }
  }, [activeConversationId, activeThread]);

  // Scroll refs (moved here to be available before useEffect)
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const messagesContainerRef = useRef<HTMLDivElement | null>(null);
  const bottomAnchorRef = useRef<HTMLDivElement | null>(null);
  const composerAddFileRef = useRef<(file: any) => void>(() => { });

  // Scroll to bottom on initial load and when messages change
  useEffect(() => {
    if (messages.length === 0) return;

    const timer = setTimeout(() => {
      const target = messagesContainerRef.current || scrollRef.current;

      if (target) {
        target.scrollTo({
          top: target.scrollHeight,
          behavior: 'auto'
        });
      }
    }, 100);

    return () => clearTimeout(timer);
  }, [messages.length]);

  // Detect scroll position to show/hide scroll-to-bottom button
  useEffect(() => {
    const scrollContainer = messagesContainerRef.current || scrollRef.current;

    if (!scrollContainer) {
      return;
    }

    const handleScroll = () => {
      const { scrollTop, scrollHeight, clientHeight } = scrollContainer;
      const distanceFromBottom = scrollHeight - scrollTop - clientHeight;

      // Show button if user scrolled up (more than 50px from bottom)
      const shouldShow = distanceFromBottom > 50;

      // Only update state if value changed to avoid unnecessary re-renders
      setShowScrollButton(prev => {
        if (prev !== shouldShow) {
          // Uncomment for debugging scroll position
          // console.log('🔽 Scroll button state changed:', { 
          //   shouldShow, 
          //   distanceFromBottom,
          //   scrollTop,
          //   scrollHeight,
          //   clientHeight 
          // });
          return shouldShow;
        }
        return prev;
      });
    };

    // Add scroll listener with passive option for better performance
    scrollContainer.addEventListener('scroll', handleScroll, { passive: true });

    // Check initial position after a short delay to ensure content is rendered
    const timer = setTimeout(() => {
      handleScroll();
    }, 200);

    return () => {
      scrollContainer.removeEventListener('scroll', handleScroll);
      clearTimeout(timer);
    };
  }, [messages.length]); // Re-run when messages change or ref is available

  const createNewThread = async (title?: string) => {
    try {
      // ✅ Ensure title is a string, not an event object (React SyntheticEvent)
      const safeTitle = typeof title === 'string' ? title : undefined;

      // ✅ CHECK: Look for ANY empty temporary conversation in the store
      // If one exists, just activate it instead of creating new one
      const emptyLocal = conversations.find(c => {
        const msgs = messagesByConversation[c.id] || [];
        return msgs.length === 0 && c.id.startsWith('local-');
      });

      if (emptyLocal) {
        console.log('[BaseChatInterface] ♻️ Reusing existing empty local conversation:', emptyLocal.id);
        setActiveConversation(emptyLocal.id);
        return;
      }

      // ✅ NEW APPROACH: Create ONLY temporary local conversation in UI
      // NO database write yet! The backend conversation will be created when user sends first message
      console.log('[BaseChatInterface] 📝 Creating temporary local conversation (UI only, no DB)');
      const tempId = `local-${Date.now()}`;

      // Add to Zustand store for immediate UI visibility
      const tempConv: Conversation = {
        _id: tempId,
        id: tempId,
        title: "New Chat",
        user_id: user?.id || 'desktop-user',
        updated_at: new Date().toISOString(),
        created_at: new Date().toISOString(),
        model: undefined,
        messages_count: 0
      };

      // Manually add to Zustand store conversations
      const currentConversations = useConversationStore.getState().conversations;
      useConversationStore.setState({
        conversations: [tempConv, ...currentConversations],
        activeConversationId: tempId
      });

      console.log('[BaseChatInterface] ✅ Temporary conversation created (UI only):', tempId);
    } catch (error) {
      console.error('[BaseChatInterface] ❌ Error creating new conversation:', error);
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to create new chat',
        variant: 'destructive',
      });
    }
  };

  // ✅ Reload threads from database (for updates like rename)
  const reloadThreads = async () => {
    try {
      // console.log('[BaseChatInterface] Reloading conversations from database...');
      await loadConversations();
      // console.log('[BaseChatInterface] Conversations reloaded successfully');
    } catch (err) {
      console.error('[BaseChatInterface] Error reloading conversations:', err);
    }
  };

  // ✅ Load messages for active conversation from Zustand store
  useEffect(() => {
    if (!activeConversationId) return;

    // Check if messages are already loaded in store
    const existingMessages = messagesByConversation[activeConversationId];
    if (existingMessages && existingMessages.length > 0) {
      // console.log('[Chat] ⚡ Messages already loaded in store:', existingMessages.length);
      return;
    }

    // Load messages from database into Zustand store
    // console.log('[Chat] Loading messages for conversation:', activeConversationId);
    loadMessages(activeConversationId, 200);
  }, [activeConversationId, loadMessages]); // ✅ REMOVED messagesByConversation to prevent infinite loop

  // 🔍 DEBUG: Monitor API model responses in real-time
  useEffect(() => {
    if (!activeConversationId) return;

    const storeMessages = messagesByConversation[activeConversationId] || [];
    const threadMessages = activeThread?.messages || [];

    // Log sync status
    console.log('🔍 [BaseChatInterface] Message Sync Debug:', {
      activeConversationId,
      storeMessagesCount: storeMessages.length,
      threadMessagesCount: threadMessages.length,
      mismatch: threadMessages.length > storeMessages.length,
      timestamp: new Date().toISOString()
    });

    // If there's a mismatch, log details
    if (threadMessages.length > storeMessages.length) {
      const missingCount = threadMessages.length - storeMessages.length;
      const missingMessages = threadMessages.slice(-missingCount);

      console.warn('⚠️ [BaseChatInterface] MISMATCH DETECTED:', {
        missingCount,
        missingMessages: missingMessages.map(m => ({
          id: m.id,
          role: m.role,
          status: m.status,
          isSkeleton: m.isSkeleton,
          isStreaming: m.isStreaming,
          contentLength: m.content?.length || 0,
          timestamp: m.timestamp
        })),
        storeMessages: storeMessages.map(m => ({ id: m.sender, status: m.status }))
      });
    }
  }, [activeConversationId]);

  const shareCurrentChat = async () => {
    await handleSend();
  };

  const openSettings = () => {
    setIsSettingsOpen(true);
  };

  // ✅ Create wrapper function for setThreads that works with legacy hooks
  // This allows existing hooks to update Zustand store without modification
  const setThreadsWrapper = useCallback((updateFn: React.SetStateAction<ChatThread[]>) => {
    // ✅ CRITICAL FIX: Use getState() to avoid infinite loop from dependencies
    // Don't depend on threads, messagesByConversation, user?.id - they change on every render
    try {
      if (typeof updateFn === 'function') {
        // Get fresh state from Zustand stores (avoid dependency chain)
        const conversationStore = useConversationStore.getState();
        const messageStore = useMessageStore.getState();
        const currentUser = user; // Use local prop instead of scanning through state

        // Reconstruct current threads from fresh store state
        const currentThreads = conversationStore.conversations.map(c => {
          const conversationMessages = messageStore.messagesByConversation[c.id] || [];
          return {
            id: c.id,
            title: c.title,
            messages: conversationMessages.map(m => {
              let attachedFiles = undefined;
              const mWithFiles = m as any;
              if (mWithFiles.attachedFiles || mWithFiles.attached_files) {
                try {
                  const filesToParse = mWithFiles.attachedFiles || mWithFiles.attached_files;
                  attachedFiles = typeof filesToParse === 'string'
                    ? JSON.parse(filesToParse)
                    : filesToParse;
                } catch (e) {
                  console.warn('[setThreadsWrapper] Failed to parse attachedFiles');
                }
              }

              return {
                id: m.id,
                role: m.sender === 'user' ? 'user' as const : 'assistant' as const,
                content: m.text,
                timestamp: new Date(m.created_at),
                modelName: m.model_name,
                status: (m.status || 'done') as 'done' | 'streaming' | 'error' | 'finalizing',
                error: m.error,
                isSkeleton: m.isSkeleton || false,
                isStreaming: m.isStreaming || false,
                is_comparing: (m as any).is_comparing,
                modelMetadata: (m as any).modelMetadata,
                attachedFiles: attachedFiles,
              };
            }),
            updatedAt: new Date(c.updated_at),
            model: c.model,
          };
        });

        // Call the update function with fresh threads
        const updatedThreads = updateFn(currentThreads);

        // Extract new messages and sync to store
        updatedThreads.forEach((thread) => {
          const currentMessages = messageStore.messagesByConversation[thread.id] || [];
          const newMessages = thread.messages.filter(
            (m) => !currentMessages.some((cm) => cm.id === m.id)
          );

          // Reconcile backend assistant ID replacing a local placeholder ID.
          // This prevents duplicate assistant bubbles (one temp + one backend).
          if (newMessages.length > 0) {
            const placeholderAssistant = currentMessages.find(
              (cm: any) =>
                cm.sender === 'assistant' &&
                (cm.isSkeleton || cm.isStreaming || cm.status === 'streaming') &&
                String(cm.id).startsWith('assistant-')
            );

            const backendAssistant = newMessages.find(
              (m) => m.role === 'assistant' && !String(m.id).startsWith('assistant-')
            );

            if (placeholderAssistant && backendAssistant) {
              console.log('[setThreadsWrapper] Replacing placeholder assistant ID:', {
                oldId: placeholderAssistant.id,
                newId: backendAssistant.id,
                threadId: thread.id,
              });

              useMessageStore.setState((state) => {
                const list = state.messagesByConversation[thread.id] || [];
                const idx = list.findIndex((msg) => msg.id === placeholderAssistant.id);
                if (idx === -1) {
                  return state;
                }

                const replacement = {
                  ...list[idx],
                  id: backendAssistant.id,
                  _id: backendAssistant.id,
                  updated_at: backendAssistant.timestamp.toISOString(),
                };

                return {
                  ...state,
                  messagesByConversation: {
                    ...state.messagesByConversation,
                    [thread.id]: [
                      ...list.slice(0, idx),
                      replacement,
                      ...list.slice(idx + 1),
                    ],
                  },
                };
              });
            }
          }

          if (newMessages.length > 0) {
            console.log('[setThreadsWrapper] Syncing', newMessages.length, 'new messages for thread', thread.id);

            // Sync all new messages to store
            const messagesToSync = newMessages.map((msg) => {
              let attachedFiles = undefined;
              if (msg.attachedFiles) {
                try {
                  attachedFiles = typeof msg.attachedFiles === 'string'
                    ? JSON.parse(msg.attachedFiles)
                    : msg.attachedFiles;
                } catch (e) {
                  console.warn('[setThreadsWrapper] Failed to parse attachedFiles');
                }
              }

              return {
                _id: msg.id,
                id: msg.id,
                conversation_id: thread.id,
                user_id: currentUser?.id || 'desktop-user',
                sender: msg.role as 'user' | 'assistant',
                text: msg.content,
                model_name: msg.modelName,
                status: (msg.status || 'done') as 'done' | 'streaming' | 'pending' | 'error',
                error: msg.error,
                created_at: msg.timestamp.toISOString(),
                updated_at: msg.timestamp.toISOString(),
                isSkeleton: msg.isSkeleton || false,
                isStreaming: msg.isStreaming || false,
                is_comparing: msg.is_comparing,
                modelMetadata: msg.modelMetadata,
                attachedFiles: attachedFiles,
              };
            });

            // Batch update to store
            messagesToSync.forEach(msg => {
              messageStore.addOrUpdateMessage(thread.id, msg);
            });

            console.log('[setThreadsWrapper] ✅ Synced', messagesToSync.length, 'messages to store');
          }
        });
      }
    } catch (error) {
      console.error('[setThreadsWrapper] Error:', error);
    }
  }, []); // ✅ EMPTY dependencies - use getState() internally to avoid loops

  // ✅ Wrapper for setActiveThreadId (already using Zustand)
  const setActiveThreadIdWrapper = useCallback((id: string | ((prev: string | null) => string | null)) => {
    const newId = typeof id === 'function' ? id(activeConversationId) : id;
    if (newId) {
      setActiveConversation(newId);
    }
  }, [activeConversationId, setActiveConversation]);

  // Unified chat hook for all runtimes (api / ollama / llama-cpp / compare)
  const regularChatHook = useChatMessaging({
    selectedModel,
    setThreads: setThreadsWrapper,
    setActiveThreadId: setActiveThreadIdWrapper,
    toast: (o) =>
      toast({
        title: o.title,
        description: o.description,
        variant: (o.variant === "destructive" ? "destructive" : "default") as any,
        checkpoint: "regular-chat",
      }),
  });

  // Get compare mode status
  const selectedModels = safeUseCompareStore((state) => state.selectedModels);
  const isCompareModeActive = compareMode && selectedModels.length > 0;

  // Always use unified runtime orchestration via useChatMessaging.
  const { sendMessage, isStreaming, status, abort } = regularChatHook;

  // console.log('🔥 [BaseChatInterface] Using messaging hook:', {
  //   isElectronMode,
  //   selectedModel,
  //   isApiModel,
  //   isCompareModeActive,
  //   selectedModelsCount: selectedModels.length,
  //   hookType: (isElectronMode && !isApiModel && !isCompareModeActive) ? 'OllamaChat' : 'RegularChat (with API + Compare support)',
  //   timestamp: new Date().toISOString()
  // });

  const handleSend = async (text?: string, model?: string, files?: AttachedFile[], enableWebSearch?: boolean) => {
    const sendText = text ?? message;
    if (!sendText.trim() && (!files || files.length === 0)) return;

    // Get selected models from compare store
    const selectedModels = useCompareStore.getState().selectedModels;
    const isComparing = compareMode && selectedModels.length > 0;

    // Validate model selection
    if (!selectedModel && !isComparing) {
      toast({
        title: "No Model Selected",
        description: "Please select a model before sending a message",
        variant: "destructive",
      });
      return;
    }

    console.log('🔥 [BaseChatInterface] handleSend called:', {
      text: sendText.substring(0, 50),
      activeThreadId,
      activeThreadIdSet: !!activeThreadId,
      selectedModel,
      compareMode,
      isComparing,
      files: files?.length || 0,
      enableWebSearch,
      timestamp: new Date().toISOString()
    });

    // Process files if attached - send content to backend but don't show in UI
    let enrichedText = sendText;
    if (files && files.length > 0) {
      const textFiles = files.filter(f => f.content);

      // Send file content to backend for processing, but keep user message clean
      if (textFiles.length > 0) {
        enrichedText += '\n\n--- Attached Files ---\n';
        textFiles.forEach(f => {
          enrichedText += `\n**${f.name}:**\n${f.content}\n`;
        });
      }

      console.log('📎 Sending with attachments:', files.map(f => f.name));
    }

    setMessage("");
    // Send enriched text to backend with enableWebSearch flag
    await sendMessage(enrichedText, activeThreadId, threads, sendText, files, enableWebSearch);
  };

  const handleSavePrompt = async (messageId: string, content: string) => {
    if (!user?.id) {
      toast({
        title: "Error",
        description: "Please login to save prompts",
        variant: "destructive",
      });
      return;
    }

    // Open dialog with content
    setPromptToSave({ messageId, content });
    setIsSavePromptOpen(true);
  };

  const handlePromptSave = async (title: string, content: string, shorthand: string) => {
    try {
      // ✅ FIX: Use actual user ID, not hardcoded 'desktop-user'
      const promptData = {
        user_id: user?.id || 'desktop-user', // Use real user ID if available
        title,
        content,
        shorthand
      };

      // Use the API layer directly instead of smartChat service
      const result = await (window as any).electronAPI!.savedPrompt.create(promptData);

      if (!result.success) {
        throw new Error(result.error || 'Failed to create saved prompt');
      }

      toast({
        title: "Prompt Saved",
        description: `Your prompt has been saved successfully! Use "/${shorthand}" to quickly insert it.`,
      });

      // Update message status in store to show it's saved
      if (promptToSave.messageId) {
        await useMessageStore.getState().updateMessage(promptToSave.messageId, { saved: true } as any);
      }

      await refreshSavedPrompts();
    } catch (error: any) {
      throw error; // Re-throw so dialog can handle it
    }
  };

  const handleSelectPrompt = (prompt: PromptItem) => {
    setMessage(prompt.content);
    setTimeout(() => {
      const textareaElements = document.querySelectorAll("textarea");
      const messageTextarea = Array.from(textareaElements).find(
        (el) =>
          el.placeholder?.includes("message") ||
          el.placeholder?.includes("Send")
      );
      messageTextarea?.focus();
    }, 100);
  };

  const handleCopyPrompt = async (content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      toast({
        title: "Copied!",
        description: "Prompt content copied to clipboard",
      });
    } catch (error) {
      console.error("Failed to copy:", error);
      toast({
        title: "Copy Failed",
        description: "Failed to copy to clipboard",
        variant: "destructive",
      });
    }
  };

  const handleEditPrompt = async (
    id: string,
    title: string,
    content: string,
    shorthand: string
  ) => {
    try {
      await chatService.updateSavedPrompt(id, { title, prompt: content, shorthand });
      toast({
        title: "Prompt Updated",
        description: "Your prompt has been updated successfully!",
      });
      await refreshSavedPrompts();
    } catch (error) {
      console.error("Failed to update prompt:", error);
      toast({
        title: "Update Failed",
        description: "Failed to update prompt. Please try again.",
        variant: "destructive",
      });
    }
  };

  const handleDeletePrompt = async (id: string) => {
    try {
      await chatService.deleteSavedPrompt(id);
      toast({
        title: "Prompt Deleted",
        description: "Your prompt has been deleted successfully!",
      });
      await refreshSavedPrompts();
    } catch (error) {
      console.error("Failed to delete prompt:", error);
      toast({
        title: "Delete Failed",
        description: "Failed to delete prompt. Please try again.",
        variant: "destructive",
      });
    }
  };

  const handleDeleteConversation = async (id: string) => {
    const conversation = threads.find((t) => t.id === id);
    const conversationTitle = conversation?.title || "this chat";

    const confirmed = window.confirm(
      `Are you sure you want to delete "${conversationTitle}"? This action cannot be undone.`
    );

    if (!confirmed) return;

    try {
      // ✅ Use Zustand store to delete conversation
      if (activeThreadId === id) {
        setActiveConversation(null);
      }

      if (!id.startsWith("local-")) {
        await deleteConversation(id);
      }

      toast({
        title: "Chat Deleted",
        description: "Your chat has been deleted successfully!",
      });
    } catch (error) {
      console.error("Failed to delete conversation:", error);

      try {
        // ✅ Reload conversations from store
        await loadConversations();
      } catch (revertError) {
        console.error("Failed to reload conversations after delete error:", revertError);
      }

      toast({
        title: "Delete Failed",
        description: "Failed to delete chat. Please try again.",
        variant: "destructive",
      });
    }
  };

  const modelInfo = getModelSuggestions(selectedModel);
  const filteredSuggestions = modelInfo.suggestions.filter(
    (s) => s.toLowerCase().includes(suggestionSearch.toLowerCase())
  );

  const prompts: PromptItem[] = useMemo(() => {
    // console.log('🔄 [BaseChatInterface] useMemo triggered - authSavedPrompts:', authSavedPrompts);
    // console.log('🔄 [BaseChatInterface] authSavedPrompts length:', authSavedPrompts?.length);

    if (Array.isArray(authSavedPrompts) && authSavedPrompts.length > 0) {
      const mapped = authSavedPrompts.map((p: any, idx: number) => ({
        id: String(p._id || p.id || `ap-${idx}`),
        title: String(p.title || p.name || "Untitled Prompt"),
        content: String(p.content || p.prompt || ""),
        shorthand: p.shorthand || "", // Add shorthand field
      }));
      // console.log('✅ [BaseChatInterface] Mapped prompts:', mapped);
      // console.log('✅ [BaseChatInterface] Mapped prompts count:', mapped.length);
      return mapped;
    }
    // console.log('❌ [BaseChatInterface] No prompts to map, returning empty array');
    return [];
  }, [authSavedPrompts]);

  const filteredPrompts = prompts.filter(
    (p) =>
      p.title.toLowerCase().includes(promptSearch.toLowerCase()) ||
      p.content.toLowerCase().includes(promptSearch.toLowerCase())
  );

  const filteredThreads = threads
    .filter((t) =>
      String(t?.title || "")
        .toLowerCase()
        .includes(chatSearch.toLowerCase())
    )
    .sort((a, b) => {
      // Sort by updatedAt in descending order (newest first)
      const dateA = new Date(a.updatedAt).getTime();
      const dateB = new Date(b.updatedAt).getTime();
      return dateB - dateA; // B - A for descending order (newest first)
    });

  // Scroll management (moved above)



  useEffect(() => {
    bottomAnchorRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "end",
    });
  }, [messages.length]);

  // Debug: Log component render
  // console.log('[BaseChatInterface] 🔧 Rendering component with single Composer');

  return (
    <SidebarProvider>
      <div className="flex h-screen w-full overflow-hidden bg-background">
        <ChatSidebar
          threads={filteredThreads.map((t) => ({
            id: t.id,
            title: typeof t.title === "string" ? t.title || "New Chat" : "New Chat",
            updatedAt: t.updatedAt,
            messagesCount: t.messages.length,
          }))}
          activeId={activeThreadId}
          onSelect={(id: string) => {
            setActiveThreadId(id);
            try {
              const storageKey = `lastActiveThreadId_${user?.id || 'guest'}`;
              localStorage.setItem(storageKey, id);
            } catch (_) { }
          }}
          onNew={createNewThread}
          onRename={async (id) => {
            // When rename completes in sidebar, reload threads to get updated title from DB
            console.log('[BaseChatInterface] onRename called for:', id);
            await reloadThreads();
          }}
          onDuplicate={async (id) => {
            const original = threads.find((t) => t.id === id);
            if (!original) return;

            // ✅ Create duplicate conversation in Zustand store
            const duplicateTitle = original.title + " (Copy)";
            await createConversation(duplicateTitle);
          }}
          onDelete={handleDeleteConversation}
          chatSearch={chatSearch}
          onChatSearch={setChatSearch}
          onOpenFiles={() => setIsFileManagerOpen(true)}
          onOpenPrompts={() => setIsPromptsOpen(true)}
          onOpenSettings={() => setIsSettingsOpen(true)}
          user={user}
          onSignOut={onSignOut}
          onBack={onBack}
        />

        <div className="flex-1 flex flex-col min-w-0 max-w-none w-full h-full">
          <ChatHeader
            title={headerTitle || String(activeThread?.title || "New Chat")}
            selectedModel={selectedModel}
            onSelectModel={setSelectedModel}
            compareMode={compareMode}
            onToggleCompare={handleToggleCompare}
            onShare={shareCurrentChat}
            onOpenSettings={openSettings}
            onOpenPreferences={() => setIsPreferencesOpen(true)}
            user={user} // 🔄 Pass user prop
            isRealUser={isAuthenticated} // 🔐 Pass authentication status
            ollamaInstalled={ollamaInstalled} // 🤖 Pass Ollama status
            checkingOllama={checkingOllama} // ⏳ Pass Ollama check status
          />

          {/* Compare Bar - Shows selected models for comparison */}
          <CompareBar />

          <div
            ref={scrollRef}
            className="flex-1 flex flex-col min-h-0 w-full overflow-y-auto overflow-x-hidden relative scrollbar-hide"
          >
            <div className="flex-1 flex flex-col relative w-full min-h-14 bg-red">
              {messages.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center px-4 sm:px-6 lg:px-8 text-center space-y-6 max-w-2xl mx-auto min-h-0">
                  {status === "error" ? (
                    <div className="flex flex-col items-center space-y-4">
                      <div className="w-12 h-12 sm:w-16 sm:h-16 bg-destructive/10 rounded-full flex items-center justify-center flex-shrink-0">
                        <XCircle className="h-6 w-6 sm:h-8 sm:w-8 text-destructive" />
                      </div>
                      <h3 className="text-lg sm:text-xl font-semibold text-destructive">
                        Something went wrong
                      </h3>
                      <div className="text-muted-foreground text-sm max-w-sm sm:max-w-md space-y-2">
                        <p>There was an error processing your request.</p>
                        <p>Try selecting a different model or refreshing the page.</p>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-col items-center space-y-3">
                        <div className="w-12 h-12 sm:w-16 sm:h-16 bg-primary/10 rounded-full flex items-center justify-center flex-shrink-0">
                          {modelIcon(selectedModel)}
                        </div>
                        <h3 className="text-lg sm:text-xl font-semibold break-words">
                          {stripModelSourcePrefix(selectedModel)} Ready
                        </h3>
                        <p className="text-muted-foreground text-sm break-words">
                          {modelInfo.intro}
                        </p>
                      </div>

                      <div className="w-full space-y-3">
                        <input
                          type="text"
                          value={suggestionSearch}
                          onChange={(e) => setSuggestionSearch(e.target.value)}
                          placeholder="Search suggestions..."
                          className="w-full px-3 py-2 text-sm border rounded-md bg-background min-w-0"
                        />
                        <div className="flex flex-wrap gap-2 justify-center max-h-32 sm:max-h-40 overflow-y-auto">
                          {filteredSuggestions.map((prompt) => (
                            <button
                              key={prompt}
                              className="btn btn-outline btn-sm text-xs flex-shrink-0"
                              onClick={() => setMessage(prompt)}
                            >
                              {prompt}
                            </button>
                          ))}
                          {filteredSuggestions.length === 0 && (
                            <p className="text-xs text-muted-foreground">
                              No suggestions found.
                            </p>
                          )}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <div className="flex-1 flex flex-col min-h-0 w-full">
                  {/* ✅ Always use MessagesPane - InlineCompareMessage handles tabs within messages */}
                  <MessagesPane
                    ref={messagesContainerRef}
                    messages={chatMessages}
                    status={status}
                    onSavePrompt={handleSavePrompt}
                    compareMessageComponent={InlineCompareMessage}
                  />
                </div>
              )}
              <div ref={bottomAnchorRef} />
              {/* <ChatGeneratingOverlay
                active={
                  isStreaming ||
                  ["creating-conversation", "streaming-assistant", "finalizing"].includes(status)
                }
                status={status}
              /> */}

              {/* Scroll to bottom button - Improved styling and visibility */}
              {showScrollButton && (
                <div className="fixed bottom-[24vh] right-6 z-50 animate-in fade-in slide-in-from-bottom-4 duration-200">
                  <button
                    onClick={scrollToBottom}
                    className="group flex items-center hover:gap-2 rounded-full bg-primary px-3 py-3 text-primary-foreground shadow-lg transition-all duration-200 hover:scale-105 hover:bg-primary/90 hover:shadow-xl active:scale-95 border border-primary-foreground/20"
                    title="Scroll to bottom"
                    aria-label="Scroll to latest message"
                  >
                    <ArrowDown className="h-4 w-4 group-hover:animate-bounce" />
                    <span className="max-w-0 overflow-hidden whitespace-nowrap text-sm font-medium opacity-0 transition-all duration-200 group-hover:max-w-20 group-hover:opacity-100">
                      Latest
                    </span>
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="flex-shrink-0 border-t bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/75 w-full mb-8 relative z-10">
            <div className="w-full max-w-none p-1">
              {/* Debug: Ensure only one Composer renders */}
              <Composer
                key={`composer-${activeThreadId || 'default'}`}
                onSend={async (text, model, files, enableWebSearch) => await handleSend(text, model, files, enableWebSearch)}
                selectedModel={selectedModel}
                onModelChange={setSelectedModel}
                userId={user?.id}
                conversationId={activeThreadId || undefined}
                savedPrompts={authSavedPrompts}
                onSetAddFileRef={(addFileFn) => { composerAddFileRef.current = addFileFn; }}
                compareMode={compareMode}
              />
              <ChatStatusBar
                status={status}
                streaming={isStreaming}
                onAbort={abort}
              />
            </div>
          </div>
        </div>
      </div>

      <FileManagerDialog
        open={isFileManagerOpen}
        onOpenChange={setIsFileManagerOpen}
        userId={user?.id || "anonymous"}
        onSelectFile={(fileItem) => {
          // Convert FileItem to AttachedFile format
          const attachedFile = {
            path: fileItem.filePath,
            name: fileItem.originalName,
            size: fileItem.size,
            mimeType: fileItem.mimeType,
            content: fileItem.parsedContent
          };
          // Call Composer's setAttachedFiles via ref
          composerAddFileRef.current(attachedFile);
        }}
      />

      <PromptsDialog
        open={isPromptsOpen}
        onOpenChange={setIsPromptsOpen}
        search={promptSearch}
        onSearch={setPromptSearch}
        prompts={prompts}
        onSelect={handleSelectPrompt}
        onCopy={handleCopyPrompt}
        onEdit={handleEditPrompt}
        onDelete={handleDeletePrompt}
      />

      <SettingsDialog
        open={isSettingsOpen}
        onOpenChange={setIsSettingsOpen}
        compact={compactMode}
        onToggleCompact={() => setCompactMode((c) => !c)}
        compareMode={compareMode}
        onToggleCompare={handleToggleCompare}
      />

      <PreferencesDialog
        open={isPreferencesOpen}
        onOpenChange={setIsPreferencesOpen}
      />

      <SavePromptDialog
        open={isSavePromptOpen}
        onOpenChange={setIsSavePromptOpen}
        content={promptToSave.content}
        onSave={handlePromptSave}
        savedPrompts={authSavedPrompts}
      />
    </SidebarProvider>
  );
};

export default BaseChatInterface;