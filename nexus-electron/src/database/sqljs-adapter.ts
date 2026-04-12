import initSqlJs from 'sql.js';
import fs from 'fs';
import path from 'path';
import AppPaths from '../config/paths';

/**
 * SQL.js (WASM) adapter for better-sqlite3 compatibility
 * 
 * This provides a fallback when better-sqlite3 native module fails to load
 * Implements the same interface as better-sqlite3 for basic operations
 */
class SqlJsAdapter {
  private sql: any = null;
  private db: any = null;
  private dbPath: string;
  private isInitialized = false;

  constructor(dbPath: string) {
    this.dbPath = dbPath;
  }

  async initialize(): Promise<void> {
    if (this.isInitialized) return;

    try {
      console.log('[SqlJsAdapter] Initializing SQL.js WASM SQLite...');
      
      // Initialize SQL.js
      this.sql = await initSqlJs();
      
      // Load existing database or create new one
      let data: Uint8Array | undefined = undefined;
      if (fs.existsSync(this.dbPath)) {
        data = fs.readFileSync(this.dbPath);
        console.log(`[SqlJsAdapter] Loaded existing database: ${this.dbPath}`);
      } else {
        console.log(`[SqlJsAdapter] Creating new database: ${this.dbPath}`);
      }
      
      this.db = new this.sql.Database(data);
      this.isInitialized = true;
      
      console.log('[SqlJsAdapter] SQL.js initialization complete ✓');
    } catch (error) {
      console.error('[SqlJsAdapter] Initialization failed:', error);
      throw error;
    }
  }

  /**
   * Execute SQL statements (for migrations)
   * Auto-saves after execution
   * Returns query results if any
   */
  exec(sql: string): any[] {
    if (!this.db) throw new Error('Database not initialized');
    
    try {
      const result = this.db.exec(sql);
      // Auto-save after migrations to ensure persistence
      this.saveToFile();
      console.log('[SqlJsAdapter] exec completed and saved to disk');
      return result;
    } catch (error) {
      console.error('[SqlJsAdapter] exec failed:', error);
      throw error;
    }
  }

  /**
   * Prepare a statement
   */
  prepare(sql: string): SqlJsStatement {
    if (!this.db) throw new Error('Database not initialized');
    
    return new SqlJsStatement(this.db, sql, () => this.saveToFile());
  }

  /**
   * Set pragma (no-op for sql.js, just log)
   */
  pragma(pragma: string): any {
    console.log(`[SqlJsAdapter] Pragma ignored: ${pragma}`);
    return null;
  }

  /**
   * Close database and save to file
   */
  close(): void {
    if (this.db) {
      this.saveToFile();
      this.db.close();
      this.db = null;
      this.isInitialized = false;
      console.log('[SqlJsAdapter] Database closed ✓');
    }
  }

  /**
   * Save current database state to file
   */
  private saveToFile(): void {
    if (this.db) {
      try {
        const data = this.db.export();
        AppPaths.ensureDirectories();
        fs.writeFileSync(this.dbPath, data);
      } catch (error) {
        console.error('[SqlJsAdapter] Failed to save database:', error);
      }
    }
  }

  /**
   * Backup database
   */
  backup(backupPath: string): void {
    if (this.db) {
      const data = this.db.export();
      fs.writeFileSync(backupPath, data);
      console.log(`[SqlJsAdapter] Backup created: ${backupPath}`);
    }
  }

  /**
   * Transaction wrapper (simplified for SQL.js)
   * SQL.js doesn't handle transactions the same way as better-sqlite3
   * We'll execute the function directly and save after
   */
  transaction(fn: () => void): () => void {
    return () => {
      try {
        // Just execute the function directly
        // SQL.js will handle any transaction statements in the SQL itself
        fn();
        // Save after successful execution
        this.saveToFile();
      } catch (error) {
        console.error('[SqlJsAdapter] Transaction failed:', error);
        throw error;
      }
    };
  }
}

/**
 * Statement wrapper for SQL.js compatibility
 */
class SqlJsStatement {
  private db: any;
  private sql: string;
  private onModify: () => void;
  private stmt: any = null;

  constructor(db: any, sql: string, onModify: () => void) {
    this.db = db;
    this.sql = sql;
    this.onModify = onModify;
  }

  /**
   * Execute and return single row
   */
  get(...params: any[]): any {
    try {
      this.stmt = this.db.prepare(this.sql);
      this.stmt.bind(params);
      
      if (this.stmt.step()) {
        const columns = this.stmt.getColumnNames();
        const values = this.stmt.get();
        const result: any = {};
        
        columns.forEach((col: string, index: number) => {
          result[col] = values[index];
        });
        
        this.stmt.free();
        return result;
      }
      
      this.stmt.free();
      return undefined;
    } catch (error) {
      if (this.stmt) this.stmt.free();
      throw error;
    }
  }

  /**
   * Execute and return all rows
   */
  all(...params: any[]): any[] {
    try {
      this.stmt = this.db.prepare(this.sql);
      this.stmt.bind(params);
      
      const results: any[] = [];
      const columns = this.stmt.getColumnNames();
      
      while (this.stmt.step()) {
        const values = this.stmt.get();
        const result: any = {};
        
        columns.forEach((col: string, index: number) => {
          result[col] = values[index];
        });
        
        results.push(result);
      }
      
      this.stmt.free();
      return results;
    } catch (error) {
      if (this.stmt) this.stmt.free();
      throw error;
    }
  }

  /**
   * Execute statement (INSERT/UPDATE/DELETE)
   */
  run(...params: any[]): { changes: number; lastInsertRowid: number } {
    try {
      this.stmt = this.db.prepare(this.sql);
      this.stmt.bind(params);
      this.stmt.step();
      
      const changes = this.db.getRowsModified();
      const lastInsertRowid = this.db.exec("SELECT last_insert_rowid()")[0]?.values[0][0] || 0;
      
      this.stmt.free();
      this.onModify(); // Save to file
      
      return { changes, lastInsertRowid };
    } catch (error) {
      if (this.stmt) this.stmt.free();
      throw error;
    }
  }
}

export default SqlJsAdapter;