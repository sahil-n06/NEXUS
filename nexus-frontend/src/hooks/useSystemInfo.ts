import { useState, useEffect, useCallback } from 'react';

export interface SystemInfo {
  cpuCores: number;
  cpuModel?: string;
  cpuBrand?: string;
  cpuUsage: number;
  arch: string;
  totalRAM: number;
  freeRAM: number;
  ramUsage: number;
  gpuAvailable: boolean;
  gpuMemory?: number;
  gpuModel?: string;
  freeDisk: number;
  platform: string;
}

export function useSystemInfo() {
  const [info, setInfo] = useState<SystemInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchInfo = useCallback(async (forceRefresh = false) => {
    try {
      setLoading(true);
      const electron = (window as any).electronAPI;
      
      if (!electron?.system?.get) {
        throw new Error('System info API not available in electronAPI');
      }

      const data = await electron.system.get(forceRefresh);
      setInfo(data);
      setError(null);
    } catch (err: any) {
      console.error('Failed to fetch system info:', err);
      setError(err.message || 'Unknown error fetching system info');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchInfo();
  }, [fetchInfo]);

  return { 
    info, 
    loading, 
    error, 
    refresh: () => fetchInfo(true) 
  };
}
