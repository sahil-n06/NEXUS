/**
 * Error Reporting Service
 * Captures and reports errors, success notifications, and system issues
 * via IPC to backend for centralized support ticket management
 */

import { useNetworkStatus } from '@/hooks/useNetworkStatus';

export interface ErrorContext {
  title: string;
  description: string;
  severity?: 'info' | 'warning' | 'error' | 'success';
  checkpoint?: string; // Where did this occur? (e.g., "message.create", "download.initiate")
  stack?: string;
  metadata?: Record<string, any>;
}

export interface SupportTicketPayload {
  name: string;
  email: string;
  message: string;
  subject: string;
  consentChecked: boolean;
  metadata: {
    deviceId: string;
    platform: string;
    appVersion: string;
    timestamp: string;
    userAgent?: string;
    context?: ErrorContext;
  };
}

/**
 * Get device ID or generate a unique identifier
 */
const getDeviceId = async (): Promise<string> => {
  try {
    const isElectron = typeof window !== 'undefined' && (window as any).electronAPI !== undefined;
    if (isElectron && (window as any).electronAPI.system) {
      const result = await (window as any).electronAPI.system.getDeviceId();
      return result?.deviceId || generateUUID();
    }
  } catch (e) {
    console.warn('Failed to fetch device ID:', e);
  }
  return generateUUID();
};

/**
 * Generate a simple UUID fallback
 */
const generateUUID = (): string => {
  return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
};

/**
 * Get app version
 */
const getAppVersion = async (): Promise<string> => {
  try {
    const isElectron = typeof window !== 'undefined' && (window as any).electronAPI !== undefined;
    if (isElectron && (window as any).electronAPI.app) {
      const result = await (window as any).electronAPI.app.getInfo();
      return result?.version || '1.0.0';
    }
  } catch (e) {
    console.warn('Failed to fetch app version:', e);
  }
  return '1.0.0';
};

/**
 * Get platform info
 */
const getPlatform = (): string => {
  try {
    const isElectron = typeof window !== 'undefined' && (window as any).electronAPI !== undefined;
    if (isElectron) {
      // Will be set by backend when sending
      return 'electron';
    }
  } catch (e) {
    // ignore
  }
  return navigator.platform;
};

/**
 * Build error report JSON
 */
export const buildErrorReport = async (
  context: ErrorContext,
  userEmail?: string,
  userName?: string
): Promise<SupportTicketPayload> => {
  const deviceId = await getDeviceId();
  const appVersion = await getAppVersion();

  // Extract error details
  const message = `
**Error Context:**
- Title: ${context.title}
- Severity: ${context.severity || 'unknown'}
- Checkpoint: ${context.checkpoint || 'unknown'}

**Error Description:**
${context.description}

${context.stack ? `**Stack Trace:**\n${context.stack}` : ''}

${
  context.metadata
    ? `**Additional Metadata:**\n${JSON.stringify(context.metadata, null, 2)}`
    : ''
}

**System Information:**
- App Version: ${appVersion}
- Device ID: ${deviceId}
- Platform: ${getPlatform()}
- Timestamp: ${new Date().toISOString()}
- User Agent: ${navigator.userAgent}
  `.trim();

  return {
    name: userName || 'Anonymous User',
    email: userEmail || 'anonymous@nexusai.local',
    message: message,
    subject: `[${(context.severity || 'issue').toUpperCase()}] ${context.title}`,
    consentChecked: true,
    metadata: {
      deviceId,
      platform: getPlatform(),
      appVersion,
      timestamp: new Date().toISOString(),
      userAgent: navigator.userAgent,
      context,
    },
  };
};

/**
 * Send error report to backend via IPC
 */
export const reportError = async (
  context: ErrorContext,
  userEmail?: string,
  userName?: string
): Promise<{ success: boolean; ticketId?: string; error?: string }> => {
  try {
    const isElectron = typeof window !== 'undefined' && (window as any).electronAPI !== undefined;

    if (!isElectron) {
      console.warn('Error reporting only available in Electron environment');
      return { success: false, error: 'Not in Electron environment' };
    }

    // Build error report
    const report = await buildErrorReport(context, userEmail, userName);

    // Send via IPC to backend
    const result = await (window as any).electronAPI.support.reportError(report);

    return result;
  } catch (error: any) {
    console.error('Failed to report error:', error);
    return { success: false, error: error.message };
  }
};

/**
 * Check network status for offline handling
 */
export const checkNetworkStatus = async (): Promise<boolean> => {
  try {
    const isElectron = typeof window !== 'undefined' && (window as any).electronAPI !== undefined;

    if (!isElectron) {
      return navigator.onLine;
    }

    const result = await (window as any).electronAPI.network.isOnline();
    return result;
  } catch (e) {
    console.warn('Failed to check network status:', e);
    return navigator.onLine;
  }
};

/**
 * Quick helper to report toast-triggered errors
 */
export const reportToastError = async (
  title: string,
  description: string,
  checkpoint: string,
  userEmail?: string,
  userName?: string
) => {
  return reportError(
    {
      title,
      description,
      checkpoint,
      severity: 'error',
    },
    userEmail,
    userName
  );
};

/**
 * Quick helper to report toast-triggered success
 */
export const reportToastSuccess = async (
  title: string,
  description: string,
  checkpoint: string,
  userEmail?: string,
  userName?: string
) => {
  return reportError(
    {
      title,
      description,
      checkpoint,
      severity: 'success',
    },
    userEmail,
    userName
  );
};

export default {
  reportError,
  reportToastError,
  reportToastSuccess,
  buildErrorReport,
  checkNetworkStatus,
};
