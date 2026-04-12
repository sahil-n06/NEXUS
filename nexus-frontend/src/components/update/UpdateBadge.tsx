/**
 * ========================================
 * UPDATE BADGE COMPONENT
 * ========================================
 * 
 * Visual indicator (red dot) for available updates
 * Shows on Settings icon when update is available
 */

import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

interface UpdateBadgeProps {
  show?: boolean;
  className?: string;
  pulse?: boolean;
}

export const UpdateBadge: React.FC<UpdateBadgeProps> = ({ 
  show = false, 
  className = '',
  pulse = true 
}) => {
  const [isVisible, setIsVisible] = useState(show);

  useEffect(() => {
    setIsVisible(show);
  }, [show]);

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0, opacity: 0 }}
          transition={{ duration: 0.2 }}
          className={`absolute -top-1 -right-1 ${className}`}
        >
          {pulse ? (
            <span className="relative flex h-3 w-3">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3 w-3 bg-red-600"></span>
            </span>
          ) : (
            <span className="inline-flex rounded-full h-3 w-3 bg-red-600"></span>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
};

/**
 * ========================================
 * UPDATE BADGE PROVIDER
 * ========================================
 * 
 * Global context for update availability state
 * Used across components (ChatHeader, Sidebar, etc.)
 */

import { createContext, useContext, ReactNode } from 'react';

interface UpdateBadgeContextType {
  updateAvailable: boolean;
  setUpdateAvailable: (value: boolean) => void;
  updatePriority: 'critical' | 'feature' | 'normal';
  setUpdatePriority: (priority: 'critical' | 'feature' | 'normal') => void;
}

const UpdateBadgeContext = createContext<UpdateBadgeContextType | undefined>(undefined);

export const UpdateBadgeProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [updatePriority, setUpdatePriority] = useState<'critical' | 'feature' | 'normal'>('normal');

  const hasInitialized = React.useRef(false);
  const hasCheckedStatus = React.useRef(false);

  // Initial status check — only once per application mount
  useEffect(() => {
    if (typeof window === 'undefined' || !(window as any).electronAPI?.system) {
      return;
    }

    if (hasCheckedStatus.current) return;
    hasCheckedStatus.current = true;

    const checkStatus = async () => {
      try {
        console.log('[UpdateBadge] Performing one-time initial update status check...');
        const result = await (window as any).electronAPI.system.getUpdateStatus();
        if (result?.success && result.data) {
          setUpdateAvailable(result.data.updateAvailable);
        }
      } catch (error) {
        console.error('[UpdateBadge] Initial check failed (non-critical):', error);
      }
    };

    checkStatus();
  }, []);

  // Listen to Electron update events
  useEffect(() => {
    if (typeof window === 'undefined' || !(window as any).electronAPI?.system) {
      return;
    }

    if (hasInitialized.current) return;
    hasInitialized.current = true;

    const electronAPI = (window as any).electronAPI;

    console.log('[UpdateBadge] Initializing update listeners...');

    // Update available
    const unsubscribeAvailable = electronAPI.system.onUpdateAvailable?.((info: any) => {
      console.log('[UpdateBadge] Update available:', info);
      setUpdateAvailable(true);
      setUpdatePriority(info.priority || 'normal');
    });

    // Update downloaded
    const unsubscribeDownloaded = electronAPI.system.onUpdateDownloaded?.(() => {
      console.log('[UpdateBadge] Update downloaded');
      setUpdateAvailable(true);
    });

    // Update not available
    const unsubscribeNotAvailable = electronAPI.system.onUpdateNotAvailable?.(() => {
      console.log('[UpdateBadge] No update available');
      setUpdateAvailable(false);
    });

    return () => {
      if (unsubscribeAvailable) unsubscribeAvailable();
      if (unsubscribeDownloaded) unsubscribeDownloaded();
      if (unsubscribeNotAvailable) unsubscribeNotAvailable();
    };
  }, []);

  const value = React.useMemo(() => ({ 
    updateAvailable, 
    setUpdateAvailable,
    updatePriority,
    setUpdatePriority
  }), [updateAvailable, updatePriority]);

  return (
    <UpdateBadgeContext.Provider value={value}>
      {children}
    </UpdateBadgeContext.Provider>
  );
};

export const useUpdateBadge = () => {
  const context = useContext(UpdateBadgeContext);
  if (!context) {
    throw new Error('useUpdateBadge must be used within UpdateBadgeProvider');
  }
  return context;
};
