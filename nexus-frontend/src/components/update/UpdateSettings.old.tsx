/**
 * ========================================
 * UPDATE SETTINGS COMPONENT
 * ========================================
 * 
 * Provides user controls for auto-update preferences:
 * - Manual update check button
 * - Current version display
 * - Auto-download toggle
 * - Update preferences
 * - Last check timestamp
 */

/// <reference path="../../vite-env.d.ts" />

import React, { useEffect, useState } from 'react';
import { RefreshCw, Download, CheckCircle2, AlertCircle, Info } from 'lucide-react';

// ===================================
// TYPE HELPERS
// ===================================

// Type assertion helper for (window as any).electronAPI
const getElectronAPI = () => (window as any).electronAPI;

// ===================================
// TYPES & INTERFACES
// ===================================

interface UpdateStatus {
  currentVersion: string;
  autoDownload: boolean;
  autoInstallOnAppQuit: boolean;
  allowPrerelease: boolean;
  updateAvailable: boolean;
  updateDownloaded: boolean;
}

interface UpdatePreferences {
  autoDownload?: boolean;
  autoInstallOnAppQuit?: boolean;
  allowPrerelease?: boolean;
}

// ===================================
// COMPONENT
// ===================================

export const UpdateSettings: React.FC = () => {
  // State management
  const [status, setStatus] = useState<UpdateStatus | null>(null);
  const [checking, setChecking] = useState(false);
  const [lastCheck, setLastCheck] = useState<Date | null>(null);
  const [message, setMessage] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [loading, setLoading] = useState(true);

  // ===================================
  // INITIALIZATION
  // ===================================

  useEffect(() => {
    loadUpdateStatus();
  }, []);

  const loadUpdateStatus = async () => {
    try {
      const electronAPI = getElectronAPI();
      if (!electronAPI?.system) {
        setLoading(false);
        return;
      }

      const result = await electronAPI.system.getUpdateStatus();
      
      if (result.success) {
        setStatus(result.data);
      }
      
      setLoading(false);
    } catch (error) {
      console.error('Failed to load update status:', error);
      setLoading(false);
    }
  };

  // ===================================
  // ACTION HANDLERS
  // ===================================

  const handleCheckForUpdates = async () => {
    setChecking(true);
    setMessage(null);

    try {
      const result = await getElectronAPI().system.checkForUpdates();
      
      if (result.success) {
        setLastCheck(new Date());
        setMessage({
          type: 'info',
          text: 'Checking for updates... You will be notified if an update is available.'
        });
        
        // Clear message after 5 seconds
        setTimeout(() => setMessage(null), 5000);
      } else {
        throw new Error(result.error || 'Failed to check for updates');
      }
    } catch (error) {
      console.error('Update check failed:', error);
      setMessage({
        type: 'error',
        text: error instanceof Error ? error.message : 'Failed to check for updates'
      });
    } finally {
      setChecking(false);
    }
  };

  const handleToggleAutoDownload = async (enabled: boolean) => {
    try {
      const result = await getElectronAPI().system.setUpdatePreferences({
        autoDownload: enabled
      });

      if (result.success) {
        setStatus(prev => prev ? { ...prev, autoDownload: enabled } : null);
        setMessage({
          type: 'success',
          text: `Auto-download ${enabled ? 'enabled' : 'disabled'}`
        });
        setTimeout(() => setMessage(null), 3000);
      } else {
        throw new Error(result.error);
      }
    } catch (error) {
      console.error('Failed to update preferences:', error);
      setMessage({
        type: 'error',
        text: 'Failed to update preferences'
      });
    }
  };

  const handleToggleAutoInstall = async (enabled: boolean) => {
    try {
      const result = await getElectronAPI().system.setUpdatePreferences({
        autoInstallOnAppQuit: enabled
      });

      if (result.success) {
        setStatus(prev => prev ? { ...prev, autoInstallOnAppQuit: enabled } : null);
        setMessage({
          type: 'success',
          text: `Auto-install on quit ${enabled ? 'enabled' : 'disabled'}`
        });
        setTimeout(() => setMessage(null), 3000);
      } else {
        throw new Error(result.error);
      }
    } catch (error) {
      console.error('Failed to update preferences:', error);
      setMessage({
        type: 'error',
        text: 'Failed to update preferences'
      });
    }
  };

  // ===================================
  // HELPER FUNCTIONS
  // ===================================

  const formatLastCheck = (): string => {
    if (!lastCheck) return 'Never';
    
    const now = new Date();
    const diff = now.getTime() - lastCheck.getTime();
    const minutes = Math.floor(diff / 60000);
    
    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes} minute${minutes > 1 ? 's' : ''} ago`;
    
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours} hour${hours > 1 ? 's' : ''} ago`;
    
    const days = Math.floor(hours / 24);
    return `${days} day${days > 1 ? 's' : ''} ago`;
  };

  // ===================================
  // RENDER
  // ===================================

  if (!getElectronAPI()?.system) {
    return (
      <div className="p-6 bg-gray-50 dark:bg-gray-900 rounded-lg">
        <div className="flex items-center gap-2 text-gray-500 dark:text-gray-400">
          <Info className="w-5 h-5" />
          <p className="text-sm">Updates are not available in web version</p>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="p-6 bg-gray-50 dark:bg-gray-900 rounded-lg">
        <div className="flex items-center gap-3">
          <RefreshCw className="w-5 h-5 animate-spin text-blue-600" />
          <p className="text-sm text-gray-600 dark:text-gray-400">Loading update settings...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      {/* <div>
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-1">
          Software Updates
        </h3>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          Keep your app up-to-date with the latest features and security improvements
        </p>
      </div> */}

      {/* Status Message */}
      {message && (
        <div
          className={`p-4 rounded-lg flex items-start gap-3 ${
            message.type === 'success'
              ? 'bg-green-50 dark:bg-green-900/20 text-green-800 dark:text-green-300'
              : message.type === 'error'
              ? 'bg-red-50 dark:bg-red-900/20 text-red-800 dark:text-red-300'
              : 'bg-blue-50 dark:bg-blue-900/20 text-blue-800 dark:text-blue-300'
          }`}
        >
          {message.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 flex-shrink-0 mt-0.5" />
          ) : message.type === 'error' ? (
            <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
          ) : (
            <Info className="w-5 h-5 flex-shrink-0 mt-0.5" />
          )}
          <p className="text-sm">{message.text}</p>
        </div>
      )}

      {/* Current Version */}
      <div className="p-4 bg-gray-50 dark:bg-gray-800 rounded-lg">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Current Version
            </p>
            <p className="text-2xl font-bold text-gray-900 dark:text-white">
              {status?.currentVersion || '1.1.0'}
            </p>
          </div>
          
          {status?.updateDownloaded && (
            <div className="flex items-center gap-2 text-green-600 dark:text-green-400">
              <Download className="w-5 h-5" />
              <span className="text-sm font-medium">Update Ready</span>
            </div>
          )}
          
          {status?.updateAvailable && !status?.updateDownloaded && (
            <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400">
              <Download className="w-5 h-5" />
              <span className="text-sm font-medium">Update Available</span>
            </div>
          )}
        </div>
      </div>

      {/* Manual Check Button */}
      <div className="space-y-2">
        <button
          onClick={handleCheckForUpdates}
          disabled={checking}
          className="w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed text-white px-6 py-3 rounded-lg font-medium transition-colors"
        >
          <RefreshCw className={`w-5 h-5 ${checking ? 'animate-spin' : ''}`} />
          {checking ? 'Checking for Updates...' : 'Check for Updates'}
        </button>
        
        <p className="text-xs text-center text-gray-500 dark:text-gray-400">
          Last checked: {formatLastCheck()}
        </p>
      </div>

      {/* Info Box */}
      <div className="p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
        <div className="flex items-start gap-3">
          <Info className="w-5 h-5 text-blue-600 dark:text-blue-400 flex-shrink-0 mt-0.5" />
          <div className="text-sm text-blue-800 dark:text-blue-300">
            <p className="font-medium mb-1">How Updates Work</p>
            <ul className="list-disc list-inside space-y-1 text-xs">
              <li>App checks for updates automatically every 6 hours</li>
              <li>Updates download in background without interrupting work</li>
              <li>You choose when to install (restart now or later)</li>
              <li>Updates are verified and secure from official sources</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};

export default UpdateSettings;
