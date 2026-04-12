import DatabaseConnection from '../connection';
import { v4 as uuidv4 } from 'uuid';

/**
 * Conversation Interface
 * Represents a chat conversation stored locally
 */
export interface Conversation {
  conversation_id: string;
  user_id: string;
  title: string | null;
  last_seq: number;
  created_at: number;
  updated_at: number;
}

/**
 * ConversationRepository - Local-only data access layer
 * 
 * Features:
 * - CRUD operations for conversations
 * - Privacy-first: Data NEVER synced to cloud
 * - Synchronous operations (better-sqlite3)
 * - Automatic timestamps
 * - Search support
 * 
 * Usage:
 *   const repo = new ConversationRepository();
 *   const conv = repo.create('user123', 'My Chat');
 *   const all = repo.findByUser('user123');
 */
export class ConversationRepository {
  private db: any;

  constructor() {
    this.db = DatabaseConnection.getConnection();
  }

  /**
   * Create new conversation
   * 
   * @param userId - User ID (Required for multi-user isolation)
   * @param title - Optional conversation title (default: "New Chat")
   * @returns Created conversation object
   */
  create(userId: string, title?: string): Conversation {
    if (!userId || userId === 'desktop-user') {
      console.warn(`[ConversationRepo] ⚠️ Creating conversation with potentially generic userId: ${userId}`);
    }
    try {
      const conversationId = uuidv4();
      const now = Date.now();
      const conversationTitle = title || 'New Chat';
      const stmt = this.db.prepare(`
        INSERT INTO conversations (conversation_id, user_id, title, last_seq, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `);

      stmt.run(conversationId, userId, conversationTitle, 0, now, now);

      console.log(`[ConversationRepo] Created conversation: ${conversationId}`);

      return this.findById(conversationId)!;

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error('[ConversationRepo] Create failed:', error);
      throw new Error(`Failed to create conversation: ${errorMessage}`);
    }
  }

  /**
   * Find conversation by ID
   * 
   * @param conversationId - Conversation ID
   * @returns Conversation object or null if not found
   */
  findById(conversationId: string): Conversation | null {
    try {
      const stmt = this.db.prepare(`
        SELECT * FROM conversations WHERE conversation_id = ?
      `);

      const result = stmt.get(conversationId) as any;

      if (!result) return null;

      // ✅ Ensure all data is properly serialized (no Date objects, no circular refs)
      const sanitized: Conversation = {
        conversation_id: String(result.conversation_id),
        user_id: String(result.user_id),
        title: String(result.title),
        last_seq: Number(result.last_seq) || 0,
        created_at: Number(result.created_at) || Date.now(),
        updated_at: Number(result.updated_at) || Date.now(),
      };

      return sanitized;

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error('[ConversationRepo] FindById failed:', error);
      throw new Error(`Failed to find conversation: ${errorMessage}`);
    }
  }

  /**
   * Find all conversations (single-user desktop app)
   * 
   * @param userId - User ID (ignored for desktop app, kept for API compatibility)
   * @param limit - Maximum number of conversations to return (default: 50)
   * @param offset - Offset for pagination (default: 0)
   * @returns Array of conversations ordered by updated_at DESC
   */
  findByUser(userId: string, limit = 50, offset = 0): any[] {
    try {
      // Load conversations only for the specific user
      const stmt = this.db.prepare(`
        SELECT * FROM conversations 
        WHERE user_id = ?
        ORDER BY updated_at DESC 
        LIMIT ? OFFSET ?
      `);

      const results = stmt.all(userId, limit, offset) as any[];

      // ✅ Ensure all data is properly serialized (no Date objects)
      return results.map(conv => ({
        _id: String(conv.conversation_id),
        id: String(conv.conversation_id),
        title: String(conv.title),
        conversation_id: String(conv.conversation_id),
        user_id: String(conv.user_id),
        updated_at: Number(conv.updated_at) || Date.now(),
        created_at: Number(conv.created_at) || Date.now(),
        last_seq: Number(conv.last_seq) || 0,
      }));

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error('[ConversationRepo] FindByUser failed:', error);
      throw new Error(`Failed to find conversations: ${errorMessage}`);
    }
  }

