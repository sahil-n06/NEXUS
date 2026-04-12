/**
 * ========================================
 * TELEMETRY IPC HANDLERS
 * ========================================
 * 
 * Handles telemetry tracking requests from frontend
 * All data stored locally in SQLite (user_profile.preferences.tracks)
 * 
 * Phase tracking examples:
 * - account_created: User registered
 * - plan_selection: User chose a plan
 * - payment_processing: Payment initiated
 * - ollama_setup: Ollama installation
 * - model_download: Model downloading
 * - first_chat: First message sent
 */

import { ipcMain } from 'electron';
import TelemetryService from '../services/TelemetryService';

export function registerTelemetryHandlers(): void {
  const telemetryService = TelemetryService.getInstance();

  /**
   * Track a generic telemetry event
   */
  ipcMain.handle('telemetry:track', async (event, eventData: {
    phase: string;
    step?: string;
    status: 'success' | 'failed' | 'in_progress' | 'skipped';
    error?: string;
    metadata?: Record<string, any>;
  }) => {
    try {
      console.log('[Telemetry IPC] 📊 Track event received:', eventData);

      telemetryService.trackEvent(eventData);

      return {
        success: true,
        message: 'Event tracked successfully'
      };
    } catch (error: any) {
      console.error('[Telemetry IPC] Failed to track event:', error);
      return {
        success: false,
        error: error.message
      };
    }
  });

  /**
   * Track phase completion (convenience method)
   */
  ipcMain.handle('telemetry:trackPhase', async (event, phase: string, metadata?: Record<string, any>) => {
    try {
      console.log('[Telemetry IPC] 🎯 Track phase completion:', phase);

      telemetryService.trackPhaseCompletion(phase, metadata);

      return {
        success: true,
        message: `Phase '${phase}' tracked successfully`
      };
    } catch (error: any) {
      console.error('[Telemetry IPC] Failed to track phase:', error);
      return {
        success: false,
        error: error.message
      };
    }
  });

  /**
   * Track error (convenience method)
   */
  ipcMain.handle('telemetry:trackError', async (event, phase: string, errorMessage: string, metadata?: Record<string, any>) => {
    try {
      console.log('[Telemetry IPC] ❌ Track error:', { phase, error: errorMessage });

      telemetryService.trackError(phase, errorMessage, metadata);

      return {
        success: true,
        message: 'Error tracked successfully'
      };
    } catch (error: any) {
      console.error('[Telemetry IPC] Failed to track error:', error);
      return {
        success: false,
        error: error.message
      };
    }
  });

  /**
   * Get all pending tracks (for debugging)
   */
  ipcMain.handle('telemetry:getPending', async () => {
    try {
      const pendingTracks = telemetryService.getPendingTracks();

      return {
        success: true,
        data: pendingTracks
      };
    } catch (error: any) {
      console.error('[Telemetry IPC] Failed to get pending tracks:', error);
      return {
        success: false,
        error: error.message
      };
    }
  });

  /**
   * Get all tracks (for admin/debugging)
   */
  ipcMain.handle('telemetry:getAll', async () => {
    try {
      const allTracks = telemetryService.getAllTracks();

      return {
        success: true,
        data: allTracks
      };
    } catch (error: any) {
      console.error('[Telemetry IPC] Failed to get all tracks:', error);
      return {
        success: false,
        error: error.message
      };
    }
  });

  /**
   * Get sync summary
   */
  ipcMain.handle('telemetry:getSummary', async () => {
    try {
      const summary = telemetryService.getSyncSummary();

      return {
        success: true,
        data: summary
      };
    } catch (error: any) {
      console.error('[Telemetry IPC] Failed to get sync summary:', error);
      return {
        success: false,
        error: error.message
      };
    }
  });

  /**
   * Clear synced tracks (cleanup)
   */
  ipcMain.handle('telemetry:clearSynced', async () => {
    try {
      telemetryService.clearSyncedTracks();

      return {
        success: true,
        message: 'Synced tracks cleared successfully'
      };
    } catch (error: any) {
      console.error('[Telemetry IPC] Failed to clear synced tracks:', error);
      return {
        success: false,
        error: error.message
      };
    }
  });

  /**
   * Update global preferences
   */
  ipcMain.handle('telemetry:updatePreferences', async (event, updates: Record<string, any>) => {
    try {
      console.log('[Telemetry IPC] 🔧 Update global preferences');

      telemetryService.updateGlobalPreferences(updates);

      return {
        success: true,
        message: 'Preferences updated successfully'
      };
    } catch (error: any) {
      console.error('[Telemetry IPC] Failed to update preferences:', error);
      return {
        success: false,
        error: error.message
      };
    }
  });

  /**
   * Sync telemetry to cloud backend
   * Handled automatically via EntitlementManager.performSync()
   */
  ipcMain.handle('telemetry:syncToCloud', async (event) => {
    try {
      console.log('[Telemetry IPC] 🚀 Sync to cloud requested via manual trigger');

      const telemetryService = TelemetryService.getInstance();
      const summary = telemetryService.getSyncSummary();
      
      return {
        success: true,
        message: 'Telemetry sync is now handled automatically via entitlements sync.',
        data: summary
      };
    } catch (error: any) {
      console.error('[Telemetry IPC] Exception during sync status check:', error);
      return {
        success: false,
        error: error.message || 'Sync exception'
      };
    }
  });

  /**
   * Get sync status
   */
  ipcMain.handle('telemetry:getSyncStatus', async (event) => {
    try {
      const telemetryService = TelemetryService.getInstance();
      const summary = telemetryService.getSyncSummary();

      return {
        success: true,
        data: summary
      };
    } catch (error: any) {
      console.error('[Telemetry IPC] Failed to get sync status:', error);
      return {
        success: false,
        error: error.message
      };
    }
  });

  console.log('✅ Telemetry IPC handlers registered');
}
