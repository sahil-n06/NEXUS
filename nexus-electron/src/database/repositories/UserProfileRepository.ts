import DatabaseConnection from '../connection';
import SessionManager from '../../services/SessionManager';

/**
 * User Profile Interface (Single user desktop app)
 */
export interface UserProfile {
  id: string;
  name: string;
  email: string | null;
  bio: string | null;
  avatar_path: string | null;
  tags: string | null; // JSON array
  preferences: string | null; // JSON object
  created_at: number;
  updated_at: number;
}

/**
 * UserProfileRepository - Desktop user profile management
 * 
 * Single-user desktop application
 * Matches database row with active session user ID
 */
export class UserProfileRepository {
  private db: any;

  constructor() {
    this.db = DatabaseConnection.getConnection();
  }

  /**
   * Get the active user ID from session or fallback to desktop-user
   */
  private getActiveUserId(): string {
    try {
      const session = SessionManager.getInstance().getSession();
      if (session?.userId) {
        return session.userId;
      }
    } catch (e) {
      // Session manager might not be ready or in restricted env
    }
    return 'desktop-user';
  }

  /**
   * Get the desktop user profile
   */
  getProfile(): UserProfile | null {
    const userId = this.getActiveUserId();
    try {
      const stmt = this.db.prepare(`
        SELECT * FROM user_profile WHERE id = ?
      `);

      const result = stmt.get(userId) as UserProfile | undefined;
      return result || null;

    } catch (error) {
      console.error(`[UserProfileRepo] Get profile failed for ${userId}:`, error);
      throw error;
    }
  }

  /**
   * Update user profile
   */
  update(updates: Partial<Omit<UserProfile, 'id' | 'created_at' | 'updated_at'>>): UserProfile {
    const userId = this.getActiveUserId();
    try {
      const fields: string[] = [];
      const values: any[] = [];

      if (updates.name !== undefined) {
        fields.push('name = ?');
        values.push(updates.name);
      }

      if (updates.email !== undefined) {
        fields.push('email = ?');
        values.push(updates.email);
      }

      if (updates.bio !== undefined) {
        fields.push('bio = ?');
        values.push(updates.bio);
      }

      if (updates.avatar_path !== undefined) {
        fields.push('avatar_path = ?');
        values.push(updates.avatar_path);
      }

      if (updates.tags !== undefined) {
        fields.push('tags = ?');
        values.push(updates.tags);
      }

      if (updates.preferences !== undefined) {
        fields.push('preferences = ?');
        values.push(updates.preferences);
      }

      if (fields.length === 0) {
        throw new Error('No fields to update');
      }

      fields.push('updated_at = ?');
      values.push(Date.now());

      values.push(userId);

      const stmt = this.db.prepare(`
        UPDATE user_profile 
        SET ${fields.join(', ')} 
        WHERE id = ?
      `);

      stmt.run(...values);

      console.log(`[UserProfileRepo] Profile updated for ${userId}`);

      return this.getProfile()!;

    } catch (error) {
      console.error(`[UserProfileRepo] Update failed for ${userId}:`, error);
      throw error;
    }
  }

  /**
   * Get parsed tags array
   */
  getTags(): string[] {
    try {
      const profile = this.getProfile();
      if (!profile || !profile.tags) return [];
      return JSON.parse(profile.tags);
    } catch (error) {
      console.error('[UserProfileRepo] Get tags failed:', error);
      return [];
    }
  }

  /**
   * Update tags
   */
  updateTags(tags: string[]): void {
    this.update({ tags: JSON.stringify(tags) });
  }

  /**
   * Get parsed preferences object
   */
  getPreferences(): Record<string, any> {
    try {
      const profile = this.getProfile();
      if (!profile || !profile.preferences) return {};
      return JSON.parse(profile.preferences);
    } catch (error) {
      console.error('[UserProfileRepo] Get preferences failed:', error);
      return {};
    }
  }

  /**
   * Update preferences
   */
  updatePreferences(preferences: Record<string, any>): void {
    this.update({ preferences: JSON.stringify(preferences) });
  }
}

export default UserProfileRepository;
