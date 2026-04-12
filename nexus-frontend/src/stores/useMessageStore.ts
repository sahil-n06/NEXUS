/**
 * ============================================================================
 * MESSAGE STORE - Synced with Local SQLite DB
 * ============================================================================
 * 
 * This store manages messages state and syncs with:
 * - Local SQLite DB (via IPC) in Electron mode
 * - Backend API in web mode
 * 
 * All message operations should go through this store!
 * ============================================================================
 */

import { create } from 'zustand';
import { api } from '@/lib/api';

export interface AttachedFile {
  path: string;
  name: string;
  size: number;
  mimeType: string;
  content?: string;
}

export interface Message {
  _id: string;
  id: string;
  conversation_id: string;
  user_id: string;
  sender: 'user' | 'assistant';
  text: string;
  model?: string;
  model_name?: string;
  status: 'pending' | 'streaming' | 'done' | 'error';
  error?: string;
  created_at: string;
  updated_at?: string;
  
  // UI helpers
  isSkeleton?: boolean;
  isStreaming?: boolean;
  saved?: boolean; // ✅ Saved as prompt flag
  attachedFiles?: AttachedFile[]; // ✅ STRICT TYPE: Parsed attached files
  is_comparing?: number; // ✅ Compare mode flag (0 or 1) - CRITICAL FOR TABS

  // Web search helpers
  web_search_context?: any; // ✅ Parsed web search context
  searchStatus?: {
    text: string;
    status: 'searching' | 'complete' | 'error' | 'warning';
  };
}

interface MessageState {
  // Messages grouped by conversation ID
  messagesByConversation: Record<string, Message[]>;
  isLoading: boolean;
  error: string | null;

  // Actions
  loadMessages: (conversationId: string, limit?: number) => Promise<void>;
  createMessage: (conversationId: string, messageData: Partial<Message>) => Promise<Message | null>;
  updateMessage: (messageId: string, updates: Partial<Message>) => Promise<void>;
  updateMessageText: (messageId: string, text: string) => Promise<void>;
  updateMessageStatus: (messageId: string, status: Message['status'], error?: string) => Promise<void>;
  updateSearchStatus: (messageId: string, status: Message['searchStatus']) => void;
  updateSearchContext: (messageId: string, context: any) => void;
  deleteMessage: (messageId: string) => Promise<void>;
  
  // ✅ Direct sync helper (bypasses API, used for setThreadsWrapper sync)
  addOrUpdateMessage: (conversationId: string, message: Message) => void;
  
  // Streaming helpers
  addStreamingMessage: (conversationId: string, messageId: string) => void;
  appendToStreamingMessage: (messageId: string, chunk: string) => void;
  finalizeStreamingMessage: (messageId: string) => void;
  
  // Helpers
  getMessages: (conversationId: string) => Message[];
  getMessageById: (messageId: string) => Message | undefined;
  clearMessages: (conversationId: string) => void;
  
  // Reset
  reset: () => void;
}

/**
 * 🛠️ CENTRAL MESSAGE NORMALIZER
 * Ensures consistency across all message sources (DB, API, IPC, UI)
 */
