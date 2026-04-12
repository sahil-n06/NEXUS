import { ipcMain } from 'electron';
import DashboardRepository from '../database/repositories/DashboardRepository';
import DatabaseConnection from '../database/connection';

/**
 * Register Dashboard IPC Handlers
 */
export function registerDashboardHandlers() {
  /**
   * Get dashboard statistics
   */
  ipcMain.handle('dashboard:getStats', async () => {
    try {
      console.log('[dashboard:getStats] Getting dashboard stats...');
      
      // Ensure database is initialized
      const db = DatabaseConnection.getConnection();
      if (!db) {
        throw new Error('Database not initialized');
      }
      
      const dashboardRepo = new DashboardRepository();
      const stats = dashboardRepo.getStats();

      console.log('[dashboard:getStats] Stats retrieved:', {
        totalChats: stats.totalChats,
        chatsThisWeek: stats.chatsThisWeek,
        favoriteModel: stats.favoriteModel.name,
      });

      return {
        success: true,
        data: stats,
      };
    } catch (error: any) {
      console.error('[dashboard:getStats] Error:', error);
      return {
        success: false,
        error: error.message,
      };
    }
  });

  console.log('[IPC] Dashboard handlers registered');
}
