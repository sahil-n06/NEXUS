import { ipcMain } from 'electron';
import SessionManager from '../services/SessionManager';

/**
 * Session Management Handlers
 * File-based persistent session storage using SessionManager
 */

export function registerSessionHandlers() {
  const sessionManager = SessionManager.getInstance();

  console.log('[SessionHandlers] Registering session IPC handlers...');
  console.log('[SessionHandlers] Session file location:', sessionManager.getSessionFilePath());

  /**
   * Save session after login/register
   */
  ipcMain.handle('session:save', async (_event, data: any) => {
    try {
      console.log('[session:save] Received data:', JSON.stringify(data, null, 2));

      // Handle both formats:
      // Format 1: Flat object from Login/Register { userId, email, name, sessionToken, ... }
      // Format 2: Nested object from auth { user: {...}, authentication: {...} }
      let sessionData;

      if (data.user && data.authentication) {
        // Format 2: Already in correct nested format
        sessionData = data;
        console.log('[session:save] Using nested format (auth handler)');
      } else if (data.userId || data.email) {
        // Format 1: Flat format - convert to nested
        console.log('[session:save] Converting flat format to nested (Login/Register)');
        sessionData = {
          user: {
            id: data.userId,
            email: data.email,
            name: data.name,
            role: data.role,
            organizationId: data.organizationId,
            subscriptionStatus: data.subscriptionStatus,
          },
          authentication: {
            accessToken: data.sessionToken || data.accessToken,
            refreshToken: data.refreshToken,
            expiresAt: data.expiresAt,
          },
        };
      } else {
        throw new Error('Invalid session data format: missing required fields');
      }

      console.log('[session:save] Saving session for user:', sessionData.user?.email);
      sessionManager.saveSession(sessionData);

      return { success: true };
    } catch (error: any) {
      console.error('[session:save] Failed:', error);
      return { success: false, error: error.message };
    }
  });

  /**
   * Get current session (with validation)
   */
  ipcMain.handle('session:get', async () => {
    try {
      console.log('[session:get] Checking for existing session...');

      const session = sessionManager.getSession();

      if (!session) {
        console.log('[session:get] No session found');
        return { success: false, error: 'No active session' };
      }

      // Check if session is expired
      if (!sessionManager.isSessionValid()) {
        console.log('[session:get] ⚠️  Session expired');
        return { success: false, error: 'Session expired', expired: true };
      }

      console.log('[session:get] ✅ Valid session found for:', session.email);

      return {
        success: true,
        data: {
          user: {
            id: session.userId,
            email: session.email,
            name: session.name,
            role: session.role,
            subscriptionStatus: session.subscriptionStatus || 'active',
          },
          authentication: {
            accessToken: session.accessToken,
            refreshToken: session.refreshToken,
            expiresAt: session.expiresAt,
          },
          subscription: {
            planId: session.planId,
            planName: session.planName,
            validUntil: null,
            stripeCustomerId: null,
            stripeSubscriptionId: null,
          },
        },
      };
    } catch (error: any) {
      console.error('[session:get] Failed:', error);
      return { success: false, error: error.message };
    }
  });

  /**
   * Clear session (logout)
   */
  ipcMain.handle('session:clear', async () => {
    try {
      console.log('[session:clear] Clearing session...');
      sessionManager.clearSession();
      return { success: true };
    } catch (error: any) {
      console.error('[session:clear] Failed:', error);
      return { success: false, error: error.message };
    }
  });

  /**
   * Validate session
   */
  ipcMain.handle('session:validate', async () => {
    try {
      const isValid = sessionManager.isSessionValid();

      if (!isValid) {
        return { valid: false, reason: 'No valid session' };
      }

      return { valid: true };
    } catch (error: any) {
      console.error('[session:validate] Failed:', error);
      return { valid: false, reason: error.message };
    }
  });

  /**
   * Refresh session tokens
   */
  ipcMain.handle('session:refresh', async (_event, tokens: { accessToken: string; refreshToken: string; expiresAt: string }) => {
    try {
      console.log('[session:refresh] Refreshing session tokens...');
      sessionManager.updateTokens(tokens.accessToken, tokens.refreshToken, tokens.expiresAt);
      return { success: true };
    } catch (error: any) {
      console.error('[session:refresh] Failed:', error);
      return { success: false, error: error.message };
    }
  });

  /**
   * Check if token needs refresh
   */
  ipcMain.handle('session:needsRefresh', async () => {
    try {
      const needsRefresh = sessionManager.needsRefresh();
      return { needsRefresh };
    } catch (error: any) {
      console.error('[session:needsRefresh] Failed:', error);
      return { needsRefresh: false };
    }
  });

  console.log('✅ Session handlers registered');
}
