/**
 * ========================================
 * TELEMETRY SERVICE
 * ========================================
 * 
 * Centralized service for tracking user events, phases, errors, and preferences.
 * All telemetry data is stored locally in user_profile.preferences.tracks array.
 * 
 * Features:
 * - Phase tracking (onboarding, payment, model setup, first chat)
 * - Error logging
 * - Auto-trimming (max 20 pending events)
 * - Sync status management (s: 0 = pending, s: 1 = synced)
 * 
 * Architecture:
 * Frontend → IPC → TelemetryService → UserProfileRepository → SQLite
 */

import { UserProfileRepository } from '../database/repositories/UserProfileRepository';

export interface TelemetryEvent {
  phase: string;          // e.g., 'model_setup', 'payment', 'first_chat'
  step?: string;          // e.g., 'ollama_check', 'stripe_redirect'
  status: 'success' | 'failed' | 'in_progress' | 'skipped';
  error?: string | null;
  metadata?: Record<string, any>;
  ts: number;             // Timestamp (Date.now())
  s: 0 | 1;               // Sync status: 0 = pending, 1 = synced
}

export interface PreferencesWithTelemetry {
  // User preferences (existing)
  [key: string]: any;
  
  // Global sync metadata
  global_ts?: number;     // Last global preference change timestamp
  global_s?: 0 | 1;       // Global sync status
  
  // Telemetry tracks
  tracks?: TelemetryEvent[];
}

const MAX_PENDING_TRACKS = 20; // Maximum tracks to keep before auto-trim

/**
 * Centralized Telemetry Service
 */
export class TelemetryService {
  private static instance: TelemetryService;
  private userProfileRepo: UserProfileRepository;

  private constructor() {
    this.userProfileRepo = new UserProfileRepository();
  }

  static getInstance(): TelemetryService {
    if (!this.instance) {
      this.instance = new TelemetryService();
    }
    return this.instance;
  }

  /**
   * Track a telemetry event
   * Appends event to tracks array and marks global_s as 0 (needs sync)
   */
  trackEvent(event: Omit<TelemetryEvent, 'ts' | 's'>): void {
    try {
      console.log('[TelemetryService] � trackEvent() called with:', event);

      // Get current preferences
      const preferences = this.userProfileRepo.getPreferences() as PreferencesWithTelemetry;
      console.log('[TelemetryService] 📖 Current preferences fetched:', preferences);

      // MANDATORY CREATION: Since tracks don't exist by default in the schema
      if (!preferences.tracks || !Array.isArray(preferences.tracks)) {
        console.log('[TelemetryService] ✨ TRACKS ARRAY NOT FOUND - Creating NEW telemetry structure');
        preferences.tracks = [];
      } else {
        console.log(`[TelemetryService] 📁 Found existing tracks: ${preferences.tracks.length} events`);
      }

      // Create full event with timestamp and sync status
      const fullEvent: TelemetryEvent = {
        ...event,
        ts: Date.now(),
        s: 0 // Pending sync
      };

      // Append to tracks array
      preferences.tracks.push(fullEvent);
      console.log('[TelemetryService] ➕ Event added to array. New total:', preferences.tracks.length);

      // Update global sync metadata (This must also be manually initialized)
      preferences.global_ts = Date.now();
      preferences.global_s = 0; 

      // Save back to DB
      console.log('[TelemetryService] 💾 Saving preferences with telemetry to DB...');
      this.userProfileRepo.updatePreferences(preferences);
      
      // Secondary Verification
      const verification = this.userProfileRepo.getPreferences() as PreferencesWithTelemetry;
      if (verification && verification.tracks) {
        console.log('✅ TELEMETRY PERSISTED. Count in DB:', verification.tracks.length);
      } else {
        console.error('❌ TELEMETRY PERSISTENCE FAILED after save attempt!');
      }

      // Auto-trim if too many pending events
      if (preferences.tracks.length > MAX_PENDING_TRACKS) {
        console.log(`[TelemetryService] ⚠️ Tracks exceeded ${MAX_PENDING_TRACKS}, trimming synced events...`);
        preferences.tracks = this.trimSyncedTracks(preferences.tracks);
      }

      // Save back to DB
      console.log('[TelemetryService] 💾 Calling updatePreferences()...');
      
      // Perform a fresh read-merge-write to prevent overwriting other preference changes
      const latestPrefs = this.userProfileRepo.getPreferences() as PreferencesWithTelemetry;
      
      // Merge our tracks and sync metadata into the latest preferences
      const mergedPrefs: PreferencesWithTelemetry = {
        ...latestPrefs,
        ...preferences, // This contains our new tracks and updated global_s
        tracks: preferences.tracks, // Ensure we use our updated tracks array
        global_s: 0,
        global_ts: Date.now()
      };

      this.userProfileRepo.updatePreferences(mergedPrefs);
      console.log('[TelemetryService] ✅ updatePreferences() completed');

      // Verify it was saved
      const verifyPrefs = this.userProfileRepo.getPreferences() as PreferencesWithTelemetry;
      console.log('[TelemetryService] ✔️ Verification - tracks in DB:', verifyPrefs.tracks?.length || 0);
      if (verifyPrefs.tracks && verifyPrefs.tracks.length > 0) {
        console.log('[TelemetryService] 📍 Last track phase:', verifyPrefs.tracks[verifyPrefs.tracks.length - 1].phase);
      } else {
        console.error('[TelemetryService] 🔥 CRITICAL: Tracks missing immediately after save!');
      }

      console.log('[TelemetryService] ✅ Event tracked successfully. Total tracks:', preferences.tracks.length);
    } catch (error) {
      console.error('[TelemetryService] ❌ Failed to track event:', error);
    }
  }

