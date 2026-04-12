/**
 * ========================================
 * FRONTEND TELEMETRY SERVICE
 * ========================================
 * 
 * Centralized service for tracking user events, phases, and errors.
 * Routes to Electron IPC when running in desktop mode.
 * 
 * Usage Examples:
 * - telemetry.trackPhase('model_setup', { model: 'llama3' })
 * - telemetry.trackError('payment', 'Stripe redirect failed')
 * - telemetry.track({ phase: 'first_chat', status: 'success' })
 */

export interface TelemetryEvent {
  phase: string;
  step?: string;
  status: 'success' | 'failed' | 'in_progress' | 'skipped';
  error?: string;
  metadata?: Record<string, any>;
}

/**
 * Check if running in Electron environment
 */
const isElectron = (): boolean => {
  return typeof window !== 'undefined' && (window as any).electronAPI !== undefined;
};

/**
 * Centralized Telemetry Service
 */
class TelemetryService {
  /**
   * Track a generic telemetry event
   */
  async track(eventData: TelemetryEvent): Promise<boolean> {
    try {
      if (!isElectron()) {
        console.warn('[Telemetry] Not in Electron mode, skipping event:', eventData);
        return false;
      }

      console.log('[Telemetry] Tracking event:', eventData);

      const result = await (window as any).electronAPI.telemetry.track(eventData);

      if (!result.success) {
        console.error('[Telemetry] Failed to track event:', result.error);
        return false;
      }

      return true;
    } catch (error) {
      console.error('[Telemetry] Error tracking event:', error);
      return false;
    }
  }

  /**
   * Track phase completion (convenience method)
   */
  async trackPhase(phase: string, metadata?: Record<string, any>): Promise<boolean> {
    try {
      console.log('[Telemetry] ✨ trackPhase() called with phase:', phase);
      
      if (!isElectron()) {
        console.warn('[Telemetry] ❌ Not in Electron mode, skipping phase:', phase);
        return false;
      }

      console.log('[Telemetry] 📡 Calling electronAPI.telemetry.trackPhase()...');
      const result = await (window as any).electronAPI.telemetry.trackPhase(phase, metadata);
      console.log('[Telemetry] 📥 IPC Response:', result);

      if (!result.success) {
        console.error('[Telemetry] ❌ Failed to track phase:', result.error);
        return false;
      }

      console.log('[Telemetry] ✅ Phase tracked successfully');
      return true;
    } catch (error) {
      console.error('[Telemetry] 🔥 Exception in trackPhase:', error);
      return false;
    }
  }

  /**
   * Track error (convenience method)
   */
  async trackError(phase: string, errorMessage: string, metadata?: Record<string, any>): Promise<boolean> {
    try {
      if (!isElectron()) {
        console.warn('[Telemetry] Not in Electron mode, skipping error:', phase);
        return false;
      }

      console.log('[Telemetry] Tracking error:', { phase, error: errorMessage });

      const result = await (window as any).electronAPI.telemetry.trackError(phase, errorMessage, metadata);

      if (!result.success) {
        console.error('[Telemetry] Failed to track error:', result.error);
        return false;
      }

      return true;
    } catch (error) {
      console.error('[Telemetry] Error tracking error:', error);
      return false;
    }
  }

  /**
   * Get all pending tracks (for debugging)
   */
  async getPendingTracks(): Promise<any[]> {
    try {
      if (!isElectron()) {
        return [];
      }

      const result = await (window as any).electronAPI.telemetry.getPending();

      if (!result.success) {
        console.error('[Telemetry] Failed to get pending tracks:', result.error);
        return [];
      }

      return result.data || [];
    } catch (error) {
      console.error('[Telemetry] Error getting pending tracks:', error);
      return [];
    }
  }

  /**
   * Get sync summary
   */
  async getSyncSummary(): Promise<{ total: number; pending: number; synced: number; needsSync: boolean } | null> {
    try {
      if (!isElectron()) {
        return null;
      }

      const result = await (window as any).electronAPI.telemetry.getSummary();

      if (!result.success) {
        console.error('[Telemetry] Failed to get sync summary:', result.error);
        return null;
      }

      return result.data;
    } catch (error) {
      console.error('[Telemetry] Error getting sync summary:', error);
      return null;
    }
  }

  /**
   * Update global preferences (non-telemetry)
   */
  async updatePreferences(updates: Record<string, any>): Promise<boolean> {
    try {
      if (!isElectron()) {
        return false;
      }

      const result = await (window as any).electronAPI.telemetry.updatePreferences(updates);

      if (!result.success) {
        console.error('[Telemetry] Failed to update preferences:', result.error);
        return false;
      }

      return true;
    } catch (error) {
      console.error('[Telemetry] Error updating preferences:', error);
      return false;
    }
  }
}

// Export singleton instance
const telemetryService = new TelemetryService();
export default telemetryService;

// Export named convenience functions
export const trackPhase = (phase: string, metadata?: Record<string, any>) => 
  telemetryService.trackPhase(phase, metadata);

export const trackError = (phase: string, errorMessage: string, metadata?: Record<string, any>) => 
  telemetryService.trackError(phase, errorMessage, metadata);

export const track = (eventData: TelemetryEvent) => 
  telemetryService.track(eventData);
