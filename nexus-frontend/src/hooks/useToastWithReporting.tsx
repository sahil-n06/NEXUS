/**
 * Enhanced Toast with Error Reporting
 * Wraps the useToast hook to add "Report" action buttons for errors
 * Integrates with error reporting service for centralized issue tracking
 */

import { useToast } from '@/hooks/use-toast';
import { useErrorReporting } from '@/hooks/useErrorReporting';
import { Button } from '@/components/ui/button';
import { Check } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';

type ToastVariant = 'default' | 'destructive' | 'success' | undefined;

interface ToastWithReportOptions {
  title?: React.ReactNode;
  description?: React.ReactNode;
  variant?: ToastVariant;
  duration?: number;
  checkpoint?: string; // Location where error occurred
  userEmail?: string;
  userName?: string;
  addReportButton?: boolean; // Control whether to show report button
  action?: React.ReactNode;
}

interface ReportActionProps {
  title: React.ReactNode;
  description: React.ReactNode;
  checkpoint: string;
  isOnline: boolean;
  originalAction?: React.ReactNode;
  reportErrorWithContext: (context: {
    title: string;
    description: string;
    checkpoint: string;
    severity: 'error';
  }) => Promise<any>;
}

function ReportAction({
  title,
  description,
  checkpoint,
  isOnline,
  originalAction,
  reportErrorWithContext,
}: ReportActionProps) {
  const [isReported, setIsReported] = useState(false);
  const submittedRef = useRef(false);
  const actionIdRef = useRef(`report-action-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);

  useEffect(() => {
    console.log(`[ReportAction] mounted id=${actionIdRef.current} checkpoint=${checkpoint}`);
    return () => {
      console.log(`[ReportAction] unmounted id=${actionIdRef.current}`);
    };
  }, [checkpoint]);

  const handleReportClick = async () => {
    console.log(`[ReportAction] click id=${actionIdRef.current} submitted=${submittedRef.current} isOnline=${isOnline}`);

    if (submittedRef.current) {
      console.log(`[ReportAction] duplicate click blocked id=${actionIdRef.current}`);
      return;
    }

    submittedRef.current = true;
    setIsReported(true);

    try {
      const result = await reportErrorWithContext({
        title: typeof title === 'string' ? title : 'Error',
        description: typeof description === 'string' ? description : 'An error occurred',
        checkpoint,
        severity: 'error',
      });
      console.log(`[ReportAction] report completed id=${actionIdRef.current}`, result);
    } catch (err) {
      // UI is intentionally optimistic: keep "Reported" visible even on backend failure.
      console.error('Silent report error:', err);
    }
  };

  if (isReported) {
    return (
      <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-medium text-sm animate-in fade-in slide-in-from-right-2">
        <Check className="w-4 h-4" />
        Reported
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {originalAction && React.isValidElement(originalAction) ? originalAction : null}
      <Button variant="outline" size="sm" onClick={handleReportClick} className="text-xs w-full text-black dark:text-white">
        {isOnline ? 'Report Us' : 'Queue Report'}
      </Button>
    </div>
  );
}

/**
 * Enhanced useToast hook that includes error reporting capabilities
 * Usage: const { toast } = useToastWithReporting();
 *        toast.error({ title: 'Error', description: '...' });
 */
export const useToastWithReporting = (userEmail?: string, userName?: string) => {
  const { toast: baseToast, ...toastRest } = useToast();

  const { reportErrorWithContext, isOnline } = useErrorReporting({
    userEmail,
    userName,
    showToasts: false, // Prevent toast loops
  });

  /**
   * Wrapper for base toast that adds report button for errors
   */
  const toastWithReport = (options: ToastWithReportOptions) => {
    const {
      title = 'Notification',
      description = '',
      variant = 'default',
      duration = 5000,
      checkpoint = 'unknown',
      addReportButton = variant === 'destructive', // Auto-enable for errors
      action: originalAction,
    } = options;

    // Map 'success' variant to 'default' for base toast compatibility
    const baseVariant: 'default' | 'destructive' = variant === 'success' ? 'default' : (variant as 'default' | 'destructive');

    // Create report action for errors
    let action: React.ReactElement | undefined = undefined;

    if (addReportButton && variant === 'destructive') {
      action = (
        <ReportAction
          title={title}
          description={description}
          checkpoint={checkpoint}
          isOnline={isOnline}
          originalAction={originalAction}
          reportErrorWithContext={reportErrorWithContext}
        />
      );
    } else if (React.isValidElement(originalAction)) {
      action = originalAction;
    }

    return baseToast({
      title: typeof title === 'string' ? title : String(title),
      description: typeof description === 'string' ? description : String(description),
      variant: baseVariant,
      duration,
      action,
    });
  };

  /**
   * Convenience methods for common toast types
   */
  return {
    toast: toastWithReport,
    ...toastRest,

    // Convenience methods
    success: (title: string, description?: string, checkpoint?: string) =>
      toastWithReport({
        title,
        description,
        variant: 'success' as any,
        duration: 3000,
        checkpoint,
        addReportButton: false,
      }),

    error: (title: string, description?: string, checkpoint?: string) =>
      toastWithReport({
        title,
        description,
        variant: 'destructive',
        duration: 7000,
        checkpoint,
        addReportButton: true,
      }),

    warning: (title: string, description?: string, checkpoint?: string) =>
      toastWithReport({
        title,
        description,
        variant: 'default',
        duration: 4000,
        checkpoint,
        addReportButton: false,
      }),

    info: (title: string, description?: string, checkpoint?: string) =>
      toastWithReport({
        title,
        description,
        variant: 'default',
        duration: 3000,
        checkpoint,
        addReportButton: false,
      }),

    // Expose base toast methods
    dismiss: toastRest.dismiss,
    toasts: toastRest.toasts,
  };
};

export default useToastWithReporting;
