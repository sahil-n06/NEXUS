/**
 * ========================================
 * ONBOARDING IPC HANDLERS
 * ========================================
 * 
 * Local Electron handlers for onboarding flow
 * No cloud API calls - all checks run locally
 */

import { ipcMain } from 'electron';
import { modelScanner } from '../services/ModelScanner';
import DatabaseConnection from '../database/connection';
import SubscriptionRepository from '../database/repositories/SubscriptionRepository';
import SubscriptionRepositoryFactory from '../database/repositories/SubscriptionRepositoryFactory';

interface OnboardingConfig {
  userId: string;
  ollama_installed: boolean;
  models_selected: boolean;
  models_downloaded: boolean;
  completed: boolean;
  completed_at: string | null;
}

export function registerOnboardingHandlers(): void {
  const db = DatabaseConnection.getConnection();

  // Initialize onboarding_config table
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS onboarding_config (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        userId TEXT NOT NULL UNIQUE,
        ollama_installed INTEGER DEFAULT 0,
        models_selected INTEGER DEFAULT 0,
        models_downloaded INTEGER DEFAULT 0,
        completed INTEGER DEFAULT 0,
        completed_at TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    console.log('✅ Onboarding config table initialized');
  } catch (error) {
    console.error('❌ Failed to create onboarding_config table:', error);
  }

  /**
   * Check local GGUF runtime readiness.
   * Backward compatible IPC name is preserved for frontend stability.
   */
  ipcMain.handle('onboarding:checkOllama', async () => {
    try {
      console.log('🔍 [Onboarding] Checking local GGUF runtime...');

      const models = modelScanner.scan();
      const modelsDir = modelScanner.getModelsDir();

      return {
        success: true,
        data: {
          installed: true,
          running: true,
          version: 'node-llama-cpp',
          modelsDir,
          models: models.map((m: any) => ({
            name: m.name || m.model,
            model: m.model || m.name,
            modified_at: m.modified_at || new Date().toISOString(),
            size: m.size || 0,
            digest: m.digest || '',
            details: {
              parent_model: m.details?.parent_model || '',
              format: m.details?.format || 'gguf',
              family: m.details?.family || 'unknown',
              families: m.details?.families || [],
              parameter_size: m.details?.parameter_size || 'Unknown',
              quantization_level: m.details?.quantization_level || 'Unknown',
            },
          })),
        },
      };
    } catch (error: any) {
      console.error('❌ [Onboarding] Check Ollama failed:', error);
      return {
        success: false,
        error: error.message || 'Failed to check Ollama',
        data: {
          installed: false,
          running: false,
          version: null,
          models: [],
        },
      };
    }
  });

  /**
   * Legacy no-op for runtime compatibility.
   * LlamaCpp runtime does not require starting a background service.
   */
  ipcMain.handle('onboarding:startOllama', async () => {
    try {
      modelScanner.ensureModelsDir();
      return {
        success: true,
        message: 'Local runtime is ready. No background service required.',
      };
    } catch (error: any) {
      console.error('❌ [Onboarding] Start Ollama failed:', error);
      return {
        success: false,
        error: error.message || 'Failed to start Ollama service',
      };
    }
  });

  /**
   * Get user's onboarding configuration status
   */
  ipcMain.handle('onboarding:getConfigStatus', async (_event, userId: string) => {
    try {
      console.log(`🔍 [Onboarding] Getting config status for user: ${userId}`);

      const config = db.prepare(`
        SELECT * FROM onboarding_config WHERE userId = ?
      `).get(userId) as OnboardingConfig | undefined;

      if (!config) {
        // Create default config
        db.prepare(`
          INSERT INTO onboarding_config (userId, ollama_installed, models_selected, models_downloaded, completed)
          VALUES (?, 0, 0, 0, 0)
        `).run(userId);

        return {
          success: true,
          data: {
            completed: false,
            steps: {
              ollama_installed: false,
              models_selected: false,
              models_downloaded: false,
            },
            completed_at: null,
          },
        };
      }

      return {
        success: true,
        data: {
          completed: Boolean(config.completed),
          steps: {
            ollama_installed: Boolean(config.ollama_installed),
            models_selected: Boolean(config.models_selected),
            models_downloaded: Boolean(config.models_downloaded),
          },
          completed_at: config.completed_at,
        },
      };
    } catch (error: any) {
      console.error('❌ [Onboarding] Get config status failed:', error);
      return {
        success: false,
        error: error.message || 'Failed to get config status',
      };
    }
  });

  /**
   * Update a specific onboarding step
   */
  ipcMain.handle('onboarding:updateConfigStep', async (_event, userId: string, step: string, completed: boolean) => {
    try {
      console.log(`📝 [Onboarding] Updating step "${step}" to ${completed} for user: ${userId}`);

      // Ensure user config exists
      const existing = db.prepare('SELECT id FROM onboarding_config WHERE userId = ?').get(userId);
      if (!existing) {
        db.prepare(`
          INSERT INTO onboarding_config (userId, ollama_installed, models_selected, models_downloaded, completed)
          VALUES (?, 0, 0, 0, 0)
        `).run(userId);
      }

      // Update the specific step
      const value = completed ? 1 : 0;
      db.prepare(`
        UPDATE onboarding_config 
        SET ${step} = ?, updated_at = CURRENT_TIMESTAMP
        WHERE userId = ?
      `).run(value, userId);

      // Check if all steps are complete
      const config = db.prepare(`
        SELECT * FROM onboarding_config WHERE userId = ?
      `).get(userId) as OnboardingConfig;

      const allComplete = config.ollama_installed && config.models_selected && config.models_downloaded;

      if (allComplete && !config.completed) {
        db.prepare(`
          UPDATE onboarding_config 
          SET completed = 1, completed_at = CURRENT_TIMESTAMP
          WHERE userId = ?
        `).run(userId);
      }

      return {
        success: true,
        data: {
          completed: allComplete,
          steps: {
            ollama_installed: Boolean(config.ollama_installed),
            models_selected: Boolean(config.models_selected),
            models_downloaded: Boolean(config.models_downloaded),
          },
          completed_at: config.completed_at,
        },
      };
    } catch (error: any) {
      console.error('❌ [Onboarding] Update config step failed:', error);
      return {
        success: false,
        error: error.message || 'Failed to update config step',
      };
    }
  });

  /**
   * Mark onboarding as complete
   * Also migrates subscription data from cache to license_details if payment was made
   */
  ipcMain.handle('onboarding:markComplete', async (_event, userId: string) => {
    try {
      console.log(`✅ [Onboarding] Marking complete for user: ${userId}`);

      // Mark onboarding as complete
      db.prepare(`
        UPDATE onboarding_config 
        SET completed = 1, 
            completed_at = CURRENT_TIMESTAMP,
            updated_at = CURRENT_TIMESTAMP
        WHERE userId = ?
      `).run(userId);

      // Check if user has cached subscription data and migrate it
      try {
        const cached = SubscriptionRepositoryFactory.getInstance().getSubscriptionCache(userId);
        if (cached && cached.subscription_data) {
          console.log('[Onboarding] 📊 Found cached subscription data, migrating to license_details...');
          SubscriptionRepositoryFactory.getInstance().migrateToLicenseDetails(userId);
          console.log('[Onboarding] ✅ Subscription successfully migrated to license_details');
        }
      } catch (migrationError) {
        console.warn('[Onboarding] ⚠️ Subscription migration warning (non-critical):', migrationError);
        // Don't fail onboarding if subscription migration fails
      }

      return { success: true };
    } catch (error: any) {
      console.error('❌ [Onboarding] Mark complete failed:', error);
      return {
        success: false,
        error: error.message || 'Failed to mark onboarding complete',
      };
    }
  });

  console.log('✅ Onboarding IPC handlers registered');
}
