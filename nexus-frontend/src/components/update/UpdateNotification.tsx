/**
 * ========================================
 * UPDATE NOTIFICATION COMPONENT
 * ========================================
 * 
 * Professional auto-update UI with multiple states:
 * - Update available (toast notification)
 * - Downloading progress
 * - Ready to install (modal)
 * - Error handling
 */

/// <reference path="../../vite-env.d.ts" />

import React, { useEffect, useState } from 'react';
import { X, Download, RefreshCw, AlertCircle, CheckCircle2, Info } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

// ===================================
// TYPE HELPERS
// ===================================

// Type assertion helper for (window as any).electronAPI
const getElectronAPI = () => (window as any).electronAPI;

// ===================================
// TYPES & INTERFACES
// ===================================

interface UpdateInfo {
  version: string;
  releaseDate?: string;
  releaseNotes?: string;
  priority?: 'critical' | 'feature' | 'normal';
  isCritical?: boolean;
  files?: Array<{
    url: string;
    size: number;
  }>;
}

interface DownloadProgress {
  percent: number;
  transferred: number;
  total: number;
  bytesPerSecond: number;
}

type UpdateState =
  | 'idle'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'downloaded'
  | 'error';

// ===================================
// COMPONENT
// ===================================

export const UpdateNotification: React.FC = () => {
  // State management
  const [updateState, setUpdateState] = useState<UpdateState>('idle');
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [progress, setProgress] = useState<DownloadProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isNetworkError, setIsNetworkError] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [showModal, setShowModal] = useState(false);

  // ===================================
  // ELECTRON IPC LISTENERS
  // ===================================

  useEffect(() => {
    // Check if we're in Electron environment
    const electronAPI = getElectronAPI();
    if (!electronAPI?.system) {
      console.warn('[UpdateNotification] Not running in Electron environment');
      return;
    }

    console.log('[UpdateNotification] Setting up update listeners...');

    // Listen for checking state
    const unsubscribeChecking = electronAPI.system.onUpdateChecking?.(() => {
      console.log('[UpdateNotification] Checking for updates...');
      setUpdateState('checking');
    });

    // Listen for update available
    const unsubscribeAvailable = electronAPI.system.onUpdateAvailable((info: UpdateInfo) => {
      console.log('[UpdateNotification] Update available:', info);
      setUpdateState('available');
      setUpdateInfo(info);
      setDismissed(false);
      setError(null);
    });

    // Listen for no update available
    const unsubscribeNotAvailable = electronAPI.system.onUpdateNotAvailable?.((info: any) => {
      console.log('[UpdateNotification] No update available', info);
      setUpdateState('idle');
    });

    // Listen for download progress
    const unsubscribeProgress = electronAPI.system.onUpdateProgress((prog: DownloadProgress) => {
      console.log('[UpdateNotification] Download progress:', prog.percent.toFixed(2) + '%');
      setUpdateState('downloading');
      setProgress(prog);
    });

    // Listen for update downloaded
    const unsubscribeDownloaded = electronAPI.system.onUpdateDownloaded((info: UpdateInfo) => {
      console.log('[UpdateNotification] Update downloaded:', info);
      setUpdateState('downloaded');
      setShowModal(true); // Show prominent modal
    });

    // Listen for errors
    const unsubscribeError = electronAPI.system.onUpdateError?.((err: any) => {
      console.error('[UpdateNotification] Update error:', err);
      
      // Handle both string and object error formats
      const errorMessage = typeof err === 'string' ? err : (err.message || 'An error occurred during update');
      const networkError = typeof err === 'object' && err.isNetworkError === true;
      
      setError(errorMessage);
      setIsNetworkError(networkError);
      setUpdateState('error');
      
      // Auto-dismiss errors after 10 seconds (network errors disappear faster)
      setTimeout(() => setDismissed(true), networkError ? 5000 : 10000);
    });

    // Listen for rate limiting
    const unsubscribeRateLimited = electronAPI.system.onUpdateRateLimited?.((data: any) => {
      console.warn('[UpdateNotification] Update check rate limited:', data);
      setError(`Please wait ${data.waitMinutes} minutes before checking again`);
      setUpdateState('error');
      setTimeout(() => setDismissed(true), 5000);
    });

    // Cleanup listeners on unmount
    return () => {
      if (unsubscribeChecking) unsubscribeChecking();
      if (unsubscribeAvailable) unsubscribeAvailable();
      if (unsubscribeNotAvailable) unsubscribeNotAvailable();
      if (unsubscribeProgress) unsubscribeProgress();
      if (unsubscribeDownloaded) unsubscribeDownloaded();
      if (unsubscribeError) unsubscribeError();
      if (unsubscribeRateLimited) unsubscribeRateLimited();
    };
  }, []);

  // ===================================
  // ACTION HANDLERS
  // ===================================

  const handleDownload = async () => {
    try {
      console.log('[UpdateNotification] Starting download...');
      setUpdateState('downloading');
      setError(null);
      
      // Trigger download via IPC
      const result = await getElectronAPI().system.downloadUpdate();
      
      if (!result?.success) {
        throw new Error(result?.error || 'Download failed');
      }
    } catch (err) {
      console.error('[UpdateNotification] Download error:', err);
      setError(err instanceof Error ? err.message : 'Failed to download update');
      setUpdateState('error');
    }
  };

  const handleInstallNow = async () => {
    try {
      console.log('[UpdateNotification] Installing update...');
      
      // Trigger install and restart
      await getElectronAPI().system.installUpdate();
      
      // App will quit and restart automatically
    } catch (err) {
      console.error('[UpdateNotification] Install error:', err);
      setError(err instanceof Error ? err.message : 'Failed to install update');
      setUpdateState('error');
    }
  };

  const handleInstallLater = () => {
    console.log('[UpdateNotification] User chose to install later');
    setShowModal(false);
    setDismissed(true);
    
    // Update will install automatically when app closes
    // Show a subtle reminder in settings/about
  };

  const handleDismiss = () => {
    console.log('[UpdateNotification] User dismissed notification');
    setDismissed(true);
    
    // Set reminder to show again after 6 hours
    setTimeout(() => {
      if (updateState === 'available') {
        setDismissed(false);
      }
    }, 6 * 60 * 60 * 1000); // 6 hours
  };

  const handleRetry = async () => {
    console.log('[UpdateNotification] Retrying update check...');
    setError(null);
    setUpdateState('checking');
    
    try {
      await getElectronAPI().system.checkForUpdates();
    } catch (err) {
      console.error('[UpdateNotification] Retry failed:', err);
      setError('Failed to check for updates. Please try again later.');
      setUpdateState('error');
    }
  };

  // ===================================
  // HELPER FUNCTIONS
  // ===================================

  const formatBytes = (bytes: number): string => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
  };

  const formatSpeed = (bytesPerSecond: number): string => {
    return formatBytes(bytesPerSecond) + '/s';
  };

  const formatTime = (seconds: number): string => {
    if (seconds < 60) return `${Math.round(seconds)}s`;
    const minutes = Math.floor(seconds / 60);
    const secs = Math.round(seconds % 60);
    return `${minutes}m ${secs}s`;
  };

  // Calculate estimated time remaining
  const getTimeRemaining = (): string => {
    if (!progress || progress.bytesPerSecond === 0) return 'Calculating...';
    const remaining = (progress.total - progress.transferred) / progress.bytesPerSecond;
    return formatTime(remaining);
  };

  // ===================================
  // RENDER HELPERS
  // ===================================

  // Don't show anything if dismissed or idle
  if (dismissed || updateState === 'idle') {
    return null;
  }

  // ===================================
  // STATE 1: CHECKING FOR UPDATES
  // ===================================

  if (updateState === 'checking') {
    return (
      <div className="fixed top-20 right-4 z-50 bg-blue-600 text-white rounded-lg shadow-2xl p-4 max-w-sm animate-in slide-in-from-top-5">
        <div className="flex items-center gap-3">
          <RefreshCw className="w-5 h-5 animate-spin" />
          <span className="text-sm font-medium">Checking for updates...</span>
        </div>
      </div>
    );
  }

  // ===================================
  // STATE 2: UPDATE AVAILABLE
  // ===================================

  if (updateState === 'available' && updateInfo && !dismissed) {
    const isCritical = updateInfo.isCritical || updateInfo.priority === 'critical';
    
    return (
      <AnimatePresence>
        <motion.div
          initial={{ opacity: 0, x: 300 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 300 }}
          transition={{ duration: 0.3 }}
          className={`fixed top-20 right-4 z-50 rounded-lg shadow-2xl p-5 max-w-md border-2 ${
            isCritical
              ? 'bg-red-50 dark:bg-red-900/20 border-red-500 dark:border-red-600'
              : 'bg-white dark:bg-gray-800 border-blue-500 dark:border-blue-600'
          }`}
        >
          <div className="flex items-start gap-3">
            {isCritical ? (
              <AlertCircle className="w-6 h-6 mt-0.5 flex-shrink-0 animate-pulse text-red-600 dark:text-red-400" />
            ) : (
              <Info className="w-6 h-6 mt-0.5 flex-shrink-0 text-blue-600 dark:text-blue-400" />
            )}
            
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <h3 className={`font-semibold text-lg ${
                  isCritical 
                    ? 'text-red-900 dark:text-red-100' 
                    : 'text-gray-900 dark:text-white'
                }`}>
                  {isCritical ? '🚨 Critical Update Available' : 'Update Available'}
                </h3>
                {updateInfo.priority && (
                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                    isCritical 
                      ? 'bg-red-600 text-red-50 dark:bg-red-700 dark:text-red-100' 
                      : updateInfo.priority === 'feature'
                      ? 'bg-blue-600 text-blue-50 dark:bg-blue-700 dark:text-blue-100'
                      : 'bg-gray-600 text-gray-50 dark:bg-gray-700 dark:text-gray-100'
                  }`}>
                    {updateInfo.priority.toUpperCase()}
                  </span>
                )}
              </div>
              
              <p className={`text-sm mb-3 ${
                isCritical
                  ? 'text-red-800 dark:text-red-200'
                  : 'text-gray-700 dark:text-gray-300'
              }`}>
                {isCritical 
                  ? `Critical security update ${updateInfo.version} requires immediate installation.`
                  : `Version ${updateInfo.version} is now available. Click to download.`
                }
              </p>

              {updateInfo.releaseNotes && (
                <div className={`text-xs mb-3 rounded p-2 max-h-24 overflow-y-auto ${
                  isCritical
                    ? 'bg-red-100 dark:bg-red-950/50 text-red-800 dark:text-red-200'
                    : 'bg-blue-50 dark:bg-blue-950/50 text-gray-700 dark:text-gray-300'
                }`}>
                  <p className="font-medium mb-1">What's new:</p>
                  <p className="whitespace-pre-line">{updateInfo.releaseNotes}</p>
                </div>
              )}

              <div className="flex gap-2 mt-3">
                <button
                  onClick={handleDownload}
                  className={`flex-1 px-4 py-2 rounded-md text-sm font-medium transition-colors flex items-center justify-center gap-2 ${
                    isCritical
                      ? 'bg-red-600 text-white hover:bg-red-700 dark:bg-red-600 dark:hover:bg-red-700'
                      : 'bg-blue-600 text-white hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-700'
                  }`}
                >
                  <Download className="w-4 h-4" />
                  {isCritical ? 'Download Now' : 'Download Update'}
                </button>
                {!isCritical && (
                  <button
                    onClick={handleDismiss}
                    className="px-4 py-2 rounded-md text-sm font-medium bg-gray-200 hover:bg-gray-300 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-800 dark:text-gray-200 transition-colors"
                  >
                    Later
                  </button>
                )}
              </div>
            </div>

            <button
              onClick={handleDismiss}
              className="text-gray-400 hover:text-gray-600 dark:text-gray-500 dark:hover:text-gray-300 transition-colors flex-shrink-0"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </motion.div>
      </AnimatePresence>
    );
  }

  // ===================================
  // STATE 3: DOWNLOADING UPDATE
  // ===================================

  if (updateState === 'downloading' && progress) {
    return (
      <AnimatePresence>
        <motion.div
          initial={{ opacity: 0, x: 300 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 300 }}
          transition={{ duration: 0.3 }}
          className="fixed top-20 right-4 z-50 bg-white dark:bg-gray-800 rounded-lg shadow-2xl p-5 max-w-md border border-gray-200 dark:border-gray-700"
        >
          <div className="flex items-start gap-3">
            <Download className="w-6 h-6 text-blue-600 mt-0.5 animate-pulse flex-shrink-0" />
            
            <div className="flex-1 min-w-0">
              <h3 className="font-semibold text-gray-900 dark:text-white mb-1">
                Downloading Update
              </h3>
              <p className="text-sm text-gray-600 dark:text-gray-400 mb-3">
                Version {updateInfo?.version}
              </p>

              {/* Progress Bar */}
              <div className="mb-3">
                <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2 mb-2">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${progress.percent}%` }}
                    transition={{ duration: 0.3 }}
                    className="bg-blue-600 h-2 rounded-full"
                  />
                </div>
                
                <div className="flex justify-between text-xs text-gray-600 dark:text-gray-400">
                  <span>{progress.percent.toFixed(1)}%</span>
                  <span>{formatBytes(progress.transferred)} / {formatBytes(progress.total)}</span>
                </div>
              </div>

              {/* Download Stats */}
              <div className="text-xs text-gray-500 dark:text-gray-400 space-y-1">
                <div className="flex justify-between">
                  <span>Speed:</span>
                  <span className="font-medium">{formatSpeed(progress.bytesPerSecond)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Time remaining:</span>
                  <span className="font-medium">{getTimeRemaining()}</span>
                </div>
              </div>
            </div>

            <button
              onClick={() => setDismissed(true)}
              className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors flex-shrink-0"
              aria-label="Minimize"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </motion.div>
      </AnimatePresence>
    );
  }

  // ===================================
  // STATE 4: UPDATE DOWNLOADED (MODAL)
  // ===================================

  if (updateState === 'downloaded' && showModal) {
    return (
      <AnimatePresence>
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
        >
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.9, opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl p-6 max-w-md w-full"
          >
            <div className="flex flex-col items-center text-center">
              <div className="w-16 h-16 bg-green-100 dark:bg-green-900/30 rounded-full flex items-center justify-center mb-4">
                <CheckCircle2 className="w-10 h-10 text-green-600 dark:text-green-400" />
              </div>

              <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">
                Update Downloaded Successfully ✅
              </h2>
              
              <p className="text-gray-600 dark:text-gray-400 mb-6">
                Version {updateInfo?.version} is ready to install.
                <br />
                <span className="font-medium">The app will restart</span> to apply the update.
                <br />
                <span className="text-sm text-gray-500">(This takes only a few seconds)</span>
              </p>

              <div className="flex flex-col gap-3 w-full">
                <button
                  onClick={handleInstallNow}
                  className="w-full bg-blue-600 hover:bg-blue-700 text-white px-6 py-3 rounded-lg font-medium transition-colors flex items-center justify-center gap-2"
                >
                  <RefreshCw className="w-5 h-5" />
                  Restart & Update Now
                </button>
                
                <button
                  onClick={handleInstallLater}
                  className="w-full bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-900 dark:text-white px-6 py-3 rounded-lg font-medium transition-colors"
                >
                  I'll Restart Later
                </button>
              </div>

              <p className="text-xs text-gray-500 dark:text-gray-400 mt-4">
                💡 Update will auto-install when you close the app
              </p>
            </div>
          </motion.div>
        </motion.div>
      </AnimatePresence>
    );
  }

  // ===================================
  // STATE 5: ERROR
  // ===================================

  if (updateState === 'error' && !dismissed) {
    return (
      <AnimatePresence>
        <motion.div
          initial={{ opacity: 0, x: 300 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 300 }}
          transition={{ duration: 0.3 }}
          className={`fixed top-24 right-4 z-50 rounded-lg shadow-2xl p-5 max-w-md ${
            isNetworkError 
              ? 'bg-blue-600/90 backdrop-blur-md text-white border border-blue-400/30' 
              : 'bg-red-600 text-white'
          }`}
        >
          <div className="flex items-start gap-3">
            {isNetworkError ? (
              <Info className="w-6 h-6 mt-0.5 flex-shrink-0" />
            ) : (
              <AlertCircle className="w-6 h-6 mt-0.5 flex-shrink-0" />
            )}
            
            <div className="flex-1 min-w-0">
              <h3 className="font-semibold mb-1">
                {isNetworkError ? 'Offline Mode' : 'Update Failed'}
              </h3>
              <p className={`text-sm mb-3 ${isNetworkError ? 'text-blue-50' : 'text-red-100'}`}>
                {isNetworkError 
                  ? 'We couldn\'t check for updates because you are offline. We\'ll try again once you\'re connected.' 
                  : (error || 'An error occurred while updating')}
              </p>

              <div className="flex gap-2">
                {!isNetworkError && (
                  <button
                    onClick={handleRetry}
                    className="flex-1 bg-white text-red-600 px-4 py-2 rounded-md text-sm font-medium hover:bg-red-50 transition-colors"
                  >
                    Retry
                  </button>
                )}
                <button
                  onClick={() => setDismissed(true)}
                  className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                    isNetworkError 
                      ? 'bg-blue-700 hover:bg-blue-800 flex-1' 
                      : 'bg-red-700 hover:bg-red-800'
                  }`}
                >
                  {isNetworkError ? 'I Understand' : 'Dismiss'}
                </button>
              </div>
            </div>

            <button
              onClick={() => setDismissed(true)}
              className={`${isNetworkError ? 'text-blue-200 hover:text-white' : 'text-red-200 hover:text-white'} transition-colors flex-shrink-0`}
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </motion.div>
      </AnimatePresence>
    );
  }

  return null;
};

export default UpdateNotification;
