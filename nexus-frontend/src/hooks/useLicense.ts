import { useState, useEffect } from 'react';

export interface License {
  id: string;
  status: 'trial' | 'active' | 'paid' | 'expired' | 'cancelled';
  planName: string;
  planId: string | null;
  price: number;
  currency: string;
  billingPeriod: string;
  trialEndsAt: number | null;
  nextBillingDate: number | null;
  isPro: boolean;
}

interface UseLicenseResult {
  license: License | null;
  isLoading: boolean;
  isPro: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

/**
 * Hook to fetch and manage user license details
 */
export function useLicense(): UseLicenseResult {
  const [license, setLicense] = useState<License | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadLicense = async () => {
    try {
      setIsLoading(true);
      setError(null);
      
      console.log('[useLicense] Loading license details...');
      
      // Check if Electron API is available
      const electronAPI = (window as any).electronAPI;
      if (!electronAPI?.profile?.getLicense) {
        console.warn('[useLicense] Electron API not available');
        setIsLoading(false);
        return;
      }

      const result = await electronAPI.profile.getLicense();
      
      if (!result) {
        console.warn('[useLicense] No result from getLicense');
        setLicense(null);
        setIsLoading(false);
        return;
      }

      if (result.success && result.data) {
        console.log('[useLicense] ✅ License loaded:', {
          status: result.data.status,
          planName: result.data.planName,
          isPro: result.data.isPro
        });
        setLicense(result.data);
      } else {
        console.log('[useLicense] No license data found');
        setLicense(null);
      }
      
      setError(null);
    } catch (err: any) {
      console.error('[useLicense] Error loading license:', err);
      setError(err.message || 'Failed to load license');
      setLicense(null);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadLicense();
    
    // Reload license every 5 minutes in case subscription changes
    const interval = setInterval(() => {
      console.log('[useLicense] Auto-refreshing license details...');
      loadLicense();
    }, 5 * 60 * 1000);
    
    return () => clearInterval(interval);
  }, []);

  return {
    license,
    isLoading,
    isPro: license?.isPro ?? false,
    error,
    refresh: loadLicense
  };
}

export default useLicense;
