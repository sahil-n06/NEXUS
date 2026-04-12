import DatabaseConnection from '../connection';
import { v4 as uuidv4 } from 'uuid';

/**
 * PulledModel Interface - Models downloaded by user (available offline)
 * Matches the schema from online backend
 */
export interface PulledModel {
  _id: string;
  name: string;
  display_name: string;
  description: string;
  size: string;
  category: string;
  tags: string[];
  is_active: boolean;
  provider: string;
  model_family: string;
  parameters: string;
  use_cases: string[];
  performance_tier: string;
  min_ram_gb: number;
  created_at: number;       // Unix timestamp
  updated_at: number;       // Unix timestamp
  downloaded_at: number;    // Local download timestamp
}

/**
 * Repository for managing pulled (downloaded) models in local SQLite
 */
export class PulledModelRepository {
  private db = DatabaseConnection.getConnection();

  constructor() {
    this.createTable();
  }

  /**
   * Create pulled_models table with complete schema
   */
  private createTable(): void {
    try {
      // Check if table exists first
      const tableExists = this.db.exec(`
        SELECT name FROM sqlite_master WHERE type='table' AND name='pulled_models'
      `);

      console.log('[PulledModelRepository] 🔍 Table existence check:', {
        resultLength: tableExists?.length,
        hasValues: tableExists?.[0]?.values?.length,
        result: JSON.stringify(tableExists)
      });

      const exists = tableExists && tableExists.length > 0 && tableExists[0].values && tableExists[0].values.length > 0;

      if (exists) {
        // Table exists - check and migrate columns
        console.log('[PulledModelRepository] 📦 Table exists, running migration...');
        this.migrateSchema();
      } else {
        // Table doesn't exist - create fresh
        console.log('[PulledModelRepository] 🆕 Creating new table...');
        this.db.exec(`
          CREATE TABLE pulled_models (
            _id TEXT PRIMARY KEY,
            name TEXT NOT NULL UNIQUE,
            display_name TEXT NOT NULL,
            description TEXT,
            size TEXT,
            category TEXT,
            tags TEXT,
            is_active INTEGER DEFAULT 1,
            provider TEXT,
            model_family TEXT,
            parameters TEXT,
            use_cases TEXT,
            performance_tier TEXT,
            min_ram_gb INTEGER,
            created_at INTEGER NOT NULL,
            updated_at INTEGER NOT NULL,
            downloaded_at INTEGER NOT NULL
          )
        `);

        // Create indexes for new table
        this.db.exec(`CREATE INDEX idx_pulled_models_name ON pulled_models(name)`);
        this.db.exec(`CREATE INDEX idx_pulled_models_category ON pulled_models(category)`);
        this.db.exec(`CREATE INDEX idx_pulled_models_provider ON pulled_models(provider)`);

        console.log('[PulledModelRepository] ✅ Table and indexes created');
      }
    } catch (error: any) {
      console.error('[PulledModelRepository] ❌ Error in createTable:', error.message);
      // If table already exists error, just run migration
      if (error.message && error.message.includes('already exists')) {
        console.log('[PulledModelRepository] 📦 Table exists (via error), running migration...');
        this.migrateSchema();
      } else {
        throw error;
      }
    }
  }

