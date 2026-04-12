/**
 * ========================================
 * STORAGE IPC HANDLERS
 * ========================================
 * 
 * Handles storage and file management operations
 * Routes through StorageManager
 */

import { ipcMain } from 'electron';
import StorageManager from '../services/StorageManager';

/**
 * Register all storage IPC handlers
 */
export function registerStorageHandlers(): void {
  const storageManager = StorageManager.getInstance();

  // Export chat
  ipcMain.handle('storage:exportChat', async (event, conversationId: string, data: any, format?: 'json' | 'txt' | 'md') => {
    try {
      const filePath = await storageManager.exportChat(conversationId, data, format);
      return { success: true, data: { filePath } };
    } catch (error: any) {
      console.error('Storage exportChat error:', error);
      return { success: false, error: error.message };
    }
  });

  // Save avatar
  ipcMain.handle('storage:saveAvatar', async (event, userId: string, imageData: any, ext?: string) => {
    try {
      const filePath = await storageManager.saveAvatar(userId, imageData, ext);
      return { success: true, data: { filePath } };
    } catch (error: any) {
      console.error('Storage saveAvatar error:', error);
      return { success: false, error: error.message };
    }
  });

  // Get avatar path
  ipcMain.handle('storage:getAvatarPath', async (event, userId: string) => {
    try {
      const filePath = storageManager.getAvatarPath(userId);
      return { success: true, data: { filePath } };
    } catch (error: any) {
      console.error('Storage getAvatarPath error:', error);
      return { success: false, error: error.message };
    }
  });

  // Clear cache
  ipcMain.handle('storage:clearCache', async () => {
    try {
      await storageManager.clearCache();
      return { success: true };
    } catch (error: any) {
      console.error('Storage clearCache error:', error);
      return { success: false, error: error.message };
    }
  });

  // Get cache size
  ipcMain.handle('storage:getCacheSize', async () => {
    try {
      const size = storageManager.getCacheSize();
      return { success: true, data: { size } };
    } catch (error: any) {
      console.error('Storage getCacheSize error:', error);
      return { success: false, error: error.message };
    }
  });

  // Write log
  ipcMain.handle('storage:writeLog', async (event, logName: string, content: string) => {
    try {
      await storageManager.writeLog(logName, content);
      return { success: true };
    } catch (error: any) {
      console.error('Storage writeLog error:', error);
      return { success: false, error: error.message };
    }
  });

  // Save model metadata
  ipcMain.handle('storage:saveModelMetadata', async (event, modelId: string, metadata: any) => {
    try {
      await storageManager.saveModelMetadata(modelId, metadata);
      return { success: true };
    } catch (error: any) {
      console.error('Storage saveModelMetadata error:', error);
      return { success: false, error: error.message };
    }
  });

  // Get model metadata
  ipcMain.handle('storage:getModelMetadata', async (event, modelId: string) => {
    try {
      const metadata = await storageManager.getModelMetadata(modelId);
      return { success: true, data: metadata };
    } catch (error: any) {
      console.error('Storage getModelMetadata error:', error);
      return { success: false, error: error.message };
    }
  });

  // Get storage info
  ipcMain.handle('storage:getInfo', async () => {
    try {
      const info = storageManager.getStorageInfo();
      return { success: true, data: info };
    } catch (error: any) {
      console.error('Storage getInfo error:', error);
      return { success: false, error: error.message };
    }
  });

  console.log('✅ Storage IPC handlers registered');
}
