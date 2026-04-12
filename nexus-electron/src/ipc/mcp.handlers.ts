/**
 * ========================================
 * MCP IPC HANDLERS
 * ========================================
 * 
 * Bridges frontend MCP requests (search, health, runtime setup)
 * with MCPLifecycleManager and MCPRuntimeManager
 */

import { ipcMain } from 'electron';
import { mcpLifecycleManager } from '../services/MCPLifecycleManager';
import { mcpRuntimeManager } from '../services/MCPRuntimeManager';

/**
 * Register all MCP IPC handlers
 */
export function registerMCPHandlers(): void {
  /**
   * Perform a web search using the specified MCP provider
   * 
   * @param event IPC event
   * @param provider Provider name (e.g. 'duckduckgo')
   * @param query Search query string
   */
  ipcMain.handle('mcp:search', async (event, provider: string, query: string) => {
    try {
      console.log(`[IPC Handler] 🔍 MCP Search: ${provider} - "${query}"`);
      
      if (provider !== 'duckduckgo') {
        return {
          success: false,
          error: `Unsupported provider: ${provider}`
        };
      }

      const results = await mcpLifecycleManager.search(query);
      
      return {
        success: true,
        data: results
      };
    } catch (error: any) {
      console.error(`[IPC Handler] ❌ MCP Search failed:`, error);
      return {
        success: false,
        error: error.message || 'Search execution failed'
      };
    }
  });

  /**
   * Check if the MCP environment is healthy and ready
   * 
   * @param event IPC event
   */
  ipcMain.handle('mcp:isHealthy', async () => {
    try {
      const isHealthy = await mcpLifecycleManager.isHealthy();
      return {
        success: true,
        data: { healthy: isHealthy }
      };
    } catch (error: any) {
      console.error(`[IPC Handler] ❌ MCP Health Check failed:`, error);
      return {
        success: false,
        error: error.message || 'Health check failed'
      };
    }
  });

  /**
   * Force restart of the MCP service
   */
  ipcMain.handle('mcp:restart', async () => {
    try {
      console.log(`[IPC Handler] 🔄 Restarting MCP service`);
      await mcpLifecycleManager.restart();
      const isHealthy = await mcpLifecycleManager.isHealthy();
      
      return {
        success: true,
        data: { healthy: isHealthy }
      };
    } catch (error: any) {
      console.error(`[IPC Handler] ❌ MCP Restart failed:`, error);
      return {
        success: false,
        error: error.message || 'Restart failed'
      };
    }
  });

  /**
   * ========================================
   * MCP RUNTIME SETUP HANDLERS
   * ========================================
   */

  /**
   * Check if MCP runtime is already installed
   * 
   * @returns { installed: boolean }
   */
  ipcMain.handle('mcp:runtime:isInstalled', async () => {
    try {
      const installed = mcpRuntimeManager.isRuntimeInstalled();
      console.log(`[IPC Handler] ✅ MCP runtime check: ${installed ? 'installed' : 'not found'}`);
      
      return {
        success: true,
        data: { installed }
      };
    } catch (error: any) {
      console.error(`[IPC Handler] ❌ Runtime check failed:`, error);
      return {
        success: false,
        error: error.message || 'Runtime check failed'
      };
    }
  });

  /**
   * Ensure MCP runtime exists (install if needed)
   * 
   * @returns { success: boolean, message: string }
   */
  ipcMain.handle('mcp:runtime:ensure', async () => {
    try {
      console.log(`[IPC Handler] 🚀 Ensuring MCP runtime...`);
      
      const success = await mcpRuntimeManager.ensureRuntime();
      
      if (success) {
        console.log(`[IPC Handler] ✅ MCP runtime is ready`);
        return {
          success: true,
          data: { ready: true },
          message: 'Web Search runtime is ready'
        };
      } else {
        console.error(`[IPC Handler] ❌ MCP runtime setup failed`);
        return {
          success: false,
          error: 'Failed to set up MCP runtime. Please check your Python installation.'
        };
      }
    } catch (error: any) {
      console.error(`[IPC Handler] ❌ Runtime ensure failed:`, error);
      return {
        success: false,
        error: error.message || 'Runtime setup failed'
      };
    }
  });

  /**
   * Validate that MCP runtime is functional
   * 
   * @returns { valid: boolean }
   */
  ipcMain.handle('mcp:runtime:validate', async () => {
    try {
      const valid = await mcpRuntimeManager.validateRuntime();
      
      return {
        success: true,
        data: { valid }
      };
    } catch (error: any) {
      console.error(`[IPC Handler] ❌ Runtime validation failed:`, error);
      return {
        success: false,
        error: error.message || 'Validation failed'
      };
    }
  });

  /**
   * Repair corrupted MCP runtime
   * Use when runtime detection fails unexpectedly
   * 
   * @returns { repaired: boolean }
   */
  ipcMain.handle('mcp:runtime:repair', async () => {
    try {
      console.log(`[IPC Handler] 🔧 Attempting to repair MCP runtime...`);
      const repaired = await mcpRuntimeManager.repairRuntime();
      
      if (repaired) {
        console.log(`[IPC Handler] ✅ MCP runtime repaired`);
        return {
          success: true,
          data: { repaired: true }
        };
      } else {
        return {
          success: false,
          error: 'Failed to repair runtime'
        };
      }
    } catch (error: any) {
      console.error(`[IPC Handler] ❌ Runtime repair failed:`, error);
      return {
        success: false,
        error: error.message || 'Repair failed'
      };
    }
  });
}
