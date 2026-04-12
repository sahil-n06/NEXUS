import { ipcMain, net } from 'electron';
import axios from 'axios';
import { ENV_CONFIG } from '../config/environment';
import SessionManager from '../services/SessionManager';
import SubscriptionRepository from '../database/repositories/SubscriptionRepository';
import DatabaseConnection from '../database/connection';
import { v4 as uuidv4 } from 'uuid';
import SubscriptionRepositoryFactory from '../database/repositories/SubscriptionRepositoryFactory';

/**
 * Helper: Check internet connectivity before sensitive cloud operations
 */
async function checkInternetConnectivity(): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      const request = net.request({
        method: 'HEAD',
        url: 'https://www.google.com',
      });

      const timeout = setTimeout(() => {
        request.abort();
        resolve(false);
      }, 3000);

      request.on('response', (response) => {
        clearTimeout(timeout);
        resolve(response.statusCode >= 200 && response.statusCode < 400);
      });

      request.on('error', () => {
        clearTimeout(timeout);
        resolve(false);
      });

      request.end();
    } catch (error) {
      resolve(false);
    }
  });
}

/**
 * ====================================================
 * SUBSCRIPTION & LICENSE IPC HANDLERS
 * ====================================================
 * Handles subscription caching and license management
 */

export function registerSubscriptionHandlers() {
  /**
   * 🟢 BUG FIX #1: Select and store subscription plan
   * 
   * Called after user selects plan on /auth/plans page
   * Stores plan details to license_details table
   */
  ipcMain.handle('subscription:selectPlan', async (event, userId: string, planData: any) => {
    try {
      console.log('[subscription:selectPlan] 📋 Selecting plan for user:', userId);
      console.log('[subscription:selectPlan] 📦 Plan data received:', {
        planId: planData.plan?.id,
        planName: planData.plan?.name,
        price: planData.plan?.price,
        status: planData.status,
        validUntil: planData.validUntil,
      });

      const db = DatabaseConnection.getConnection();
      if (!db) {
        return { success: false, error: 'Database not initialized' };
      }

      // Check if user_profile exists (after migration)
      const userCheckStmt = db.prepare(`SELECT id FROM user_profile WHERE id = ?`);
      const userExists = userCheckStmt.get(userId);

      if (!userExists) {
        console.warn('[subscription:selectPlan] ⚠️ User not found in user_profile, checking cache...');

        // User not yet migrated, update cache instead
        const cacheStmt = db.prepare(`
          UPDATE user_profile_cache 
          SET subscription_data = ?, updated_at = ? 
          WHERE cloud_user_id = ? OR local_user_id = ?
        `);

        const result = cacheStmt.run(
          JSON.stringify(planData),
          Date.now(),
          userId,
          userId
        );

        if (result.changes > 0) {
          console.log('[subscription:selectPlan] ✅ Plan stored in cache (migration pending)');
          return {
            success: true,
            message: 'Plan stored in cache',
            stored: 'cache'
          };
        } else {
          console.warn('[subscription:selectPlan] ⚠️ No cache record found for user');
          return {
            success: false,
            error: 'User not found in cache or permanent database'
          };
        }
      }

      // User already migrated, update license_details
      console.log('[subscription:selectPlan] 📝 Updating license_details for migrated user...');

      const nextBillingDate = planData.validUntil
        ? Math.floor(new Date(planData.validUntil).getTime() / 1000)
        : Math.floor(Date.now() / 1000) + (30 * 24 * 60 * 60);

      const subscriptionRepo = SubscriptionRepositoryFactory.getInstance();

      // Use enhanced updateEntitlements method (updates both tables)
      subscriptionRepo.updateEntitlements(userId, planData.entitlements || {}, {
        plan_id: planData.plan?.id || planData.id,
        plan_name: planData.plan?.name || planData.name || 'Unknown Plan',
        plan_display_name: planData.plan?.displayName || planData.plan?.name,
        plan_slug: planData.plan?.slug,
        price_monthly: planData.plan?.price_monthly || planData.plan?.price || 0,
        price_yearly: planData.plan?.price_yearly || 0,
        features: planData.plan?.features || [],
        validUntil: planData.validUntil,
        is_coupon_member: planData.is_coupon_member || (planData.source === 'coupon' ? 1 : 0)
      });

      console.log('[subscription:selectPlan] ✅ Entitlements updated in license_details and user_entitlements');

      // 🔔 Notify renderer that profile/subscription has changed
      // This allows frontend stores to refresh without a full app reload
      if (event.sender) {
        console.log('[subscription:selectPlan] 🔔 Sending profile:updated to renderer');
        event.sender.send('profile:updated');
      }

      return {
        success: true,
        data: {
          planName: planData.plan?.name || planData.name,
          status: planData.status || 'active'
        },
        stored: 'permanent',
        entitlementsUpdated: true
      };

    } catch (error: any) {
      console.error('[subscription:selectPlan] ❌ Error:', error);
      return { success: false, error: error.message };
    }
  });

  /**
   * Save subscription data to user_profile_cache
   * Called after successful payment
   */
  ipcMain.handle('database:subscription:saveCache', async (_event, data: any) => {
    try {
      console.log('[subscription:saveCache] 📥 Received request to save subscription data');
      console.log('[subscription:saveCache] Data:', {
        user_id: data.user_id,
        local_user_id: data.local_user_id,
        name: data.name,
        email: data.email,
        subscription_data_keys: data.subscription_data ? Object.keys(data.subscription_data) : 'none',
      });

      const result = SubscriptionRepositoryFactory.getInstance().saveSubscriptionCache({
        user_id: data.user_id,
        local_user_id: data.local_user_id,
        name: data.name,
        email: data.email,
        subscription_data: data.subscription_data,
        entitlements_data: data.entitlements_data,
      });

      console.log('[subscription:saveCache] ✅ Successfully saved subscription cache');
      return { success: true, message: 'Subscription cached successfully', data: result };
    } catch (error: any) {
      console.error('[subscription:saveCache] ❌ Error:', error);
      return { success: false, error: error.message || error.toString() };
    }
  });

  /**
   * Get cached subscription data
   */
  ipcMain.handle('database:subscription:getCache', async (_event, userId: string) => {
    try {
      const cached = SubscriptionRepositoryFactory.getInstance().getSubscriptionCache(userId);
      return { success: true, data: cached };
    } catch (error: any) {
      console.error('[subscription:getCache] Error:', error);
      return { success: false, error: error.message };
    }
  });

  /**
   * Migrate subscription from cache to license_details
   * Called when user completes onboarding
   */
  ipcMain.handle('database:subscription:migrate', async (event, userId: string) => {
    try {
      console.log('[subscription:migrate] Migrating subscription for user:', userId);

      SubscriptionRepositoryFactory.getInstance().migrateToLicenseDetails(userId);

      // 🔔 Notify renderer
      if (event.sender) {
        event.sender.send('profile:updated');
      }

      return { success: true, message: 'Subscription migrated to license_details' };
    } catch (error: any) {
      console.error('[subscription:migrate] Error:', error);
      return { success: false, error: error.message };
    }
  });

  /**
   * Get license details for a user
   */
  ipcMain.handle('database:subscription:getLicense', async (_event, userId: string) => {
    try {
      const license = SubscriptionRepositoryFactory.getInstance().getLicenseDetails(userId);
      return { success: true, data: license };
    } catch (error: any) {
      console.error('[subscription:getLicense] Error:', error);
      return { success: false, error: error.message };
    }
  });

  /**
   * Check if user has active subscription
   */
  ipcMain.handle('database:subscription:isActive', async (_event, userId: string) => {
    try {
      const isActive = SubscriptionRepositoryFactory.getInstance().hasActiveSubscription(userId);
      return { success: true, data: { active: isActive } };
    } catch (error: any) {
      console.error('[subscription:isActive] Error:', error);
      return { success: false, error: error.message };
    }
  });

  /**
   * 🛑 Revoke subscription (cancel renewal and reset to FREE tier)
   * 
   * CRITICAL FLOW:
   * 1. Check if user is online (required for revocation)
   * 2. Reset local DB to FREE tier (license_details & user_entitlements)
   * 3. Notify backend server to sync state
   */
  ipcMain.handle('subscription:revoke', async (event, userId: string) => {
    try {
      console.log('[subscription:revoke] 🗑️ Started revocation process for user:', userId);

      // 1. Online Check: User must be online to revoke
      const isOnline = await checkInternetConnectivity();
      console.log('[subscription:revoke] 🌐 Connectivity check:', isOnline ? 'ONLINE' : 'OFFLINE');

      if (!isOnline) {
        console.warn('[subscription:revoke] offline - blocking revocation');
        return {
          success: false,
          error: 'Internet connection required. Please connect to the internet to revoke your subscription.'
        };
      }

      const subRepo = SubscriptionRepositoryFactory.getInstance();

      // 2. Migration: Reset local database to FREE tier immediately
      console.log('[subscription:revoke] 🔄 Migrating local DB to FREE plan...');
      subRepo.initializeFreeTierEntitlements(userId);

      // 3. API Call: Notify server about the revocation
      console.log('[subscription:revoke] 📡 Notifying server...');
      const sessionManager = SessionManager.getInstance();
      const session = sessionManager.getSession();

      console.log('[subscription:revoke] 🔑 Session check:', {
        hasSession: !!session,
        hasAccessToken: !!session?.accessToken,
        userId: userId,
        apiUrl: `${ENV_CONFIG.BACKEND_API_URL}${ENV_CONFIG.BACKEND_API_PREFIX}/auth/revoke-plan`
      });

      if (!session || !session.accessToken) {
        console.warn('[subscription:revoke] ⚠️ No access token found in session. Server sync might fail.');
      }

      const response = await axios.post(
        `${ENV_CONFIG.BACKEND_API_URL}${ENV_CONFIG.BACKEND_API_PREFIX}/auth/revoke-plan`,
        {
          user_id: userId,    // Standard snake_case
          userId: userId,     // CamelCase version (likely what backend expects)
          id: userId          // Fallback ID version
        },
        {
          headers: {
            'Content-Type': 'application/json',
            'Authorization': session?.accessToken ? `Bearer ${session.accessToken}` : ''
          },
          timeout: 10000
        }
      );

      console.log('[subscription:revoke] 📡 Server response:', response.status, response.data);

      if (response.data?.success) {
        console.log('[subscription:revoke] ✅ Server successfully updated');
      } else {
        console.warn('[subscription:revoke] ⚠️ Server indicated failure but local state reset:', response.data?.error || response.status);
      }

      console.log('[subscription:revoke] ✅ Subscription successfully revoked and reset to FREE tier locally');
      return { success: true };
    } catch (error: any) {
      console.error('[subscription:revoke] ❌ Error during revocation API call:', error.message);

      // If it's a 404, the route likely doesn't exist on this backend version
      if (error.response?.status === 404) {
        console.warn('[subscription:revoke] ⚠️ API Endpoint not found (404). Check backend routes.');
      }

      // CRITICAL: We still return success: true because the LOCAL database part already finished.
      // This allows the UI to reflect the Free state immediately even if the server sync failed.
      console.log('[subscription:revoke] 🔄 Returning success: true due to successful local reset despite API fallback.');
      return {
        success: true,
        message: 'Local subscription reset Successful. Server sync failed (404/Network Error).'
      };
    }
  });
}
