import { ipcMain } from 'electron';
import { LocalBackendManager } from '../services/LocalBackendManager';
import SessionManager from '../services/SessionManager';

/**
 * Register all conversation-related IPC handlers
 */
export function registerConversationHandlers() {
  // List conversations for a user
  ipcMain.handle('conversation:list', async (event, userIdParam?: string, limit: number = 50) => {
    try {
      // If userId not provided, get from session
      let userId = userIdParam;
      if (!userId) {
        const session = SessionManager.getInstance().getSession();
        if (session) {
          userId = session.userId;
          console.log('[IPC] conversation:list - userId from session:', userId);
        } else {
          console.error('[IPC] conversation:list - No session found!');
          return { success: false, error: 'No active session' };
        }
      }
      
      console.log('[IPC] conversation:list called for userId:', userId, 'limit:', limit);
      return await LocalBackendManager.getInstance().handleConversations('list', { userId, limit });
    } catch (error: any) {
      console.error('Error listing conversations:', error);
      return { success: false, error: error.message };
    }
  });

  // Create a new conversation
  ipcMain.handle('conversation:create', async (event, userIdParam?: string, title?: string) => {
    try {
      // If userId not provided, get from session
      let userId = userIdParam;
      if (!userId) {
        const session = SessionManager.getInstance().getSession();
        if (session) {
          userId = session.userId;
          console.log('[IPC] conversation:create - userId from session:', userId);
        } else {
          console.error('[IPC] conversation:create - No session found!');
          return { success: false, error: 'No active session' };
        }
      }
      
      console.log('[IPC] conversation:create called:', { userId, title, timestamp: new Date().toISOString() });
      const result = await LocalBackendManager.getInstance().handleConversations('create', { userId, title });
      console.log('[IPC] conversation:create result:', { success: result.success, dataKeys: Object.keys(result.data || {}), error: result.error });
      return result;
    } catch (error: any) {
      console.error('[IPC] Error creating conversation:', error);
      return { success: false, error: error.message || 'Unknown error' };
    }
  });

  // Get a specific conversation
  ipcMain.handle('conversation:get', async (event, conversationId: string) => {
    try {
      return await LocalBackendManager.getInstance().handleConversations('get', { conversationId });
    } catch (error: any) {
      console.error('Error getting conversation:', error);
      return { success: false, error: error.message };
    }
  });

  // Update conversation title
  ipcMain.handle('conversation:update', async (event, conversationId: string, title: string) => {
    try {
      return await LocalBackendManager.getInstance().handleConversations('update', { conversationId, title });
    } catch (error: any) {
      console.error('Error updating conversation:', error);
      return { success: false, error: error.message };
    }
  });

  // Delete a conversation (with cascade delete of messages)
  ipcMain.handle('conversation:delete', async (event, conversationId: string) => {
    try {
      console.log('[IPC Handler] 🗑️ conversation:delete - Deleting conversation:', conversationId);
      
      const result = await LocalBackendManager.getInstance().handleConversations('delete', { conversationId });
      
      if (result.success) {
        console.log('[IPC Handler] ✅ Conversation and all messages deleted successfully');
      }
      
      return result;
    } catch (error: any) {
      console.error('[IPC Handler] ❌ Error deleting conversation:', error);
      return { success: false, error: error.message };
    }
  });

  // Search conversations
  ipcMain.handle('conversation:search', async (event, userIdParam?: string, query?: string) => {
    try {
      // If userId not provided, get from session
      let userId = userIdParam;
      if (!userId) {
        const session = SessionManager.getInstance().getSession();
        if (session) {
          userId = session.userId;
          console.log('[IPC] conversation:search - userId from session:', userId);
        } else {
          console.error('[IPC] conversation:search - No session found!');
          return { success: false, error: 'No active session' };
        }
      }
      
      return await LocalBackendManager.getInstance().handleConversations('search', { userId, query });
    } catch (error: any) {
      console.error('Error searching conversations:', error);
      return { success: false, error: error.message };
    }
  });

  // Get messages for a conversation (convenience method)
  ipcMain.handle('conversation:getMessages', async (event, conversationId: string, limit: number = 100) => {
    try {
      return await LocalBackendManager.getInstance().handleConversations('getMessages', { conversationId, limit });
    } catch (error: any) {
      console.error('Error getting conversation messages:', error);
      return { success: false, error: error.message };
    }
  });

  // Debug: Get all conversations regardless of user_id
  ipcMain.handle('conversation:listAll', async () => {
    try {
      const DatabaseConnection = require('../database/connection').default;
      const db = DatabaseConnection.getConnection();
      const stmt = db.prepare('SELECT conversation_id, user_id, title, updated_at FROM conversations ORDER BY updated_at DESC LIMIT 20');
      const results = stmt.all();
      return { success: true, data: results };
    } catch (error: any) {
      console.error('Error listing all conversations:', error);
      return { success: false, error: error.message };
    }
  });

  console.log('✅ Conversation IPC handlers registered');
}
