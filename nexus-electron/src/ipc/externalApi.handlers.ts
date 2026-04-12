/**
 * ========================================
 * EXTERNAL API IPC HANDLERS
 * ========================================
 * 
 * Handles external API key management
 * Routes through LocalBackendManager
 */

import { ipcMain } from 'electron';
import LocalBackendManager from '../services/LocalBackendManager';

/**
 * Register all external API IPC handlers
 */
export function registerExternalApiHandlers(): void {
  const backendManager = LocalBackendManager;

  // List external APIs for user
  ipcMain.handle('externalApi:list', async (event, userId: string) => {
    try {
      return await backendManager.handleExternalApis('list', { userId });
    } catch (error: any) {
      console.error('ExternalApi list error:', error);
      return { success: false, error: error.message };
    }
  });

  // Add external API
  ipcMain.handle('externalApi:add', async (event, apiData: any) => {
    try {
      return await backendManager.handleExternalApis('add', apiData);
    } catch (error: any) {
      console.error('ExternalApi add error:', error);
      return { success: false, error: error.message };
    }
  });

  // Update external API
  ipcMain.handle('externalApi:update', async (event, apiId: string, updates: any) => {
    try {
      return await backendManager.handleExternalApis('update', { apiId, updates });
    } catch (error: any) {
      console.error('ExternalApi update error:', error);
      return { success: false, error: error.message };
    }
  });

  // Delete external API
  ipcMain.handle('externalApi:delete', async (event, apiId: string) => {
    try {
      return await backendManager.handleExternalApis('delete', { apiId });
    } catch (error: any) {
      console.error('ExternalApi delete error:', error);
      return { success: false, error: error.message };
    }
  });

  // Toggle API status
  ipcMain.handle('externalApi:toggle', async (event, apiId: string, isActive: boolean) => {
    try {
      return await backendManager.handleExternalApis('toggle', { apiId, isActive });
    } catch (error: any) {
      console.error('ExternalApi toggle error:', error);
      return { success: false, error: error.message };
    }
  });

  // Validate API key
  ipcMain.handle('externalApi:validate', async (event, apiData: { provider: string; api_key: string; name?: string }) => {
    try {
      return await backendManager.handleExternalApis('validate', apiData);
    } catch (error: any) {
      console.error('ExternalApi validate error:', error);
      return { success: false, error: error.message };
    }
  });

  // Save validated API key
  ipcMain.handle('externalApi:save', async (event, apiData: any) => {
    try {
      return await backendManager.handleExternalApis('save', apiData);
    } catch (error: any) {
      console.error('ExternalApi save error:', error);
      return { success: false, error: error.message };
    }
  });

  // Get supported providers from cloud backend
  ipcMain.handle('externalApi:getSupportedProviders', async (event) => {
    try {
      return await backendManager.handleExternalApis('getSupportedProviders', {});
    } catch (error: any) {
      console.error('ExternalApi getSupportedProviders error:', error);
      return { success: false, error: error.message };
    }
  });

  console.log('✅ ExternalApi IPC handlers registered');
}