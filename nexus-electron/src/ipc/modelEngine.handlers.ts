/**
 * ========================================
 * MODEL ENGINE IPC HANDLERS
 * ========================================
 * 
 * Unified interface for multiple model engines
 * Separates LlamaCpp (GGUF) and Ollama detection paths
 * Allows easy switching between runtimes
 * 
 * ⚠️ IMPORTANT: Chat functionality is delegated to existing ollama handlers
 * This file handles DETECTION and MODEL MANAGEMENT only
 */

import { ipcMain, BrowserWindow } from 'electron';
import { v4 as uuidv4 } from 'uuid';
import { runtimeManager } from '../services/ai-runtime/RuntimeManager';
import { modelScanner } from '../services/ModelScanner';
import { OllamaRuntime } from '../services/ai-runtime/OllamaRuntime';
import { LlamaCppRuntime } from '../services/ai-runtime/LlamaCppRuntime';
import fs from 'fs';

// Track active pull processes
const activeLlamaCppPullProcesses = new Map<string, any>();
const activeOllamaPullProcesses = new Map<string, any>();

/**
 * Strip model name prefixes for internal operations
 * Prefixes are: llama-cpp_, ollama_, api_<provider>_
 */
function stripModelPrefix(model: string): string {
  return model.replace(/^(llama-cpp_|ollama_|api_.+?_)/, '');
}

/**
 * Register Model Engine handlers (unified interface)
 */
