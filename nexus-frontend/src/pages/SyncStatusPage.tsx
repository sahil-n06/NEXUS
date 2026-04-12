import React, { useState, useEffect } from 'react';
import { RefreshCw, Clock, CheckCircle, XCircle, Database, History, Download, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import SyncStatusIndicator from '@/components/sync/SyncStatusIndicator';

interface SyncLogEntry {
  log_id: number;
  sync_type: string;
  status: string;
  items_synced: number;
  items_failed: number;
  error_message?: string;
  started_at: number;
  completed_at?: number;
  duration_ms?: number;
}

const SyncStatusPage: React.FC = () => {
  const [syncHistory, setSyncHistory] = useState<SyncLogEntry[]>([]);
  const [loading, setLoading] = useState(false);

  // Fetch sync history
  const fetchSyncHistory = async () => {
    try {
      if ((window as any).electronAPI) {
        const result = await (window as any).electronAPI.sync.getHistory(20);
        if (result.success) {
          setSyncHistory(result.data);
        }
      }
    } catch (error) {
      console.error('Failed to fetch sync history:', error);
    }
  };

  // Manual sync trigger
  const triggerFullSync = async () => {
    try {
      setLoading(true);
      if ((window as any).electronAPI) {
        // Check online status first
        const statusResult = await (window as any).electronAPI.sync.status();
        if (statusResult.success && statusResult.data && !statusResult.data.isOnline) {
          alert('You must be online to sync data');
          setLoading(false);
          return;
        }

        const result = await (window as any).electronAPI.sync.start();
        if (result.success) {
          console.log('Full sync completed:', result.data);
          
          // Show appropriate message based on result
          if (result.data?.noUpdates) {
            alert('Already in sync - no updates available');
          } else if (result.data?.itemsSynced > 0) {
            alert(`Sync successful! ${result.data.itemsSynced} items synced.`);
          }
          
          // Refresh history after sync
          setTimeout(fetchSyncHistory, 1000);
        } else {
          console.error('Full sync failed:', result.error);
          
          // Check if re-authentication is required
          if (result.requiresReauth) {
            alert(`${result.error}\\n\\nRedirecting to login...`);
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
      console.error('Failed to trigger full sync:', error);
      alert(`Sync error: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  // Format timestamp
  const formatTimestamp = (timestamp: number): string => {
    return new Date(timestamp).toLocaleString();
  };

  // Format duration
  const formatDuration = (durationMs?: number): string => {
    if (!durationMs) return 'N/A';
    if (durationMs < 1000) return `${durationMs}ms`;
    const seconds = Math.floor(durationMs / 1000);
    if (seconds < 60) return `${seconds}s`;
    const minutes = Math.floor(seconds / 60);
    return `${minutes}m ${seconds % 60}s`;
  };

  // Get status badge variant
  const getStatusVariant = (status: string): "default" | "destructive" | "secondary" | "outline" => {
    switch (status) {
      case 'completed':
        return 'default';
      case 'failed':
        return 'destructive';
      case 'running':
        return 'secondary';
      default:
        return 'outline';
    }
  };

  // Get sync type icon
  const getSyncTypeIcon = (syncType: string) => {
    switch (syncType) {
      case 'full_sync':
        return <RefreshCw className="w-4 h-4" />;
      case 'backup':
        return <Download className="w-4 h-4" />;
      case 'restore':
        return <Upload className="w-4 h-4" />;
      default:
        return <Database className="w-4 h-4" />;
    }
  };

  useEffect(() => {
    fetchSyncHistory();
    // Refresh history every 30 seconds
    const interval = setInterval(fetchSyncHistory, 30000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="container mx-auto py-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Data Synchronization</h1>
          <p className="text-muted-foreground mt-1">
            Monitor and manage data sync between local and cloud storage
          </p>
        </div>
        <Button
          onClick={triggerFullSync}
          disabled={loading}
          size="lg"
        >
          {loading ? (
            <>
              <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
              Syncing...
            </>
          ) : (
            <>
              <RefreshCw className="w-4 h-4 mr-2" />
              Full Sync Now
            </>
          )}
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Current Status */}
        <SyncStatusIndicator showDetails className="h-fit" />

        {/* Quick Actions */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Database className="w-4 h-4" />
              Quick Actions
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button
              onClick={triggerFullSync}
              disabled={loading}
              variant="outline"
              className="w-full justify-start"
            >
              <RefreshCw className="w-4 h-4 mr-2" />
              Full Sync Now
            </Button>
            
            <Button
              onClick={fetchSyncHistory}
              variant="outline"
              className="w-full justify-start"
            >
              <History className="w-4 h-4 mr-2" />
              Refresh History
            </Button>

            {(window as any).electronAPI && (
              <>
                <Button
                  onClick={() => (window as any).electronAPI?.backup?.create?.()}
                  variant="outline"
                  className="w-full justify-start"
                >
                  <Download className="w-4 h-4 mr-2" />
                  Create Backup
                </Button>
                
                <Button
                  onClick={() => (window as any).electronAPI?.backup?.restore?.()}
                  variant="outline"
                  className="w-full justify-start"
                >
                  <Upload className="w-4 h-4 mr-2" />
                  Restore Backup
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Sync History */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <History className="w-4 h-4" />
            Sync History
          </CardTitle>
        </CardHeader>
        <CardContent>
          {syncHistory.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <Clock className="w-8 h-8 mx-auto mb-2" />
              <p>No sync history available</p>
              <p className="text-sm">Sync operations will appear here</p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Type</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Items</TableHead>
                  <TableHead>Duration</TableHead>
                  <TableHead>Started</TableHead>
                  <TableHead>Completed</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {syncHistory.map((entry) => (
                  <TableRow key={entry.log_id}>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        {getSyncTypeIcon(entry.sync_type)}
                        <span className="capitalize">
                          {entry.sync_type.replace('_', ' ')}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={getStatusVariant(entry.status)}>
                        {entry.status === 'completed' && <CheckCircle className="w-3 h-3 mr-1" />}
                        {entry.status === 'failed' && <XCircle className="w-3 h-3 mr-1" />}
                        {entry.status === 'running' && <RefreshCw className="w-3 h-3 mr-1 animate-spin" />}
                        {entry.status}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="text-sm">
                        <div className="text-green-600">
                          ✓ {entry.items_synced} synced
                        </div>
                        {entry.items_failed > 0 && (
                          <div className="text-red-600">
                            ✗ {entry.items_failed} failed
                          </div>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      {formatDuration(entry.duration_ms)}
                    </TableCell>
                    <TableCell>
                      <div className="text-sm">
                        {formatTimestamp(entry.started_at)}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="text-sm">
                        {entry.completed_at ? formatTimestamp(entry.completed_at) : '-'}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default SyncStatusPage;