/**
 * ========================================
 * UPDATE SETTINGS COMPONENT - REDESIGNED
 * ========================================
 * 
 * Professional update interface with:
 * - Download v{version} Now button
 * - Real-time download progress
 * - Restart UI after download completes
 * - Update history and preferences
 */

/// <reference path="../../vite-env.d.ts" />

import React, { useEffect, useState } from 'react';
import { RefreshCw, Download, CheckCircle2, AlertCircle, Info, RotateCw, ArrowDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';

// Type assertion helper
const getElectronAPI = () => (window as any).electronAPI;

// Types
interface UpdateInfo {
  version: string;
  releaseDate?: string;
  releaseNotes?: string;
  priority?: 'critical' | 'feature' | 'normal';
  isCritical?: boolean;
}

interface DownloadProgress {
  percent: number;
  transferred: number;
  total: number;
  bytesPerSecond: number;
}

type UpdateState = 'idle' | 'checking' | 'available' | 'downloading' | 'downloaded' | 'error';

export const UpdateSettings: React.FC = () => {
  const [updateState, setUpdateState] = useState<UpdateState>('idle');
  const [currentVersion, setCurrentVersion] = useState<string>('');
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [progress, setProgress] = useState<DownloadProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isNetworkError, setIsNetworkError] = useState(false);

  // ===================================
  // INITIALIZATION
  // ===================================

  useEffect(() => {
    loadCurrentVersion();
    setupEventListeners();
  }, []);

  const loadCurrentVersion = async () => {
    try {
      const electronAPI = getElectronAPI();
      if (!electronAPI?.system) return;

      const result = await electronAPI.system.getUpdateStatus();
      if (result.success && result.data?.currentVersion) {
        setCurrentVersion(result.data.currentVersion);
      }
    } catch (error) {
      console.error('Failed to load version:', error);
    }
  };

  const setupEventListeners = () => {
    const electronAPI = getElectronAPI();
    if (!electronAPI?.system) return;

    // Checking
    const unsubChecking = electronAPI.system.onUpdateChecking?.(() => {
      setUpdateState('checking');
      setError(null);
    });

    // Update available
    const unsubAvailable = electronAPI.system.onUpdateAvailable?.((info: UpdateInfo) => {
      console.log('[UpdateSettings] Update available:', info);
      setUpdateState('available');
      setUpdateInfo(info);
      setError(null);
    });

    // No update
    const unsubNotAvailable = electronAPI.system.onUpdateNotAvailable?.(() => {
      setUpdateState('idle');
      setError(null);
    });

    // Download progress
    const unsubProgress = electronAPI.system.onUpdateProgress?.((prog: DownloadProgress) => {
      setProgress(prog);
    });

    // Downloaded
    const unsubDownloaded = electronAPI.system.onUpdateDownloaded?.(() => {
      setUpdateState('downloaded');
      setProgress(null);
    });

    // Error
    const unsubError = electronAPI.system.onUpdateError?.((err: any) => {
      console.error('[UpdateSettings] Update error:', err);
      
      const errorMessage = typeof err === 'string' ? err : (err.message || 'An error occurred');
      const networkError = typeof err === 'object' && err.isNetworkError === true;
      
      setUpdateState('error');
      setError(networkError ? 'Unable to connect to update server. Please check your internet connection.' : errorMessage);
      setIsNetworkError(networkError);
    });

    return () => {
      unsubChecking?.();
      unsubAvailable?.();
      unsubNotAvailable?.();
      unsubProgress?.();
      unsubDownloaded?.();
      unsubError?.();
    };
  };

  // ===================================
  // ACTIONS
  // ===================================

  const handleCheckForUpdates = async () => {
    setUpdateState('checking');
    setError(null);

    try {
      await getElectronAPI().system.checkForUpdates();
    } catch (error) {
      console.error('[UpdateSettings] Check failed:', error);
      setError('Failed to check for updates');
      setUpdateState('error');
    }
  };

  const handleDownload = async () => {
    if (!updateInfo) return;

    setUpdateState('downloading');
    setError(null);

    try {
      const result = await getElectronAPI().system.downloadUpdate();
      if (!result?.success) {
        throw new Error(result?.error || 'Download failed');
      }
    } catch (error) {
      console.error('[UpdateSettings] Download failed:', error);
      setError(error instanceof Error ? error.message : 'Download failed');
      setUpdateState('error');
    }
  };

  const handleInstall = async () => {
    try {
      await getElectronAPI().system.installUpdate();
    } catch (error) {
      console.error('[UpdateSettings] Install failed:', error);
      setError('Failed to install update');
    }
  };

  // ===================================
  // HELPERS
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

  // ===================================
  // RENDER
  // ===================================

  if (!getElectronAPI()?.system) {
    return (
      <Alert>
        <Info className="h-4 w-4" />
        <AlertDescription>
          Updates are not available in web version
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <div className="space-y-6">
      {/* Current Version */}
      <div className="flex items-center justify-between p-4 rounded-lg border bg-card">
        <div>
          <p className="text-sm font-medium">Current Version</p>
          <p className="text-2xl font-semibold text-primary">{currentVersion || 'Loading...'}</p>
        </div>
        {updateState === 'idle' && (
          <Button
            onClick={handleCheckForUpdates}
            variant="outline"
            size="sm"
          >
            <RefreshCw className="w-4 h-4 mr-2" />
            Check for Updates
          </Button>
        )}
      </div>

      {/* Checking State */}
      {updateState === 'checking' && (
        <Alert>
          <RefreshCw className="h-4 w-4 animate-spin" />
          <AlertDescription>Checking for updates...</AlertDescription>
        </Alert>
      )}

      {/* Update Available */}
      {updateState === 'available' && updateInfo && (
        <div className="p-6 rounded-lg border-2 border-blue-500 bg-gradient-to-r from-blue-50 to-purple-50 dark:from-blue-950/30 dark:to-purple-950/30">
          <div className="flex items-start gap-4">
            <div className="p-3 rounded-full bg-blue-500 text-white">
              <ArrowDown className="w-6 h-6" />
            </div>
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-1">
                <h3 className="text-lg font-semibold">Update Available</h3>
                {updateInfo.isCritical && (
                  <Badge variant="destructive" className="animate-pulse">Critical</Badge>
                )}
              </div>
              <p className="text-sm text-muted-foreground mb-4">
                Version {updateInfo.version} is now available. Download and install to get the latest features and fixes.
              </p>
              <Button
                onClick={handleDownload}
                size="lg"
                className="bg-blue-600 hover:bg-blue-700"
              >
                <Download className="w-5 h-5 mr-2" />
                Download v{updateInfo.version} Now
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Downloading State */}
      {updateState === 'downloading' && progress && (
        <div className="p-6 rounded-lg border bg-card space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-semibold mb-1">Downloading Update</h3>
              <p className="text-sm text-muted-foreground">
                {formatBytes(progress.transferred)} / {formatBytes(progress.total)} • {formatSpeed(progress.bytesPerSecond)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-2xl font-bold text-primary">{Math.round(progress.percent)}%</p>
            </div>
          </div>
          <Progress value={progress.percent} className="h-2" />
          <p className="text-xs text-muted-foreground text-center">
            Please don't close the application while downloading...
          </p>
        </div>
      )}

      {/* Downloaded - Ready to Install */}
      {updateState === 'downloaded' && (
        <div className="p-6 rounded-lg border-2 border-green-500 bg-gradient-to-r from-green-50 to-emerald-50 dark:from-green-950/30 dark:to-emerald-950/30">
          <div className="flex items-start gap-4">
            <div className="p-3 rounded-full bg-green-500 text-white">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div className="flex-1">
              <h3 className="text-lg font-semibold mb-1">Update Downloaded!</h3>
              <p className="text-sm text-muted-foreground mb-4">
                The update has been downloaded successfully. Restart the application to complete the installation.
              </p>
              <Button
                onClick={handleInstall}
                size="lg"
                className="bg-green-600 hover:bg-green-700"
              >
                <RotateCw className="w-5 h-5 mr-2" />
                Restart and Install Now
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Error State */}
      {updateState === 'error' && error && (
        <Alert variant={isNetworkError ? "default" : "destructive"} className={isNetworkError ? "border-blue-200 bg-blue-50/50 dark:bg-blue-900/10 dark:border-blue-900/30" : ""}>
          {isNetworkError ? <Info className="h-4 w-4 text-blue-600" /> : <AlertCircle className="h-4 w-4" />}
          <AlertDescription className={isNetworkError ? "text-blue-700 dark:text-blue-300" : ""}>
            {error}
          </AlertDescription>
        </Alert>
      )}

      {/* Update Info */}
      {(updateState === 'idle' || updateState === 'available') && (
        <div className="space-y-2 text-xs text-muted-foreground">
          <p>• Updates are checked automatically every 6 hours</p>
          <p>• Critical security updates are downloaded automatically</p>
          <p>• You control when to install updates</p>
        </div>
      )}
    </div>
  );
};
