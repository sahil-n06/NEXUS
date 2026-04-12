import { ipcMain } from 'electron';
import { UsageManager } from '../services/UsageManager';
import SessionManager from '../services/SessionManager';

export function registerUsageHandlers() {
  const usageManager = UsageManager.getInstance();
  const sessionManager = SessionManager.getInstance();

  /**
   * Get overall usage summary for the current user
   */
  ipcMain.handle('usage:getSummary', async () => {
    try {
      const session = sessionManager.getSession();
      if (!session?.userId) {
        return { success: false, error: 'User not authenticated' };
      }

      const summary = usageManager.getUsageSummary(session.userId);
      return {
        success: true,
        data: summary
      };
    } catch (error) {
      console.error('[Usage Handler] Failed to get summary:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  });

  /**
   * Check if user can perform an action (Capability + Limit)
   */
  ipcMain.handle('usage:checkAccess', async (event, capabilityKey: string, limitKey: string) => {
    try {
      const session = sessionManager.getSession();
      if (!session?.userId) {
        return { success: false, error: 'User not authenticated' };
      }

      const result = usageManager.checkAccess(session.userId, capabilityKey, limitKey);
      return {
        success: true,
        data: result
      };
    } catch (error) {
      console.error('[Usage Handler] Failed to check access:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  });
}
