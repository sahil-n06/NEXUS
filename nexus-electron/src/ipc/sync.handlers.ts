/**
 * ========================================
 * SYNC & BACKUP IPC HANDLERS
 * ========================================
 * 
 * Handles data synchronization and backup operations
 * Routes through LocalBackendManager
 */

import { ipcMain, dialog } from 'electron';
import { copyFile, readdir, stat } from 'fs';
import { promisify } from 'util';
import path from 'path';
import LocalBackendManager from '../services/LocalBackendManager';
import DatabaseConnection from '../database/connection';
import AppPaths from '../config/paths';

const copyFileAsync = promisify(copyFile);
const readdirAsync = promisify(readdir);
const statAsync = promisify(stat);

/**
 * Register all sync-related IPC handlers
 */
export function registerSyncHandlers(): void {
  const backendManager = LocalBackendManager;

  // Get sync status
  ipcMain.handle('sync:status', async (event) => {
    try {
      const status = await backendManager.getSyncStatus();
      return { success: true, data: status };
    } catch (error: any) {
      console.error('Sync status error:', error);
      return { success: false, error: error.message };
    }
  });

  // Start sync
  ipcMain.handle('sync:start', async (event, userId?: string, organizationId?: string) => {
    try {
      // Check if online first
      const isOnline = await backendManager.forceConnectivityCheck();
      
      if (!isOnline) {
        return { 
          success: false, 
          error: 'Cannot sync while offline. Internet connection required.' 
        };
      }

      // Get current user if not provided
      if (!userId) {
        const currentUser = await backendManager.handleAuth('getCurrentUser', {});
        console.log('[Sync] Current user check:', currentUser);
        
        if (currentUser.success && currentUser.data) {
          userId = currentUser.data.user_id || currentUser.data._id || currentUser.data.id;
          organizationId = currentUser.data.organization_id;
          console.log('[Sync] Extracted userId:', userId, 'orgId:', organizationId);
        } else {
          console.warn('[Sync] No current user found:', currentUser);
        }
      }

      if (!userId) {
        return {
          success: false,
          error: 'User ID required for sync. Please login first and try again.'
        };
      }

      // Perform full sync using LocalBackendManager
      const syncResult = await backendManager.performFullSync(userId, organizationId);

      // 🔔 Notify renderer to refresh stores (if any license/profile data changed)
      if (syncResult.success && event.sender) {
        console.log('[Sync] 🔔 Sync completed, notifying renderer to refresh profile');
        event.sender.send('profile:updated');
      }
      
      // Handle token expiry in sync result
      if (syncResult.error && syncResult.error.includes('Session expired')) {
        return { 
          success: false, 
          error: syncResult.error,
          requiresReauth: true 
        };
      }
      
      return { success: true, data: syncResult };
    } catch (error: any) {
      console.error('Sync start error:', error);
      
      // Check for auth-related errors
      const errorMessage = error.message || 'Sync failed';
      const requiresReauth = errorMessage.includes('expired') || 
                           errorMessage.includes('unauthorized') || 
                           errorMessage.includes('401') || 
                           errorMessage.includes('403');
      
      return { 
        success: false, 
        error: errorMessage,
        ...(requiresReauth && { requiresReauth: true })
      };
    }
  });

  // Stop sync
  ipcMain.handle('sync:stop', async (event) => {
    try {
      // Implement sync stopping logic
      return { success: true };
    } catch (error: any) {
      console.error('Sync stop error:', error);
      return { success: false, error: error.message };
    }
  });

  // Get sync history
  ipcMain.handle('sync:getHistory', async (event, limit: number = 50) => {
    try {
      const db = DatabaseConnection.getConnection();
      const history = db.prepare(`
        SELECT * FROM sync_log 
        ORDER BY started_at DESC 
        LIMIT ?
      `).all(limit);
      
      return { success: true, data: history };
    } catch (error: any) {
      console.error('Sync getHistory error:', error);
      return { success: false, error: error.message };
    }
  });

  console.log('✅ Sync IPC handlers registered');
}

/**
 * Register all backup-related IPC handlers
 */
