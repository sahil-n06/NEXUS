import { useEffect, useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { WifiOff, AlertCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';

interface OfflineAlertProps {
  /**
   * Which pages should show the offline alert
   * 'auth' - Registration, Login, Plans pages (cloud features affected)
   * 'onboarding' - Onboarding, model downloads (downloads affected)
   * 'all' - Show on all pages
   */
  showOn?: 'auth' | 'onboarding' | 'all';
  
  /**
   * Custom message to display
   */
  message?: string;
  
  /**
   * Variant of the alert
   */
  variant?: 'default' | 'warning' | 'destructive';
  
  /**
   * Additional CSS classes
   */
  className?: string;
  
  /**
   * Whether to show as banner (full width at top) or inline alert
   */
  banner?: boolean;
}

export default function OfflineAlert({ 
  showOn = 'all',
  message,
  variant = 'warning',
  className,
  banner = false
}: OfflineAlertProps) {
  const { isOnline, canReachBackend } = useNetworkStatus();
  const [showAlert, setShowAlert] = useState(!isOnline);

  useEffect(() => {
    // Show alert if either offline or backend unreachable for auth/onboarding
    if (!isOnline) {
      setShowAlert(true);
    } else if ((showOn === 'auth' || showOn === 'onboarding') && !canReachBackend) {
      setShowAlert(true);
    } else {
      setShowAlert(false);
    }
  }, [isOnline, canReachBackend, showOn]);

  // Don't show if we shouldn't
  if (!showAlert) {
    return null;
  }

  // Default messages based on context
  const defaultMessages = {
    auth: 'You are offline. Cloud authentication is unavailable. You can still login with existing local accounts.',
    onboarding: 'You are offline. Model downloads and cloud features are unavailable. Please connect to the internet to continue.',
    all: 'You are currently offline. Some features may be limited.'
  };

  const displayMessage = message || defaultMessages[showOn];

  // Banner style (full width at top)
  if (banner) {
    return (
      <div className={cn(
        'w-full border-b',
        variant === 'warning' && 'bg-yellow-50 dark:bg-yellow-900/20 border-yellow-200 dark:border-yellow-800',
        variant === 'destructive' && 'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800',
        variant === 'default' && 'bg-gray-50 dark:bg-gray-800/50 border-gray-200 dark:border-gray-700',
        className
      )}>
        <div className="max-w-7xl mx-auto px-6 py-3 flex items-center gap-3">
          <WifiOff className={cn(
            'w-5 h-5 flex-shrink-0',
            variant === 'warning' && 'text-yellow-600 dark:text-yellow-400',
            variant === 'destructive' && 'text-red-600 dark:text-red-400',
            variant === 'default' && 'text-gray-600 dark:text-gray-400'
          )} />
          <p className={cn(
            'text-sm font-medium',
            variant === 'warning' && 'text-yellow-800 dark:text-yellow-200',
            variant === 'destructive' && 'text-red-800 dark:text-red-200',
            variant === 'default' && 'text-gray-800 dark:text-gray-200'
          )}>
            {displayMessage}
          </p>
        </div>
      </div>
    );
  }

  // Inline alert style
  return (
    <Alert 
      variant={variant as any}
      className={cn('border-l-4', className)}
    >
      <AlertCircle className="h-4 w-4" />
      <AlertDescription className="flex items-start gap-2">
        <WifiOff className="w-4 h-4 mt-0.5 flex-shrink-0" />
        <span>{displayMessage}</span>
      </AlertDescription>
    </Alert>
  );
}