export const normalizeMessage = (m: any, conversationId?: string): Message => {
  // 1. Handle Attached Files
  let attachedFiles = undefined;
  const rawFiles = m.attached_files || m.attachedFiles;
  if (rawFiles) {
    try {
      attachedFiles = typeof rawFiles === 'string' 
        ? JSON.parse(rawFiles) 
        : rawFiles;
    } catch (e) {
      console.warn('[Normalizer] Failed to parse attached_files:', rawFiles);
      attachedFiles = [];
    }
  }
  // Double check it's an array
  if (attachedFiles && !Array.isArray(attachedFiles)) {
    attachedFiles = [];
  }

  // 2. Handle Web Search Context
  let webSearchContext = undefined;
  const rawContext = m.web_search_context || m.webSearchContext;
  if (rawContext) {
    try {
      webSearchContext = typeof rawContext === 'string'
        ? JSON.parse(rawContext)
        : rawContext;
    } catch (e) {
      console.warn('[Normalizer] Failed to parse web_search_context:', rawContext);
    }
  }

  // 3. Normalize IDs and Basics
  return {
    _id: String(m._id || m.id || m.message_id),
    id: String(m._id || m.id || m.message_id),
    conversation_id: String(m.conversation_id || conversationId || ''),
    user_id: String(m.user_id || ''),
    sender: (m.sender === 'user' ? 'user' : 'assistant') as 'user' | 'assistant',
    text: String(m.text || m.content || ''),
    model: m.model,
    model_name: m.model_name,
    status: (m.status || 'done') as Message['status'],
    error: m.error || (m.status === 'error' ? 'Unknown error' : undefined),
    created_at: String(m.created_at || new Date().toISOString()),
    updated_at: m.updated_at,
    attachedFiles: attachedFiles,
    web_search_context: webSearchContext,
    is_comparing: m.is_comparing || 0,
    isSkeleton: !!m.isSkeleton,
    isStreaming: !!m.isStreaming,
    saved: !!m.saved
  };
};