export function registerModelEngineHandlers(mainWindow: BrowserWindow): void {
  
  // ==========================================
  // LLAMA-CPP (GGUF) HANDLERS
  // ==========================================

  /**
   * Check if LlamaCpp (GGUF models) are available
   */
  ipcMain.handle('modelEngine:checkLlamaCppAvailability', async () => {
    try {
      const llamaCppRuntime = new LlamaCppRuntime();
      const availability = await llamaCppRuntime.checkAvailability();
      
      console.log('[ModelEngine] LlamaCpp availability check:', availability);
      
      return {
        success: true,
        ...availability
      };
    } catch (error) {
      console.error('[ModelEngine] LlamaCpp availability check failed:', error);
      return {
        success: false,
        installed: true,
        running: false,
        available: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  });

  /**
   * List available LlamaCpp GGUF models
   */
  ipcMain.handle('modelEngine:listLlamaCppModels', async () => {
    try {
      const llamaCppRuntime = new LlamaCppRuntime();
      const models = await llamaCppRuntime.listModels();
      
      // Add llama-cpp_ prefix to each model name for runtime routing
      const prefixedModels = models.map(model => ({
        ...model,
        name: `llama-cpp_${model.name}`
      }));
      
      console.log('[ModelEngine] Listed LlamaCpp models:', prefixedModels.length);
      
      return { success: true, models: prefixedModels };
    } catch (error) {
      console.error('[ModelEngine] List LlamaCpp models failed:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to list LlamaCpp models'
      };
    }
  });

  /**
   * Pull/download a LlamaCpp GGUF model
   */
  ipcMain.handle('modelEngine:pullLlamaCppModel', async (_event, payload: { modelName: string; url: string }) => {
    try {
      const channelId = uuidv4();
      const { modelName, url } = payload;
      
      // Strip prefix from model name for internal storage
      const cleanModelName = stripModelPrefix(modelName);
      
      console.log(`[ModelEngine] 🚀 Initiating LlamaCpp pull for: ${cleanModelName} (received: ${modelName}), channelId: ${channelId}`);
      
      // Start pulling in background
      const llamaCppRuntime = new LlamaCppRuntime();
      llamaCppRuntime.pullModel(
        { modelName: cleanModelName, url },
        mainWindow,
        channelId,
        activeLlamaCppPullProcesses
      ).catch(error => {
        console.error('[ModelEngine] LlamaCpp pull failed:', error);
        activeLlamaCppPullProcesses.delete(channelId);
        mainWindow.webContents.send(`modelEngine:llamacpp-pull:${channelId}`, {
          type: 'error',
          error: error instanceof Error ? error.message : 'Model pull failed'
        });
      });

      return { success: true, channelId };
    } catch (error) {
      console.error('[ModelEngine] LlamaCpp pull model handler failed:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to pull LlamaCpp model'
      };
    }
  });

  /**
   * Delete a LlamaCpp GGUF model
   */
  ipcMain.handle('modelEngine:deleteLlamaCppModel', async (_event, modelName: string) => {
    try {
      // Strip prefix from model name
      const cleanModelName = stripModelPrefix(modelName);
      
      const info = await modelScanner.getModelInfo(cleanModelName);
      
      if (!info) {
        return { success: false, error: 'Model not found' };
      }

      // Delete the GGUF file
      fs.unlinkSync(info.path);

      console.log('[ModelEngine] Deleted LlamaCpp model:', cleanModelName);
      
      return { success: true };
    } catch (error) {
      console.error('[ModelEngine] Delete LlamaCpp model failed:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to delete LlamaCpp model'
      };
    }
  });

  // ==========================================
  // OLLAMA HANDLERS
  // ==========================================

  /**
   * Check if Ollama is available
   */
  ipcMain.handle('modelEngine:checkOllamaAvailability', async () => {
    try {
      const ollamaRuntime = new OllamaRuntime();
      const availability = await ollamaRuntime.checkAvailability();
      
      console.log('[ModelEngine] Ollama availability check:', availability);
      
      return {
        success: true,
        ...availability
      };
    } catch (error) {
      console.error('[ModelEngine] Ollama availability check failed:', error);
      return {
        success: false,
        installed: false,
        running: false,
        available: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  });

  /**
   * List available Ollama models
   */
  ipcMain.handle('modelEngine:listOllamaModels', async () => {
    try {
      const ollamaRuntime = new OllamaRuntime();
      const models = await ollamaRuntime.listModels();
      
      // Add ollama_ prefix to each model name for runtime routing
      const prefixedModels = models.map(model => ({
        ...model,
        name: `ollama_${model.name}`
      }));
      
      console.log('[ModelEngine] Listed Ollama models:', prefixedModels.length);
      
      return { success: true, models: prefixedModels };
    } catch (error) {
      console.error('[ModelEngine] List Ollama models failed:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to list Ollama models'
      };
    }
  });

  /**
   * Pull/download an Ollama model
   */
  ipcMain.handle('modelEngine:pullOllamaModel', async (_event, payload: string | { modelName: string; url?: string }) => {
    try {
      const channelId = uuidv4();
      const modelName = typeof payload === 'string' ? payload : payload.modelName;
      
      // Strip prefix from model name
      const cleanModelName = stripModelPrefix(modelName);
      
      console.log(`[ModelEngine] 🚀 Initiating Ollama pull for: ${cleanModelName} (received: ${modelName}), channelId: ${channelId}`);
      
      // Start pulling in background
      const ollamaRuntime = new OllamaRuntime();
      ollamaRuntime.pullModel(
        typeof payload === 'string' ? { modelName: cleanModelName } : { ...payload, modelName: cleanModelName },
        mainWindow,
        channelId,
        activeOllamaPullProcesses
      ).catch(error => {
        console.error('[ModelEngine] Ollama pull failed:', error);
        activeOllamaPullProcesses.delete(channelId);
        mainWindow.webContents.send(`modelEngine:ollama-pull:${channelId}`, {
          type: 'error',
          error: error instanceof Error ? error.message : 'Model pull failed'
        });
      });

      return { success: true, channelId };
    } catch (error) {
      console.error('[ModelEngine] Ollama pull model handler failed:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to pull Ollama model'
      };
    }
  });

  /**
   * Delete an Ollama model
   */
  ipcMain.handle('modelEngine:deleteOllamaModel', async (_event, modelName: string) => {
    try {
      // Strip prefix from model name
      const cleanModelName = stripModelPrefix(modelName);
      
      const ollamaRuntime = new OllamaRuntime();
      // OllamaRuntime will handle deletion via Ollama CLI
      await ollamaRuntime.deleteModel(cleanModelName);
      
      console.log('[ModelEngine] Deleted Ollama model:', cleanModelName);
      
      return { success: true };
    } catch (error) {
      console.error('[ModelEngine] Delete Ollama model failed:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to delete Ollama model'
      };
    }
  });
}