  /**
   * Track phase completion
   * Convenience method for onboarding/phase tracking
   */
  trackPhaseCompletion(phase: string, metadata?: Record<string, any>): void {
    this.trackEvent({
      phase,
      status: 'success',
      metadata
    });
  }

  /**
   * Track error
   * Convenience method for error logging
   */
  trackError(phase: string, errorMessage: string, metadata?: Record<string, any>): void {
    this.trackEvent({
      phase,
      status: 'failed',
      error: errorMessage,
      metadata
    });
  }

  /**
   * Get all pending tracks (s: 0)
   */
  getPendingTracks(): TelemetryEvent[] {
    try {
      const preferences = this.userProfileRepo.getPreferences() as PreferencesWithTelemetry;
      return (preferences.tracks || []).filter(t => t.s === 0);
    } catch (error) {
      console.error('[TelemetryService] Failed to get pending tracks:', error);
      return [];
    }
  }

  /**
   * Get all tracks (for debugging/admin)
   */
  getAllTracks(): TelemetryEvent[] {
    try {
      const preferences = this.userProfileRepo.getPreferences() as PreferencesWithTelemetry;
      return preferences.tracks || [];
    } catch (error) {
      console.error('[TelemetryService] Failed to get all tracks:', error);
      return [];
    }
  }

  /**
   * Mark tracks as synced
   * Called after successful cloud sync
   */
  markTracksAsSynced(trackTimestamps: number[]): void {
    try {
      console.log('[TelemetryService] 🔄 Marking tracks as synced:', trackTimestamps.length);

      const preferences = this.userProfileRepo.getPreferences() as PreferencesWithTelemetry;
      
      if (!preferences.tracks) return;

      // Update sync status for matching timestamps
      preferences.tracks = preferences.tracks.map(track => {
        if (trackTimestamps.includes(track.ts)) {
          return { ...track, s: 1 };
        }
        return track;
      });

      // Check if all tracks are synced
      const allSynced = preferences.tracks.every(t => t.s === 1);
      if (allSynced) {
        preferences.global_s = 1; // Everything synced
      }

      this.userProfileRepo.updatePreferences(preferences);

      console.log('[TelemetryService] ✅ Tracks marked as synced');
    } catch (error) {
      console.error('[TelemetryService] Failed to mark tracks as synced:', error);
    }
  }