  /**
   * Migrate existing table schema - add missing columns
   */
  private migrateSchema(): void {
    try {
      // Get existing columns
      const tableInfo = this.db.exec(`PRAGMA table_info(pulled_models)`);
      const existingColumns = new Set<string>();
      
      if (tableInfo && tableInfo.length > 0) {
        tableInfo[0].values.forEach((row: any) => {
          existingColumns.add(row[1]); // Column name is at index 1
        });
      }

      console.log('[PulledModelRepository] 📋 Existing columns:', Array.from(existingColumns).join(', '));

      const columnsToAdd = [
        { name: 'category', type: 'TEXT', defaultValue: "'general'" },
        { name: 'tags', type: 'TEXT', defaultValue: "'[]'" },
        { name: 'provider', type: 'TEXT', defaultValue: "'ollama'" },
        { name: 'model_family', type: 'TEXT', defaultValue: "''" },
        { name: 'parameters', type: 'TEXT', defaultValue: "''" },
        { name: 'use_cases', type: 'TEXT', defaultValue: "'[]'" },
        { name: 'performance_tier', type: 'TEXT', defaultValue: "'balanced'" },
        { name: 'min_ram_gb', type: 'INTEGER', defaultValue: '4' },
        { name: 'downloaded_at', type: 'INTEGER', defaultValue: Date.now().toString() }
      ];

      // Add missing columns
      for (const col of columnsToAdd) {
        if (!existingColumns.has(col.name)) {
          try {
            this.db.exec(`
              ALTER TABLE pulled_models 
              ADD COLUMN ${col.name} ${col.type} DEFAULT ${col.defaultValue}
            `);
            console.log(`[PulledModelRepository] ✅ Added column: ${col.name}`);
            existingColumns.add(col.name); // Add to set after successful addition
          } catch (alterError: any) {
            console.warn(`[PulledModelRepository] ⚠️ Could not add column ${col.name}:`, alterError.message);
          }
        }
      }

      // Create indexes (only if columns exist)
      const indexesToCreate = [
        { name: 'idx_pulled_models_name', column: 'name' },
        { name: 'idx_pulled_models_category', column: 'category' },
        { name: 'idx_pulled_models_provider', column: 'provider' }
      ];

      for (const idx of indexesToCreate) {
        if (existingColumns.has(idx.column)) {
          try {
            this.db.exec(`CREATE INDEX IF NOT EXISTS ${idx.name} ON pulled_models(${idx.column})`);
          } catch (indexError: any) {
            // Index might already exist - that's fine
          }
        } else {
          console.warn(`[PulledModelRepository] ⚠️ Cannot create index ${idx.name}: column ${idx.column} does not exist`);
        }
      }

      console.log('[PulledModelRepository] ✅ Schema migration completed');
    } catch (error: any) {
      console.error('[PulledModelRepository] ❌ Migration failed:', error);
      // Don't throw - let the app continue with what we have
    }
  }

