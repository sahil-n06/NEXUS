/**
 * External API Repository
 * Manages user's external API keys (OpenAI, Groq, Perplexity, etc.)
 */

import DatabaseConnection from '../connection';

export interface ExternalApiKey {
  id: string;
  user_id: string;
  name: string;
  provider: string;
  api_key: string;
  is_active: number;
  models_json: string | null;
  created_at: number;
  updated_at: number;
}

export interface ModelInfo {
  id: string;
  name: string;
  description?: string;
  context_length?: number;
}

export interface SaveApiKeyData {
  name: string;
  provider: string;
  api_key: string;
  models: ModelInfo[];
  selectedModels?: ModelInfo[];
}

export default class ExternalApiRepository {
  private db: any;

  constructor() {
    this.db = DatabaseConnection.getConnection();
  }

  /**
   * Save a new external API key
   */
  saveApiKey(userId: string, data: SaveApiKeyData): ExternalApiKey {
    const now = Date.now();
    const id = `api_${now}_${Math.random().toString(36).substring(2, 9)}`;

    // Store selected models or all models
    const modelsToStore = data.selectedModels && data.selectedModels.length > 0 
      ? data.selectedModels 
      : data.models;

    const stmt = this.db.prepare(`
      INSERT INTO external_apis (
        id, user_id, name, provider, api_key, is_active, models_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      id,
      userId,
      data.name,
      data.provider,
      data.api_key, // TODO: Encrypt this in production
      1, // is_active
      JSON.stringify(modelsToStore),
      now,
      now
    );

    return this.getById(id)!;
  }

  /**
   * Get API key by ID
   */
  getById(id: string): ExternalApiKey | null {
    const stmt = this.db.prepare(`
      SELECT * FROM external_apis WHERE id = ?
    `);
    return stmt.get(id) as ExternalApiKey | null;
  }

  /**
   * Get all API keys for a user
   */
  getAllByUser(userId: string): ExternalApiKey[] {
    const stmt = this.db.prepare(`
      SELECT * FROM external_apis 
      WHERE user_id = ? 
      ORDER BY created_at DESC
    `);
    return stmt.all(userId) as ExternalApiKey[];
  }

  /**
   * Get active API keys for a user
   */
  getActiveByUser(userId: string): ExternalApiKey[] {
    const stmt = this.db.prepare(`
      SELECT * FROM external_apis 
      WHERE user_id = ? AND is_active = 1
      ORDER BY created_at DESC
    `);
    return stmt.all(userId) as ExternalApiKey[];
  }

  /**
   * Update API key
   */
  updateApiKey(id: string, data: Partial<SaveApiKeyData>): boolean {
    const now = Date.now();
    const updates: string[] = [];
    const values: any[] = [];

    if (data.name) {
      updates.push('name = ?');
      values.push(data.name);
    }
    if (data.provider) {
      updates.push('provider = ?');
      values.push(data.provider);
    }
    if (data.api_key) {
      updates.push('api_key = ?');
      values.push(data.api_key);
    }
    if (data.models) {
      const modelsToStore = data.selectedModels && data.selectedModels.length > 0 
        ? data.selectedModels 
        : data.models;
      updates.push('models_json = ?');
      values.push(JSON.stringify(modelsToStore));
    }

    updates.push('updated_at = ?');
    values.push(now);
    values.push(id);

    const stmt = this.db.prepare(`
      UPDATE external_apis 
      SET ${updates.join(', ')}
      WHERE id = ?
    `);

    const result = stmt.run(...values);
    return result.changes > 0;
  }

  /**
   * Toggle API key active status
   */
  toggleActive(id: string, isActive: boolean): boolean {
    const stmt = this.db.prepare(`
      UPDATE external_apis 
      SET is_active = ?, updated_at = ?
      WHERE id = ?
    `);
    const result = stmt.run(isActive ? 1 : 0, Date.now(), id);
    return result.changes > 0;
  }

  /**
   * Delete API key
   */
  deleteById(id: string): boolean {
    const stmt = this.db.prepare(`
      DELETE FROM external_apis WHERE id = ?
    `);
    const result = stmt.run(id);
    return result.changes > 0;
  }

  /**
   * Get all models from all active API keys for dropdown
   */
  getAllActiveModels(userId: string): Array<{ provider: string; models: ModelInfo[] }> {
    const apis = this.getActiveByUser(userId);
    return apis.map(api => ({
      provider: api.provider,
      models: api.models_json ? JSON.parse(api.models_json) : []
    }));
  }

  /**
   * Get API key for a specific provider
   */
  getByProvider(userId: string, provider: string): ExternalApiKey | null {
    const stmt = this.db.prepare(`
      SELECT * FROM external_apis 
      WHERE user_id = ? AND provider = ? AND is_active = 1
      ORDER BY created_at DESC
      LIMIT 1
    `);
    return stmt.get(userId, provider) as ExternalApiKey | null;
  }

  /**
   * Get active API key by provider (alias for getByProvider)
   * Used for API calls to fetch decrypted key
   */
  getActiveKeyByProvider(userId: string, provider: string): ExternalApiKey | null {
    return this.getByProvider(userId, provider);
  }
}
