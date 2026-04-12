import DatabaseConnection from '../connection';

export interface EntitlementData {
  userId: string;
  planId?: string;
  planName?: string;
  capabilities: any;
  limits: any;
  resources: any;
  deployment: any;
  support: any; // Support level and details
  validUntil?: number;
  offlineAllowed: boolean;
  syncedAt: number;
}

export class EntitlementRepository {
  private static instance: EntitlementRepository;
  
  static getInstance(): EntitlementRepository {
    if (!this.instance) {
      this.instance = new EntitlementRepository();
    }
    return this.instance;
  }

  /**
   * Get all entitlements for a specific user
   */
  getForUser(userId: string): EntitlementData | null {
    const db = DatabaseConnection.getConnection();
    const result = db.prepare('SELECT * FROM user_entitlements WHERE user_id = ?').get(userId);
    
    if (!result) return null;

    return {
      userId: result.user_id,
      planId: result.plan_id,
      planName: result.plan_name,
      capabilities: JSON.parse(result.capabilities || '{}'),
      limits: JSON.parse(result.limits || '{}'),
      resources: JSON.parse(result.resources || '{}'),
      deployment: JSON.parse(result.deployment || '{}'),
      support: JSON.parse(result.support || '{}'),
      validUntil: result.valid_until,
      offlineAllowed: !!result.offline_allowed,
      syncedAt: result.synced_at
    };
  }

  /**
   * Save or update entitlements for a user
   */
  save(data: EntitlementData): void {
    const db = DatabaseConnection.getConnection();
    const now = Date.now();

    const stmt = db.prepare(`
      INSERT INTO user_entitlements (
        user_id, plan_id, plan_name, capabilities, limits, resources, 
        deployment, support, valid_until, offline_allowed, synced_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        plan_id = excluded.plan_id,
        plan_name = excluded.plan_name,
        capabilities = excluded.capabilities,
        limits = excluded.limits,
        resources = excluded.resources,
        deployment = excluded.deployment,
        support = excluded.support,
        valid_until = excluded.valid_until,
        offline_allowed = excluded.offline_allowed,
        synced_at = excluded.synced_at,
        updated_at = excluded.updated_at
    `);

    stmt.run(
      data.userId,
      data.planId || null,
      data.planName || null,
      JSON.stringify(data.capabilities),
      JSON.stringify(data.limits),
      JSON.stringify(data.resources),
      JSON.stringify(data.deployment),
      JSON.stringify(data.support),
      data.validUntil || null,
      data.offlineAllowed ? 1 : 0,
      data.syncedAt,
      now
    );
  }
}
