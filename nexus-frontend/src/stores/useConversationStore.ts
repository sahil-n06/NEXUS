/**
 * ============================================================================
 * CONVERSATION STORE - Synced with Local SQLite DB
 * ============================================================================
 * 
 * This store manages conversations state and syncs with:
 * - Local SQLite DB (via IPC) in Electron mode
 * - Backend API in web mode
 * 
 * All conversation operations should go through this store!
 * ============================================================================
 */

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { api } from '@/lib/api';

export interface Conversation {
  _id: string;
  id: string;
  title: string;
  user_id: string;
  updated_at: string;
  created_at: string;
  model?: string;
  messages_count?: number;
}

interface ConversationState {
  conversations: Conversation[];
  activeConversationId: string | null;
  isLoading: boolean;
  error: string | null;

  // Actions
  load: () => Promise<void>;
  create: (title?: string) => Promise<Conversation | null>;
  update: (conversationId: string, updates: Partial<Conversation>) => Promise<void>;
  delete: (conversationId: string) => Promise<void>;
  setActive: (conversationId: string | null) => void;
  search: (query: string) => Promise<Conversation[]>;
  
  // Helpers
  getById: (conversationId: string) => Conversation | undefined;
  getActive: () => Conversation | undefined;
  
  // Reset
  reset: () => void;
}

