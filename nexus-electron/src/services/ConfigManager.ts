/**
 * ========================================
 * CONFIG MANAGER
 * ========================================
 * 
 * Manages application configuration from nexus-app/config/app.json
 * Handles reading, updating, and validating configuration
 * 
 * Features:
 * - Load config from nexus-app/config/app.json
 * - Update config values
 * - Validate config schema
 * - Provide typed config access
 */

import fs from 'fs';
import path from 'path';
import { app } from 'electron';

export interface AppConfig {
  version: string;
  appName: string;
  appearance: {
    theme: 'light' | 'dark' | 'system';
    language: string;
    accentColor: string;
  };
  models: {
    defaultModel: string | null;
    autoUpdateModels: boolean;
    backgroundModelLoading: boolean;
    providers: {
      openai: ProviderConfig;
      groq: ProviderConfig;
      perplexity: ProviderConfig;
      gemini: ProviderConfig;
      custom: ProviderConfig;
      ollama: ProviderConfig;
    };
  };
  storage: {
    maxCacheSize: string;
    clearCacheOnExit: boolean;
    autoSaveChats: boolean;
    maxConversationHistory: number;
  };
  privacy: {
    telemetryEnabled: boolean;
    crashReportsEnabled: boolean;
    localOnly: boolean;
  };
  features: {
    offlineMode: boolean;
    fileUploads: boolean;
    voiceInput: boolean;
    imageGeneration: boolean;
  };
  updates: {
    autoCheck: boolean;
    autoDownload: boolean;
    channel: 'stable' | 'beta';
  };
}

interface ProviderConfig {
  enabled: boolean;
  baseUrl: string;
}

class ConfigManager {
  private static instance: ConfigManager;
  private config: AppConfig | null = null;
  private configPath: string;
  private userDataPath: string;

  private constructor() {
    // Get user data directory
    this.userDataPath = app.getPath('userData');

    // Config file location in user's app data
    this.configPath = path.join(this.userDataPath, 'config', 'app.json');

    console.log(`[ConfigManager] Config path: ${this.configPath}`);
  }

  /**
   * Get singleton instance
   */
  static getInstance(): ConfigManager {
    if (!ConfigManager.instance) {
      ConfigManager.instance = new ConfigManager();
    }
    return ConfigManager.instance;
  }

  /**
   * Initialize config manager
   * - Creates config directory if not exists
   * - Copies default config from nexus-app/config/app.json
   * - Loads config into memory
   */
  async initialize(): Promise<void> {
    try {
      // Ensure config directory exists
      const configDir = path.dirname(this.configPath);
      if (!fs.existsSync(configDir)) {
        fs.mkdirSync(configDir, { recursive: true });
        console.log(`[ConfigManager] Created config directory: ${configDir}`);
      }

      // If config doesn't exist, copy from default
      if (!fs.existsSync(this.configPath)) {
        await this.copyDefaultConfig();
      }

      // Load config
      await this.loadConfig();

      console.log('[ConfigManager] Initialized successfully');
    } catch (error) {
      console.error('[ConfigManager] Initialization failed:', error);
      throw error;
    }
  }

  /**
   * Copy default config from embedded template to user directory
   */
  private async copyDefaultConfig(): Promise<void> {
    try {
      // Default config location (embedded in app or dev folder)
      const defaultConfigPath = app.isPackaged
        ? path.join(process.resourcesPath, 'app.asar.unpacked', 'dist', 'config', 'default-app-config.json')
        : path.join(__dirname, '../config/default-app-config.json');

      console.log(`[ConfigManager] Copying default config from: ${defaultConfigPath}`);

      if (fs.existsSync(defaultConfigPath)) {
        const defaultConfig = fs.readFileSync(defaultConfigPath, 'utf8');
        fs.writeFileSync(this.configPath, defaultConfig, 'utf8');
        console.log('[ConfigManager] Default config copied successfully');
      } else {
        // Fallback: create minimal config
        console.warn('[ConfigManager] Default config template not found, creating minimal config');
        const minimalConfig: AppConfig = this.getDefaultConfig();
        fs.writeFileSync(this.configPath, JSON.stringify(minimalConfig, null, 2), 'utf8');
      }
    } catch (error) {
      console.error('[ConfigManager] Failed to copy default config:', error);
      throw error;
    }
  }

