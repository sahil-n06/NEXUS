/**
 * Support Service
 * Handles error report submission to backend API
 * Manages support ticket creation and tracking
 */

import axios, { AxiosInstance } from 'axios';
import { ENV_CONFIG } from '../config/environment';
import SessionManager from './SessionManager';

interface ErrorReportPayload {
  name: string;
  email: string;
  message: string;
  subject: string;
  consentChecked: boolean;
  metadata?: {
    deviceId: string;
    platform: string;
    appVersion: string;
    timestamp: string;
    userAgent?: string;
    context?: any;
  };
}

interface TicketResponse {
  success: boolean;
  ticketId?: string;
  error?: string;
}

interface TicketStatus {
  status: string;
  updatedAt: string;
  response?: string;
}

export class SupportService {
  private apiClient: AxiosInstance;

  constructor() {
    // Initialize with basic axios instance
    this.apiClient = axios.create({
      timeout: 15000, // 15 second timeout
      headers: {
        'Content-Type': 'application/json',
      },
    });
  }

  /**
   * Submit error report to backend API
   * Sends to /support/contact or /api/support/tickets endpoint
   */
  async submitErrorReport(report: ErrorReportPayload): Promise<TicketResponse> {
    try {
      console.log(`📤 Submitting error report from ${report.email}`);
      console.log(`   Subject: ${report.subject}`);

      // Get backend URL from centralized config with API prefix
      const backendUrl = `${ENV_CONFIG.BACKEND_API_URL}${ENV_CONFIG.BACKEND_API_PREFIX}`;

      // Prepare payload
      const payload = {
        name: report.name,
        email: report.email,
        message: report.message,
        subject: report.subject,
        type: 'error', // Mark as error type
        consentChecked: report.consentChecked,
        metadata: {
          ...report.metadata,
          reportedAt: new Date().toISOString(),
          appEnvironment: 'electron',
        },
      };

      // Try to send to backend API
      let accessToken = '';
      try {
        const session = SessionManager.getInstance().getSession();
        accessToken = session?.accessToken || '';
      } catch (e) {
        console.warn('SupportService: Could not get session for error report');
      }

      const response = await this.apiClient.post(
        `${backendUrl}/support/contact`,
        payload,
        {
          headers: {
            'X-Client-Type': 'electron',
            'X-App-Version': report.metadata?.appVersion || '1.0.0',
            'Authorization': accessToken ? `Bearer ${accessToken}` : '',
          },
        }
      );

      // Successfully created if response is 201 or success flag is true
      if (response.status === 201 || (response.data && response.data.success)) {
        const ticketId = response.data?.ticketId || response.data?.data?.ticketId || 'TKT-' + Date.now();
        console.log(`✅ Error report submitted - Ticket ID: ${ticketId}`);
        return {
          success: true,
          ticketId: ticketId,
        };
      } else {
        console.warn('⚠️ Backend returned non-success response:', response.status);
        return {
          success: false,
          error: response.data?.message || 'Failed to create support ticket',
        };
      }
    } catch (error: any) {
      console.error('❌ Error submitting report:', error.message);

      // Return graceful error
      return {
        success: false,
        error: this.getErrorMessage(error),
      };
    }
  }

  /**
   * Submit general feedback
   */
  async submitFeedback(feedback: ErrorReportPayload): Promise<TicketResponse> {
    try {
      console.log(`📤 Submitting feedback from ${feedback.email}`);

      const backendUrl = `${ENV_CONFIG.BACKEND_API_URL}${ENV_CONFIG.BACKEND_API_PREFIX}`;

      const payload = {
        name: feedback.name,
        email: feedback.email,
        message: feedback.message,
        subject: feedback.subject,
        type: 'feedback', // Mark as feedback type
        consentChecked: feedback.consentChecked,
        metadata: {
          ...feedback.metadata,
          reportedAt: new Date().toISOString(),
          appEnvironment: 'electron',
        },
      };

      const session = SessionManager.getInstance().getSession();
      const accessToken = session?.accessToken;

      const response = await this.apiClient.post(
        `${backendUrl}/support/contact`,
        payload,
        {
          headers: {
            'X-Client-Type': 'electron',
            'Authorization': accessToken ? `Bearer ${accessToken}` : '',
          },
        }
      );

      // Successfully created if response is 201 or success flag is true
      if (response.status === 201 || (response.data && response.data.success)) {
        const ticketId = response.data?.ticketId || response.data?.data?.ticketId || 'FDBK-' + Date.now();
        console.log(`✅ Feedback submitted - Ticket ID: ${ticketId}`);
        return {
          success: true,
          ticketId: ticketId,
        };
      } else {
        return {
          success: false,
          error: response.data?.message || 'Failed to submit feedback',
        };
      }
    } catch (error: any) {
      console.error('❌ Error submitting feedback:', error.message);
      return {
        success: false,
        error: this.getErrorMessage(error),
      };
    }
  }

  /**
   * Get status of a support ticket
   */
  async getTicketStatus(ticketId: string): Promise<TicketStatus> {
    try {
      console.log(`📊 Fetching status for ticket: ${ticketId}`);

      const backendUrl = `${ENV_CONFIG.BACKEND_API_URL}${ENV_CONFIG.BACKEND_API_PREFIX}`;
      const session = SessionManager.getInstance().getSession();
      const accessToken = session?.accessToken;

      const response = await this.apiClient.get(
        `${backendUrl}/support/tickets/${ticketId}`,
        {
          headers: {
            'X-Client-Type': 'electron',
            'Authorization': accessToken ? `Bearer ${accessToken}` : '',
          },
        }
      );

      if (response.data && response.data.success) {
        return {
          status: response.data.status || 'pending',
          updatedAt: response.data.updatedAt || new Date().toISOString(),
          response: response.data.response,
        };
      } else {
        return {
          status: 'unknown',
          updatedAt: new Date().toISOString(),
        };
      }
    } catch (error: any) {
      console.error('❌ Error fetching ticket status:', error.message);
      return {
        status: 'error',
        updatedAt: new Date().toISOString(),
      };
    }
  }

  /**
   * Extract user-friendly error message
   */
  private getErrorMessage(error: any): string {
    if (error.response && error.response.data && error.response.data.message) {
      return error.response.data.message;
    }

    if (error.message) {
      if (error.code === 'ECONNREFUSED') {
        return 'Unable to connect to backend. Please check your internet connection.';
      }
      if (error.code === 'ENOTFOUND') {
        return 'Backend server not found. Please check your connection.';
      }
      if (error.code === 'ETIMEDOUT') {
        return 'Request timed out. Please try again later.';
      }
      return error.message;
    }

    return 'An unknown error occurred while submitting your report.';
  }

  /**
   * Queue offline reports for later submission
   * (Optional: implement if offline support is needed)
   */
  async queueOfflineReport(report: ErrorReportPayload): Promise<void> {
    console.log('📦 Queueing report for offline submission');
    // TODO: Store in local DB or file system and retry when online
  }

  /**
   * Retry queued reports when online
   * (Optional: implement if offline support is needed)
   */
  async retryQueuedReports(): Promise<void> {
    console.log('🔄 Retrying queued reports');
    // TODO: Fetch queued reports and retry submission
  }
}
