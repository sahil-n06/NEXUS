/**
 * Backend Handler for Entitlements API
 * Provides entitlement definitions for plan comparison
 */

import { ipcMain } from 'electron';
import { ENV_CONFIG } from '../config/environment';
import { net } from 'electron';
import { EntitlementManager } from '../services/EntitlementManager';
import { UsageManager } from '../services/UsageManager';

export function registerEntitlementsHandlers() {
  const manager = EntitlementManager.getInstance();
  const usageManager = UsageManager.getInstance();

  /**
   * Get all entitlements for a user (Local Cache)
   */
  ipcMain.handle('entitlements:get', async (event, userId: string) => {
    try {
      const data = manager.getEntitlements(userId);

      // Initialize usage rows if they don't exist
      if (userId) {
        usageManager.initializeDefaultUsage(userId);
      }

      return {
        success: true,
        data: data
      };
    } catch (error: any) {
      return {
        success: false,
        error: error.message
      };
    }
  });

  /**
   * Check access and usage for a specific feature
   */
  ipcMain.handle('entitlements:checkUsage', async (event, { userId, capabilityKey, limitKey, periodType }) => {
    try {
      const result = usageManager.checkAccess(userId, capabilityKey, limitKey, periodType);
      return {
        success: true,
        data: result
      };
    } catch (error: any) {
      return {
        success: false,
        error: error.message
      };
    }
  });

  /**
   * Sync entitlements from server data manually
   */
  ipcMain.handle('entitlements:sync', async (event, { userId, groupedData }) => {
    try {
      await manager.syncEntitlements(userId, groupedData);

      // 🔔 Notify renderer
      if (event.sender) {
        event.sender.send('profile:updated');
      }

      return { success: true };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  });

  /**
   * Perform background sync with server
   */
  ipcMain.handle('entitlements:refresh', async (event, { userId, token }) => {
    try {
      const success = await manager.performSync(userId, token);

      // 🔔 Notify renderer if sync was successful
      if (success && event.sender) {
        event.sender.send('profile:updated');
      }

      return { success };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  });

  // Get entitlements definitions for plan comparison
  ipcMain.handle('entitlements:getDefinitions', async (event) => {
    try {
      console.log('[Entitlements] Fetching entitlements definitions from server...');

      // Fetch from server endpoint using Electron's net module
      const url = `${ENV_CONFIG.BACKEND_API_URL}${ENV_CONFIG.BACKEND_API_PREFIX}/entitlements/definitions`;
      console.log('[Entitlements] Fetching from URL:', url);

      const request = net.request(url);
      request.setHeader('Content-Type', 'application/json');

      const response = await new Promise<any>((resolve, reject) => {
        let data = '';

        request.on('response', (response) => {
          response.on('data', (chunk) => {
            data += chunk;
          });

          response.on('end', () => {
            try {
              const result = JSON.parse(data);
              resolve({ ok: response.statusCode === 200, json: () => result });
            } catch (error) {
              reject(new Error('Invalid JSON response'));
            }
          });
        });

        request.on('error', reject);
        request.end();
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.statusCode}: Request failed`);
      }

      const result = response.json();

      if (!result.success || !result.data) {
        throw new Error('Invalid response format from server');
      }

      // Transform server response to frontend format
      const definitions = result.data.definitions.map((def: any) => ({
        id: def.key,
        name: def.description,
        description: def.description,
        category: def.category,
        type: def.type,
        default_value: def.default_value,
      }));

      console.log('[Entitlements] ✅ Fetched', definitions.length, 'definitions from server');

      return {
        success: true,
        data: definitions
      };

    } catch (error: any) {
      console.error('[Entitlements] ❌ Failed to fetch from server:', error);
      console.log('[Entitlements] Using fallback definitions...');

      // Fallback to hardcoded definitions if server is not available
      const fallbackDefinitions = [
        {
          id: 'features.client_mode',
          name: 'Client hosting mode (multi-user)',
          description: 'Client hosting mode (multi-user)',
          category: 'capabilities',
          type: 'boolean',
          default_value: false,
        },
        {
          id: 'features.server_mode',
          name: 'Server hosting mode',
          description: 'Server hosting mode',
          category: 'capabilities',
          type: 'boolean',
          default_value: false,
        },
        {
          id: 'features.hybrid_mode',
          name: 'Hybrid hosting mode',
          description: 'Hybrid hosting mode',
          category: 'capabilities',
          type: 'boolean',
          default_value: false,
        },
        {
          id: 'features.priority_support',
          name: 'Priority support',
          description: 'Priority support',
          category: 'support',
          type: 'boolean',
          default_value: false,
        },
        {
          id: 'features.custom_models',
          name: 'Custom models support',
          description: 'Custom models support',
          category: 'ai',
          type: 'boolean',
          default_value: false,
        },
        {
          id: 'features.api_access',
          name: 'API access',
          description: 'API access',
          category: 'integration',
          type: 'boolean',
          default_value: false,
        },
        {
          id: 'features.white_labeling',
          name: 'White labeling',
          description: 'White labeling',
          category: 'branding',
          type: 'boolean',
          default_value: false,
        },
        {
          id: 'features.advanced_analytics',
          name: 'Advanced analytics',
          description: 'Advanced analytics',
          category: 'analytics',
          type: 'boolean',
          default_value: false,
        },
        {
          id: 'features.sso_integration',
          name: 'SSO integration',
          description: 'SSO integration',
          category: 'security',
          type: 'boolean',
          default_value: false,
        },
        {
          id: 'features.audit_logs',
          name: 'Audit logs',
          description: 'Audit logs',
          category: 'security',
          type: 'boolean',
          default_value: false,
        },
        {
          id: 'features.multi_user_chat',
          name: 'Multi-user chat',
          description: 'Multi-user chat rooms',
          category: 'collaboration',
          type: 'boolean',
          default_value: false,
        },
        {
          id: 'features.file_upload',
          name: 'File upload',
          description: 'Upload files to chat',
          category: 'capabilities',
          type: 'boolean',
          default_value: false,
        },
        {
          id: 'features.export_conversations',
          name: 'Export conversations',
          description: 'Export chat history',
          category: 'data',
          type: 'boolean',
          default_value: false,
        },
        {
          id: 'features.custom_prompts',
          name: 'Custom prompts',
          description: 'Create custom prompt templates',
          category: 'ai',
          type: 'boolean',
          default_value: false,
        },
        {
          id: 'features.team_workspaces',
          name: 'Team workspaces',
          description: 'Shared team environments',
          category: 'collaboration',
          type: 'boolean',
          default_value: false,
        }
      ];

      return {
        success: true,
        data: fallbackDefinitions
      };
    }
  });

  /**
   * Get current usage summary for all tracked limits
   */
  ipcMain.handle('entitlements:getUsage', async (event, userId: string) => {
    try {
      console.log('[Entitlements] Fetching usage summary for user:', userId);
      const data = usageManager.getUsageSummary(userId);
      return {
        success: true,
        data: data
      };
    } catch (error: any) {
      console.error('[Entitlements] ❌ Failed to fetch usage summary:', error);
      return {
        success: false,
        error: error.message
      };
    }
  });

  console.log('[Entitlements] ✅ Handlers registered');
}