export function registerBackupHandlers(): void {
  // Create backup
  ipcMain.handle('backup:create', async (event, backupName?: string) => {
    try {
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const defaultName = `nexus-backup-${timestamp}`;
      const finalBackupName = backupName || defaultName;

      // Show save dialog
      const result = await dialog.showSaveDialog({
        defaultPath: `${finalBackupName}.db`,
        filters: [
          { name: 'Database Files', extensions: ['db'] },
          { name: 'All Files', extensions: ['*'] }
        ]
      });

      if (result.canceled || !result.filePath) {
        return { success: false, error: 'Backup canceled' };
      }

      // Copy database file to backup location
      const dbPath = AppPaths.database;
      await copyFileAsync(dbPath, result.filePath);

      const backupInfo = {
        name: finalBackupName,
        path: result.filePath,
        size: (await statAsync(result.filePath)).size,
        created_at: Date.now()
      };

      // Log backup in database
      const db = DatabaseConnection.getConnection();
      db.prepare(`
        INSERT INTO sync_log (sync_type, status, items_synced, started_at, completed_at, duration_ms)
        VALUES ('backup', 'completed', 1, ?, ?, ?)
      `).run(Date.now(), Date.now(), 0);

      return { success: true, data: backupInfo };
    } catch (error: any) {
      console.error('Backup create error:', error);
      return { success: false, error: error.message };
    }
  });

  // Restore backup
  ipcMain.handle('backup:restore', async (event, backupPath?: string) => {
    try {
      if (!backupPath) {
        // Show open dialog
        const result = await dialog.showOpenDialog({
          properties: ['openFile'],
          filters: [
            { name: 'Database Files', extensions: ['db'] },
            { name: 'All Files', extensions: ['*'] }
          ]
        });

        if (result.canceled || result.filePaths.length === 0) {
          return { success: false, error: 'Restore canceled' };
        }

        backupPath = result.filePaths[0];
      }

      // Verify backup file exists
      const backupStats = await statAsync(backupPath);
      
      if (!backupStats.isFile()) {
        return { success: false, error: 'Invalid backup file' };
      }

      // Create backup of current database before restore
      const currentDbPath = AppPaths.database;
      const emergencyBackupPath = `${currentDbPath}.emergency-backup-${Date.now()}`;
      await copyFileAsync(currentDbPath, emergencyBackupPath);

      // Close current database connection
      DatabaseConnection.close();

      // Copy backup file to database location
      await copyFileAsync(backupPath, currentDbPath);

      // Reinitialize database connection
      await DatabaseConnection.initialize();

      const restoreInfo = {
        restored_from: backupPath,
        emergency_backup: emergencyBackupPath,
        restored_at: Date.now()
      };

      return { success: true, data: restoreInfo };
    } catch (error: any) {
      console.error('Backup restore error:', error);
      return { success: false, error: error.message };
    }
  });

  // List backups (in a specific directory)
  ipcMain.handle('backup:list', async (event) => {
    try {
      // Show folder selection dialog
      const result = await dialog.showOpenDialog({
        properties: ['openDirectory']
      });

      if (result.canceled || result.filePaths.length === 0) {
        return { success: false, error: 'No directory selected' };
      }

      const backupDir = result.filePaths[0];
      const files = await readdirAsync(backupDir);
      
      const backupFiles = [];
      for (const file of files) {
        if (file.endsWith('.db')) {
          const filePath = path.join(backupDir, file);
          const stats = await statAsync(filePath);
          
          backupFiles.push({
            name: file,
            path: filePath,
            size: stats.size,
            created_at: stats.mtime.getTime()
          });
        }
      }

      // Sort by creation date (newest first)
      backupFiles.sort((a, b) => b.created_at - a.created_at);

      return { success: true, data: backupFiles };
    } catch (error: any) {
      console.error('Backup list error:', error);
      return { success: false, error: error.message };
    }
  });

  // Delete backup
  ipcMain.handle('backup:delete', async (event, backupPath: string) => {
    try {
      const fs = await import('fs');
      await fs.promises.unlink(backupPath);
      
      return { success: true };
    } catch (error: any) {
      console.error('Backup delete error:', error);
      return { success: false, error: error.message };
    }
  });

  console.log('✅ Backup IPC handlers registered');
}

/**
 * Perform sync operation (placeholder implementation)
 */
async function performSync(syncType: 'full' | 'incremental'): Promise<any> {
  const db = DatabaseConnection.getConnection();
  const startTime = Date.now();
  
  try {
    // Log sync start
    const syncLogId = db.prepare(`
      INSERT INTO sync_log (sync_type, status, started_at)
      VALUES (?, 'running', ?)
    `).run(syncType, startTime).lastInsertRowid;

    // Implement actual sync logic here
    // This would:
    // 1. Sync user profiles and organization data
    // 2. Sync branding and settings
    // 3. Sync model catalog
    // 4. Push/pull external API configurations
    // 5. Sync license and subscription status

    const endTime = Date.now();
    const duration = endTime - startTime;

    // Update sync log
    db.prepare(`
      UPDATE sync_log 
      SET status = 'completed', completed_at = ?, duration_ms = ?, items_synced = ?
      WHERE log_id = ?
    `).run(endTime, duration, 0, syncLogId);

    return {
      syncType,
      duration,
      itemsSynced: 0,
      status: 'completed'
    };

  } catch (error) {
    const endTime = Date.now();
    const duration = endTime - startTime;

    // Update sync log with error
    db.prepare(`
      UPDATE sync_log 
      SET status = 'failed', completed_at = ?, duration_ms = ?, error_message = ?
      WHERE log_id = (SELECT MAX(log_id) FROM sync_log WHERE sync_type = ? AND started_at = ?)
    `).run(endTime, duration, (error as any).message, syncType, startTime);

    throw error;
  }
}