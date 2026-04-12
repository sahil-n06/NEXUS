import { ipcMain } from 'electron'
import DatabaseConnection from '../database/connection'
import { v4 as uuidv4 } from 'uuid'
import SubscriptionRepositoryFactory from '../database/repositories/SubscriptionRepositoryFactory';
import LocalBackendManager from '../services/LocalBackendManager'
import SessionManager from '../services/SessionManager'
import CloudResponseNormalizer from '../services/CloudResponseNormalizer'

export function registerUserHandlers() {

  // ============================================================
  // CHECK USER EXISTS
  // ============================================================
  ipcMain.handle('user:checkExists', async (event, userId: string) => {
    try {
      const db = DatabaseConnection.getConnection()
      if (!db) return { success: false, error: 'Database not initialized' }

      const result = db.prepare(`SELECT id FROM user_profile WHERE id = ?`).get(userId)

      return {
        success: true,
        exists: !!result,
        data: result || null,
      }
    } catch (error: any) {
      return { success: false, error: error.message, exists: false }
    }
  })

  // ============================================================
  // STORE CACHE (UNCHANGED)
  // ============================================================
  ipcMain.handle('user:storeCache', async (event, userData: any) => {
    try {
      const db = DatabaseConnection.getConnection()
      if (!db) return { success: false, error: 'Database not initialized' }

      const localUserId =
        SessionManager.getInstance().getSession()?.userId || 'desktop-user'

      const cloudUserId = userData.userId ?? null

      const existing = db
        .prepare(`SELECT id FROM user_profile_cache WHERE local_user_id = ?`)
        .get(localUserId)

      console.log(`[user:storeCache] 💾 Storing user in cache. localUserId: ${localUserId}, cloudUserId: ${cloudUserId}`);
      const payload = {
        id: uuidv4(),
        local_user_id: localUserId,
        cloud_user_id: cloudUserId,
        name: userData.name,
        email: userData.email,
        role: userData.role || 'user',
        status: userData.status || 'active',
        subscription_data: JSON.stringify(userData.subscription || {}),
        authentication_data: JSON.stringify(userData.authentication || {}),
        entitlements_data: JSON.stringify(userData.entitlements || {}),
        created_at: Date.now(),
        updated_at: Date.now(),
      }

      if (existing) {
        console.log(`[user:storeCache] 🔄 Updating existing cache for: ${localUserId}`);
        db.prepare(`
          UPDATE user_profile_cache 
          SET cloud_user_id=?, name=?, email=?, role=?, status=?,
              subscription_data=?, authentication_data=?, entitlements_data=?, updated_at=?
          WHERE local_user_id=?
        `).run(
          cloudUserId,
          payload.name,
          payload.email,
          payload.role,
          payload.status,
          payload.subscription_data,
          payload.authentication_data,
          payload.entitlements_data,
          payload.updated_at,
          localUserId
        )
      } else {
        console.log(`[user:storeCache] ➕ Inserting new cache for: ${localUserId}`);
        db.prepare(`
          INSERT INTO user_profile_cache 
          (id, local_user_id, cloud_user_id, name, email, role, status,
           subscription_data, authentication_data, entitlements_data,
           created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          payload.id,
          payload.local_user_id,
          payload.cloud_user_id,
          payload.name,
          payload.email,
          payload.role,
          payload.status,
          payload.subscription_data,
          payload.authentication_data,
          payload.entitlements_data,
          payload.created_at,
          payload.updated_at
        )
      }

      console.log(`[user:storeCache] ✅ Cache operation successful`);
      return { success: true }
    } catch (error: any) {
      return { success: false, error: error.message }
    }
  })

  // ============================================================
  // MIGRATE TO PERMANENT (FULLY NORMALIZER BASED)
  // ============================================================
  ipcMain.handle('user:migrateToPermanent', async (event, userId: string) => {
    try {
      console.log('[user:migrateToPermanent] Starting migration for:', userId)

      try {
        console.log('[user:migrateToPermanent] 🔄 Syncing fresh data before migration...');
        await LocalBackendManager.syncAllUserData(userId)
      } catch (syncErr) {
        console.warn('[user:migrateToPermanent] ⚠️ Background sync failed (continuing with cache):', syncErr)
      }

      const db = DatabaseConnection.getConnection()
      if (!db) return { success: false, error: 'Database not initialized' }

      console.log('[user:migrateToPermanent] 🔍 Looking up cache for userId:', userId);
      let cache = db
        .prepare(`SELECT * FROM user_profile_cache WHERE cloud_user_id = ?`)
        .get(userId)

      if (!cache) {
        console.log('[user:migrateToPermanent] ⚠️ cloud_user_id mismatch, trying local_user_id:', userId);
        cache = db
          .prepare(`SELECT * FROM user_profile_cache WHERE local_user_id = ?`)
          .get(userId)
      }

      if (!cache) {
        // Log all available cache entries for debugging
        const allCache = db.prepare(`SELECT local_user_id, cloud_user_id, email FROM user_profile_cache`).all();
        console.error('[user:migrateToPermanent] ❌ No cache data found for:', userId);
        console.error('[user:migrateToPermanent] 📊 Available cache entries:', JSON.stringify(allCache, null, 2));
        return { success: false, error: 'No cache data found' }
      }

      console.log('[user:migrateToPermanent] ✅ Cache found for:', cache.email);
      let subscription = JSON.parse(cache.subscription_data || '{}')

      if (subscription.data && !subscription.plan) {
        subscription = subscription.data
      }

      // ✅ NORMALIZER
      const normalized = CloudResponseNormalizer.normalize(subscription)

      const { user, authentication } = normalized
      const permanentUserId =
        cache.cloud_user_id || cache.local_user_id

      // USER PROFILE
      db.prepare(`
        INSERT OR REPLACE INTO user_profile
        (id, name, email, role, status, tags, created_at, last_seen, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        permanentUserId,
        user.name,
        user.email,
        user.role,
        user.status,
        JSON.stringify(user.tags || []),
        cache.created_at,
        Date.now(),
        Date.now()
      )

      // AUTH
      db.prepare(`
        INSERT OR REPLACE INTO user_authentication
        (id, user_id, session_token, refresh_token, expires_at,
         session_type, session_duration, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        uuidv4(),
        permanentUserId,
        authentication.sessionToken || '',
        authentication.refreshToken || '',
        authentication.expiresAt
          ? new Date(authentication.expiresAt).getTime()
          : Date.now() + 24 * 60 * 60 * 1000,
        normalized.subscription.status,
        '30 days',
        cache.created_at,
        Date.now()
      )

      // LICENSE + ENTITLEMENTS VIA REPO
      if (normalized.hasServerEntitlements) {
        SubscriptionRepositoryFactory.getInstance().migrateToLicenseDetails(permanentUserId)
      } else {
        SubscriptionRepositoryFactory.getInstance().initializeFreeTierEntitlements(permanentUserId)
      }

      // PREFERENCES
      db.prepare(`
        INSERT OR REPLACE INTO user_preferences
        (id, user_id, default_model, offline_mode,
         notifications_enabled, auto_sync, preferences_json,
         created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        uuidv4(),
        permanentUserId,
        'Choose Model',
        1,
        1,
        1,
        JSON.stringify({ theme: 'dark', language: 'en', auto_save_chats: true }),
        cache.created_at,
        Date.now()
      )

      // ONBOARDING
      db.prepare(`
        INSERT OR REPLACE INTO onboarding_progress
        (id, user_id, onboarding_phase,
         ollama_installed, models_downloaded, completed,
         created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        uuidv4(),
        permanentUserId,
        user.onboardingPhase || 'account_created',
        0,
        0,
        0,
        cache.created_at,
        Date.now()
      )

      // DELETE CACHE
      if (cache.cloud_user_id) {
        db.prepare(`DELETE FROM user_profile_cache WHERE cloud_user_id = ?`)
          .run(cache.cloud_user_id)
      } else {
        db.prepare(`DELETE FROM user_profile_cache WHERE local_user_id = ?`)
          .run(cache.local_user_id)
      }

      if (event.sender) event.sender.send('profile:updated')

      return { success: true }
    } catch (error: any) {
      return { success: false, error: error.message }
    }
  })

  // ============================================================
  // UPDATE PERMANENT (NORMALIZER BASED)
  // ============================================================
  ipcMain.handle('user:updatePermanent', async (event, userData: any) => {
    try {
      const db = DatabaseConnection.getConnection()
      if (!db) return { success: false, error: 'Database not initialized' }

      const normalized = CloudResponseNormalizer.normalize(userData)

      // PROFILE UPDATE
      db.prepare(`
        UPDATE user_profile
        SET name=?, email=?, status=?, tags=?, last_seen=?, updated_at=?
        WHERE id=?
      `).run(
        normalized.user.name,
        normalized.user.email,
        normalized.user.status,
        JSON.stringify(normalized.user.tags || []),
        Date.now(),
        Date.now(),
        userData.userId
      )

      // SUBSCRIPTION UPDATE
      if (normalized.hasServerEntitlements) {
        SubscriptionRepositoryFactory.getInstance().updateEntitlements(
          userData.userId,
          normalized.entitlements,
          normalized.subscription
        )
      }

      // AUTH UPDATE
      if (normalized.authentication.sessionToken) {
        db.prepare(`
          UPDATE user_authentication
          SET session_token=?, refresh_token=?, expires_at=?, updated_at=?
          WHERE user_id=?
        `).run(
          normalized.authentication.sessionToken,
          normalized.authentication.refreshToken,
          normalized.authentication.expiresAt
            ? new Date(normalized.authentication.expiresAt).getTime()
            : null,
          Date.now(),
          userData.userId
        )
      }

      // ONBOARDING UPDATE
      if (normalized.user.onboardingPhase) {
        db.prepare(`
          UPDATE onboarding_progress
          SET onboarding_phase=?, updated_at=?
          WHERE user_id=?
        `).run(
          normalized.user.onboardingPhase,
          Date.now(),
          userData.userId
        )
      }

      if (event.sender) event.sender.send('profile:updated')

      return { success: true }
    } catch (error: any) {
      return { success: false, error: error.message }
    }
  })

  console.log('✅ User handlers registered')
}
