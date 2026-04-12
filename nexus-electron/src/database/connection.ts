import path from 'path';
import fs from 'fs';
import AppPaths from '../config/paths';
import SqlJsAdapter from './sqljs-adapter';

/**
 * DatabaseConnection - Singleton SQLite connection manager with fallback
 * 
 * Features:
 * - Tries better-sqlite3 first, falls back to sql.js WASM if native fails
 * - Singleton pattern (one connection per app)
 * - Auto-migration on first launch
 * - Foreign key enforcement (when supported)
 * - Transaction support
 * - Graceful shutdown
 * 
 * Usage:
 *   await DatabaseConnection.initialize(); // On app start
 *   const db = DatabaseConnection.getConnection(); // Get instance
 *   DatabaseConnection.close(); // On app quit
 */
class DatabaseConnection {
  private static instance: any = null;
  private static isInitialized = false;
  private static currentDbPath: string | null = null;

  /**
   * Initialize database connection and run migrations
   * Call this ONCE on app startup
   * @param dbPath - Optional custom database path (for multi-user support)
   */
  static async initialize(dbPath?: string): Promise<any> {
    const targetDbPath = dbPath || AppPaths.database;

    // If already initialized with same path, return existing connection
    if (this.instance && this.isInitialized && this.currentDbPath === targetDbPath) {
      console.log('[Database] Already initialized with same path, returning existing connection');
      return this.instance;
    }

    // If switching database, close existing connection first
    if (this.instance && this.currentDbPath !== targetDbPath) {
      console.log('[Database] Switching database, closing existing connection...');
      this.close();
    }

    // Ensure directories exist
    AppPaths.ensureDirectories();
    this.currentDbPath = targetDbPath;
    console.log(`[Database] Database path: ${targetDbPath}`);

    // Use sql.js WASM as primary database (cross-platform compatibility)
    try {
      console.log('[Database] Using sql.js WASM (primary choice for Electron compatibility)...');
      
      this.instance = new SqlJsAdapter(targetDbPath);
      await this.instance.initialize();
      
      console.log('[Database] Using sql.js WASM ✓');
      
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error('[Database] sql.js WASM initialization failed:', error);
      throw new Error(`Database initialization failed: ${errorMessage}`);
    }

    try {
      // Run migrations
      this.runMigrations();

      this.isInitialized = true;
      console.log('[Database] Initialization complete ✓');

      return this.instance;

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error('[Database] Migration failed:', error);
      throw new Error(`Database initialization failed: ${errorMessage}`);
    }
  }

  /**
   * Get database connection instance
   * Throws error if not initialized
   */
  static getConnection(): any {
    if (!this.instance || !this.isInitialized) {
      throw new Error('[Database] Not initialized. Call DatabaseConnection.initialize() first.');
    }
    return this.instance;
  }

