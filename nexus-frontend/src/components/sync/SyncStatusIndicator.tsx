import React, { useState, useEffect } from 'react';
import { Wifi, WifiOff, RefreshCw, CheckCircle, XCircle, Clock, Database } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

interface SyncStatus {
  isOnline: boolean;
  lastSync: number;
  lastSyncAt?: number | null;
  lastSyncStatus?: string | null;
  lastSyncDuration?: number | null;
  itemsSynced?: number;
  itemsFailed?: number;
  versions?: any;
  pendingOperations: number;
  syncInProgress: boolean;
}

interface SyncStatusIndicatorProps {
  className?: string;
  showDetails?: boolean;
}

const SyncStatusIndicator: React.FC<SyncStatusIndicatorProps> = ({ 
  className = '', 
  showDetails = false 
}) => {
  const [syncStatus, setSyncStatus] = useState<SyncStatus | null>(null);
  const [loading, setLoading] = useState(false);

  // Fetch sync status
  const fetchSyncStatus = async () => {
    try {
      if ((window as any).electronAPI) {
        const result = await (window as any).electronAPI.sync.status();
        if (result.success) {
          setSyncStatus(result.data);
        }
      }
    } catch (error) {
      console.error('Failed to fetch sync status:', error);
    }
  };

  // Manual sync trigger
  const triggerSync = async () => {
    try {
      // Check if online first
      if (syncStatus && !syncStatus.isOnline) {
        alert('You must be online to sync data');
        return;
      }

      setLoading(true);
      if ((window as any).electronAPI) {
        // First check if user is logged in
        const authCheck = await (window as any).electronAPI.auth.getCurrentUser();
        if (!authCheck.success || !authCheck.data) {
          console.warn('User not logged in, cannot sync');
          alert('Please login first to sync data');
          return;
        }

        console.log('Triggering sync for user:', authCheck.data.email);
        const result = await (window as any).electronAPI.sync.start();
        if (result.success) {
          console.log('Sync completed:', result.data);
          
          // Show appropriate message based on result
          if (result.data?.noUpdates) {
            console.log('Already in sync - no updates available');
          }
          
          // Refresh status after sync
          setTimeout(fetchSyncStatus, 1000);
        } else {
          console.error('Sync failed:', result.error);
          
          // Check if re-authentication is required
          if (result.requiresReauth) {
            alert(`${result.error}\n\nRedirecting to login...`);
            // Clear local auth data
            localStorage.removeItem('authToken');
            localStorage.removeItem('authProfile');
            // Redirect to login
            window.location.href = '/auth/login';
          } else {
            alert(`Sync failed: ${result.error}`);
          }
        }
      }
    } catch (error) {
      console.error('Failed to trigger sync:', error);
      alert(`Sync error: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  // Format timestamp
  const formatTimestamp = (timestamp: number | null | undefined): string => {
    if (!timestamp) return 'Never';
    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString();
  };

  // Format duration
  const formatDuration = (durationMs: number | null | undefined): string => {
    if (!durationMs) return 'N/A';
    if (durationMs < 1000) return `${durationMs}ms`;
    const seconds = Math.floor(durationMs / 1000);
    if (seconds < 60) return `${seconds}s`;
    const minutes = Math.floor(seconds / 60);
    return `${minutes}m ${seconds % 60}s`;
  };

  // Get status icon and color
  const getStatusIcon = () => {
    if (!syncStatus) return <Clock className="w-4 h-4 text-gray-400" />;
    
    if (syncStatus.syncInProgress || loading) {
      return <RefreshCw className="w-4 h-4 text-blue-500 animate-spin" />;
    }
    
    if (!syncStatus.isOnline) {
      return <WifiOff className="w-4 h-4 text-red-500" />;
    }
    
    // Prioritize failed status
    if (syncStatus.lastSyncStatus === 'failed') {
      return <XCircle className="w-4 h-4 text-red-500" />;
    }
    
    if (syncStatus.lastSyncStatus === 'completed') {
      return <CheckCircle className="w-4 h-4 text-green-500" />;
    }
    
    return <Wifi className="w-4 h-4 text-green-500" />;
  };

  // Get status text
  const getStatusText = (): string => {
    if (!syncStatus) return 'Loading...';
    
    if (syncStatus.syncInProgress || loading) return 'Syncing...';
    if (!syncStatus.isOnline) return 'Offline';
    if (syncStatus.lastSyncStatus === 'failed') return 'Sync Failed';
    if (syncStatus.lastSyncStatus === 'completed') return 'Synced';
    return 'Online';
  };

  // Get status color
  const getStatusColor = (): string => {
    if (!syncStatus) return 'gray';
    
    if (syncStatus.syncInProgress || loading) return 'blue';
    if (!syncStatus.isOnline) return 'red';
    if (syncStatus.lastSyncStatus === 'failed') return 'red';
    if (syncStatus.lastSyncStatus === 'completed') return 'green';
    return 'green';
  };

  useEffect(() => {
    // fetchSyncStatus();
    // Sync feature disabled
    // const interval = setInterval(fetchSyncStatus, 30000);
    // return () => clearInterval(interval);
  }, []);

  if (showDetails) {
    return (
      <Card className={`w-full ${className}`}>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Database className="w-4 h-4" />
            Data Sync Status
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Connection Status */}
          <div className="flex items-center justify-between">
            <span className="text-sm text-gray-600">Connection:</span>
            {/* <Badge variant={syncStatus?.isOnline ? 'default' : 'destructive'}>
              {syncStatus?.isOnline ? 'Online' : 'Offline'}
            </Badge> */}
          </div>

          {/* Last Sync */}
          <div className="flex items-center justify-between">
            <span className="text-sm text-gray-600">Last Sync:</span>
            <span className="text-sm font-medium">
              {formatTimestamp(syncStatus?.lastSyncAt)}
            </span>
          </div>

          {/* Sync Status */}
          <div className="flex items-center justify-between">
            <span className="text-sm text-gray-600">Status:</span>
            <div className="flex items-center gap-2">
              {getStatusIcon()}
              <span className="text-sm">{getStatusText()}</span>
            </div>
          </div>

          {/* Sync Statistics */}
          {syncStatus?.lastSyncAt && (
            <div className="space-y-2 pt-2 border-t">
              <div className="flex items-center justify-between">
                <span className="text-xs text-gray-500">Items Synced:</span>
                <span className="text-xs">{syncStatus.itemsSynced || 0}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-gray-500">Duration:</span>
                <span className="text-xs">{formatDuration(syncStatus.lastSyncDuration)}</span>
              </div>
              {syncStatus.itemsFailed && syncStatus.itemsFailed > 0 && (
                <div className="flex items-center justify-between">
                  <span className="text-xs text-red-500">Failed:</span>
                  <span className="text-xs text-red-500">{syncStatus.itemsFailed}</span>
                </div>
              )}
            </div>
          )}

          {/* Manual Sync Button */}
          <Button
            onClick={triggerSync}
            disabled={!syncStatus?.isOnline || loading || syncStatus?.syncInProgress}
            size="sm"
            variant="outline"
            className="w-full mt-4"
          >
            {loading || syncStatus?.syncInProgress ? (
              <>
                <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                Syncing...
              </>
            ) : (
              <>
                <RefreshCw className="w-4 h-4 mr-2" />
                Sync Now
              </>
            )}
          </Button>
        </CardContent>
      </Card>
    );
  }

  // Compact indicator
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            onClick={triggerSync}
            disabled={!syncStatus?.isOnline || loading || syncStatus?.syncInProgress}
            className={`px-2 ${className}`}
          >
            {getStatusIcon()}
            <span className="ml-1 text-xs">{getStatusText()}</span>
          </Button>
        </TooltipTrigger>
        <TooltipContent>
          <div className="space-y-1">
            {/* <p className="font-medium">
              {syncStatus?.isOnline ? 'Online' : 'Offline'}
            </p> */}
            <p className="text-xs">
              Last sync: {formatTimestamp(syncStatus?.lastSyncAt)}
            </p>
            {syncStatus?.isOnline && (
              <p className="text-xs text-gray-400">
                Click to sync now
              </p>
            )}
          </div>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
};

export default SyncStatusIndicator;