  /**
   * Add a pulled model to local storage
   */
  create(model: Omit<PulledModel, 'downloaded_at'>): string {
    const _id = model._id || uuidv4();
    const now = Date.now();

    const stmt = this.db.prepare(`
      INSERT INTO pulled_models (
        _id, name, display_name, description, size, category, tags,
        is_active, provider, model_family, parameters, use_cases,
        performance_tier, min_ram_gb, created_at, updated_at, downloaded_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      _id,
      model.name,
      model.display_name,
      model.description || '',
      model.size || '',
      model.category || 'general',
      JSON.stringify(model.tags || []),
      model.is_active ? 1 : 0,
      model.provider || 'ollama',
      model.model_family || '',
      model.parameters || '',
      JSON.stringify(model.use_cases || []),
      model.performance_tier || 'balanced',
      model.min_ram_gb || 4,
      model.created_at || now,
      model.updated_at || now,
      now // downloaded_at
    );

    console.log(`[PulledModelRepo] Model added: ${model.name}`);
    return _id;
  }

  /**
   * Get all pulled models (available offline)
   */
  findAll(): PulledModel[] {
    const stmt = this.db.prepare(`
      SELECT * FROM pulled_models
      WHERE is_active = 1
      ORDER BY downloaded_at DESC
    `);

    const rows = stmt.all() as any[];
    return rows.map(this.mapRowToModel);
  }

  /**
   * Find pulled model by name
   */
  findByName(name: string): PulledModel | null {
    const stmt = this.db.prepare(`
      SELECT * FROM pulled_models WHERE name = ?
    `);

    const row = stmt.get(name) as any;
    return row ? this.mapRowToModel(row) : null;
  }

  /**
   * Find pulled model by ID
   */
  findById(_id: string): PulledModel | null {
    const stmt = this.db.prepare(`
      SELECT * FROM pulled_models WHERE _id = ?
    `);

    const row = stmt.get(_id) as any;
    return row ? this.mapRowToModel(row) : null;
  }

  /**
   * Get pulled models by category
   */
  findByCategory(category: string): PulledModel[] {
    const stmt = this.db.prepare(`
      SELECT * FROM pulled_models
      WHERE category = ? AND is_active = 1
      ORDER BY downloaded_at DESC
    `);

    const rows = stmt.all(category) as any[];
    return rows.map(this.mapRowToModel);
  }

  /**
   * Update pulled model
   */
  update(_id: string, updates: Partial<PulledModel>): void {
    const fields: string[] = [];
    const values: any[] = [];

    if (updates.display_name !== undefined) {
      fields.push('display_name = ?');
      values.push(updates.display_name);
    }
    if (updates.description !== undefined) {
      fields.push('description = ?');
      values.push(updates.description);
    }
    if (updates.size !== undefined) {
      fields.push('size = ?');
      values.push(updates.size);
    }
    if (updates.is_active !== undefined) {
      fields.push('is_active = ?');
      values.push(updates.is_active ? 1 : 0);
    }

    if (fields.length === 0) return;

    fields.push('updated_at = ?');
    values.push(Date.now());
    values.push(_id);

    const stmt = this.db.prepare(`
      UPDATE pulled_models SET ${fields.join(', ')} WHERE _id = ?
    `);

    stmt.run(...values);
    console.log(`[PulledModelRepo] Model updated: ${_id}`);
  }

  /**
   * Delete pulled model (mark as inactive or remove completely)
   */
  delete(_id: string, hardDelete: boolean = false): void {
    if (hardDelete) {
      const stmt = this.db.prepare('DELETE FROM pulled_models WHERE _id = ?');
      stmt.run(_id);
      console.log(`[PulledModelRepo] Model deleted permanently: ${_id}`);
    } else {
      const stmt = this.db.prepare(`
        UPDATE pulled_models SET is_active = 0, updated_at = ? WHERE _id = ?
      `);
      stmt.run(Date.now(), _id);
      console.log(`[PulledModelRepo] Model marked as inactive: ${_id}`);
    }
  }

  /**
   * Delete by model name
   */
  deleteByName(name: string, hardDelete: boolean = false): void {
    const model = this.findByName(name);
    if (model) {
      this.delete(model._id, hardDelete);
    }
  }

  /**
   * Check if model is pulled (downloaded)
   */
  isPulled(name: string): boolean {
    const model = this.findByName(name);
    return model !== null && model.is_active;
  }

  /**
   * Get total count of pulled models
   */
  count(): number {
    const stmt = this.db.prepare(`
      SELECT COUNT(*) as count FROM pulled_models WHERE is_active = 1
    `);
    const result = stmt.get() as any;
    return result.count;
  }

  /**
   * Search pulled models by query
   */
  search(query: string): PulledModel[] {
    const stmt = this.db.prepare(`
      SELECT * FROM pulled_models
      WHERE (name LIKE ? OR display_name LIKE ? OR description LIKE ?)
      AND is_active = 1
      ORDER BY downloaded_at DESC
    `);

    const searchPattern = `%${query}%`;
    const rows = stmt.all(searchPattern, searchPattern, searchPattern) as any[];
    return rows.map(this.mapRowToModel);
  }

  /**
   * Map database row to PulledModel interface
   */
  private mapRowToModel(row: any): PulledModel {
    return {
      _id: row._id,
      name: row.name,
      display_name: row.display_name,
      description: row.description,
      size: row.size,
      category: row.category,
      tags: JSON.parse(row.tags || '[]'),
      is_active: row.is_active === 1,
      provider: row.provider,
      model_family: row.model_family,
      parameters: row.parameters,
      use_cases: JSON.parse(row.use_cases || '[]'),
      performance_tier: row.performance_tier,
      min_ram_gb: row.min_ram_gb,
      created_at: row.created_at,
      updated_at: row.updated_at,
      downloaded_at: row.downloaded_at,
    };
  }

  /**
   * Sync pulled models from online data
   * Used after login to update local cache
   */
  syncFromOnline(onlineModels: PulledModel[]): void {
    const transaction = this.db.transaction(() => {
      for (const model of onlineModels) {
        const existing = this.findById(model._id);
        if (existing) {
          this.update(model._id, model);
        } else {
          this.create(model);
        }
      }
    });

    transaction();
    console.log(`[PulledModelRepo] Synced ${onlineModels.length} pulled models from online`);
  }
}
