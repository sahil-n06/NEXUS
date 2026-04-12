/**
 * ========================================
 * CONFIG IPC HANDLERS
 * ========================================
 * 
 * Handles application configuration management
 * Routes through ConfigManager
 */

import { ipcMain } from 'electron';
import ConfigManager from '../services/ConfigManager';

/**
 * Register all config IPC handlers
 */
export function registerConfigHandlers(): void {
  const configManager = ConfigManager.getInstance();

  // Get full config
  ipcMain.handle('config:get', async () => {
    try {
      const config = configManager.getConfig();
      return { success: true, data: config };
    } catch (error: any) {
      console.error('Config get error:', error);
      return { success: false, error: error.message };
    }
  });

  // Update config (partial)
  ipcMain.handle('config:update', async (event, updates: any) => {
    try {
      await configManager.updateConfig(updates);
      const config = configManager.getConfig();
      return { success: true, data: config };
    } catch (error: any) {
      console.error('Config update error:', error);
      return { success: false, error: error.message };
    }
  });

  // Get provider config
  ipcMain.handle('config:getProvider', async (event, provider: string) => {
    try {
      const providerConfig = configManager.getProvider(provider as any);
      return { success: true, data: providerConfig };
    } catch (error: any) {
      console.error('Config getProvider error:', error);
      return { success: false, error: error.message };
    }
  });

  // Update provider config
  ipcMain.handle('config:updateProvider', async (event, provider: string, updates: any) => {
    try {
      await configManager.updateProvider(provider as any, updates);
      const providerConfig = configManager.getProvider(provider as any);
      return { success: true, data: providerConfig };
    } catch (error: any) {
      console.error('Config updateProvider error:', error);
      return { success: false, error: error.message };
    }
  });

  // Get enabled providers
  ipcMain.handle('config:getEnabledProviders', async () => {
    try {
      const providers = configManager.getEnabledProviders();
      return { success: true, data: providers };
    } catch (error: any) {
      console.error('Config getEnabledProviders error:', error);
      return { success: false, error: error.message };
    }
  });

  console.log('✅ Config IPC handlers registered');
}
