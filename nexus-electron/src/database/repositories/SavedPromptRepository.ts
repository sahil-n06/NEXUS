import DatabaseConnection from '../connection';
import { v4 as uuidv4 } from 'uuid';

/**
 * SavedPrompt Interface matching database schema
 * Note: Database table uses 'id' as primary key and 'content' for prompt content
 */
export interface SavedPrompt {
  id: string;
  user_id: string;
  title: string;
  content: string;           // The actual prompt content in database
  shorthand?: string;        // Unique shorthand for slash command (e.g., "eod" for "/eod")
  category?: string;
  tags?: string;
  created_at: number;        // Unix timestamp (milliseconds)
  updated_at: number;        // Unix timestamp (milliseconds)
}

/**
 * SavedPrompt Repository
 * Handles all CRUD operations for saved prompts stored locally
 */
export class SavedPromptRepository {
  private db = DatabaseConnection.getConnection();

  /**
   * Create a new saved prompt
   * Auto-generates shorthand from first letter of title if not provided
   * @throws Error if shorthand already exists
   */
  create(prompt: Omit<SavedPrompt, 'id' | 'created_at' | 'updated_at'>): string {
    console.log('[SavedPromptRepository] create - prompt:', prompt);
    const id = uuidv4();
    const now = Date.now();

    // Auto-generate shorthand from first letter if not provided
    let shorthand = prompt.shorthand?.trim().toLowerCase();
    if (!shorthand) {
      shorthand = prompt.title.charAt(0).toLowerCase();
    }

    // Check if shorthand already exists for this user
    const existingStmt = this.db.prepare(`
      SELECT id FROM saved_prompts WHERE user_id = ? AND shorthand = ?
    `);
    const existing = existingStmt.get(prompt.user_id, shorthand);
    
    if (existing) {
      throw new Error(`Shorthand "${shorthand}" already exists. Please choose a different shorthand.`);
    }

    const stmt = this.db.prepare(`
      INSERT INTO saved_prompts (
        id, user_id, title, content, shorthand, category, tags, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      id,
      prompt.user_id,
      prompt.title,
      prompt.content,
      shorthand,
      prompt.category || null,
      prompt.tags || null,
      now,
      now
    );

    console.log('[SavedPromptRepository] Created with id:', id, 'shorthand:', shorthand);
    return id;
  }

  /**
   * Find all saved prompts for a user
   * ✅ NEW: Auto-migrates old desktop-user prompts to real user on first load
   */
  findByUser(userId: string, limit: number = 100): any[] {
    console.log('[SavedPromptRepository] ⚙️ findByUser called for userId:', userId);
    
    // Check if this is a real user (not 'desktop-user')
    const isRealUser = userId && userId !== 'desktop-user';
    
    if (isRealUser) {
      // Auto-migrate old desktop-user prompts to real user (one-time migration)
      const migrateStmt = this.db.prepare(`
        SELECT COUNT(*) as count FROM saved_prompts WHERE user_id = 'desktop-user'
      `);
      const desktopUserPromptsCount = (migrateStmt.get() as any)?.count || 0;
      
      if (desktopUserPromptsCount > 0) {
        console.log('[SavedPromptRepository] 🔄 Found', desktopUserPromptsCount, 'legacy desktop-user prompts - migrating to userId:', userId);
        
        // Migrate all desktop-user prompts to real user
        const updateStmt = this.db.prepare(`
          UPDATE saved_prompts
          SET user_id = ?
          WHERE user_id = 'desktop-user'
        `);
        updateStmt.run(userId);
        console.log('[SavedPromptRepository] ✅ Migration complete');
      }
    }
    
    // Query prompts for the user
    const stmt = this.db.prepare(`
      SELECT * FROM saved_prompts
      WHERE user_id = ?
      ORDER BY created_at DESC
      LIMIT ?
    `);

    console.log('[SavedPromptRepository] 🔍 Fetching prompts for userId:', userId);
    const results = stmt.all(userId, limit) as SavedPrompt[];
    console.log('[SavedPromptRepository] ✅ Query returned', results.length, 'prompts');
    
    // Map to expected frontend format
    const mapped = results.map(prompt => ({
      _id: prompt.id,           // Frontend expects _id
      user_id: prompt.user_id,
      title: prompt.title,
      content: prompt.content,  // Use 'content' field as it is
      shorthand: prompt.shorthand,
      category: prompt.category,
      tags: prompt.tags,
      created_at: new Date(prompt.created_at).toISOString()
    }));
    
    console.log('[SavedPromptRepository] ✅ Returning', mapped.length, 'prompts');
    return mapped;
  }

  /**
   * Find saved prompt by ID
   */
  findById(promptId: string): SavedPrompt | null {
    const stmt = this.db.prepare(`
      SELECT * FROM saved_prompts WHERE id = ?
    `);

    return (stmt.get(promptId) as SavedPrompt) || null;
  }

  /**
   * Update a saved prompt
   * Validates shorthand uniqueness if shorthand is being updated
   * @throws Error if new shorthand already exists
   */
  update(promptId: string, updates: Partial<Omit<SavedPrompt, 'id' | 'user_id' | 'created_at'>>): void {
    const allowedFields = ['title', 'content', 'shorthand', 'category', 'tags'];
    const fields = Object.keys(updates).filter(key => allowedFields.includes(key));

    if (fields.length === 0) return;

    // If updating shorthand, validate uniqueness
    if (updates.shorthand !== undefined) {
      const shorthand = updates.shorthand?.trim().toLowerCase();
      
      // Get current prompt to know user_id
      const currentPrompt = this.findById(promptId);
      if (!currentPrompt) {
        throw new Error(`Prompt with id ${promptId} not found`);
      }

      // Check if shorthand already exists for this user (excluding current prompt)
      const existingStmt = this.db.prepare(`
        SELECT id FROM saved_prompts WHERE user_id = ? AND shorthand = ? AND id != ?
      `);
      const existing = existingStmt.get(currentPrompt.user_id, shorthand, promptId);
      
      if (existing) {
        throw new Error(`Shorthand "${shorthand}" already exists. Please choose a different shorthand.`);
      }

      // Update shorthand to lowercase
      (updates as any).shorthand = shorthand;
    }

    const setClause = fields.map(field => `${field} = ?`).join(', ');
    const values = fields.map(field => (updates as any)[field]);
    values.push(Date.now());  // Add updated_at

    const stmt = this.db.prepare(`
      UPDATE saved_prompts
      SET ${setClause}, updated_at = ?
      WHERE id = ?
    `);

    stmt.run(...values, promptId);
  }

  /**
   * Delete a saved prompt
   */
  delete(promptId: string): void {
    const stmt = this.db.prepare(`
      DELETE FROM saved_prompts WHERE id = ?
    `);

    stmt.run(promptId);
  }

  /**
   * Search saved prompts by title or content
   */
  search(query: string, userId: string, limit: number = 50): SavedPrompt[] {
    const stmt = this.db.prepare(`
      SELECT * FROM saved_prompts
      WHERE user_id = ? AND (title LIKE ? OR content LIKE ?)
      ORDER BY created_at DESC
      LIMIT ?
    `);

    return stmt.all(userId, `%${query}%`, `%${query}%`, limit) as SavedPrompt[];
  }

  /**
   * Find saved prompts by category
   */
  findByCategory(userId: string, category: string): SavedPrompt[] {
    const stmt = this.db.prepare(`
      SELECT * FROM saved_prompts
      WHERE user_id = ? AND category = ?
      ORDER BY created_at DESC
    `);

    return stmt.all(userId, category) as SavedPrompt[];
  }

  /**
   * Get all categories for a user
   */
  getCategories(userId: string): string[] {
    const stmt = this.db.prepare(`
      SELECT DISTINCT category FROM saved_prompts
      WHERE user_id = ? AND category IS NOT NULL
      ORDER BY category ASC
    `);

    const results = stmt.all(userId) as { category: string }[];
    return results.map(r => r.category);
  }

  /**
   * Count saved prompts for a user
   */
  count(userId: string): number {
    const stmt = this.db.prepare(`
      SELECT COUNT(*) as count FROM saved_prompts WHERE user_id = ?
    `);

    const result = stmt.get(userId) as { count: number };
    return result.count;
  }

  /**
   * Find prompt by shorthand for slash command autocomplete
   */
  findByShorthand(userId: string, shorthand: string): SavedPrompt | null {
    const stmt = this.db.prepare(`
      SELECT * FROM saved_prompts
      WHERE user_id = ? AND shorthand = ?
    `);

    return (stmt.get(userId, shorthand.toLowerCase()) as SavedPrompt) || null;
  }

  /**
   * Search prompts by shorthand prefix for autocomplete dropdown
   * Used when user types "/" followed by characters
   */
  searchByShorthand(userId: string, prefix: string, limit: number = 10): SavedPrompt[] {
    const stmt = this.db.prepare(`
      SELECT * FROM saved_prompts
      WHERE user_id = ? AND shorthand LIKE ?
      ORDER BY shorthand ASC
      LIMIT ?
    `);

    return stmt.all(userId, `${prefix.toLowerCase()}%`, limit) as SavedPrompt[];
  }

  /**
   * Get saved prompts with pagination
   */
  findWithPagination(
    userId: string,
    offset: number = 0,
    limit: number = 20
  ): { prompts: SavedPrompt[]; hasMore: boolean } {
    const stmt = this.db.prepare(`
      SELECT * FROM saved_prompts
      WHERE user_id = ?
      ORDER BY created_at DESC
      LIMIT ? OFFSET ?
    `);

    const prompts = stmt.all(userId, limit + 1, offset) as SavedPrompt[];
    const hasMore = prompts.length > limit;

    return {
      prompts: hasMore ? prompts.slice(0, limit) : prompts,
      hasMore
    };
  }

  /**
   * MongoDB compatibility: Map to MongoDB format
   * Use this when interfacing with frontend expecting MongoDB structure
   */
  toMongoFormat(prompt: SavedPrompt): any {
    return {
      _id: prompt.id,
      user_id: prompt.user_id,
      title: prompt.title,
      content: prompt.content,  // Frontend expects 'content' field
      shorthand: prompt.shorthand,
      category: prompt.category,
      tags: prompt.tags,
      created_at: new Date(prompt.created_at)
    };
  }

  /**
   * MongoDB compatibility: Map from MongoDB format
   * Use this when receiving data from frontend in MongoDB format
   */
  fromMongoFormat(data: any): Omit<SavedPrompt, 'id' | 'created_at' | 'updated_at'> {
    return {
      user_id: data.user_id,
      title: data.title,
      content: data.content || data.prompt,  // Handle both 'content' and 'prompt' for compatibility
      category: data.category,
      tags: data.tags,
    };
  }
}
