import { v4 as uuidv4 } from 'uuid';
import DatabaseConnection from '../connection';

export interface UsageRecord {
  id: string;
  userId: string;
  featureKey: string;
  periodType: 'daily' | 'monthly' | 'total';
  periodIdentity: string;
  usageCount: number;
  metadata?: string;
  createdAt: number;
  updatedAt: number;
}

export class UsageTrackingRepository {
  private static instance: UsageTrackingRepository;
  private db = DatabaseConnection.getConnection();

  private constructor() {}

  static getInstance(): UsageTrackingRepository {
    if (!this.instance) {
      this.instance = new UsageTrackingRepository();
    }
    return this.instance;
  }

  /**
   * Get current usage for a specific feature and period
   */
  getUsage(userId: string, featureKey: string, periodType: 'daily' | 'monthly' | 'total', periodIdentity: string): number {
    const row = this.db.prepare(`
      SELECT usage_count FROM usage_tracking 
      WHERE user_id = ? AND feature_key = ? AND period_type = ? AND period_identity = ?
    `).get(userId, featureKey, periodType, periodIdentity) as { usage_count: number } | undefined;

    return row ? row.usage_count : 0;
  }

  /**
   * Atomic increment for a usage counter
   */
  incrementUsage(userId: string, featureKey: string, periodType: 'daily' | 'monthly' | 'total', periodIdentity: string, amount: number = 1): number {
    const now = Date.now();
    
    this.db.prepare(`
      INSERT INTO usage_tracking (id, user_id, feature_key, period_type, period_identity, usage_count, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id, feature_key, period_type, period_identity) DO UPDATE SET
        usage_count = usage_count + EXCLUDED.usage_count,
        updated_at = EXCLUDED.updated_at
    `).run(uuidv4(), userId, featureKey, periodType, periodIdentity, amount, now, now);

    return this.getUsage(userId, featureKey, periodType, periodIdentity);
  }

  /**
   * Set specific usage value (prevents desync for state-based limits like models count)
   */
  setUsage(userId: string, featureKey: string, periodType: 'daily' | 'monthly' | 'total', periodIdentity: string, count: number): void {
    const now = Date.now();
    
    this.db.prepare(`
      INSERT INTO usage_tracking (id, user_id, feature_key, period_type, period_identity, usage_count, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id, feature_key, period_type, period_identity) DO UPDATE SET
        usage_count = EXCLUDED.usage_count,
        updated_at = EXCLUDED.updated_at
    `).run(uuidv4(), userId, featureKey, periodType, periodIdentity, count, now, now);
  }

  /**
   * Bulk get usage for multiple features (useful for dashboard or app init)
   */
  getUsageSummary(userId: string, periodIdentity: string): UsageRecord[] {
    return this.db.prepare(`
      SELECT * FROM usage_tracking WHERE user_id = ? AND (period_identity = ? OR period_type = 'total')
    `).all(userId, periodIdentity) as UsageRecord[];
  }
}