export const useConversationStore = create<ConversationState>()(
  persist(
    (set, get) => ({
      conversations: [],
      activeConversationId: null,
      isLoading: false,
      error: null,

      /**
       * Load all conversations from DB
       */
      load: async () => {
        set({ isLoading: true, error: null });
        try {
          const data = await api.conversation.getAll(50);
          
          // ✅ Helper: Convert integer Unix timestamps (from DB) to ISO strings
          const toISOString = (val: any): string => {
            if (!val) return new Date().toISOString();
            if (typeof val === 'number') {
              // Unix timestamp in milliseconds from database
              return new Date(val).toISOString();
            }
            // Already a string (ISO format)
            return String(val);
          };
          
          // ✅ Map from database fields (conversation_id) to store fields (id)
          const conversations = (Array.isArray(data) ? data : []).map((c: any) => ({
            _id: String(c._id || c.id || c.conversation_id),
            id: String(c._id || c.id || c.conversation_id),
            title: String(c.title || 'New Chat'),
            user_id: String(c.user_id || ''),
            updated_at: toISOString(c.updated_at),
            created_at: toISOString(c.created_at),
            model: c.model,
            messages_count: c.messages_count || 0,
          }));
          
          set({ conversations, isLoading: false });
          console.log('📂 Loaded conversations:', conversations.length);
        } catch (error: any) {
          const errorMessage = error?.message || error?.error || String(error) || 'Unknown error';
          console.error('❌ Failed to load conversations:', {
            message: errorMessage,
            error,
            stack: error?.stack,
          });
          set({ error: errorMessage, isLoading: false });
        }
      },

      /**
       * Create a new conversation
       */
      create: async (title?: string) => {
        set({ isLoading: true, error: null });
        try {
          const data = await api.conversation.create(title);
          console.log('[useConversationStore] ✅ API response received:', data);
          
          // ✅ Helper: Convert integer Unix timestamps (from DB) to ISO strings
          const toISOString = (val: any): string => {
            if (!val) return new Date().toISOString();
            if (typeof val === 'number') {
              // Unix timestamp in milliseconds from database
              return new Date(val).toISOString();
            }
            // Already a string (ISO format)
            return String(val);
          };
          
          // ✅ Map from database fields (conversation_id) to store fields (id)
          const conversationId = String(data._id || data.id || data.conversation_id);
          console.log('[useConversationStore] 🆔 Conversation ID mapped:', conversationId);
          
          // ✅ Ensure all fields are serializable (no undefined, no functions, no circular refs)
          const conversation: Conversation = {
            _id: conversationId,
            id: conversationId,
            title: String(data.title || title || 'New Chat').trim(),
            user_id: String(data.user_id || ''),
            updated_at: toISOString(data.updated_at),
            created_at: toISOString(data.created_at),
            model: data.model ? String(data.model) : undefined,  // ✅ Ensure string or undefined, not object
            messages_count: Number(data.messages_count) || 0,
          };
          
          console.log('[useConversationStore] 📝 Normalized conversation object:', conversation);
          
          try {
            set((state) => {
              const newConversations = [conversation, ...state.conversations];
              console.log('[useConversationStore] 🔄 Setting state with new conversations:', {
                newCount: newConversations.length,
                newConversationIds: newConversations.map(c => c.id),
                activeConversationId: conversation.id
              });
              
              return {
                conversations: newConversations,
                activeConversationId: conversation.id,
                isLoading: false,
              };
            });
            
            console.log('[useConversationStore] ✅ State updated successfully');
          } catch (setError) {
            console.error('[useConversationStore] ❌ Error setting state:', setError);
            throw new Error(`Failed to update state: ${String(setError)}`);
          }
          
          console.log('[useConversationStore] ✅ Created conversation:', conversation.id);
          return conversation;
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : String(error);
          console.error('[useConversationStore] ❌ Failed to create conversation:', {
            error,
            message: errorMessage,
          });
          set({ error: errorMessage, isLoading: false });
          return null;
        }
      },

      /**
       * Update conversation (title, model, etc.)
       */
      update: async (conversationId: string, updates: Partial<Conversation>) => {
        try {
          await api.conversation.update(conversationId, updates);
          
          set((state) => ({
            conversations: state.conversations.map((c) =>
              c.id === conversationId
                ? { ...c, ...updates, updated_at: new Date().toISOString() }
                : c
            ),
          }));
          
          console.log('✏️ Updated conversation:', conversationId);
        } catch (error) {
          console.error('Failed to update conversation:', error);
          set({ error: String(error) });
        }
      },

      /**
       * Delete conversation
       */
      delete: async (conversationId: string) => {
        try {
          await api.conversation.delete(conversationId);
          
          set((state) => ({
            conversations: state.conversations.filter((c) => c.id !== conversationId),
            activeConversationId:
              state.activeConversationId === conversationId
                ? null
                : state.activeConversationId,
          }));
          
          console.log('🗑️ Deleted conversation:', conversationId);
        } catch (error) {
          console.error('Failed to delete conversation:', error);
          set({ error: String(error) });
        }
      },

      /**
       * Set active conversation
       */
      setActive: (conversationId: string | null) => {
        set({ activeConversationId: conversationId });
        
        // Save to localStorage for persistence
        if (conversationId) {
          try {
            localStorage.setItem('lastActiveConversationId', conversationId);
          } catch (e) {
            console.error('Failed to save active conversation to localStorage:', e);
          }
        }
      },

      /**
       * Search conversations
       */
      search: async (query: string) => {
        try {
          const data = await api.conversation.search(query);
          return (Array.isArray(data) ? data : []).map((c: any) => ({
            _id: String(c._id || c.id),
            id: String(c._id || c.id),
            title: String(c.title || 'New Chat'),
            user_id: String(c.user_id || ''),
            updated_at: String(c.updated_at || new Date().toISOString()),
            created_at: String(c.created_at || new Date().toISOString()),
            model: c.model,
            messages_count: c.messages_count || 0,
          }));
        } catch (error) {
          console.error('Failed to search conversations:', error);
          return [];
        }
      },

      /**
       * Get conversation by ID
       */
      getById: (conversationId: string) => {
        return get().conversations.find((c) => c.id === conversationId);
      },

      /**
       * Get active conversation
       */
      getActive: () => {
        const { activeConversationId, conversations } = get();
        if (!activeConversationId) return undefined;
        return conversations.find((c) => c.id === activeConversationId);
      },

      /**
       * Reset store to initial state
       */
      reset: () => {
        set({
          conversations: [],
          activeConversationId: null,
          isLoading: false,
          error: null,
        });
      },
    }),
    {
      name: 'conversation-store',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        activeConversationId: state.activeConversationId,
      }),
    }
  )
);
