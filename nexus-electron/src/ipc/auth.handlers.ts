/**
 * ========================================
 * AUTHENTICATION IPC HANDLERS
 * ========================================
 * 
 * Handles all authentication-related IPC calls
 * Routes through UserDatabaseManager for multi-user support
 * Each user gets their own isolated database file
 */

import { ipcMain } from 'electron';
import UserDatabaseManager from '../services/UserDatabaseManager';
import DatabaseConnection from '../database/connection';
import { LocalBackendManager } from '../services/LocalBackendManager';
import SubscriptionRepository from '../database/repositories/SubscriptionRepository';
import CloudResponseNormalizer from '../services/CloudResponseNormalizer';
import SubscriptionRepositoryFactory from '../database/repositories/SubscriptionRepositoryFactory';
import TelemetryService from '../services/TelemetryService';

/**
 * Register all authentication IPC handlers
 */
export function registerAuthHandlers(): void {
  const userDbManager = UserDatabaseManager.getInstance();

  // User login - Authenticate with cloud backend, then load local database
  ipcMain.handle('auth:login', async (event, credentials: { email: string; password: string }) => {
    try {
      console.log(`[Auth] Login attempt for: ${credentials.email}`);

      // Step 1: Try cloud backend authentication first (if online)
      let cloudResponse = null;
      let normalizedData = null;

      try {
        cloudResponse = await LocalBackendManager.getInstance().handleLogin(credentials);
        if (cloudResponse.success) {
          // ✅ USE NORMALIZER - Single source of truth
          normalizedData = CloudResponseNormalizer.normalize(cloudResponse);
          console.log('[Auth] Cloud authentication successful');
          console.log('[Auth] Plan type:', normalizedData.planType);
          console.log('[Auth] Has server entitlements:', normalizedData.hasServerEntitlements);
        }
      } catch (cloudError) {
        console.warn('[Auth] Cloud authentication failed, proceeding with local auth:', cloudError);
      }

      // Step 2: Authenticate with local master database
      const session = await userDbManager.loginUser(credentials.email, credentials.password);

      // Step 3: Switch to user's database
      await DatabaseConnection.initialize(session.dbPath);
      console.log(`[Auth] Switched to user database: ${session.dbFilename}`);

      // Step 4: Re-initialize LocalBackendManager with new database (FORCE)
      await LocalBackendManager.getInstance().initialize(true);
      console.log('[Auth] LocalBackendManager re-initialized with new user database');

      // Step 5: Process entitlements using normalized data
      if (normalizedData && normalizedData.hasServerEntitlements) {
        console.log('[Auth] 💳 Processing entitlements from server response...');
        try {
          const subscriptionRepo = SubscriptionRepositoryFactory.getInstance();

          // ✅ USE NORMALIZED DATA - No more manual extraction
          const { plan, entitlements, subscription, user, planType, isCouponUser } = normalizedData;

          console.log('[Auth] 📋 Plan classification:', {
            planType,
            isCouponUser,
            planName: plan.name,
            hasEntitlements: Object.keys(entitlements.capabilities).length > 0,
            hasRecentPayment: !!subscription.recentPayment
          });

          if (planType === 'paid' || planType === 'coupon') {
            // PAID or COUPON plan - Store server entitlements
            console.log(`[Auth] ✅ ${planType.toUpperCase()} plan detected, storing server entitlements...`);

            const now = Date.now();
            const licenseId = `lic_${session.userId}_${now}`;

            // Check if license_details already exists
            const existingLicense = DatabaseConnection.getConnection()
              .prepare(`SELECT id FROM license_details WHERE user_id = ?`)
              .get(session.userId);

            // Prepare features array
            const featuresJson = JSON.stringify(plan.features || []);

            // Prepare recent payment JSON if exists
            const recentPaymentJson = subscription.recentPayment
              ? JSON.stringify(subscription.recentPayment)
              : null;

            if (existingLicense) {
              console.log('[Auth] 🔄 Updating existing license_details...');
              const updateStmt = DatabaseConnection.getConnection().prepare(`
                UPDATE license_details
                SET status = ?, 
                    subscription_ends_at = ?,
                    next_billing_date = ?,
                    stripe_subscription_id = ?,
                    stripe_customer_id = ?,
                    plan_id = ?, 
                    plan_name = ?, 
                    plan_display_name = ?,
                    plan_slug = ?,
                    plan_category = ?,
                    features = ?,
                    entitlement = ?,
                    is_coupon_member = ?,
                    recent_payment = ?,
                    updated_at = ?
                WHERE user_id = ?
              `);

              updateStmt.run(
                subscription.status,
                subscription.validUntil ? new Date(subscription.validUntil).getTime() : null,
                subscription.nextBillingDate ? new Date(subscription.nextBillingDate).getTime() : null,
                subscription.stripeSubscriptionId,
                subscription.stripeCustomerId,
                plan.id,
                plan.name,
                plan.display_name,
                plan.slug,
                plan.category || 'personal',
                featuresJson,
                JSON.stringify(entitlements),
                isCouponUser ? 1 : 0,
                recentPaymentJson,
                now,
                session.userId
              );
            } else {
              console.log('[Auth] ➕ Creating new license_details...');
              const insertStmt = DatabaseConnection.getConnection().prepare(`
                INSERT INTO license_details (
                  id, user_id, status, subscription_ends_at, next_billing_date,
                  stripe_subscription_id, stripe_customer_id,
                  plan_id, plan_name, plan_display_name, plan_slug, plan_category,
                  features, entitlement, is_coupon_member, recent_payment,
                  created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
              `);

              insertStmt.run(
                licenseId,
                session.userId,
                subscription.status,
                subscription.validUntil ? new Date(subscription.validUntil).getTime() : null,
                subscription.nextBillingDate ? new Date(subscription.nextBillingDate).getTime() : null,
                subscription.stripeSubscriptionId,
                subscription.stripeCustomerId,
                plan.id,
                plan.name,
                plan.display_name,
                plan.slug,
                plan.category || 'personal',
                featuresJson,
                JSON.stringify(entitlements),
                isCouponUser ? 1 : 0,
                recentPaymentJson,
                now,
                now
              );
            }

            // Sync to user_entitlements table
            console.log('[Auth] 🔄 Syncing to user_entitlements...');

            // Check if user_entitlements exists
            const existingEnt = DatabaseConnection.getConnection()
              .prepare(`SELECT user_id FROM user_entitlements WHERE user_id = ?`)
              .get(session.userId);

            if (existingEnt) {
              const updateEntStmt = DatabaseConnection.getConnection().prepare(`
                UPDATE user_entitlements
                SET plan_id = ?, plan_name = ?,
                    capabilities = ?, limits = ?, resources = ?, 
                    deployment = ?, support = ?,
                    valid_until = ?, offline_allowed = ?,
                    synced_at = ?, updated_at = ?
                WHERE user_id = ?
              `);

              updateEntStmt.run(
                plan.id,
                plan.name,
                JSON.stringify(entitlements.capabilities || {}),
                JSON.stringify(entitlements.limits || {}),
                JSON.stringify(entitlements.resources || {}),
                JSON.stringify(entitlements.deployment || {}),
                JSON.stringify(entitlements.support || {}),
                entitlements.valid_until ? new Date(entitlements.valid_until).getTime() : null,
                entitlements.offline_allowed ? 1 : 0,
                now,
                now,
                session.userId
              );
            } else {
              const insertEntStmt = DatabaseConnection.getConnection().prepare(`
                INSERT INTO user_entitlements (
                  user_id, plan_id, plan_name,
                  capabilities, limits, resources, deployment, support,
                  valid_until, offline_allowed, synced_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
              `);

              insertEntStmt.run(
                session.userId,
                plan.id,
                plan.name,
                JSON.stringify(entitlements.capabilities || {}),
                JSON.stringify(entitlements.limits || {}),
                JSON.stringify(entitlements.resources || {}),
                JSON.stringify(entitlements.deployment || {}),
                JSON.stringify(entitlements.support || {}),
                entitlements.valid_until ? new Date(entitlements.valid_until).getTime() : null,
                entitlements.offline_allowed ? 1 : 0,
                now,
                now
              );
            }

            console.log(`[Auth] ✅ ${planType.toUpperCase()} plan entitlements stored`);
          } else {
            // FREE PLAN - Use predefined FREE tier
            console.log('[Auth] 🆓 FREE plan detected, using predefined FREE tier...');
            const subscriptionRepo = SubscriptionRepositoryFactory.getInstance();

            const existing = DatabaseConnection.getConnection()
              .prepare(`SELECT id FROM license_details WHERE user_id = ?`)
              .get(session.userId);

            if (!existing) {
              subscriptionRepo.initializeFreeTierEntitlements(session.userId);
              console.log('[Auth] ✅ Predefined FREE tier entitlements initialized');
            }
          }
        } catch (entErr) {
          console.error('[Auth] ❌ Failed to process entitlements:', entErr);
          // Fallback to FREE tier
          try {
            const subscriptionRepo = SubscriptionRepositoryFactory.getInstance();
            const existing = DatabaseConnection.getConnection()
              .prepare(`SELECT id FROM license_details WHERE user_id = ?`)
              .get(session.userId);

            if (!existing) {
              subscriptionRepo.initializeFreeTierEntitlements(session.userId);
              console.log('[Auth] ✅ FREE tier initialized as error fallback');
            }
          } catch (fallbackErr) {
            console.error('[Auth] ⚠️ Failed to initialize FREE tier fallback:', fallbackErr);
          }
        }
      } else {
        // No cloud response - initialize FREE tier for local sessions
        console.log('[Auth] ℹ️ No cloud response, initializing FREE tier...');
        try {
          const subscriptionRepo = SubscriptionRepositoryFactory.getInstance();
          const existing = DatabaseConnection.getConnection()
            .prepare(`SELECT id FROM license_details WHERE user_id = ?`)
            .get(session.userId);

          if (!existing) {
            subscriptionRepo.initializeFreeTierEntitlements(session.userId);
            console.log('[Auth] ✅ Predefined FREE tier initialized for offline user');
          }
        } catch (err) {
          console.error('[Auth] ⚠️ Failed to initialize FREE tier for offline user:', err);
        }
      }

      // Step 6: Store cloud authentication tokens (if available)
      if (normalizedData?.authentication?.sessionToken) {
        LocalBackendManager.getInstance().storedAuthToken = normalizedData.authentication.sessionToken;
        LocalBackendManager.getInstance().storedAuthProfile = cloudResponse?.data;
      }

      // Prepare response data (use normalized data if available)
      const responseData = normalizedData ? {
        user: {
          id: normalizedData.user.id,
          name: normalizedData.user.name,
          email: normalizedData.user.email,
          role: normalizedData.user.role,
          status: normalizedData.user.status,
          tags: normalizedData.user.tags,
          onboardingPhase: normalizedData.user.onboardingPhase
        },
        authentication: {
          sessionToken: normalizedData.authentication.sessionToken,
          refreshToken: normalizedData.authentication.refreshToken,
          expiresAt: normalizedData.authentication.expiresAt
        },
        plan: normalizedData.plan,
        entitlements: normalizedData.entitlements,
        subscription: normalizedData.subscription,
        planType: normalizedData.planType
      } : {
        user: {
          id: session.userId,
          email: session.userEmail,
          name: session.userName
        },
        authentication: {
          sessionToken: `local_${session.userId}`,
          tokenType: 'Local'
        }
      };

      // 📊 TELEMETRY: Track login success
      try {
        const telemetryService = TelemetryService.getInstance();
        telemetryService.trackEvent({
          phase: 'login_success',
          status: 'success',
          metadata: {
            userId: responseData.user.id,
            email: responseData.user.email,
            method: normalizedData ? 'cloud' : 'local',
            planType: normalizedData?.planType || 'free'
          }
        });
      } catch (telemetryErr) {
        console.warn('[Auth] Telemetry tracking failed for login:', telemetryErr);
      }

      return {
        success: true,
        data: responseData
      };
    } catch (error: any) {
      console.error('[Auth] Login error:', error);
      return { success: false, error: error.message || 'Login failed' };
    }
  });

  // User registration - Register with cloud backend, then create local database
  ipcMain.handle('auth:register', async (event, userData: { name: string; email: string; password: string }) => {
    try {
      console.log(`[Auth] Registration attempt for: ${userData.email}`);

      // Step 1: Try cloud backend registration first (if online)
      let cloudResponse = null;
      let normalizedData = null;

      try {
        cloudResponse = await LocalBackendManager.getInstance().handleAuth('register', userData);
        if (cloudResponse.success) {
          // ✅ USE NORMALIZER
          normalizedData = CloudResponseNormalizer.normalize(cloudResponse);
          console.log('[Auth] Cloud registration successful');
          console.log('[Auth] Plan type:', normalizedData?.planType);
        }
      } catch (cloudError) {
        console.warn('[Auth] Cloud registration failed, proceeding with local registration:', cloudError);
      }

      // Step 2: Register new user in local master database
      const userAccount = await userDbManager.registerUser(userData.name, userData.email, userData.password);

      // Step 3: Automatically login the new user
      const session = await userDbManager.loginUser(userData.email, userData.password);

      // Step 4: Switch to new user's database
      await DatabaseConnection.initialize(session.dbPath);
      console.log(`[Auth] Created and switched to new user database: ${session.dbFilename}`);

      // Step 5: Re-initialize LocalBackendManager with new database (FORCE)
      await LocalBackendManager.getInstance().initialize(true);
      console.log('[Auth] LocalBackendManager re-initialized with new user database');

      // Step 6: Initialize entitlements based on response
      if (normalizedData && normalizedData.hasServerEntitlements) {
        console.log(`[Auth] 💳 Storing ${normalizedData.planType} entitlements from registration...`);

        const subscriptionRepo = SubscriptionRepositoryFactory.getInstance();
        const now = Date.now();
        const licenseId = `lic_${userAccount.id}_${now}`;
        const db = DatabaseConnection.getConnection();

        // Prepare data
        const { plan, entitlements, subscription, user, planType, isCouponUser } = normalizedData;
        const featuresJson = JSON.stringify(plan.features || []);
        const recentPaymentJson = subscription.recentPayment
          ? JSON.stringify(subscription.recentPayment)
          : null;

        // Insert into license_details
        const insertStmt = db.prepare(`
          INSERT INTO license_details (
            id, user_id, status, subscription_ends_at, next_billing_date,
            stripe_subscription_id, stripe_customer_id,
            plan_id, plan_name, plan_display_name, plan_slug, plan_category,
            features, entitlement, is_coupon_member, recent_payment,
            created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);

        insertStmt.run(
          licenseId,
          userAccount.id,
          subscription.status,
          subscription.validUntil ? new Date(subscription.validUntil).getTime() : null,
          subscription.nextBillingDate ? new Date(subscription.nextBillingDate).getTime() : null,
          subscription.stripeSubscriptionId,
          subscription.stripeCustomerId,
          plan.id,
          plan.name,
          plan.display_name,
          plan.slug,
          plan.category || 'personal',
          featuresJson,
          JSON.stringify(entitlements),
          isCouponUser ? 1 : 0,
          recentPaymentJson,
          now,
          now
        );

        // Insert into user_entitlements
        const entStmt = db.prepare(`
          INSERT INTO user_entitlements (
            user_id, plan_id, plan_name,
            capabilities, limits, resources, deployment, support,
            valid_until, offline_allowed, synced_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);

        entStmt.run(
          userAccount.id,
          plan.id,
          plan.name,
          JSON.stringify(entitlements.capabilities || {}),
          JSON.stringify(entitlements.limits || {}),
          JSON.stringify(entitlements.resources || {}),
          JSON.stringify(entitlements.deployment || {}),
          JSON.stringify(entitlements.support || {}),
          entitlements.valid_until ? new Date(entitlements.valid_until).getTime() : null,
          entitlements.offline_allowed ? 1 : 0,
          now,
          now
        );

        console.log(`[Auth] ✅ ${planType.toUpperCase()} plan stored successfully`);
      } else {
        // No server entitlements - initialize FREE tier
        console.log('[Auth] 🟢 Initializing FREE tier entitlements...');
        const subscriptionRepo = SubscriptionRepositoryFactory.getInstance();
        subscriptionRepo.initializeFreeTierEntitlements(userAccount.id);
        console.log('[Auth] ✅ FREE tier entitlements initialized');
      }

      // 📊 TELEMETRY: Track account creation
      try {
        const telemetryService = TelemetryService.getInstance();
        telemetryService.trackEvent({
          phase: 'account_created',
          status: 'success',
          metadata: {
            userId: userAccount.id,
            email: userData.email,
            name: userData.name,
            method: normalizedData ? 'cloud' : 'local',
            planType: normalizedData?.planType || 'free',
            isOnline: normalizedData ? true : false
          }
        });
      } catch (telemetryErr) {
        console.warn('[Auth] Telemetry tracking failed for registration:', telemetryErr);
      }

      // Step 7: Store cloud authentication tokens (if available)
      if (normalizedData?.authentication?.sessionToken) {
        LocalBackendManager.getInstance().storedAuthToken = normalizedData.authentication.sessionToken;
        LocalBackendManager.getInstance().storedAuthProfile = {
          user: normalizedData.user,
          authentication: normalizedData.authentication
        };
      }

      // Prepare response
      const responseData = normalizedData ? {
        user: {
          id: userAccount.id,
          name: normalizedData.user.name,
          email: normalizedData.user.email,
          role: normalizedData.user.role,
          status: normalizedData.user.status,
          tags: normalizedData.user.tags,
          onboardingPhase: normalizedData.user.onboardingPhase
        },
        authentication: {
          sessionToken: normalizedData.authentication.sessionToken,
          refreshToken: normalizedData.authentication.refreshToken,
          expiresAt: normalizedData.authentication.expiresAt
        },
        plan: normalizedData.plan,
        entitlements: normalizedData.entitlements,
        subscription: normalizedData.subscription,
        planType: normalizedData.planType,
        local: {
          dbPath: session.dbPath,
          dbFilename: session.dbFilename
        }
      } : {
        user: {
          id: userAccount.id,
          email: userAccount.email,
          name: userAccount.name
        },
        authentication: {
          sessionToken: `local_${userAccount.id}`,
          tokenType: 'Local',
          message: 'Offline mode - using local authentication'
        },
        local: {
          dbPath: session.dbPath,
          dbFilename: session.dbFilename
        }
      };

      return {
        success: true,
        data: responseData,
        message: normalizedData ? 'Registration successful (Online)' : 'Registration successful (Offline)'
      };
    } catch (error: any) {
      console.error('[Auth] Register error:', error);
      return { success: false, error: error.message || 'Registration failed' };
    }
  });

  // User logout - Keep database but clear session
  ipcMain.handle('auth:logout', async (event) => {
    try {
      console.log('[Auth] Logout request');

      await userDbManager.logoutUser();

      return {
        success: true,
        message: 'Logged out successfully'
      };
    } catch (error: any) {
      console.error('[Auth] Logout error:', error);
      return { success: false, error: error.message };
    }
  });

  // Get current user
  ipcMain.handle('auth:getCurrentUser', async (event) => {
    try {
      const session = userDbManager.getCurrentSession();

      if (!session) {
        return {
          success: false,
          error: 'No active session'
        };
      }

      return {
        success: true,
        data: {
          id: session.userId,
          email: session.userEmail,
          name: session.userName
        }
      };
    } catch (error: any) {
      console.error('[Auth] Get current user error:', error);
      return { success: false, error: error.message };
    }
  });

  // Get all user accounts (for account switcher UI)
  ipcMain.handle('auth:getAllAccounts', async (event) => {
    try {
      const users = userDbManager.getAllUsers();
      return {
        success: true,
        data: users
      };
    } catch (error: any) {
      console.error('[Auth] Get all accounts error:', error);
      return { success: false, error: error.message };
    }
  });

  // Switch user account
  ipcMain.handle('auth:switchAccount', async (event, credentials: { email: string; password: string }) => {
    try {
      console.log(`[Auth] Switching to account: ${credentials.email}`);

      // Switch user (logout current, login new)
      const session = await userDbManager.switchUser(credentials.email, credentials.password);

      // Switch to user's database
      await DatabaseConnection.initialize(session.dbPath);
      console.log(`[Auth] Switched to user database: ${session.dbFilename}`);

      // Re-initialize LocalBackendManager with new database (FORCE)
      await LocalBackendManager.getInstance().initialize(true);
      console.log('[Auth] LocalBackendManager re-initialized with new user database');

      return {
        success: true,
        data: {
          user: {
            id: session.userId,
            email: session.userEmail,
            name: session.userName
          }
        }
      };
    } catch (error: any) {
      console.error('[Auth] Switch account error:', error);
      return { success: false, error: error.message };
    }
  });

  // Delete user account
  ipcMain.handle('auth:deleteAccount', async (event, userId: string) => {
    try {
      console.log(`[Auth] Deleting account: ${userId}`);

      const currentSession = userDbManager.getCurrentSession();
      if (currentSession && currentSession.userId === userId) {
        return {
          success: false,
          error: 'Cannot delete currently logged-in account. Please logout first.'
        };
      }

      await userDbManager.deleteUser(userId);

      return {
        success: true,
        message: 'Account deleted successfully'
      };
    } catch (error: any) {
      console.error('[Auth] Delete account error:', error);
      return { success: false, error: error.message };
    }
  });

  // Check if any users exist (for initial setup)
  ipcMain.handle('auth:hasUsers', async (event) => {
    try {
      const hasUsers = userDbManager.hasUsers();
      return {
        success: true,
        data: { hasUsers }
      };
    } catch (error: any) {
      console.error('[Auth] Has users check error:', error);
      return { success: false, error: error.message };
    }
  });

  // Update user profile
  ipcMain.handle('auth:updateProfile', async (event, updates: any) => {
    try {
      return await LocalBackendManager.getInstance().handleAuth('updateProfile', updates);
    } catch (error: any) {
      console.error('Auth updateProfile error:', error);
      return { success: false, error: error.message };
    }
  });

  // Change password
  ipcMain.handle('auth:changePassword', async (event, passwordData: { oldPassword: string; newPassword: string }) => {
    try {
      return await LocalBackendManager.getInstance().handleAuth('changePassword', passwordData);
    } catch (error: any) {
      console.error('Auth changePassword error:', error);
      return { success: false, error: error.message };
    }
  });

  // Verify email
  ipcMain.handle('auth:verifyEmail', async (event, token: string) => {
    try {
      return await LocalBackendManager.getInstance().handleAuth('verifyEmail', { token });
    } catch (error: any) {
      console.error('Auth verifyEmail error:', error);
      return { success: false, error: error.message };
    }
  });

  // Reset password
  ipcMain.handle('auth:resetPassword', async (event, email: string) => {
    try {
      return await LocalBackendManager.getInstance().handleAuth('resetPassword', { email });
    } catch (error: any) {
      console.error('Auth resetPassword error:', error);
      return { success: false, error: error.message };
    }
  });

  // Confirm password reset
  ipcMain.handle('auth:confirmPasswordReset', async (event, resetData: { token: string; newPassword: string }) => {
    try {
      return await LocalBackendManager.getInstance().handleAuth('confirmPasswordReset', resetData);
    } catch (error: any) {
      console.error('Auth confirmPasswordReset error:', error);
      return { success: false, error: error.message };
    }
  });

  // Verify stored token
  ipcMain.handle('auth:verifyToken', async (event, token: string) => {
    try {
      // This will use the verifyStoredToken method in LocalBackendManager
      const isValid = await (LocalBackendManager.getInstance() as any).verifyStoredToken(token);
      return { success: true, data: { valid: isValid } };
    } catch (error: any) {
      console.error('Auth verify token error:', error);
      return { success: false, error: error.message };
    }
  });

  // Initialize app session (check cached session and token)
  ipcMain.handle('auth:initializeSession', async (event, authData?: { token: string; profile: any }) => {
    try {
      // Store auth data in LocalBackendManager if provided
      if (authData) {
        LocalBackendManager.getInstance().storedAuthToken = authData.token;
        LocalBackendManager.getInstance().storedAuthProfile = authData.profile;
      }

      // Load cached session and verify token
      await (LocalBackendManager.getInstance() as any).loadCachedSession();

      // Get current user after session initialization
      const currentUser = await LocalBackendManager.getInstance().handleAuth('getCurrentUser', {});
      return { success: true, data: currentUser.data };
    } catch (error: any) {
      console.error('Auth initialize session error:', error);
      return { success: false, error: error.message };
    }
  });

  console.log('✅ Auth IPC handlers registered');
}

/**
 * Register admin authentication IPC handlers
 */
export function registerAdminAuthHandlers(): void {
  // Admin login
  ipcMain.handle('adminAuth:login', async (event, credentials: { email: string; password: string }) => {
    try {
      return await LocalBackendManager.getInstance().handleAuth('adminLogin', credentials);
    } catch (error: any) {
      console.error('AdminAuth login error:', error);
      return { success: false, error: error.message };
    }
  });

  // Admin logout
  ipcMain.handle('adminAuth:logout', async (event) => {
    try {
      return await LocalBackendManager.getInstance().handleAuth('adminLogout', {});
    } catch (error: any) {
      console.error('AdminAuth logout error:', error);
      return { success: false, error: error.message };
    }
  });

  // Get current admin
  ipcMain.handle('adminAuth:getCurrentAdmin', async (event) => {
    try {
      return await LocalBackendManager.getInstance().handleAuth('getCurrentAdmin', {});
    } catch (error: any) {
      console.error('AdminAuth getCurrentAdmin error:', error);
      return { success: false, error: error.message };
    }
  });

  console.log('✅ AdminAuth IPC handlers registered');
}