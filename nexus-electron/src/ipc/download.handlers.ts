/**
 * ========================================
 * DOWNLOAD IPC HANDLERS
 * ========================================
 * 
 * Handles file downloads (e.g., Ollama installer)
 * using Electron's downloadURL and session events.
 */

import { ipcMain, BrowserWindow, shell, app, dialog } from 'electron';
import * as path from 'path';
import * as fs from 'fs';
import { unifiedDownloadManager } from '../services/ai-runtime/UnifiedDownloadManager';

export function registerDownloadHandlers(): void {
  
  /**
   * Unified pull model (GGUF or Ollama) with progress
   */
  ipcMain.handle('download:pullModel', async (event, data: { modelName: string; url?: string; provider?: 'ollama' | 'gguf' }) => {
    const mainWindow = BrowserWindow.fromWebContents(event.sender);
    if (!mainWindow) {
      return { success: false, error: 'Target window not found' };
    }

    try {
      const channelId = `download-${Date.now()}`;
      // Do not await pullModel as it's a long-running operation
      unifiedDownloadManager.pullModel(data, mainWindow, channelId);
      return { success: true, channelId };
    } catch (error: any) {
      console.error('❌ [Download] Unified pull failed:', error);
      return { success: false, error: error.message };
    }
  });

  /**
   * Cancel an active download
   */
  ipcMain.handle('download:cancel', async (_event, channelId: string) => {
    try {
      await unifiedDownloadManager.cancelDownload(channelId);
      return { success: true };
    } catch (error: any) {
      console.error('❌ [Download] Cancel failed:', error);
      return { success: false, error: error.message };
    }
  });

  /**
   * Check hardware compatibility for a specific model size
   */
  ipcMain.handle('download:checkCompatibility', async (_event, modelSizeGb: number) => {
    try {
      const result = await unifiedDownloadManager.checkCompatibility(modelSizeGb);
      return { success: true, data: result };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  });

  /**
   * Start downloading a file from a URL
   */
  ipcMain.handle('download:url', async (event, data: any) => {
    const mainWindow = BrowserWindow.fromWebContents(event.sender);
    if (!mainWindow) {
      return { success: false, error: 'Target window not found' };
    }

    try {
      // Extract URL from data object (preload sends { url, filename })
      const url = typeof data === 'string' ? data : data?.url;
      
      // Validate URL
      if (!url || typeof url !== 'string') {
        throw new Error('Invalid download URL');
      }
      
      console.log(`📥 [Download] Requesting download for: ${url}`);
      
      // We'll let Electron handle the download via its built-in mechanism
      // but we'll capture the 'will-download' event in main.ts
      mainWindow.webContents.downloadURL(url);
      
      return { success: true };
    } catch (error: any) {
      console.error('❌ [Download] Failed to initiate download:', error);
      return { success: false, error: error.message };
    }
  });

  /**
   * Import local GGUF file
   */
  ipcMain.handle('download:importLocalGguf', async (event) => {
    const mainWindow = BrowserWindow.fromWebContents(event.sender);
    if (!mainWindow) return { success: false, error: 'No window found' };

    const { filePaths } = await dialog.showOpenDialog(mainWindow, {
      title: 'Select GGUF Model File',
      filters: [{ name: 'GGUF Models', extensions: ['gguf'] }],
      properties: ['openFile']
    });

    if (filePaths && filePaths.length > 0) {
      return unifiedDownloadManager.importGguf(filePaths[0]);
    }
    return { success: false, error: 'Cancelled' };
  });

  /**
   * Run an installer/executable
   */
  ipcMain.handle('download:runInstaller', async (_event, filePath) => {
    try {
      if (!fs.existsSync(filePath)) {
        return { success: false, error: 'File does not exist' };
      }

      console.log(`🚀 [Download] Running installer: ${filePath}`);
      
      // Use shell.openPath for a clean OS-level execution
      const result = await shell.openPath(filePath);
      
      if (result) {
        return { success: false, error: result };
      }

      return { success: true };
    } catch (error: any) {
      console.error('❌ [Download] Failed to run installer:', error);
      return { success: false, error: error.message };
    }
  });

  /**
   * Detect if Ollama installer already exists in primary or secondary locations
   */
  ipcMain.handle('download:detectInstaller', async () => {
    try {
      const isMac = process.platform === 'darwin';
      const fileName = isMac ? 'Ollama.dmg' : 'OllamaSetup.exe';
      
      const pathsToCheck = [
        // Primary: App-specific userData downloads folder
        path.join(app.getPath('userData'), 'downloads', fileName),
        // Secondary: System Downloads folder
        path.join(app.getPath('downloads'), fileName)
      ];

      for (const filePath of pathsToCheck) {
        if (fs.existsSync(filePath)) {
          console.log(`🔍 [Download] Installer detected at: ${filePath}`);
          return { 
            success: true, 
            data: { 
              exists: true, 
              filePath,
              location: filePath.includes(app.getPath('userData')) ? 'primary' : 'secondary'
            } 
          };
        }
      }

      console.log('🔍 [Download] No installer detected in primary or secondary locations');
      return { success: true, data: { exists: false } };
    } catch (error: any) {
      console.error('❌ [Download] Detection failed:', error);
      return { success: false, error: error.message };
    }
  });
}