export const useMessageStore = create<MessageState>((set, get) => ({
  messagesByConversation: {},
  isLoading: false,
  error: null,

  /**
   * Load messages for a conversation from DB
   */
  loadMessages: async (conversationId: string, limit = 100) => {
    set({ isLoading: true, error: null });
    try {
      const data = await api.message.getAll(conversationId, limit);
      console.log('[MessageStore] 📥 RAW DATA FROM API:', {
        conversationId,
        dataLength: data?.length || 0,
      });
      
      const messages = (Array.isArray(data) ? data : [])
        .map((m: any) => normalizeMessage(m, conversationId))
        // Filter out incomplete streaming messages that occurred due to crashes or page refreshes
        .filter((m: Message) => !(m.status === 'streaming' && m.text === ''));
      
      set((state) => ({
        messagesByConversation: {
          ...state.messagesByConversation,
          [conversationId]: messages,
        },
        isLoading: false,
      }));
    } catch (error) {
      console.error('Failed to load messages:', error);
      set({ error: String(error), isLoading: false });
    }
  },

  /**
   * Create a new message
   */
  createMessage: async (conversationId: string, messageData: Partial<Message>) => {
    try {
      const data = await api.message.create({
        conversation_id: conversationId,
        sender: messageData.sender || 'user',
        text: messageData.text || '',
        model: messageData.model,
        status: messageData.status || 'done',
      });
      
      const message: Message = {
        _id: String(data._id || data.id),
        id: String(data._id || data.id),
        conversation_id: conversationId,
        user_id: String(data.user_id || ''),
        sender: data.sender || messageData.sender || 'user',
        text: String(data.text || messageData.text || ''),
        model: data.model || messageData.model,
        model_name: data.model_name,
        status: data.status || 'done',
        created_at: String(data.created_at || new Date().toISOString()),
      };
      
      set((state) => ({
        messagesByConversation: {
          ...state.messagesByConversation,
          [conversationId]: [
            ...(state.messagesByConversation[conversationId] || []),
            message,
          ],
        },
      }));
      
      console.log('✅ Created message:', message.id);
      return message;
    } catch (error) {
      console.error('Failed to create message:', error);
      set({ error: String(error) });
      return null;
    }
  },

  /**
   * Update message
   */
  updateMessage: async (messageId: string, updates: Partial<Message>) => {
    try {
      await api.message.update(messageId, updates);
      
      set((state) => {
        const newMessagesByConversation = { ...state.messagesByConversation };
        
        // Find and update the message
        for (const conversationId in newMessagesByConversation) {
          const messages = newMessagesByConversation[conversationId];
          const index = messages.findIndex((m) => m.id === messageId);
          
          if (index !== -1) {
            newMessagesByConversation[conversationId] = [
              ...messages.slice(0, index),
              { ...messages[index], ...updates, updated_at: new Date().toISOString() },
              ...messages.slice(index + 1),
            ];
            break;
          }
        }
        
        return { messagesByConversation: newMessagesByConversation };
      });
      
      console.log('✏️ Updated message:', messageId);
    } catch (error) {
      console.error('Failed to update message:', error);
      set({ error: String(error) });
    }
  },

  /**
   * Update message text only
   */
  updateMessageText: async (messageId: string, text: string) => {
    try {
      await api.message.updateText(messageId, text);
      
      set((state) => {
        const newMessagesByConversation = { ...state.messagesByConversation };
        
        for (const conversationId in newMessagesByConversation) {
          const messages = newMessagesByConversation[conversationId];
          const index = messages.findIndex((m) => m.id === messageId);
          
          if (index !== -1) {
            newMessagesByConversation[conversationId] = [
              ...messages.slice(0, index),
              { ...messages[index], text, updated_at: new Date().toISOString() },
              ...messages.slice(index + 1),
            ];
            break;
          }
        }
        
        return { messagesByConversation: newMessagesByConversation };
      });
    } catch (error) {
      console.error('Failed to update message text:', error);
      set({ error: String(error) });
    }
  },

  /**
   * Update message status
   */
  updateMessageStatus: async (messageId: string, status: Message['status'], error?: string) => {
    try {
      await api.message.updateStatus(messageId, status, error);
      
      set((state) => {
        const newMessagesByConversation = { ...state.messagesByConversation };
        
        for (const conversationId in newMessagesByConversation) {
          const messages = newMessagesByConversation[conversationId];
          const index = messages.findIndex((m) => m.id === messageId);
          
          if (index !== -1) {
            newMessagesByConversation[conversationId] = [
              ...messages.slice(0, index),
              { ...messages[index], status, error, updated_at: new Date().toISOString() },
              ...messages.slice(index + 1),
            ];
            break;
          }
        }
        
        return { messagesByConversation: newMessagesByConversation };
      });
    } catch (err) {
      console.error('Failed to update message status:', err);
      set({ error: String(err) });
    }
  },

  /**
   * Delete message
   */
  deleteMessage: async (messageId: string) => {
    try {
      await api.message.delete(messageId);
      
      set((state) => {
        const newMessagesByConversation = { ...state.messagesByConversation };
        
        for (const conversationId in newMessagesByConversation) {
          const messages = newMessagesByConversation[conversationId];
          newMessagesByConversation[conversationId] = messages.filter((m) => m.id !== messageId);
        }
        
        return { messagesByConversation: newMessagesByConversation };
      });
      
      console.log('🗑️ Deleted message:', messageId);
    } catch (error) {
      console.error('Failed to delete message:', error);
      set({ error: String(error) });
    }
  },

  /**
   * ✅ CRITICAL: Add or update message in store (for setThreadsWrapper sync)
   * This bypasses API calls - used to sync messages from threads array
   */
  addOrUpdateMessage: (conversationId: string, message: Message) => {
    // 🔧 NORMALIZE MESSAGE BEFORE STORING
    const normalized = normalizeMessage(message, conversationId);

    set((state) => {
      const existingMessages = state.messagesByConversation[conversationId] || [];
      
      // Check if message already exists
      const existingIndex = existingMessages.findIndex((m) => m.id === normalized.id);
      
      let updatedMessages: Message[];
      if (existingIndex !== -1) {
        // Update existing (preserving some local UI state if necessary)
        updatedMessages = [
          ...existingMessages.slice(0, existingIndex),
          { ...existingMessages[existingIndex], ...normalized },
          ...existingMessages.slice(existingIndex + 1),
        ];
        console.log('[MessageStore] ✅ Adjusted and updated existing message:', normalized.id);
      } else {
        // Add new
        updatedMessages = [...existingMessages, normalized];
        console.log('[MessageStore] ✅ Adjusted and added new message:', normalized.id);
      }
      
      return {
        messagesByConversation: {
          ...state.messagesByConversation,
          [conversationId]: updatedMessages,
        },
      };
    });
  },

  /**
   * Add a streaming message placeholder
   */
  addStreamingMessage: (conversationId: string, messageId: string) => {
    const streamingMessage: Message = {
      _id: messageId,
      id: messageId,
      conversation_id: conversationId,
      user_id: '',
      sender: 'assistant',
      text: '',
      status: 'streaming',
      created_at: new Date().toISOString(),
      isStreaming: true,
    };
    
    set((state) => ({
      messagesByConversation: {
        ...state.messagesByConversation,
        [conversationId]: [
          ...(state.messagesByConversation[conversationId] || []),
          streamingMessage,
        ],
      },
    }));
  },

  /**
   * Append text chunk to streaming message
   */
  appendToStreamingMessage: (messageId: string, chunk: string) => {
    set((state) => {
      const newMessagesByConversation = { ...state.messagesByConversation };
      
      for (const conversationId in newMessagesByConversation) {
        const messages = newMessagesByConversation[conversationId];
        const index = messages.findIndex((m) => m.id === messageId);
        
        if (index !== -1) {
          newMessagesByConversation[conversationId] = [
            ...messages.slice(0, index),
            { ...messages[index], text: messages[index].text + chunk },
            ...messages.slice(index + 1),
          ];
          break;
        }
      }
      
      return { messagesByConversation: newMessagesByConversation };
    });
  },

  /**
   * Finalize streaming message
   */
  finalizeStreamingMessage: (messageId: string) => {
    set((state) => {
      const newMessagesByConversation = { ...state.messagesByConversation };
      
      for (const conversationId in newMessagesByConversation) {
        const messages = newMessagesByConversation[conversationId];
        const index = messages.findIndex((m) => m.id === messageId);
        
        if (index !== -1) {
          newMessagesByConversation[conversationId] = [
            ...messages.slice(0, index),
            { ...messages[index], status: 'done', isStreaming: false },
            ...messages.slice(index + 1),
          ];
          break;
        }
      }
      
      return { messagesByConversation: newMessagesByConversation };
    });
  },

  /**
   * Update message search status (for UI feedback)
   */
  updateSearchStatus: (messageId: string, searchStatus: Message['searchStatus']) => {
    set((state) => {
      const newMessagesByConversation = { ...state.messagesByConversation };
      let found = false;
      
      for (const conversationId in newMessagesByConversation) {
        const messages = newMessagesByConversation[conversationId];
        const index = messages.findIndex((m) => m.id === messageId);
        
        if (index !== -1) {
          newMessagesByConversation[conversationId] = [
            ...messages.slice(0, index),
            { ...messages[index], searchStatus },
            ...messages.slice(index + 1),
          ];
          found = true;
          break;
        }
      }
      
      return found ? { messagesByConversation: newMessagesByConversation } : state;
    });
  },

  /**
   * Update message search context (for citations)
   */
  updateSearchContext: (messageId: string, web_search_context: any) => {
    set((state) => {
      const newMessagesByConversation = { ...state.messagesByConversation };
      let found = false;
      
      for (const conversationId in newMessagesByConversation) {
        const messages = newMessagesByConversation[conversationId];
        const index = messages.findIndex((m) => m.id === messageId);
        
        if (index !== -1) {
          newMessagesByConversation[conversationId] = [
            ...messages.slice(0, index),
            { ...messages[index], web_search_context },
            ...messages.slice(index + 1),
          ];
          found = true;
          break;
        }
      }
      
      return found ? { messagesByConversation: newMessagesByConversation } : state;
    });
  },

  /**
   * Get messages for a conversation
   */
  getMessages: (conversationId: string) => {
    return get().messagesByConversation[conversationId] || [];
  },

  /**
   * Get message by ID
   */
  getMessageById: (messageId: string) => {
    const { messagesByConversation } = get();
    
    for (const conversationId in messagesByConversation) {
      const message = messagesByConversation[conversationId].find((m) => m.id === messageId);
      if (message) return message;
    }
    
    return undefined;
  },

  /**
   * Clear messages for a conversation
   */
  clearMessages: (conversationId: string) => {
    set((state) => {
      const newMessagesByConversation = { ...state.messagesByConversation };
      delete newMessagesByConversation[conversationId];
      return { messagesByConversation: newMessagesByConversation };
    });
  },

  /**
   * Reset store to initial state
   */
  reset: () => {
    set({
      messagesByConversation: {},
      isLoading: false,
      error: null,
    });
  },
}));
