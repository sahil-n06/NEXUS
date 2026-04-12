import { ipcMain } from 'electron';
import LocalBackendManager from '../services/LocalBackendManager';
import { EntitlementManager } from '../services/EntitlementManager';
import DatabaseConnection from '../database/connection';
import TelemetryService from '../services/TelemetryService';

/**
 * Register all message-related IPC handlers
 */
export function registerMessageHandlers() {
  const backendManager = LocalBackendManager;
  const entitlementManager = EntitlementManager.getInstance();

  // Create a new message
  ipcMain.handle('message:create', async (event, messageData: any) => {
    try {
      console.log('\n\n');
      console.log('🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢');
      console.log('🟢 MESSAGE RECEIVED FROM FRONTEND');
      console.log('🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢');
      
      // 🛡️ Entitlement Check for Compare Mode
      if (messageData?.is_comparing === 1 && messageData?.user_id) {
        const hasAccess = entitlementManager.canAccess(messageData.user_id, 'features.compare_mode');
        console.log(`[IPC] 🔐 Entitlement Check - User: ${messageData.user_id}, Has Access: ${hasAccess}, Feature: compare_mode`);
        
        if (!hasAccess) {
          console.error(`[IPC] ❌ User ${messageData.user_id} attempted compare mode without entitlement!`);
          return { success: false, error: 'Access denied: Compare Mode requires a Pro plan.' };
        }
        
        console.log(`[IPC] ✅ User ${messageData.user_id} is authorized for compare mode`);
      }

      console.log('\n📨 MESSAGE DATA:');
      console.log({
        text: messageData?.text?.substring(0, 100) + '...',
        conversation_id: messageData?.conversation_id,
        conversationId: messageData?.conversationId,
        sender: messageData?.sender,
        model: messageData?.model,
        user_id: messageData?.user_id,
        compare_mode: messageData?.compare_mode,
        compare_models: messageData?.compare_models,
        timestamp: new Date().toISOString(),
        allKeys: Object.keys(messageData || {})
      });

      // Parse compare_models if it's a JSON string
      if (messageData?.compare_models && typeof messageData.compare_models === 'string') {
        try {
          const parsedModels = JSON.parse(messageData.compare_models);
          console.log('\n🎯 PARSED COMPARE MODELS:');
          console.log(parsedModels);
        } catch (e) {
          console.log('⚠️ Failed to parse compare_models JSON');
        }
      }

      // The messageData should have snake_case fields from frontend
      // But log both cases to debug
      if (!messageData?.conversation_id && messageData?.conversationId) {
        console.warn('⚠️ [message:create] Received camelCase conversationId instead of conversation_id! Auto-converting...');
        messageData.conversation_id = messageData.conversationId;
      }

      // Store is_comparing flag in database
      const isComparing = messageData?.is_comparing || 0;
      const dbData = {
        ...messageData,
        is_comparing: isComparing
      };

      const result = await backendManager.handleMessages('create', dbData);

      console.log('\n✅ MESSAGE CREATED:');
      console.log({
        success: result.success,
        messageId: result.data?.message_id,
        timestamp: new Date().toISOString()
      });
      console.log('🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢🟢\n\n');

      // 📊 TELEMETRY: Track chat and feature usage ONLY if message creation succeeds
      if (result.success && messageData?.user_id && messageData?.conversation_id) {
        try {
          const telemetryService = TelemetryService.getInstance();
          
          // Check if this is the first message in the conversation
          const db = DatabaseConnection.getConnection();
          const msgCount = db.prepare(
            'SELECT COUNT(*) as count FROM messages WHERE conversation_id = ?'
          ).get(messageData.conversation_id) as { count: number };

          // Track first_chat if this is the first message (count === 1 means this is the first)
          if (msgCount.count === 1) {
            console.log('[Telemetry] 🎉 First chat detected - tracking event');
            telemetryService.trackEvent({
              phase: 'first_chat',
              status: 'success',
              metadata: {
                userId: messageData.user_id,
                conversationId: messageData.conversation_id,
                messageLength: messageData.text?.length || 0,
                model: messageData.model,
                hasAttachments: messageData.attached_files ? true : false
              }
            });
          }

          // Track compare_mode_used if user is using compare mode
          if (isComparing === 1) {
            console.log('[Telemetry] ⚖️ Compare mode detected - tracking event');
            telemetryService.trackEvent({
              phase: 'compare_mode_used',
              status: 'success',
              metadata: {
                userId: messageData.user_id,
                conversationId: messageData.conversation_id,
                compareModels: messageData.compare_models,
                messageLength: messageData.text?.length || 0
              }
            });
          }

          // Track file attachments if present
          if (messageData.attached_files && (messageData.attached_files?.length > 0 || 
              (typeof messageData.attached_files === 'string' && messageData.attached_files.length > 2))) {
            console.log('[Telemetry] 📎 File attachment detected - tracking event');
            let fileCount = 0;
            if (Array.isArray(messageData.attached_files)) {
              fileCount = messageData.attached_files.length;
            } else if (typeof messageData.attached_files === 'string') {
              try {
                const parsed = JSON.parse(messageData.attached_files);
                fileCount = Array.isArray(parsed) ? parsed.length : 1;
              } catch (e) {
                fileCount = 1;
              }
            }
            
            if (fileCount > 0) {
              telemetryService.trackEvent({
                phase: 'file_attachment_used',
                status: 'success',
                metadata: {
                  userId: messageData.user_id,
                  conversationId: messageData.conversation_id,
                  fileCount: fileCount
                }
              });
            }
          }
        } catch (telemetryErr) {
          console.warn('[Message] Telemetry tracking failed:', telemetryErr);
        }
      }

      return result;
    } catch (error: any) {
      console.error('Error creating message:', error);
      return { success: false, error: error.message };
    }
  });

  // List messages for a conversation
  ipcMain.handle('message:list', async (event, conversationId: string, limit: number = 100) => {
    try {
      return await backendManager.handleMessages('list', { conversationId, limit });
    } catch (error: any) {
      console.error('Error listing messages:', error);
      return { success: false, error: error.message };
    }
  });

  // Get a specific message
  ipcMain.handle('message:get', async (event, messageId: string) => {
    try {
      return await backendManager.handleMessages('get', { messageId });
    } catch (error: any) {
      console.error('Error getting message:', error);
      return { success: false, error: error.message };
    }
  });

  // Update message text (for streaming)
  ipcMain.handle('message:updateText', async (event, messageId: string, text: string) => {
    try {
      return await backendManager.handleMessages('updateText', { messageId, text });
    } catch (error: any) {
      console.error('Error updating message text:', error);
      return { success: false, error: error.message };
    }
  });

  // Update message status
  ipcMain.handle('message:updateStatus', async (event, messageId: string, status: string, error?: string) => {
    try {
      return await backendManager.handleMessages('updateStatus', { messageId, status, error });
    } catch (error: any) {
      console.error('Error updating message status:', error);
      return { success: false, error: error.message };
    }
  });

  // Update message (full update)
  ipcMain.handle('message:update', async (event, messageId: string, updates: any) => {
    try {
      return await backendManager.handleMessages('update', { messageId, updates });
    } catch (error: any) {
      console.error('Error updating message:', error);
      return { success: false, error: error.message };
    }
  });

  // Delete a message
  ipcMain.handle('message:delete', async (event, messageId: string) => {
    try {
      return await backendManager.handleMessages('delete', { messageId });
    } catch (error: any) {
      console.error('Error deleting message:', error);
      return { success: false, error: error.message };
    }
  });

  // Search messages
  ipcMain.handle('message:search', async (event, userId: string, query: string, limit: number = 50) => {
    try {
      return await backendManager.handleMessages('search', { userId, query, limit });
    } catch (error: any) {
      console.error('Error searching messages:', error);
      return { success: false, error: error.message };
    }
  });

  // Get last N messages from conversation
  ipcMain.handle('message:getLastN', async (event, conversationId: string, n: number) => {
    try {
      return await backendManager.handleMessages('getLastN', { conversationId, n });
    } catch (error: any) {
      console.error('Error getting last N messages:', error);
      return { success: false, error: error.message };
    }
  });

  // Get token usage for conversation
  ipcMain.handle('message:getUsage', async (event, conversationId: string) => {
    try {
      return await backendManager.handleMessages('getUsage', { conversationId });
    } catch (error: any) {
      console.error('Error getting token usage:', error);
      return { success: false, error: error.message };
    }
  });

  console.log('✅ Message IPC handlers registered');
}