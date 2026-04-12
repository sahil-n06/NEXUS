/**
 * ========================================
 * MODELS IPC HANDLERS
 * ========================================
 * 
 * Handles model management and catalog operations
 * Routes through LocalBackendManager
 */

import { ipcMain } from 'electron';
import axios from 'axios';
import LocalBackendManager from '../services/LocalBackendManager';
import { ENV_CONFIG } from '../config/environment';

/**
 * Register all models IPC handlers
 */
export function registerModelsHandlers(): void {
  const backendManager = LocalBackendManager;

  // List available models
  ipcMain.handle('models:listAvailable', async (event) => {
    try {
      return await backendManager.handleModels('listAvailable', {});
    } catch (error: any) {
      console.error('Models listAvailable error:', error);
      return { success: false, error: error.message };
    }
  });

  // List categorized models
  ipcMain.handle('models:listCategorized', async (event) => {
    try {
      return await backendManager.handleModels('listCategorized', {});
    } catch (error: any) {
      console.error('Models listCategorized error:', error);
      return { success: false, error: error.message };
    }
  });

  // Get unified categorized models (pulled + online)
  ipcMain.handle('models:getCategorizedModelsUnified', async (event) => {
    console.log('[IPC Handler] 🔔 Received call to models:getCategorizedModelsUnified');
    try {
      console.log('[IPC Handler] 📤 Invoking backendManager.handleModels()...');
      const result = await backendManager.handleModels('getCategorizedModelsUnified', {});
      console.log('[IPC Handler] ✅ handleModels returned result:', {
        success: result.success,
        hasData: !!result.data,
        availableApi: result.data?.availableApi?.length || 0
      });
      return result;
    } catch (error: any) {
      console.error('[IPC Handler] ❌ Models getCategorizedModelsUnified error:', error);
      return { success: false, error: error.message };
    }
  });

  // Get model information
  ipcMain.handle('models:getModelInfo', async (event, modelId: string) => {
    try {
      return await backendManager.handleModels('getModelInfo', { modelId });
    } catch (error: any) {
      console.error('Models getModelInfo error:', error);
      return { success: false, error: error.message };
    }
  });

  // Update model status
  ipcMain.handle('models:updateModelStatus', async (event, modelId: string, isActive: boolean) => {
    try {
      return await backendManager.handleModels('updateModelStatus', { modelId, isActive });
    } catch (error: any) {
      console.error('Models updateModelStatus error:', error);
      return { success: false, error: error.message };
    }
  });

  // Sync models from online backend
  ipcMain.handle('models:syncModels', async (event) => {
    try {
      return await backendManager.handleModels('syncModels', {});
    } catch (error: any) {
      console.error('Models syncModels error:', error);
      return { success: false, error: error.message };
    }
  });

  // ========== CATEGORIZED MODELS (4 Categories) ==========
  
  // 1. Get pulled models (downloaded, available offline)
  ipcMain.handle('models:getPulledModels', async (event) => {
    try {
      return await backendManager.handleModels('getPulledModels', {});
    } catch (error: any) {
      console.error('Models getPulledModels error:', error);
      return { success: false, error: error.message };
    }
  });

  // 2. Get available models (org purchased, not downloaded)
  ipcMain.handle('models:getAvailableModels', async (event) => {
    try {
      return await backendManager.handleModels('getAvailableModels', {});
    } catch (error: any) {
      console.error('Models getAvailableModels error:', error);
      return { success: false, error: error.message };
    }
  });

  // 3. Get API models (third-party via API keys)
  ipcMain.handle('models:getApiModels', async (event) => {
    try {
      return await backendManager.handleModels('getApiModels', {});
    } catch (error: any) {
      console.error('Models getApiModels error:', error);
      return { success: false, error: error.message };
    }
  });

  // 4. Get global models (catalog for purchase requests)
  ipcMain.handle('models:getGlobalModels', async (event, page?: number, limit?: number) => {
    try {
      return await backendManager.handleModels('getGlobalModels', { page, limit });
    } catch (error: any) {
      console.error('Models getGlobalModels error:', error);
      return { success: false, error: error.message };
    }
  });

  // Add/remove pulled model
  ipcMain.handle('models:addPulledModel', async (event, modelData: any) => {
    try {
      return await backendManager.handleModels('addPulledModel', { modelData });
    } catch (error: any) {
      console.error('Models addPulledModel error:', error);
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('models:removePulledModel', async (event, modelName: string) => {
    try {
      return await backendManager.handleModels('removePulledModel', { modelName });
    } catch (error: any) {
      console.error('Models removePulledModel error:', error);
      return { success: false, error: error.message };
    }
  });

  // ========== ADMIN MODEL OPERATIONS (SuperAdmin Panel) ==========
  
  // Get all models for admin panel
  ipcMain.handle('models:adminGetAll', async (event) => {
    try {
      return await backendManager.handleModels('adminGetAllModels', {});
    } catch (error: any) {
      console.error('Models adminGetAll error:', error);
      return { success: false, error: error.message };
    }
  });

  // Update model
  ipcMain.handle('models:adminUpdate', async (event, id: string, updates: any) => {
    try {
      return await backendManager.handleModels('adminUpdateModel', { id, updates });
    } catch (error: any) {
      console.error('Models adminUpdate error:', error);
      return { success: false, error: error.message };
    }
  });

  // Create model
  ipcMain.handle('models:adminCreate', async (event, modelData: any) => {
    try {
      return await backendManager.handleModels('adminCreateModel', { modelData });
    } catch (error: any) {
      console.error('Models adminCreate error:', error);
      return { success: false, error: error.message };
    }
  });

  // Delete model
  ipcMain.handle('models:adminDelete', async (event, id: string) => {
    try {
      return await backendManager.handleModels('adminDeleteModel', { id });
    } catch (error: any) {
      console.error('Models adminDelete error:', error);
      return { success: false, error: error.message };
    }
  });

  // Get recommended models from cloud portal (public endpoint, no auth needed)
  ipcMain.handle('models:getRecommended', async (event) => {
    try {
      const url = `${ENV_CONFIG.BACKEND_API_URL}${ENV_CONFIG.BACKEND_API_PREFIX}/recommended-models`;
      const response = await axios.get(url, { timeout: 10000 });
      if (response.data?.status === 'success' && Array.isArray(response.data?.data)) {
        return { success: true, data: response.data.data };
      }
      return { success: false, error: 'Invalid response from server' };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  });

  console.log('✅ Models IPC handlers registered');
}