  /**
   * Load config from file
   */
  private async loadConfig(): Promise<void> {
    try {
      const configData = fs.readFileSync(this.configPath, 'utf8');
      this.config = JSON.parse(configData) as AppConfig;
      console.log('[ConfigManager] Config loaded successfully');
    } catch (error) {
      console.error('[ConfigManager] Failed to load config:', error);
      throw error;
    }
  }

  /**
   * Get current config
   */
  getConfig(): AppConfig {
    if (!this.config) {
      throw new Error('Config not initialized. Call initialize() first.');
    }
    return this.config;
  }

  /**
   * Update config (partial update supported)
   */
  async updateConfig(updates: Partial<AppConfig>): Promise<void> {
    try {
      if (!this.config) {
        throw new Error('Config not initialized');
      }

      // Deep merge updates
      this.config = this.deepMerge(this.config, updates);

      // Save to file
      await this.saveConfig();

      console.log('[ConfigManager] Config updated successfully');
    } catch (error) {
      console.error('[ConfigManager] Failed to update config:', error);
      throw error;
    }
  }

  /**
   * Save current config to file
   */
  private async saveConfig(): Promise<void> {
    try {
      if (!this.config) {
        throw new Error('No config to save');
      }

      fs.writeFileSync(this.configPath, JSON.stringify(this.config, null, 2), 'utf8');
      console.log('[ConfigManager] Config saved successfully');
    } catch (error) {
      console.error('[ConfigManager] Failed to save config:', error);
      throw error;
    }
  }

  /**
   * Get default config (fallback)
   */
  private getDefaultConfig(): AppConfig {
    return {
      version: '1.0.0',
      appName: 'NexusApp (Individual Edition)',
      appearance: {
        theme: 'system',
        language: 'en',
        accentColor: '#61dafbaa'
      },
      models: {
        defaultModel: null,
        autoUpdateModels: true,
        backgroundModelLoading: true,
        providers: {
          openai: { enabled: false, baseUrl: 'https://api.openai.com/v1' },
          groq: { enabled: false, baseUrl: 'https://api.groq.com/openai/v1' },
          perplexity: { enabled: false, baseUrl: 'https://api.perplexity.ai' },
          gemini: { enabled: false, baseUrl: 'https://generativelanguage.googleapis.com/v1beta' },
          custom: { enabled: false, baseUrl: '' },
          ollama: { enabled: true, baseUrl: 'http://localhost:11434' }
        }
      },
      storage: {
        maxCacheSize: '5GB',
        clearCacheOnExit: false,
        autoSaveChats: true,
        maxConversationHistory: 1000
      },
      privacy: {
        telemetryEnabled: false,
        crashReportsEnabled: false,
        localOnly: true
      },
      features: {
        offlineMode: true,
        fileUploads: true,
        voiceInput: false,
        imageGeneration: false
      },
      updates: {
        autoCheck: true,
        autoDownload: false,
        channel: 'stable'
      }
    };
  }

  /**
   * Deep merge two objects
   */
  private deepMerge(target: any, source: any): any {
    const output = { ...target };

    if (this.isObject(target) && this.isObject(source)) {
      Object.keys(source).forEach(key => {
        if (this.isObject(source[key])) {
          if (!(key in target)) {
            Object.assign(output, { [key]: source[key] });
          } else {
            output[key] = this.deepMerge(target[key], source[key]);
          }
        } else {
          Object.assign(output, { [key]: source[key] });
        }
      });
    }

    return output;
  }

  /**
   * Check if value is object
   */
  private isObject(item: any): boolean {
    return item && typeof item === 'object' && !Array.isArray(item);
  }

  /**
   * Get provider config
   */
  getProvider(provider: keyof AppConfig['models']['providers']): ProviderConfig {
    if (!this.config) {
      throw new Error('Config not initialized');
    }
    return this.config.models.providers[provider];
  }

  /**
   * Update provider config
   */
  async updateProvider(
    provider: keyof AppConfig['models']['providers'],
    updates: Partial<ProviderConfig>
  ): Promise<void> {
    if (!this.config) {
      throw new Error('Config not initialized');
    }

    this.config.models.providers[provider] = {
      ...this.config.models.providers[provider],
      ...updates
    };

    await this.saveConfig();
  }

  /**
   * Get enabled providers
   */
  getEnabledProviders(): string[] {
    if (!this.config) {
      throw new Error('Config not initialized');
    }

    return Object.entries(this.config.models.providers)
      .filter(([_, config]) => config.enabled)
      .map(([name, _]) => name);
  }
}

export default ConfigManager;