  /**
   * Clear synced tracks
   * Removes tracks with s: 1 to keep DB compact
   */
  clearSyncedTracks(): void {
    try {
      console.log('[TelemetryService] 🗑️ Clearing synced tracks...');

      const preferences = this.userProfileRepo.getPreferences() as PreferencesWithTelemetry;
      
      if (!preferences.tracks) return;

      const beforeCount = preferences.tracks.length;
      preferences.tracks = preferences.tracks.filter(t => t.s === 0);
      const afterCount = preferences.tracks.length;

      this.userProfileRepo.updatePreferences(preferences);

      console.log(`[TelemetryService] ✅ Cleared ${beforeCount - afterCount} synced tracks. Remaining: ${afterCount}`);
    } catch (error) {
      console.error('[TelemetryService] Failed to clear synced tracks:', error);
    }
  }

  /**
   * Mark all tracks and global status as synced
   * Called after full telemetry payload is accepted by server
   */
  markAllAsSynced(): void {
    try {
      console.log('[TelemetryService] 🔄 Marking all telemetry as synced');

      const preferences = this.userProfileRepo.getPreferences() as PreferencesWithTelemetry;
      
      if (preferences.tracks) {
        preferences.tracks = preferences.tracks.map(t => ({ ...t, s: 1 }));
      }
      
      preferences.global_s = 1;

      this.userProfileRepo.updatePreferences(preferences);

      console.log('[TelemetryService] ✅ All telemetry marked as synced');
    } catch (error) {
      console.error('[TelemetryService] Failed to mark all as synced:', error);
    }
  }

  /**
   * Update global preferences (non-telemetry)
   * Marks global_s as 0 to trigger sync
   */
  updateGlobalPreferences(updates: Record<string, any>): void {
    try {
      console.log('[TelemetryService] 🔧 Updating global preferences');

      const preferences = this.userProfileRepo.getPreferences() as PreferencesWithTelemetry;

      // Merge updates (but preserve tracks)
      const updatedPreferences = {
        ...preferences,
        ...updates,
        tracks: preferences.tracks || [], // Don't overwrite tracks
        global_ts: Date.now(),
        global_s: 0 // Mark as needs sync
      };

      this.userProfileRepo.updatePreferences(updatedPreferences);

      console.log('[TelemetryService] ✅ Global preferences updated');
    } catch (error) {
      console.error('[TelemetryService] Failed to update global preferences:', error);
    }
  }

  /**
   * Check if sync is needed
   */
  needsSync(): boolean {
    try {
      const preferences = this.userProfileRepo.getPreferences() as PreferencesWithTelemetry;
      
      // Needs sync if global_s is 0 or any track has s: 0
      return preferences.global_s === 0 || (preferences.tracks || []).some(t => t.s === 0);
    } catch (error) {
      console.error('[TelemetryService] Failed to check sync status:', error);
      return false;
    }
  }

  /**
   * Get sync summary for debugging
   */
  getSyncSummary(): { total: number; pending: number; synced: number; needsSync: boolean } {
    try {
      const preferences = this.userProfileRepo.getPreferences() as PreferencesWithTelemetry;
      const tracks = preferences.tracks || [];
      
      return {
        total: tracks.length,
        pending: tracks.filter(t => t.s === 0).length,
        synced: tracks.filter(t => t.s === 1).length,
        needsSync: this.needsSync()
      };
    } catch (error) {
      console.error('[TelemetryService] Failed to get sync summary:', error);
      return { total: 0, pending: 0, synced: 0, needsSync: false };
    }
  }

  /**
   * Private: Trim synced tracks to keep only recent ones
   */
  private trimSyncedTracks(tracks: TelemetryEvent[]): TelemetryEvent[] {
    // Keep all pending (s: 0) tracks
    const pendingTracks = tracks.filter(t => t.s === 0);
    
    // Keep only last 5 synced tracks for reference
    const syncedTracks = tracks
      .filter(t => t.s === 1)
      .sort((a, b) => b.ts - a.ts) // Most recent first
      .slice(0, 5);
    
    return [...pendingTracks, ...syncedTracks];
  }
}

export default TelemetryService;
