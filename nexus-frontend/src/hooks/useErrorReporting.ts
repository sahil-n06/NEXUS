/**
 * useErrorReporting Hook
 * Integrates error reporting with toast notifications and network status
 * Detects offline state, shows appropriate UI, batches requests for retry
 */

import { useState, useCallback, useRef } from 'react';
import { useToast } from '@/hooks/use-toast';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import {
  reportError,
  checkNetworkStatus,
  ErrorContext,
  SupportTicketPayload,
} from '@/services/errorReporting.service';

interface ReportingState {
  isReporting: boolean;
  reportSent: boolean;
  error?: string;
  ticketId?: string;
}

interface UseErrorReportingOptions {
  userEmail?: string;
  userName?: string;
  showToasts?: boolean;
}

export const useErrorReporting = (options: UseErrorReportingOptions = {}) => {
  const { userEmail, userName, showToasts = true } = options;
  const [state, setState] = useState<ReportingState>({
    isReporting: false,
    reportSent: false,
  });

  const { isOnline } = useNetworkStatus();
  const { toast } = useToast();
  const pendingReportsRef = useRef<ErrorContext[]>([]);

  /**
   * Report an error with full context
   */
  const reportErrorWithContext = useCallback(
    async (context: ErrorContext) => {
      // Check network status first
      const onlineStatus = await checkNetworkStatus();

      if (!onlineStatus && showToasts) {
        // Show offline notification (info level, not danger)
        toast({
          title: 'You\'re Offline',
          description: 'Your report will be queued and sent when you reconnect.',
          variant: 'default', // info-level notification
          duration: 5000,
        });

        // Queue the report for later
        pendingReportsRef.current.push(context);
        return { success: false, queued: true };
      }

      setState((prev) => ({ ...prev, isReporting: true }));

      try {
        const result = await reportError(context, userEmail, userName);

        if (result.success) {
          setState((prev) => ({
            ...prev,
            isReporting: false,
            reportSent: true,
            ticketId: result.ticketId,
          }));

          if (showToasts) {
            toast({
              title: 'Report Sent',
              description: `Thank you! Your report (ID: ${result.ticketId}) has been submitted. We'll get back to you soon.`,
              variant: 'default',
              duration: 5000,
            });
          }

          return { success: true, ticketId: result.ticketId };
        } else {
          setState((prev) => ({
            ...prev,
            isReporting: false,
            error: result.error,
          }));

          if (showToasts) {
            toast({
              title: 'Report Failed',
              description: result.error || 'Failed to submit report. Please try again.',
              variant: 'destructive',
              duration: 5000,
            });
          }

          return { success: false, error: result.error };
        }
      } catch (error: any) {
        const errorMsg = error.message || 'An unexpected error occurred';

        setState((prev) => ({
          ...prev,
          isReporting: false,
          error: errorMsg,
        }));

        if (showToasts) {
          toast({
            title: 'Error',
            description: errorMsg,
            variant: 'destructive',
            duration: 5000,
          });
        }

        return { success: false, error: errorMsg };
      }
    },
    [userEmail, userName, showToasts, toast]
  );

  /**
   * Quick report from a toast error
   */
  const reportToastError = useCallback(
    async (
      title: string,
      description: string,
      checkpoint: string
    ) => {
      return reportErrorWithContext({
        title,
        description,
        checkpoint,
        severity: 'error',
      });
    },
    [reportErrorWithContext]
  );

  /**
   * Quick report from a toast success
   */
  const reportToastSuccess = useCallback(
    async (
      title: string,
      description: string,
      checkpoint: string
    ) => {
      return reportErrorWithContext({
        title,
        description,
        checkpoint,
        severity: 'success',
      });
    },
    [reportErrorWithContext]
  );

  /**
   * Retry pending queued reports when online
   */
  const retryQueuedReports = useCallback(async () => {
    if (pendingReportsRef.current.length === 0) {
      return { success: true, count: 0 };
    }

    console.log(`📤 Retrying ${pendingReportsRef.current.length} queued reports`);

    const reports = [...pendingReportsRef.current];
    pendingReportsRef.current = [];

    let successCount = 0;
    let failureCount = 0;

    for (const context of reports) {
      const result = await reportErrorWithContext(context);
      if (result.success) {
        successCount++;
      } else {
        failureCount++;
        // Re-queue failed reports
        pendingReportsRef.current.push(context);
      }
    }

    console.log(`✅ Report retry complete: ${successCount} sent, ${failureCount} failed`);

    return {
      success: failureCount === 0,
      sentCount: successCount,
      failedCount: failureCount,
    };
  }, [reportErrorWithContext]);

  /**
   * Get pending report count
   */
  const getPendingReportCount = useCallback(() => {
    return pendingReportsRef.current.length;
  }, []);

  /**
   * Clear pending reports
   */
  const clearPendingReports = useCallback(() => {
    pendingReportsRef.current = [];
  }, []);

  return {
    // State
    isReporting: state.isReporting,
    reportSent: state.reportSent,
    error: state.error,
    ticketId: state.ticketId,
    isOnline,
    pendingCount: getPendingReportCount(),

    // Methods
    reportErrorWithContext,
    reportToastError,
    reportToastSuccess,
    retryQueuedReports,
    clearPendingReports,
  };
};

export default useErrorReporting;
