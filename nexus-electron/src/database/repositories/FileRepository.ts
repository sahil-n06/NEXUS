/**
 * File Repository
 * Database operations for file management
 */

import DatabaseConnection from '../connection';
import { v4 as uuidv4 } from 'uuid';

export interface FileMetadata {
  id: string;
  user_id: string;
  filename: string;
  original_name: string;
  file_type: string;
  mime_type?: string;
  file_size: number;
  local_path: string;
  folder_path: string;
  parsed_content?: string;
  upload_date: number;
  last_accessed?: number;
  is_deleted: number;
}

export interface FileParsingStatus {
  file_id: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  progress: number;
  error_message?: string;
  started_at?: number;
  completed_at?: number;
  parser_version: string;
}

class FileRepository {
  /**
   * Create a new file record
   */
  create(fileData: Omit<FileMetadata, 'id' | 'upload_date' | 'is_deleted'>): string {
    const db = DatabaseConnection.getConnection();
    const fileId = uuidv4();
    const now = Date.now();

    db.prepare(`
      INSERT INTO files (
        id, user_id, filename, original_name, file_type, mime_type,
        file_size, local_path, folder_path, parsed_content,
        upload_date, last_accessed, is_deleted
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      fileId,
      fileData.user_id,
      fileData.filename,
      fileData.original_name,
      fileData.file_type,
      fileData.mime_type || null,
      fileData.file_size,
      fileData.local_path,
      fileData.folder_path || '/',
      fileData.parsed_content || null,
      now,
      now,
      0
    );

    // Create parsing status record
    db.prepare(`
      INSERT INTO file_parsing (file_id, status, progress, parser_version)
      VALUES (?, ?, ?, ?)
    `).run(fileId, 'pending', 0, '1.0');

    return fileId;
  }

  /**
   * Find file by ID
   */
  findById(fileId: string): FileMetadata | null {
    const db = DatabaseConnection.getConnection();
    const file = db.prepare(`
      SELECT * FROM files WHERE id = ? AND is_deleted = 0
    `).get(fileId);

    return file || null;
  }

  /**
   * Find all files by user
   */
  findByUser(userId: string, limit = 100, folderPath?: string): FileMetadata[] {
    const db = DatabaseConnection.getConnection();
    
    let query = 'SELECT * FROM files WHERE user_id = ? AND is_deleted = 0';
    const params: any[] = [userId];

    if (folderPath) {
      query += ' AND folder_path = ?';
      params.push(folderPath);
    }

    query += ' ORDER BY upload_date DESC LIMIT ?';
    params.push(limit);

    return db.prepare(query).all(...params);
  }

  /**
   * Update file metadata
   */
  update(fileId: string, updates: Partial<Omit<FileMetadata, 'id' | 'user_id' | 'upload_date'>>): void {
    const db = DatabaseConnection.getConnection();
    const fields: string[] = [];
    const values: any[] = [];

    Object.entries(updates).forEach(([key, value]) => {
      if (value !== undefined) {
        fields.push(`${key} = ?`);
        values.push(value);
      }
    });

    if (fields.length === 0) return;

    values.push(fileId);
    db.prepare(`
      UPDATE files SET ${fields.join(', ')} WHERE id = ?
    `).run(...values);
  }

  /**
   * Update parsed content
   */
  updateParsedContent(fileId: string, content: string): void {
    const db = DatabaseConnection.getConnection();
    db.prepare(`
      UPDATE files SET parsed_content = ?, last_accessed = ? WHERE id = ?
    `).run(content, Date.now(), fileId);
  }

  /**
   * Soft delete file
   */
  delete(fileId: string): void {
    const db = DatabaseConnection.getConnection();
    db.prepare(`
      UPDATE files SET is_deleted = 1 WHERE id = ?
    `).run(fileId);
  }

  /**
   * Hard delete file (permanent)
   */
  hardDelete(fileId: string): void {
    const db = DatabaseConnection.getConnection();
    db.prepare(`DELETE FROM files WHERE id = ?`).run(fileId);
  }

  /**
   * Search files by name or content
   */
  search(userId: string, query: string, limit = 50): FileMetadata[] {
    const db = DatabaseConnection.getConnection();
    const searchTerm = `%${query}%`;

    return db.prepare(`
      SELECT * FROM files 
      WHERE user_id = ? 
        AND is_deleted = 0 
        AND (
          original_name LIKE ? 
          OR filename LIKE ? 
          OR parsed_content LIKE ?
        )
      ORDER BY upload_date DESC 
      LIMIT ?
    `).all(userId, searchTerm, searchTerm, searchTerm, limit);
  }

  /**
   * Get files by folder
   */
  findByFolder(userId: string, folderPath: string): FileMetadata[] {
    const db = DatabaseConnection.getConnection();
    return db.prepare(`
      SELECT * FROM files 
      WHERE user_id = ? AND folder_path = ? AND is_deleted = 0
      ORDER BY upload_date DESC
    `).all(userId, folderPath);
  }

  /**
   * Get all folders for user
   */
  getFolders(userId: string): string[] {
    const db = DatabaseConnection.getConnection();
    const rows = db.prepare(`
      SELECT DISTINCT folder_path FROM files 
      WHERE user_id = ? AND is_deleted = 0
      ORDER BY folder_path
    `).all(userId);

    return rows.map((row: any) => row.folder_path);
  }

  /**
   * Update parsing status
   */
  updateParsingStatus(fileId: string, status: Partial<FileParsingStatus>): void {
    const db = DatabaseConnection.getConnection();
    const fields: string[] = [];
    const values: any[] = [];

    Object.entries(status).forEach(([key, value]) => {
      if (value !== undefined && key !== 'file_id') {
        fields.push(`${key} = ?`);
        values.push(value);
      }
    });

    if (fields.length === 0) return;

    values.push(fileId);
    db.prepare(`
      UPDATE file_parsing SET ${fields.join(', ')} WHERE file_id = ?
    `).run(...values);
  }

  /**
   * Get parsing status
   */
  getParsingStatus(fileId: string): FileParsingStatus | null {
    const db = DatabaseConnection.getConnection();
    return db.prepare(`
      SELECT * FROM file_parsing WHERE file_id = ?
    `).get(fileId) || null;
  }

  /**
   * Get total storage used by user
   */
  getTotalStorage(userId: string): number {
    const db = DatabaseConnection.getConnection();
    const result = db.prepare(`
      SELECT SUM(file_size) as total FROM files 
      WHERE user_id = ? AND is_deleted = 0
    `).get(userId);

    return result?.total || 0;
  }

  /**
   * Get file count by user
   */
  getFileCount(userId: string): number {
    const db = DatabaseConnection.getConnection();
    const result = db.prepare(`
      SELECT COUNT(*) as count FROM files 
      WHERE user_id = ? AND is_deleted = 0
    `).get(userId);

    return result?.count || 0;
  }

  /**
   * Record file usage in conversation
   */
  recordUsage(fileId: string, conversationId: string, messageId?: string): string {
    const db = DatabaseConnection.getConnection();
    const usageId = uuidv4();

    db.prepare(`
      INSERT INTO file_usage (id, file_id, conversation_id, message_id, used_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(usageId, fileId, conversationId, messageId || null, Date.now());

    // Update last accessed
    db.prepare(`
      UPDATE files SET last_accessed = ? WHERE id = ?
    `).run(Date.now(), fileId);

    return usageId;
  }

  /**
   * Get file usage history
   */
  getUsageHistory(fileId: string, limit = 10): any[] {
    const db = DatabaseConnection.getConnection();
    return db.prepare(`
      SELECT * FROM file_usage 
      WHERE file_id = ? 
      ORDER BY used_at DESC 
      LIMIT ?
    `).all(fileId, limit);
  }
}

export default new FileRepository();
