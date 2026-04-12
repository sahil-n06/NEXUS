import { ipcMain } from 'electron';
import DatabaseConnection from '../database/connection';
import SessionManager from '../services/SessionManager';

export function registerProfileHandlers() {

  /**
   * ---------------------------------------------------------
   * GET PROFILE
   * ---------------------------------------------------------
   */
  ipcMain.handle('profile:get', async () => {
    try {
      const session = SessionManager.getInstance().getSession();

      if (!session?.userId) {
        return { success: false, error: 'No active session' };
      }

      const db = DatabaseConnection.getConnection();
      if (!db) {
        return { success: false, error: 'Database not initialized' };
      }

      let profile = db
        .prepare('SELECT * FROM user_profile WHERE id = ?')
        .get(session.userId);

      // ---------------------------------------------------------
      // IDENTITY ADOPTION (if missing)
      // ---------------------------------------------------------
      if (!profile) {
        console.log(`[profile:get] 👤 Profile not found for session ID: ${session.userId}. Attempting identity adoption...`);
        const now = Date.now();

        try {
          // If no profile exists for this session ID, create one using session data
          db.prepare(`
            INSERT OR REPLACE INTO user_profile
            (id, name, email, bio, role, status, preferences, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(
            session.userId,
            session.name || 'User',
            session.email || 'user@nexusai.app',
            '',
            session.role || 'user',
            'active',
            JSON.stringify({
              theme: 'system',
              emailNotifications: false,
              soundEffects: false,
              compactMode: false,
              tracks: [],
              global_s: 0,
              global_ts: now
            }),
            now,
            now
          );

          profile = db
            .prepare('SELECT * FROM user_profile WHERE id = ?')
            .get(session.userId);
            
          console.log(`[profile:get] ✅ Identity adopted successfully for: ${session.email} with metadata placeholders`);
        } catch (dbError) {
          console.error('[profile:get] ❌ Identity adoption failed:', dbError);
        }
      } else {
        // Log profile found for debugging
        console.log(`[profile:get] ✅ Profile found for: ${profile.email} (ID: ${profile.id})`);
      }

      // ---------------------------------------------------------
      // ENTITLEMENT SAFE INIT
      // ---------------------------------------------------------
      try {
        const SubscriptionRepository =
          require('../database/repositories/SubscriptionRepository').default;

        const subRepo = new SubscriptionRepository(db); // ✅ FIXED

        const cache = subRepo.getSubscriptionCache(session.userId);

        if (!cache) {
          subRepo.initializeFreeTierEntitlements(session.userId);
        }

      } catch (e) {
        console.warn('[profile:get] Entitlement init skipped:', e);
      }

      let preferences = {
        theme: 'system',
        emailNotifications: false,
        soundEffects: false,
        compactMode: false,
      };

      if (profile?.preferences) {
        try {
          preferences = JSON.parse(profile.preferences);
        } catch { }
      }

      const totalChats = db
        .prepare('SELECT COUNT(*) as count FROM conversations WHERE user_id = ?')
        .get(session.userId)?.count || 0;

      return {
        success: true,
        data: {
          id: profile.id,
          name: profile.name,
          email: profile.email,
          role: profile.role || 'user',
          status: profile.status || 'active',
          bio: profile.bio || '',
          avatar: profile.profile_image_url || undefined,
          createdAt: new Date(profile.created_at).toISOString(),
          totalChats,
          preferences,
        },
      };

    } catch (error: any) {
      console.error('[profile:get] Error:', error);
      return { success: false, error: error.message };
    }
  });

  /**
   * ---------------------------------------------------------
   * PROFILE INITIALIZE (CRITICAL FIX)
   * ---------------------------------------------------------
   */
  ipcMain.handle('profile:initialize', async (event, userData) => {
    try {
      const db = DatabaseConnection.getConnection();
      if (!db) {
        return { success: false, error: 'Database not initialized' };
      }

      const now = Date.now();

      // Identity Adoption
      db.prepare(`
        INSERT OR REPLACE INTO user_profile
        (id, name, email, role, status, email_verified, bio, preferences, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        userData.userId,
        userData.name || 'User',
        userData.email,
        userData.role || 'user',
        userData.status || 'active',
        0,
        '',
        JSON.stringify({
          theme: 'system',
          emailNotifications: false,
          soundEffects: false,
          compactMode: false,
          tracks: [],
          global_s: 0,
          global_ts: now
        }),
        now,
        now
      );

      // ---------------------------------------------------------
      // MIGRATION FIX (NO getInstance)
      // ---------------------------------------------------------
      try {
        const SubscriptionRepository =
          require('../database/repositories/SubscriptionRepository').default;

        const subRepo = new SubscriptionRepository(db); // ✅ FIXED

        subRepo.migrateToLicenseDetails(userData.userId);

        if (event?.sender) {
          event.sender.send('profile:updated');
        }

      } catch (migrationError) {
        console.warn('[profile:initialize] Migration skipped:', migrationError);
      }

      const profile = db
        .prepare('SELECT * FROM user_profile WHERE id = ?')
        .get(userData.userId);

      return {
        success: true,
        data: {
          id: profile.id,
          name: profile.name,
          email: profile.email,
          role: profile.role || 'user',
          status: profile.status || 'active',
          bio: profile.bio || '',
          avatar: profile.profile_image_url || undefined,
          createdAt: new Date(profile.created_at).toISOString(),
          totalChats: 0,
          preferences: profile.preferences
            ? JSON.parse(profile.preferences)
            : {},
        },
      };

    } catch (error: any) {
      console.error('[profile:initialize] Error:', error);
      return { success: false, error: error.message };
    }
  });

  /**
   * ---------------------------------------------------------
   * UPDATE PROFILE
   * ---------------------------------------------------------
   */
  ipcMain.handle('profile:update', async (event, updates: any) => {
    try {
      const session = SessionManager.getInstance().getSession();
      if (!session?.userId) {
        return { success: false, error: 'No active session' };
      }

      const db = DatabaseConnection.getConnection();
      if (!db) {
        return { success: false, error: 'Database not initialized' };
      }

      const now = Date.now();

      // Get current profile for merging preferences
      const currentProfile = db.prepare('SELECT preferences FROM user_profile WHERE id = ?').get(session.userId);

      // Handle preferences updates with deep merge (partial)
      let currentPrefs: any = {};
      try {
        currentPrefs = currentProfile?.preferences ? JSON.parse(currentProfile.preferences) : {};
      } catch (e) {
        console.warn('[profile:update] Failed to parse existing preferences:', e);
      }

      // PRESERVE TELEMETRY: If tracks exist in DB but not in our update, KEEP THEM
      let telemetryTracks = currentPrefs.tracks || [];
      let globalS = currentPrefs.global_s !== undefined ? currentPrefs.global_s : 0;
      let globalTs = currentPrefs.global_ts || Date.now();

      let finalPreferences = { ...currentPrefs };

      if (updates.preferences) {
        // Simple merge for top-level categories
        finalPreferences = {
          ...finalPreferences,
          ...updates.preferences,
          // Support deeper merge for specific keys if needed
          ui: { ...(finalPreferences.ui || {}), ...(updates.preferences.ui || {}) },
          notifications: { ...(finalPreferences.notifications || {}), ...(updates.preferences.notifications || {}) },
          contextWindow: { ...(finalPreferences.contextWindow || {}), ...(updates.preferences.contextWindow || {}) },
          systemPrompt: { ...(finalPreferences.systemPrompt || {}), ...(updates.preferences.systemPrompt || {}) }
        };
      }

      // RE-INJECT TELEMETRY: Ensure tracks are never lost during standard profile updates
      if (telemetryTracks.length > 0) {
        finalPreferences.tracks = telemetryTracks;
        finalPreferences.global_s = globalS;
        finalPreferences.global_ts = globalTs;
        console.log(`[profile:update] 🛡️ Preserved ${telemetryTracks.length} telemetry tracks`);
      }

      // Update basic fields
      const name = updates.name || session.name;
      const bio = updates.bio !== undefined ? updates.bio : (currentProfile?.bio || '');
      const profileImageUrl = updates.profile_image_url || currentProfile?.profile_image_url || '';

      db.prepare(`
        UPDATE user_profile 
        SET name = ?, bio = ?, profile_image_url = ?, preferences = ?, updated_at = ?
        WHERE id = ?
      `).run(
        name,
        bio,
        profileImageUrl,
        JSON.stringify(finalPreferences),
        now,
        session.userId
      );

      console.log(`[profile:update] ✅ Profile updated for: ${session.userId}`);

      // Notify other windows/processes if needed (via onUpdate)
      // Note: This is usually handled by the frontend reloading, but we can emit if there's a listener

      return { success: true };
    } catch (error: any) {
      console.error('[profile:update] Failed:', error);
      return { success: false, error: error.message };
    }
  });

  /**
   * ---------------------------------------------------------
   * GET LICENSE
   * ---------------------------------------------------------
   */
  ipcMain.handle('profile:getLicense', async () => {
    try {
      const session = SessionManager.getInstance().getSession();
      if (!session?.userId) {
        return { success: true, data: null };
      }

      const db = DatabaseConnection.getConnection();
      if (!db) {
        return { success: true, data: null };
      }

      const license = db
        .prepare('SELECT * FROM license_details WHERE user_id = ?')
        .get(session.userId);

      if (!license) {
        return { success: true, data: null };
      }

      const isCoupon =
        license.stripe_customer_id === 'coupon' ||
        String(license.stripe_subscription_id || '').startsWith('coupon_');

      const isPro =
        ((license.status === 'active' || license.status === 'paid') &&
          license.plan_id &&
          license.plan_id !== 'trial') ||
        isCoupon;

      return {
        success: true,
        data: {
          id: license.id,
          status: license.status || 'trial',
          planName: license.plan_name || (isCoupon ? 'Coupon Plan' : 'Free Trial'),
          planId: license.plan_id,
          price: license.price || 0,
          currency: license.currency || 'AUD',
          billingPeriod: license.billing_period,
          trialEndsAt: license.trial_ends_at,
          nextBillingDate: license.next_billing_date,
          isPro,
        },
      };

    } catch (error: any) {
      console.error('[profile:getLicense] Error:', error);
      return { success: false, error: error.message };
    }
  });

  /**
   * ---------------------------------------------------------
   * UPDATE BETA CONSENT
   * ---------------------------------------------------------
   */
  ipcMain.handle('profile:updateBetaConsent', async (event, consent: boolean) => {
    try {
      const session = SessionManager.getInstance().getSession();
      if (!session?.userId) {
        return { success: false, error: 'No active session' };
      }

      const db = DatabaseConnection.getConnection();
      const currentProfile = db.prepare('SELECT preferences FROM user_profile WHERE id = ?').get(session.userId);

      let preferences: any = {
        theme: 'system',
        emailNotifications: false,
        soundEffects: false,
        compactMode: false,
        betaConsent: false
      };

      if (currentProfile?.preferences) {
        try {
          const parsed = JSON.parse(currentProfile.preferences);
          preferences = { ...preferences, ...parsed };
        } catch (e) {}
      }

      preferences.betaConsent = consent;

      db.prepare('UPDATE user_profile SET preferences = ?, updated_at = ? WHERE id = ?')
        .run(JSON.stringify(preferences), Date.now(), session.userId);

      return { success: true };
    } catch (error: any) {
      console.error('[profile:updateBetaConsent] Failed:', error);
      return { success: false, error: error.message };
    }
  });

  /**
   * ---------------------------------------------------------
   * GET USER MEMORY (AI Context Document)
   * ---------------------------------------------------------
   */
  ipcMain.handle('profile:getUserMemory', async () => {
    try {
      const session = SessionManager.getInstance().getSession();
      if (!session?.userId) {
        return { success: false, error: 'No active session' };
      }

      const db = DatabaseConnection.getConnection();
      const row = db
        .prepare('SELECT ai_user_context FROM user_profile WHERE id = ?')
        .get(session.userId) as { ai_user_context: string | null } | undefined;

      if (!row) {
        return { success: true, data: null };
      }

      let context = null;
      if (row.ai_user_context) {
        try {
          context = JSON.parse(row.ai_user_context);
        } catch {
          context = null;
        }
      }

      return { success: true, data: context };
    } catch (error: any) {
      console.error('[profile:getUserMemory] Error:', error);
      return { success: false, error: error.message };
    }
  });

  /**
   * ---------------------------------------------------------
   * UPDATE USER MEMORY (Rich AI Context Document)
   * Merges new insights using frequency-weighted skill scoring,
   * goal deduplication, domain detection, and style learning.
   * ---------------------------------------------------------
   */
  ipcMain.handle('profile:updateUserMemory', async (_event, update: {
    skills?: Record<string, number>;
    topics?: string[];
    recent_goals?: string[];
    domains?: string[];
    style?: string;
    primary_language?: string;
    question_themes?: string[];
  }) => {
    try {
      const session = SessionManager.getInstance().getSession();
      if (!session?.userId) {
        return { success: false, error: 'No active session' };
      }

      const db = DatabaseConnection.getConnection();
      const row = db
        .prepare('SELECT ai_user_context FROM user_profile WHERE id = ?')
        .get(session.userId) as { ai_user_context: string | null } | undefined;

      // Default memory shape
      let memory: {
        summary: string;
        skills: Record<string, number>;
        recent_goals: string[];
        domains: string[];
        style: string;
        primary_language: string;
        question_themes: string[];
        conversation_count: number;
        last_updated: string;
      } = {
        summary: '',
        skills: {},
        recent_goals: [],
        domains: [],
        style: 'unknown',
        primary_language: '',
        question_themes: [],
        conversation_count: 0,
        last_updated: new Date().toISOString(),
      };

      if (row?.ai_user_context) {
        try {
          const parsed = JSON.parse(row.ai_user_context);
          memory = { ...memory, ...parsed };
          // Ensure skills is always an object (migrate from old topics array)
          if (Array.isArray(memory.skills)) {
            const skillMap: Record<string, number> = {};
            (memory.skills as any as string[]).forEach((s: string) => { skillMap[s] = 1; });
            memory.skills = skillMap;
          }
        } catch {
          // Keep defaults on parse error
        }
      }

      // ── Merge Skills (frequency-weighted accumulation, decay older scores) ──
      if (update.skills && Object.keys(update.skills).length > 0) {
        for (const [skill, score] of Object.entries(update.skills)) {
          memory.skills[skill] = (memory.skills[skill] || 0) + score;
        }
        // Apply soft decay to everything (0.97 per conversation = slow forgetting)
        for (const skill in memory.skills) {
          memory.skills[skill] *= 0.97;
        }
        // Prune skills with negligible score (< 0.2) to keep memory lean
        for (const skill in memory.skills) {
          if (memory.skills[skill] < 0.2) delete memory.skills[skill];
        }
        // Cap at top 30 skills
        const sorted = Object.entries(memory.skills)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 30);
        memory.skills = Object.fromEntries(sorted);
      }

      // ── Merge Goals (newest first, deduplicated, max 8) ──
      if (update.recent_goals && update.recent_goals.length > 0) {
        const combined = [...update.recent_goals, ...memory.recent_goals];
        // Fuzzy deduplicate: remove goals that share >70% of words with an existing one
        const unique: string[] = [];
        for (const goal of combined) {
          const goalWords = new Set(goal.toLowerCase().split(/\s+/).filter(w => w.length > 3));
          const isDup = unique.some(existing => {
            const existingWords = new Set(existing.toLowerCase().split(/\s+/).filter(w => w.length > 3));
            const shared = [...goalWords].filter(w => existingWords.has(w)).length;
            return goalWords.size > 0 && shared / goalWords.size > 0.7;
          });
          if (!isDup) unique.push(goal);
        }
        memory.recent_goals = unique.slice(0, 8);
      }

      // ── Merge Domains (deduplicated, max 6) ──
      if (update.domains && update.domains.length > 0) {
        const merged = [...new Set([...update.domains, ...memory.domains])];
        memory.domains = merged.slice(0, 6);
      }

      // ── Update Communication Style (confidence-weighted, don't overwrite unless strong signal) ──
      if (update.style && update.style !== 'unknown') {
        memory.style = update.style;
      }

      // ── Update Primary Language (only override if new signal is non-empty) ──
      if (update.primary_language) {
        // Update if primary language has higher accumulated skill score
        const newLangScore = memory.skills[update.primary_language] || 0;
        const currentLangScore = memory.primary_language ? (memory.skills[memory.primary_language] || 0) : 0;
        if (!memory.primary_language || newLangScore >= currentLangScore) {
          memory.primary_language = update.primary_language;
        }
      }

      // ── Merge Question Themes (keep unique, max 10) ──
      if (update.question_themes && update.question_themes.length > 0) {
        const merged = [...new Set([...update.question_themes, ...memory.question_themes])];
        memory.question_themes = merged.slice(0, 10);
      }

      // ── Auto-generate summary from accumulated data ──
      memory.conversation_count += 1;
      memory.last_updated = new Date().toISOString();

      // Regenerate summary every 3 conversations (keeps it fresh but not noisy)
      if (memory.conversation_count % 3 === 0 || !memory.summary) {
        const topSkills = Object.entries(memory.skills)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 5)
          .map(([s]) => s);

        const summaryParts: string[] = [];
        if (topSkills.length > 0) summaryParts.push(`Works with ${topSkills.join(', ')}`);
        if (memory.domains.length > 0) summaryParts.push(`focused on ${memory.domains.slice(0, 3).join(' and ')}`);
        if (memory.primary_language) summaryParts.push(`primary language: ${memory.primary_language}`);
        if (memory.style && memory.style !== 'unknown') {
          const styleDesc: Record<string, string> = {
            terse: 'prefers concise answers', detailed: 'prefers detailed explanations',
            exploratory: 'likes to explore concepts',
          };
          if (styleDesc[memory.style]) summaryParts.push(styleDesc[memory.style]);
        }
        memory.summary = summaryParts.join('; ');
      }

      db.prepare('UPDATE user_profile SET ai_user_context = ?, updated_at = ? WHERE id = ?')
        .run(JSON.stringify(memory), Date.now(), session.userId);

      const topSkillCount = Object.keys(memory.skills).length;
      console.log(`[profile:updateUserMemory] ✅ Memory updated for ${session.userId}: skills=${topSkillCount} goals=${memory.recent_goals.length} conversations=${memory.conversation_count}`);
      return { success: true };
    } catch (error: any) {
      console.error('[profile:updateUserMemory] Error:', error);
      return { success: false, error: error.message };
    }
  });

  /**
   * ---------------------------------------------------------
   * CLEAR USER MEMORY
   * Resets all AI context for the current user.
   * ---------------------------------------------------------
   */
  ipcMain.handle('profile:clearUserMemory', async () => {
    try {
      const session = SessionManager.getInstance().getSession();
      if (!session?.userId) {
        return { success: false, error: 'No active session' };
      }

      const db = DatabaseConnection.getConnection();
      db.prepare('UPDATE user_profile SET ai_user_context = NULL, updated_at = ? WHERE id = ?')
        .run(Date.now(), session.userId);

      console.log(`[profile:clearUserMemory] ✅ Memory cleared for ${session.userId}`);
      return { success: true };
    } catch (error: any) {
      console.error('[profile:clearUserMemory] Error:', error);
      return { success: false, error: error.message };
    }
  });

  console.log('[IPC] Profile handlers registered');
}
