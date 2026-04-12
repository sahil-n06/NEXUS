import { useState, useEffect } from 'react';
import { useToast } from '@/hooks/use-toast';

interface NetworkStatus {
  isOnline: boolean;
  canReachBackend: boolean;
  isChecking: boolean;
  lastChecked: Date | null;
}

/**
 * Custom hook for monitoring network status
 * Provides real-time online/offline detection
 */
export function useNetworkStatus() {
  const { toast } = useToast();
  const [status, setStatus] = useState<NetworkStatus>({
    isOnline: navigator.onLine,
    canReachBackend: false,
    isChecking: false,
    lastChecked: null,
  });

  // Check backend connectivity
  const checkBackendConnectivity = async () => {
    if (!(window as any).electronAPI?.network) {
      console.warn('Network API not available');
      return;
    }

    setStatus((prev) => ({ ...prev, isChecking: true }));

    try {
      const result = await (window as any).electronAPI.network.checkOnline();
      
      setStatus({
        isOnline: result.isOnline,
        canReachBackend: result.canReachBackend,
        isChecking: false,
        lastChecked: new Date(),
      });

      return result;
    } catch (error) {
      console.error('Network check failed:', error);
      setStatus({
        isOnline: false,
        canReachBackend: false,
        isChecking: false,
        lastChecked: new Date(),
      });
    }
  };

  // Listen to browser online/offline events
  useEffect(() => {
    const handleOnline = async () => {
      console.log('🌐 Browser detected: ONLINE');
      
      // Double-check backend connectivity
      const result = await checkBackendConnectivity();
      
      if (result?.canReachBackend) {
        toast({
          title: '🌐 Back Online',
          description: 'You are now connected to the internet.',
        });
      } else {
        toast({
          title: '⚠️ Limited Connectivity',
          description: 'Internet detected but backend unreachable.',
          variant: 'destructive',
        });
      }
    };

    const handleOffline = () => {
      console.log('📵 Browser detected: OFFLINE');
      setStatus((prev) => ({
        ...prev,
        isOnline: false,
        canReachBackend: false,
        lastChecked: new Date(),
      }));

      toast({
        title: '📵 You are Offline',
        description: 'Some features require an internet connection.',
        variant: 'destructive',
      });
    };

    // Add event listeners
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Initial check on mount
    checkBackendConnectivity();

    // Periodic check every 30 seconds for better responsiveness
    const interval = setInterval(checkBackendConnectivity, 30 * 1000);

    // Cleanup
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      clearInterval(interval);
    };
  }, []);

  return {
    ...status,
    checkConnectivity: checkBackendConnectivity,
  };
}

/**
 * Guard hook for online-only features
 * Shows error if user tries to use online feature while offline
 */
export function useOnlineGuard() {
  const { toast } = useToast();
  const { isOnline, canReachBackend } = useNetworkStatus();

  const requireOnline = (action: () => void, featureName: string = 'feature') => {
    if (!isOnline) {
      toast({
        title: '📵 Offline Mode',
        description: `"${featureName}" requires an internet connection. Please connect and try again.`,
        variant: 'destructive',
      });
      return false;
    }

    if (!canReachBackend) {
      toast({
        title: '⚠️ Backend Unreachable',
        description: `Cannot connect to cloud backend. "${featureName}" is temporarily unavailable.`,
        variant: 'destructive',
      });
      return false;
    }

    action();
    return true;
  };

  return {
    isOnline,
    canReachBackend,
    requireOnline,
  };
}
