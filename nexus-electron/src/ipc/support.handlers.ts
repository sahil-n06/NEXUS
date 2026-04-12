/**
 * Support Error Reporting IPC Handlers
 * Handles error reports, feedback, and support ticket generation
 */

import { ipcMain } from 'electron';
import { SupportService } from '../services/SupportService';

let supportService: SupportService | null = null;

function getSupportService() {
  if (!supportService) {
    supportService = new SupportService();
  }
  return supportService;
}

/**
 * Register all support-related IPC handlers
 */
export function registerSupportHandlers() {
  /**
   * Handle error report submission
   * POST /support/contact or similar endpoint
   */
  ipcMain.handle('support:reportError', async (event, report: any) => {
    try {
      console.log('📋 Received error report from renderer');

      // Validate report structure
      if (!report || !report.email || !report.message) {
        return {
          success: false,
          error: 'Invalid report structure - missing required fields (email, message)',
        };
      }

      // Send to backend
      const result = await getSupportService().submitErrorReport(report);

      if (result.success) {
        console.log('✅ Error report submitted successfully:', result.ticketId);
        return {
          success: true,
          ticketId: result.ticketId,
          message: 'Your report has been submitted. We will get back to you soon.',
        };
      } else {
        console.error('❌ Failed to submit error report:', result.error);
        return {
          success: false,
          error: result.error || 'Failed to submit report',
        };
      }
    } catch (error: any) {
      console.error('❌ Error in support:reportError handler:', error);
      return {
        success: false,
        error: error.message || 'Internal server error',
      };
    }
  });

  /**
   * Handle feedback submission (similar to error, but for general feedback)
   */
  ipcMain.handle('support:reportFeedback', async (event, feedback: any) => {
    try {
      console.log('💬 Received feedback from renderer');

      if (!feedback || !feedback.email || !feedback.message) {
        return {
          success: false,
          error: 'Invalid feedback structure',
        };
      }

      // Send to backend
      const result = await getSupportService().submitFeedback(feedback);

      return {
        success: result.success,
        ticketId: result.ticketId,
        error: result.error,
      };
    } catch (error: any) {
      console.error('❌ Error in support:reportFeedback handler:', error);
      return {
        success: false,
        error: error.message,
      };
    }
  });

  /**
   * Get status of a support ticket
   */
  ipcMain.handle('support:getStatus', async (event, reportId: string) => {
    try {
      console.log(`📊 Checking status of report: ${reportId}`);

      const result = await getSupportService().getTicketStatus(reportId);

      return {
        success: true,
        status: result.status,
        updatedAt: result.updatedAt,
      };
    } catch (error: any) {
      console.error('❌ Error in support:getStatus handler:', error);
      return {
        success: false,
        error: error.message,
      };
    }
  });

  console.log('✓ Support handlers registered');
}