  /**
   * Run database migrations
   * Reads SQL files from migrations/ folder and executes them in order
   */
  private static runMigrations(): void {
    try {
      console.log('[Database] Running migrations...');

      // Try multiple paths for dev and production
      const possiblePaths = [
        path.join(__dirname, '../../src/database/migrations'), // Dev mode
        path.join(__dirname, '../database/migrations'), // Built app (dist/)
        path.join(process.resourcesPath, 'database/migrations'), // Production resources
        path.join(__dirname, 'database/migrations'), // Alternative
      ];

      let migrationsPath: string | null = null;
      for (const testPath of possiblePaths) {
        console.log('[Database] Testing migration path:', testPath);
        if (fs.existsSync(testPath)) {
          migrationsPath = testPath;
          console.log('[Database] ✓ Found migrations at:', testPath);
          break;
        }
      }
      
      // Check if migrations directory exists - STRICT MODE: No fallback!
      if (!migrationsPath) {
        const errorMsg = `[Database] ❌ CRITICAL ERROR: Migrations directory not found in any location!\n` +
          `[Database] Tested paths:\n` +
          possiblePaths.map(p => `  - ${p}`).join('\n') +
          `\n[Database] This is a deployment/configuration error. Ensure migrations are properly bundled.`;
        
        console.error(errorMsg);
        throw new Error(
          'DATABASE INITIALIZATION FAILED: Migrations directory not found. ' +
          'This is a critical deployment error. Ensure dist/database/migrations exists with SQL files.'
        );
      }

      // Get all .sql files sorted by name
      const migrationFiles = fs.readdirSync(migrationsPath)
        .filter(file => file.endsWith('.sql'))
        .sort();

      if (migrationFiles.length === 0) {
        console.warn('[Database] No migration files found');
        return;
      }

      console.log(`[Database] Found ${migrationFiles.length} migration file(s)`);

      // Create migrations tracking table if not exists
      this.instance!.exec(`
        CREATE TABLE IF NOT EXISTS schema_migrations (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          filename TEXT NOT NULL UNIQUE,
          executed_at INTEGER NOT NULL
        );
      `);

      // Get already executed migrations
      const executedMigrations = this.instance!
        .prepare('SELECT filename FROM schema_migrations')
        .all()
        .map((row: any) => row.filename);

      // Execute pending migrations
      migrationFiles.forEach(filename => {
        if (executedMigrations.includes(filename)) {
          console.log(`[Database] Migration ${filename} already executed, skipping`);
          return;
        }

        console.log(`[Database] Executing migration: ${filename}`);
        
        const migrationPath = path.join(migrationsPath, filename);
        const sql = fs.readFileSync(migrationPath, 'utf8');

        // Execute migration in transaction
        const transaction = this.instance!.transaction(() => {
          this.instance!.exec(sql);
          this.instance!
            .prepare('INSERT INTO schema_migrations (filename, executed_at) VALUES (?, ?)')
            .run(filename, Date.now());
        });

        transaction();
        console.log(`[Database] Migration ${filename} executed successfully ✓`);
      });

      console.log('[Database] All migrations completed ✓');

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error('[Database] Migration failed:', error);
      throw new Error(`Migration failed: ${errorMessage}`);
    }
  }

  /**
   * Close database connection
   * Call this on app quit for clean shutdown
   */
  static close(): void {
    if (this.instance) {
      try {
        console.log('[Database] Closing connection...');
        this.instance.close();
        this.instance = null;
        this.isInitialized = false;
        this.currentDbPath = null;
        console.log('[Database] Connection closed ✓');
      } catch (error) {
        console.error('[Database] Error closing connection:', error);
      }
    }
  }

  /**
   * Get current database path
   */
  static getCurrentDbPath(): string | null {
    return this.currentDbPath;
  }

  /**
   * Check if database is initialized and ready
   */
  static isReady(): boolean {
    return this.isInitialized && this.instance !== null;
  }

  /**
   * Get database info (for debugging)
   */
  static getInfo(): Record<string, any> {
    if (!this.instance) {
      return { status: 'not_initialized' };
    }

    try {
      const info = this.instance.prepare(`
        SELECT 
          (SELECT COUNT(*) FROM sqlite_master WHERE type='table') as table_count,
          (SELECT COUNT(*) FROM schema_migrations) as migrations_count
      `).get() as { table_count: number; migrations_count: number };

      return {
        status: 'ready',
        path: this.currentDbPath || 'unknown',
        tables: info.table_count,
        migrations: info.migrations_count,
        foreignKeysEnabled: this.instance.pragma('foreign_keys', { simple: true })
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      return {
        status: 'error',
        error: errorMessage
      };
    }
  }

  /**
   * Execute raw SQL (use with caution)
   * Mainly for debugging/admin purposes
   */
  static executeRaw(sql: string): any {
    if (!this.instance) {
      throw new Error('[Database] Not initialized');
    }
    return this.instance.exec(sql);
  }

  /**
   * Backup database to specified path
   */
  static backup(backupPath: string): void {
    if (!this.instance) {
      throw new Error('[Database] Not initialized');
    }

    try {
      console.log(`[Database] Creating backup at ${backupPath}`);
      this.instance.backup(backupPath);
      console.log('[Database] Backup created successfully ✓');
    } catch (error) {
      console.error('[Database] Backup failed:', error);
      throw error;
    }
  }
}

export default DatabaseConnection;
