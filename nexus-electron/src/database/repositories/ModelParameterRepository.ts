import DatabaseConnection from '../connection';
import { v4 as uuidv4 } from 'uuid';

export interface ModelParameter {
  id?: string;
  user_id: string;
  model_name: string;
  is_preferred: number;
  model_type: string;
  temperature?: number;
  top_p?: number;
  top_k?: number;
  repeat_penalty?: number;
  seed?: number;
  num_predict?: number;
  stop_sequences?: string;
  created_at?: number;
  updated_at?: number;
}

export class ModelParameterRepository {
  private static instance: ModelParameterRepository;
  private db = DatabaseConnection.getConnection();

  private constructor() {}

  static getInstance(): ModelParameterRepository {
    if (!this.instance) {
      this.instance = new ModelParameterRepository();
    }
    return this.instance;
  }

  /**
   * Get all model parameters for a user
   */
  getByUser(userId: string): ModelParameter[] {
    return this.db.prepare(`
      SELECT * FROM model_parameters WHERE user_id = ?
    `).all(userId) as ModelParameter[];
  }

  /**
   * Get preferred models for a user
   */
  getPreferredModels(userId: string, type: string = 'ollama'): ModelParameter[] {
    return this.db.prepare(`
      SELECT * FROM model_parameters 
      WHERE user_id = ? AND is_preferred = 1 AND model_type = ?
    `).all(userId, type) as ModelParameter[];
  }

  /**
   * Set preferred models (clears previous and sets new ones)
   */
  setPreferredModels(userId: string, modelNames: string[], type: string = 'ollama'): void {
    const now = Date.now();
    
    // Use a transaction for efficiency and safety
    const transaction = this.db.transaction(() => {
      // 1. Reset all for this user and type
      this.db.prepare(`
        UPDATE model_parameters SET is_preferred = 0 
        WHERE user_id = ? AND model_type = ?
      `).run(userId, type);

      // 2. Set preferred for specified models
      for (const name of modelNames) {
        // UPSERT: Update if exists, Insert if not
        const exists = this.db.prepare(`
          SELECT id FROM model_parameters WHERE user_id = ? AND model_name = ? AND model_type = ?
        `).get(userId, name, type);

        if (exists) {
          this.db.prepare(`
            UPDATE model_parameters 
            SET is_preferred = 1, updated_at = ?
            WHERE user_id = ? AND model_name = ? AND model_type = ?
          `).run(now, userId, name, type);
        } else {
          const id = uuidv4();
          this.db.prepare(`
            INSERT INTO model_parameters (id, user_id, model_name, model_type, is_preferred, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
          `).run(id, userId, name, type, 1, now, now);
        }
      }
    });

    transaction();
    console.log(`[ModelParameterRepo] ✅ Preferred ${type} models updated for user: ${userId}`);
  }

  /**
   * Update or create model parameters
   */
  upsert(params: ModelParameter): string {
    const now = Date.now();
    const existing = this.db.prepare(`
      SELECT id FROM model_parameters WHERE user_id = ? AND model_name = ? AND model_type = ?
    `).get(params.user_id, params.model_name, params.model_type || 'ollama');

    if (existing) {
      const id = (existing as any).id;
      this.db.prepare(`
        UPDATE model_parameters
        SET temperature = ?, top_p = ?, top_k = ?, repeat_penalty = ?, seed = ?, 
            num_predict = ?, stop_sequences = ?, is_preferred = ?, updated_at = ?
        WHERE id = ?
      `).run(
        params.temperature ?? 0.7,
        params.top_p ?? 1.0,
        params.top_k ?? 40,
        params.repeat_penalty ?? 1.1,
        params.seed ?? null,
        params.num_predict ?? null,
        params.stop_sequences ?? null,
        params.is_preferred ?? 0,
        now,
        id
      );
      return id;
    } else {
      const id = uuidv4();
      this.db.prepare(`
        INSERT INTO model_parameters (
          id, user_id, model_name, model_type, temperature, top_p, top_k, 
          repeat_penalty, seed, num_predict, stop_sequences, is_preferred, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        params.user_id,
        params.model_name,
        params.model_type || 'ollama',
        params.temperature ?? 0.7,
        params.top_p ?? 1.0,
        params.top_k ?? 40,
        params.repeat_penalty ?? 1.1,
        params.seed ?? null,
        params.num_predict ?? null,
        params.stop_sequences ?? null,
        params.is_preferred ?? 0,
        now,
        now
      );
      return id;
    }
  }
}
