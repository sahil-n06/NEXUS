import { ipcMain } from 'electron';
import LocalBackendManager from '../services/LocalBackendManager';
import { EntitlementManager } from '../services/EntitlementManager';
import { UsageManager } from '../services/UsageManager';
import SessionManager from '../services/SessionManager';

/**
 * Register all saved prompt-related IPC handlers
 */
export function registerSavedPromptHandlers() {
  const backendManager = LocalBackendManager;
  const entitlementManager = EntitlementManager.getInstance();

  // Create a new saved prompt
  ipcMain.handle('prompt:create', async (event, promptData: any) => {
    try {
      console.log('[IPC] prompt:create - promptData:', promptData);

      // 🛡️ Entitlement & Limit Check
      const userId = promptData.user_id || promptData.userId;
      
      if (userId) {
        const usageManager = UsageManager.getInstance();
        const usageCheck = usageManager.checkAccess(
          userId, 
          'features.prompt_manager', 
          'limits.prompts_saved', 
          'total' // Prompt count is usually a total limit, not daily
        );
        
        if (!usageCheck.allowed) {
          console.warn(`[Prompt IPC] 🚨 User ${userId} reached saved prompt limit: ${usageCheck.current}/${usageCheck.limit}`);
          return { 
            success: false, 
            error: `Limit reached: ${usageCheck.message || 'You have reached your limit for saved prompts.'} Upgrade your plan to save more prompts.`
          };
        }

        // Track usage (increment total count)
        usageManager.trackUsage(userId, 'limits.prompts_saved', 1, 'total');
      }

      const result = await backendManager.handleSavedPrompts('create', promptData);
      console.log('[IPC] prompt:create result:', result);
      return result;
    } catch (error: any) {
      console.error('Error creating saved prompt:', error);
      return { success: false, error: error.message };
    }
  });

  // List saved prompts for a user
  ipcMain.handle('prompt:list', async (event, userId: string, limit: number = 100) => {
    try {
      console.log('[IPC] prompt:list - userId:', userId, 'limit:', limit);

      // 🛡️ Entitlement Check
      if (userId && !entitlementManager.canAccess(userId, 'features.prompt_manager')) {
        return { success: false, error: 'Access denied: Prompt Library Manager requires a Pro plan.' };
      }

      const result = await backendManager.handleSavedPrompts('list', { userId, limit });
      console.log('[IPC] prompt:list result:', result);
      return result;
    } catch (error: any) {
      console.error('Error listing saved prompts:', error);
      return { success: false, error: error.message };
    }
  });

  // Get a specific saved prompt
  ipcMain.handle('prompt:get', async (event, promptId: string) => {
    try {
      return await backendManager.handleSavedPrompts('get', { promptId });
    } catch (error: any) {
      console.error('Error getting saved prompt:', error);
      return { success: false, error: error.message };
    }
  });

  // Update a saved prompt
  ipcMain.handle('prompt:update', async (event, promptId: string, updates: any) => {
    try {
      return await backendManager.handleSavedPrompts('update', { promptId, updates });
    } catch (error: any) {
      console.error('Error updating saved prompt:', error);
      return { success: false, error: error.message };
    }
  });

  // Delete a saved prompt
  ipcMain.handle('prompt:delete', async (event, promptId: string) => {
    try {
      // 🛡️ Decrement usage on deletion
      const session = SessionManager.getInstance().getSession();
      if (session?.userId) {
        UsageManager.getInstance().trackUsage(session.userId, 'limits.prompts_saved', -1, 'total');
      }
      return await backendManager.handleSavedPrompts('delete', { promptId });
    } catch (error: any) {
      console.error('Error deleting saved prompt:', error);
      return { success: false, error: error.message };
    }
  });

  // Search saved prompts
  ipcMain.handle('prompt:search', async (event, userId: string, query: string, limit: number = 50) => {
    try {
      return await backendManager.handleSavedPrompts('search', { userId, query, limit });
    } catch (error: any) {
      console.error('Error searching saved prompts:', error);
      return { success: false, error: error.message };
    }
  });

  // Get prompts by category
  ipcMain.handle('prompt:getByCategory', async (event, userId: string, category: string) => {
    try {
      return await backendManager.handleSavedPrompts('getByCategory', { userId, category });
    } catch (error: any) {
      console.error('Error getting prompts by category:', error);
      return { success: false, error: error.message };
    }
  });

  // Get all categories for a user
  ipcMain.handle('prompt:getCategories', async (event, userId: string) => {
    try {
      return await backendManager.handleSavedPrompts('getCategories', { userId });
    } catch (error: any) {
      console.error('Error getting prompt categories:', error);
      return { success: false, error: error.message };
    }
  });

  // Find prompt by exact shorthand match (for slash command execution)
  ipcMain.handle('prompt:findByShorthand', async (event, userId: string, shorthand: string) => {
    try {
      return await backendManager.handleSavedPrompts('find-by-shorthand', { userId, shorthand });
    } catch (error: any) {
      console.error('Error finding prompt by shorthand:', error);
      return { success: false, error: error.message };
    }
  });

  // Search prompts by shorthand prefix (for autocomplete dropdown)
  ipcMain.handle('prompt:searchByShorthand', async (event, userId: string, prefix: string, limit: number = 10) => {
    try {
      return await backendManager.handleSavedPrompts('search-by-shorthand', { userId, prefix, limit });
    } catch (error: any) {
      console.error('Error searching prompts by shorthand:', error);
      return { success: false, error: error.message };
    }
  });

  console.log('✅ SavedPrompt IPC handlers registered');
}