  /**
   * Update conversation
   * 
   * @param conversationId - Conversation ID
   * @param updates - Fields to update (title and/or last_seq)
   * @returns Updated conversation object or null if not found
   */
  update(conversationId: string, updates: { title?: string; last_seq?: number }): Conversation | null {
    try {
      const fields: string[] = [];
      const values: any[] = [];

      if (updates.title !== undefined) {
        fields.push('title = ?');
        values.push(updates.title);
      }

      if (updates.last_seq !== undefined) {
        fields.push('last_seq = ?');
        values.push(updates.last_seq);
      }

      if (fields.length === 0) {
        console.warn('[ConversationRepo] Update called with no fields to update');
        return this.findById(conversationId);
      }

      // Always update updated_at
      fields.push('updated_at = ?');
      values.push(Date.now());

      // Add conversation_id for WHERE clause
      values.push(conversationId);

      const stmt = this.db.prepare(`
        UPDATE conversations 
        SET ${fields.join(', ')} 
        WHERE conversation_id = ?
      `);

      const result = stmt.run(...values);

      if (result.changes === 0) {
        console.warn(`[ConversationRepo] No conversation found with ID: ${conversationId}`);
        return null;
      }

      console.log(`[ConversationRepo] Updated conversation: ${conversationId}`);
      return this.findById(conversationId);

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error('[ConversationRepo] Update failed:', error);
      throw new Error(`Failed to update conversation: ${errorMessage}`);
    }
  }

  /**
   * Delete conversation and cascade delete all associated messages
   * 
   * @param conversationId - Conversation ID
   * @returns True if deleted, false if not found
   */
  delete(conversationId: string): boolean {
    try {
      // 🟢 BUG FIX #2: Explicit cascade delete to ensure messages are removed
      // Delete messages first (explicit cascade delete)
      const messageStmt = this.db.prepare(`
        DELETE FROM messages WHERE conversation_id = ?
      `);
      const messageResult = messageStmt.run(conversationId);

      if (messageResult.changes > 0) {
        console.log(`[ConversationRepo] 🗑️ Deleted ${messageResult.changes} messages for conversation: ${conversationId}`);
      }

      // Then delete conversation
      const stmt = this.db.prepare(`
        DELETE FROM conversations WHERE conversation_id = ?
      `);

      const result = stmt.run(conversationId);

      if (result.changes === 0) {
        console.warn(`[ConversationRepo] No conversation found with ID: ${conversationId}`);
        return false;
      }

      console.log(`[ConversationRepo] ✅ Deleted conversation: ${conversationId}`);
      return true;

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error('[ConversationRepo] Delete failed:', error);
      throw new Error(`Failed to delete conversation: ${errorMessage}`);
    }
  }

  /**
   * Search conversations by title
   * 
   * @param userId - User ID
   * @param query - Search query (case-insensitive partial match)
   * @returns Array of matching conversations
   */
  search(userId: string, query: string): Conversation[] {
    try {
      const stmt = this.db.prepare(`
        SELECT * FROM conversations 
        WHERE user_id = ? AND title LIKE ? 
        ORDER BY updated_at DESC
      `);

      const searchPattern = `%${query}%`;
      const results = stmt.all(userId, searchPattern) as Conversation[];

      return results;

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error('[ConversationRepo] Search failed:', error);
      throw new Error(`Failed to search conversations: ${errorMessage}`);
    }
  }

  /**
   * Count total conversations for a user
   * 
   * @param userId - User ID
   * @returns Total count
   */
  count(userId: string): number {
    try {
      const stmt = this.db.prepare(`
        SELECT COUNT(*) as count FROM conversations WHERE user_id = ?
      `);

      const result = stmt.get(userId) as { count: number };
      return result.count;

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error('[ConversationRepo] Count failed:', error);
      throw new Error(`Failed to count conversations: ${errorMessage}`);
    }
  }

  /**
   * Get latest conversation for a user
   * 
   * @param userId - User ID
   * @returns Latest conversation or null if none exist
   */
  getLatest(userId: string): Conversation | null {
    try {
      const stmt = this.db.prepare(`
        SELECT * FROM conversations 
        WHERE user_id = ? 
        ORDER BY updated_at DESC 
        LIMIT 1
      `);

      const result = stmt.get(userId) as Conversation | undefined;
      return result || null;

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error('[ConversationRepo] GetLatest failed:', error);
      throw new Error(`Failed to get latest conversation: ${errorMessage}`);
    }
  }

  /**
   * Delete all conversations for a user
   * WARNING: This will delete ALL conversations and their messages
   * 
   * @param userId - User ID
   * @returns Number of conversations deleted
   */
  deleteAllByUser(userId: string): number {
    try {
      const stmt = this.db.prepare(`
        DELETE FROM conversations WHERE user_id = ?
      `);

      const result = stmt.run(userId);
      const deletedCount = result.changes;

      console.log(`[ConversationRepo] Deleted ${deletedCount} conversations for user: ${userId}`);
      return deletedCount;

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error('[ConversationRepo] DeleteAllByUser failed:', error);
      throw new Error(`Failed to delete conversations: ${errorMessage}`);
    }
  }
}

export default ConversationRepository;
