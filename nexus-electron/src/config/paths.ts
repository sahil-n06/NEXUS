import { app } from 'electron';
import path from 'path';
import fs from 'fs';

/**
 * AppPaths - Cross-platform application paths manager
 * Handles all file system paths for user data, database, models, etc.
 * 
 * All user data is stored in the OS-specific user data directory:
 * Windows: C:\Users\{username}\AppData\Roaming\Nexus
 * Mac: ~/Library/Application Support/Nexus
 * Linux: ~/.config/Nexus
 * 
 * Structure follows nexus-app architecture defined in Copilot instructions
 */
class AppPaths {
  /**
   * Get user data directory (OS-specific)
   * This is the root directory for all app data
   */
  static get userData(): string {
    return app.getPath('userData');
  }

  /**
   * Get nexus-app root directory (all app data)
   */
  static get nexusApp(): string {
    return this.userData; // User data is the nexus-app directory
  }

  /**
   * Get database file path
   * Location: {userData}/data/nexus.sqlite
   * Note: For multi-user support, use getDatabaseForUser() instead
   */
  static get database(): string {
    return path.join(this.userData, 'data', 'nexus.sqlite');
  }

  /**
   * Get database file path for specific user
   * Location: {userData}/data/{dbFilename}
   */
  static getDatabaseForUser(dbFilename: string): string {
    return path.join(this.userData, 'data', dbFilename);
  }

  /**
   * Get master user accounts database path
   * Location: {userData}/data/user-accounts.sqlite
   */
  static get masterDatabase(): string {
    return path.join(this.userData, 'data', 'user-accounts.sqlite');
  }

  /**
   * Get storage directory
   * Location: {userData}/storage/
   */
  static get storage(): string {
    return path.join(this.userData, 'storage');
  }

  /**
   * Get config directory
   * Location: {userData}/config/
   */
  static get config(): string {
    return path.join(this.userData, 'config');
  }

  /**
   * Get logs directory
   * Location: {userData}/logs/
   */
  static get logs(): string {
    return path.join(this.userData, 'logs');
  }

  /**
   * Get models directory (for downloaded Ollama models)
   * Location: {userData}/storage/downloaded-models/
   */
  static get models(): string {
    return path.join(this.storage, 'downloaded-models');
  }

  /**
   * Get uploads directory (user uploaded files)
   * Location: {userData}/storage/uploads/
   */
  static get uploads(): string {
    return path.join(this.storage, 'uploads');
  }

  /**
   * Get cache directory (branding assets, etc.)
   * Location: {userData}/storage/cache/
   */
  static get cache(): string {
    return path.join(this.storage, 'cache');
  }

  /**
   * Ensure all required directories exist
   * Called on app startup
   */
  static ensureDirectories(): void {
    const dirs = [
      this.userData,
      path.join(this.userData, 'data'),
      this.storage,
      this.config,
      this.logs,
      this.models,
      this.uploads,
      this.cache,
      path.join(this.storage, 'exports'),
      path.join(this.storage, 'avatars'),
      path.join(this.storage, 'models-metadata')
    ];

    dirs.forEach(dir => {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
        console.log(`[AppPaths] Created directory: ${dir}`);
      }
    });

    console.log(`[AppPaths] All directories verified`);
    console.log(`[AppPaths] NexusApp Root: ${this.nexusApp}`);
  }

  /**
   * Get full path info for debugging
   */
  static getPathInfo(): Record<string, string> {
    return {
      userData: this.userData,
      nexusApp: this.nexusApp,
      database: this.database,
      storage: this.storage,
      config: this.config,
      logs: this.logs,
      models: this.models,
      uploads: this.uploads,
      cache: this.cache
    };
  }
}

export default AppPaths;
