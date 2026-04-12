import DatabaseConnection from '../connection';
import { v4 as uuidv4 } from 'uuid';

/**
 * Message Interface matching MongoDB Message model structure
 */
export interface Message {
  message_id: string;
  conversation_id: string;
  user_id: string;
  sender: 'user' | 'model';
  prompt?: string;           // Original prompt (optional)
  text: string;              // Final text content
  model?: string;            // Model ID
  model_name?: string;       // Display name
  is_comparing?: number;     // 0=normal, 1=compare mode (added for compare feature)
  status: 'pending' | 'streaming' | 'done' | 'error';
  error?: string;
  usage_prompt_tokens?: number;
  usage_completion_tokens?: number;
  usage_total_tokens?: number;
  attached_files?: string;   // JSON string of attached file objects
  web_search_context?: string | null; // JSON: Web search results used for this message (null if no web search)
  created_at: number;        // Unix timestamp (milliseconds)
  updated_at: number;        // Unix timestamp (milliseconds)
}

/**
 * Message Repository
 * Handles all CRUD operations for messages stored locally
 * Schema matches MongoDB Message model for compatibility
 */
export class MessageRepository {
  private db = DatabaseConnection.getConnection();

  /**
   * Create a new message
   */
  create(message: Omit<Message, 'message_id' | 'created_at' | 'updated_at'>): string {
    const message_id = uuidv4();
    const now = Date.now();

    console.log('🔥 [MessageRepository.create] INCOMING MESSAGE:', {
      message_id,
      conversation_id: message.conversation_id,
      user_id: message.user_id,
      sender: message.sender,
      text: message.text?.substring(0, 50) + '...',
      model: message.model,
      status: message.status,
      timestamp: new Date().toISOString()
    });

    // Validate critical fields
    if (!message.conversation_id) {
      console.error('🔥 [MessageRepository.create] ❌ CRITICAL: conversation_id is missing!', {
        message_id,
        allFields: Object.keys(message)
      });
    }

    const stmt = this.db.prepare(`
      INSERT INTO messages (
        message_id, conversation_id, user_id, sender, prompt, text,
        model, model_name, is_comparing, status, error,
        usage_prompt_tokens, usage_completion_tokens, usage_total_tokens,
        attached_files, web_search_context, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      message_id,
      message.conversation_id,
      message.user_id,
      message.sender,
      message.prompt || null,
      message.text,
      message.model || null,
      message.model_name || null,
      message.is_comparing || 0,
      message.status,
      message.error || null,
      message.usage_prompt_tokens || null,
      message.usage_completion_tokens || null,
      message.usage_total_tokens || null,
      message.attached_files || null,
      (message as any).web_search_context || null,
      now,
      now
    );

    console.log('🔥 [MessageRepository.create] ✅ SAVED TO DB:', {
      message_id,
      conversation_id: message.conversation_id,
      sender: message.sender,
      textLength: message.text?.length,
      timestamp: new Date().toISOString()
    });

    return message_id;
  }

  /**
   * Find all messages for a conversation (chronological order)
   */
  findByConversation(conversationId: string, limit: number = 100): any[] {
    const stmt = this.db.prepare(`
      SELECT * FROM messages
      WHERE conversation_id = ?
      ORDER BY created_at ASC
      LIMIT ?
    `);

    const results = stmt.all(conversationId, limit) as Message[];
    
    // Map to expected frontend format
    return results.map(msg => ({
      _id: msg.message_id,  // Frontend expects _id
      id: msg.message_id,
      sender: msg.sender === 'model' ? 'assistant' : msg.sender, // ✅ FIX: Map 'model' to 'assistant' in sender field
      text: msg.text,
      timestamp: msg.created_at,
      created_at: msg.created_at,
      updated_at: msg.updated_at,
      conversation_id: msg.conversation_id,
      user_id: msg.user_id,
      model: msg.model,
      model_name: msg.model_name,
      is_comparing: msg.is_comparing || 0,  // Include compare mode flag
      status: msg.status,
      error: msg.error,
      attached_files: msg.attached_files,  // Include file attachments
      web_search_context: msg.web_search_context // ✅ Include web search results
    }));
  }

  /**
   * Find message by ID
   */
  findById(messageId: string): any | null {
    const stmt = this.db.prepare(`
      SELECT * FROM messages WHERE message_id = ?
    `);

    const msg = stmt.get(messageId) as Message;
    if (!msg) return null;
    
    // Map to expected frontend format
    return {
      _id: msg.message_id,
      id: msg.message_id,
      sender: msg.sender === 'model' ? 'assistant' : msg.sender, // ✅ FIX: Map 'model' to 'assistant' in sender field
      text: msg.text,
      timestamp: msg.created_at,
      created_at: msg.created_at,
      updated_at: msg.updated_at,
      is_comparing: msg.is_comparing || 0,
      conversation_id: msg.conversation_id,
      user_id: msg.user_id,
      model: msg.model,
      model_name: msg.model_name,
      status: msg.status,
      error: msg.error,
      attached_files: msg.attached_files,  // Include file attachments
      web_search_context: msg.web_search_context // ✅ Include web search results
    };
  }

  /**
   * Update message text (for streaming updates)
   */
  updateText(messageId: string, text: string): void {
    const stmt = this.db.prepare(`
      UPDATE messages
      SET text = ?, updated_at = ?
      WHERE message_id = ?
    `);

    stmt.run(text, Date.now(), messageId);
  }

  /**
   * Update message status
   */
  updateStatus(
    messageId: string,
    status: Message['status'],
    error?: string
  ): void {
    const stmt = this.db.prepare(`
      UPDATE messages
      SET status = ?, error = ?, updated_at = ?
      WHERE message_id = ?
    `);

    stmt.run(status, error || null, Date.now(), messageId);
  }

  /**
   * Update message with full data
   */
  update(messageId: string, updates: Partial<Message>): void {
    const allowedFields = [
      'text', 'status', 'error', 'model', 'model_name',
      'usage_prompt_tokens', 'usage_completion_tokens', 'usage_total_tokens',
      'web_search_context' // Allow updating web search context
    ];

    const fields = Object.keys(updates).filter(key => allowedFields.includes(key));
    if (fields.length === 0) return;

    const setClause = fields.map(field => `${field} = ?`).join(', ');
    const values = fields.map(field => (updates as any)[field]);

    const stmt = this.db.prepare(`
      UPDATE messages
      SET ${setClause}, updated_at = ?
      WHERE message_id = ?
    `);

    stmt.run(...values, Date.now(), messageId);
  }

  /**
   * Delete a message
   */
  delete(messageId: string): void {
    const stmt = this.db.prepare(`
      DELETE FROM messages WHERE message_id = ?
    `);

    stmt.run(messageId);
  }

  /**
   * Delete all messages in a conversation
   */
  deleteByConversation(conversationId: string): void {
    const stmt = this.db.prepare(`
      DELETE FROM messages WHERE conversation_id = ?
    `);

    stmt.run(conversationId);
  }

  /**
   * Get last N messages from a conversation
   */
  getLastN(conversationId: string, n: number): Message[] {
    const stmt = this.db.prepare(`
      SELECT * FROM messages
      WHERE conversation_id = ?
      ORDER BY created_at DESC
      LIMIT ?
    `);

    const messages = stmt.all(conversationId, n) as Message[];
    return messages.reverse(); // Return in chronological order
  }

  /**
   * Search messages by text content
   */
  search(query: string, userId: string, limit: number = 50): Message[] {
    const stmt = this.db.prepare(`
      SELECT * FROM messages
      WHERE user_id = ? AND (text LIKE ? OR prompt LIKE ?)
      ORDER BY created_at DESC
      LIMIT ?
    `);

    return stmt.all(userId, `%${query}%`, `%${query}%`, limit) as Message[];
  }

  /**
   * Get messages by status (e.g., pending, streaming)
   */
  findByStatus(conversationId: string, status: Message['status']): Message[] {
    const stmt = this.db.prepare(`
      SELECT * FROM messages
      WHERE conversation_id = ? AND status = ?
      ORDER BY created_at ASC
    `);

    return stmt.all(conversationId, status) as Message[];
  }

  /**
   * Count messages in a conversation
   */
  count(conversationId: string): number {
    const stmt = this.db.prepare(`
      SELECT COUNT(*) as count FROM messages WHERE conversation_id = ?
    `);

    const result = stmt.get(conversationId) as { count: number };
    return result.count;
  }

  /**
   * Get total token usage for a conversation
   */
  getTotalUsage(conversationId: string): {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  } {
    const stmt = this.db.prepare(`
      SELECT
        COALESCE(SUM(usage_prompt_tokens), 0) as prompt_tokens,
        COALESCE(SUM(usage_completion_tokens), 0) as completion_tokens,
        COALESCE(SUM(usage_total_tokens), 0) as total_tokens
      FROM messages
      WHERE conversation_id = ?
    `);

    return stmt.get(conversationId) as {
      prompt_tokens: number;
      completion_tokens: number;
      total_tokens: number;
    };
  }

  /**
   * Get messages with pagination
   */
  findWithPagination(
    conversationId: string,
    offset: number = 0,
    limit: number = 50
  ): { messages: Message[]; hasMore: boolean } {
    const stmt = this.db.prepare(`
      SELECT * FROM messages
      WHERE conversation_id = ?
      ORDER BY created_at ASC
      LIMIT ? OFFSET ?
    `);

    const messages = stmt.all(conversationId, limit + 1, offset) as Message[];
    const hasMore = messages.length > limit;

    return {
      messages: hasMore ? messages.slice(0, limit) : messages,
      hasMore
    };
  }
}
