/**
 * ========================================
 * USER DATABASE MANAGER
 * ========================================
 * 
 * Manages separate SQLite database files for each user account
 * 
 * Features:
 * - Each user gets their own database file (nexus-{userId}.db)
 * - Auto-generates unique db names if conflicts exist
 * - Tracks all user databases in a master index
 * - Handles database switching between users
 * - Complete data isolation per user
 * 
 * Database File Structure:
 * {userData}/db/
 *   ├── user-accounts.db         (Master index of all users)
 *   ├── nexus-user1.db        (User 1's data)
 *   ├── nexus-user2.db        (User 2's data)
 *   └── nexus-guest.db        (Guest/default user)
 */

import path from 'path';
import fs from 'fs';
import { app } from 'electron';
import { v4 as uuidv4 } from 'uuid';
import * as crypto from 'crypto';

interface UserAccount {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  db_filename: string;
  avatar_path: string | null;
  is_active: boolean;
  last_login: number;
  created_at: number;
}

interface UserSession {
  userId: string;
  userEmail: string;
  userName: string;
  dbPath: string;
  dbFilename: string;
}

/**
 * User Database Manager - Manages separate DB per user
 */
export class UserDatabaseManager {
  private static instance: UserDatabaseManager | null = null;
  private static currentSession: UserSession | null = null;
  private masterDbPath: string;
  private masterDb: any = null;
  private dbDirectory: string;

  private constructor() {
    this.dbDirectory = path.join(app.getPath('userData'), 'db');
    this.masterDbPath = path.join(this.dbDirectory, 'user-accounts.db');
    
    // Ensure db directory exists
    if (!fs.existsSync(this.dbDirectory)) {
      fs.mkdirSync(this.dbDirectory, { recursive: true });
    }
  }

  /**
   * Get singleton instance
   */
  static getInstance(): UserDatabaseManager {
    if (!UserDatabaseManager.instance) {
      UserDatabaseManager.instance = new UserDatabaseManager();
    }
    return UserDatabaseManager.instance;
  }

  /**
   * Initialize master database (stores all user accounts)
   */
  async initializeMasterDb(): Promise<void> {
    try {
      console.log('[UserDbManager] Initializing master user accounts database...');
      
      // Use sql.js for master db
      const initSqlJs = require('sql.js');
      const SQL = await initSqlJs();

      // Check if master db file exists
      let db;
      if (fs.existsSync(this.masterDbPath)) {
        const fileBuffer = fs.readFileSync(this.masterDbPath);
        db = new SQL.Database(fileBuffer);
        console.log('[UserDbManager] Loaded existing master database');
      } else {
        db = new SQL.Database();
        console.log('[UserDbManager] Created new master database');
      }

      // Create user_accounts table
      db.run(`
        CREATE TABLE IF NOT EXISTS user_accounts (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          email TEXT UNIQUE NOT NULL,
          password_hash TEXT NOT NULL,
          db_filename TEXT UNIQUE NOT NULL,
          avatar_path TEXT,
          is_active INTEGER DEFAULT 1,
          last_login INTEGER,
          created_at INTEGER NOT NULL
        )
      `);

      // Create active_session table (tracks current logged-in user)
      db.run(`
        CREATE TABLE IF NOT EXISTS active_session (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          user_id TEXT,
          user_email TEXT,
          user_name TEXT,
          db_filename TEXT,
          session_started INTEGER,
          last_activity INTEGER,
          FOREIGN KEY (user_id) REFERENCES user_accounts(id)
        )
      `);

      this.masterDb = db;
      this.saveMasterDb();
      
      console.log('[UserDbManager] Master database initialized ✓');
    } catch (error) {
      console.error('[UserDbManager] Master db initialization failed:', error);
      throw error;
    }
  }

  /**
   * Save master database to disk
   */
  private saveMasterDb(): void {
    if (this.masterDb) {
      const data = this.masterDb.export();
      fs.writeFileSync(this.masterDbPath, Buffer.from(data));
    }
  }

  /**
   * Generate unique database filename for a user
   * Pattern: nexus-{sanitizedEmail}.db
   * If exists, append number: nexus-{sanitizedEmail}-2.db
   */
  private generateUniqueDbFilename(email: string): string {
    // Sanitize email for filename (remove special chars)
    const sanitized = email
      .replace(/@/g, '-at-')
      .replace(/\./g, '-')
      .replace(/[^a-zA-Z0-9-]/g, '')
      .toLowerCase();
    
    let filename = `nexus-${sanitized}.db`;
    let counter = 2;

    // Check if filename already exists in master db or filesystem
    while (this.dbFilenameExists(filename)) {
      filename = `nexus-${sanitized}-${counter}.db`;
      counter++;
    }

    console.log(`[UserDbManager] Generated unique db filename: ${filename}`);
    return filename;
  }

  /**
   * Check if database filename already exists
   */
  private dbFilenameExists(filename: string): boolean {
    // Check in master db
    const stmt = this.masterDb.prepare('SELECT COUNT(*) as count FROM user_accounts WHERE db_filename = ?');
    stmt.bind([filename]);
    stmt.step();
    const result = stmt.getAsObject();
    stmt.free();

    if (result.count > 0) {
      return true;
    }

    // Check in filesystem
    const fullPath = path.join(this.dbDirectory, filename);
    return fs.existsSync(fullPath);
  }

  /**
   * Register new user account
   */
  async registerUser(name: string, email: string, password: string): Promise<UserAccount> {
    try {
      console.log(`[UserDbManager] Registering new user: ${email}`);

      // Check if email already exists
      const existingStmt = this.masterDb.prepare('SELECT id FROM user_accounts WHERE email = ?');
      existingStmt.bind([email]);
      if (existingStmt.step()) {
        existingStmt.free();
        throw new Error('Email already registered');
      }
      existingStmt.free();

      // Generate user ID and database filename
      const userId = uuidv4();
      const dbFilename = this.generateUniqueDbFilename(email);
      const passwordHash = this.hashPassword(password);
      const now = Date.now();

      // Insert user into master database
      const insertStmt = this.masterDb.prepare(`
        INSERT INTO user_accounts (id, name, email, password_hash, db_filename, is_active, created_at)
        VALUES (?, ?, ?, ?, ?, 1, ?)
      `);
      insertStmt.bind([userId, name, email, passwordHash, dbFilename, now]);
      insertStmt.step();
      insertStmt.free();

      this.saveMasterDb();

      console.log(`[UserDbManager] User registered: ${email} -> ${dbFilename}`);

      // Create user's database file (will be initialized on first login)
      const userDbPath = path.join(this.dbDirectory, dbFilename);
      if (!fs.existsSync(userDbPath)) {
        // Create empty db file (will be initialized by DatabaseConnection)
        fs.writeFileSync(userDbPath, Buffer.from([]));
      }

      return {
        id: userId,
        name,
        email,
        password_hash: passwordHash,
        db_filename: dbFilename,
        avatar_path: null,
        is_active: true,
        last_login: 0,
        created_at: now
      };

    } catch (error) {
      console.error('[UserDbManager] User registration failed:', error);
      throw error;
    }
  }

  /**
   * Authenticate user and return their database path
   */
  async loginUser(email: string, password: string): Promise<UserSession> {
    try {
      console.log(`[UserDbManager] Attempting login for: ${email}`);

      // Find user by email
      const stmt = this.masterDb.prepare('SELECT * FROM user_accounts WHERE email = ?');
      stmt.bind([email]);
      
      if (!stmt.step()) {
        stmt.free();
        throw new Error('Invalid email or password');
      }

      const user = stmt.getAsObject() as any;
      stmt.free();

      // Verify password
      const isValid = this.verifyPassword(password, user.password_hash);
      if (!isValid) {
        throw new Error('Invalid email or password');
      }

      // Check if user is active
      if (user.is_active === 0) {
        throw new Error('Account is disabled');
      }

      // Update last login
      const updateStmt = this.masterDb.prepare('UPDATE user_accounts SET last_login = ? WHERE id = ?');
      updateStmt.bind([Date.now(), user.id]);
      updateStmt.step();
      updateStmt.free();

      // Set as active session
      this.masterDb.run('DELETE FROM active_session'); // Clear previous session
      const sessionStmt = this.masterDb.prepare(`
        INSERT INTO active_session (id, user_id, user_email, user_name, db_filename, session_started, last_activity)
        VALUES (1, ?, ?, ?, ?, ?, ?)
      `);
      const now = Date.now();
      sessionStmt.bind([user.id, user.email, user.name, user.db_filename, now, now]);
      sessionStmt.step();
      sessionStmt.free();

      this.saveMasterDb();

      // Create session object
      const session: UserSession = {
        userId: user.id,
        userEmail: user.email,
        userName: user.name,
        dbPath: path.join(this.dbDirectory, user.db_filename),
        dbFilename: user.db_filename
      };

      UserDatabaseManager.currentSession = session;

      console.log(`[UserDbManager] Login successful: ${email}`);
      console.log(`[UserDbManager] User database: ${session.dbPath}`);

      return session;

    } catch (error) {
      console.error('[UserDbManager] Login failed:', error);
      throw error;
    }
  }

  /**
   * Get current active session
   */
  getCurrentSession(): UserSession | null {
    if (UserDatabaseManager.currentSession) {
      return UserDatabaseManager.currentSession;
    }

    // Try to load from master db
    try {
      const stmt = this.masterDb.prepare('SELECT * FROM active_session WHERE id = 1');
      if (stmt.step()) {
        const session = stmt.getAsObject() as any;
        stmt.free();

        UserDatabaseManager.currentSession = {
          userId: session.user_id,
          userEmail: session.user_email,
          userName: session.user_name,
          dbPath: path.join(this.dbDirectory, session.db_filename),
          dbFilename: session.db_filename
        };

        return UserDatabaseManager.currentSession;
      }
      stmt.free();
    } catch (error) {
      console.error('[UserDbManager] Failed to load session:', error);
    }

    return null;
  }

  /**
   * Get current user's database path
   */
  getCurrentUserDbPath(): string | null {
    const session = this.getCurrentSession();
    return session ? session.dbPath : null;
  }

  /**
   * Logout current user
   */
  async logoutUser(): Promise<void> {
    try {
      console.log('[UserDbManager] Logging out user...');

      // Clear active session
      this.masterDb.run('DELETE FROM active_session');
      this.saveMasterDb();

      UserDatabaseManager.currentSession = null;

      console.log('[UserDbManager] User logged out ✓');
    } catch (error) {
      console.error('[UserDbManager] Logout failed:', error);
      throw error;
    }
  }

  /**
   * Get all registered user accounts (without sensitive data)
   */
  getAllUsers(): Array<{ id: string; name: string; email: string; last_login: number; created_at: number }> {
    try {
      const stmt = this.masterDb.prepare('SELECT id, name, email, last_login, created_at FROM user_accounts WHERE is_active = 1');
      const users: any[] = [];

      while (stmt.step()) {
        users.push(stmt.getAsObject());
      }
      stmt.free();

      return users;
    } catch (error) {
      console.error('[UserDbManager] Failed to get users:', error);
      return [];
    }
  }

  /**
   * Switch to different user account
   */
  async switchUser(email: string, password: string): Promise<UserSession> {
    // Logout current user first
    await this.logoutUser();
    
    // Login with new user
    return await this.loginUser(email, password);
  }

  /**
   * Delete user account and their database
   */
  async deleteUser(userId: string): Promise<void> {
    try {
      console.log(`[UserDbManager] Deleting user: ${userId}`);

      // Get user's db filename
      const stmt = this.masterDb.prepare('SELECT db_filename FROM user_accounts WHERE id = ?');
      stmt.bind([userId]);
      
      if (!stmt.step()) {
        stmt.free();
        throw new Error('User not found');
      }

      const dbFilename = stmt.getAsObject().db_filename as string;
      stmt.free();

      // Delete from master db
      const deleteStmt = this.masterDb.prepare('DELETE FROM user_accounts WHERE id = ?');
      deleteStmt.bind([userId]);
      deleteStmt.step();
      deleteStmt.free();

      this.saveMasterDb();

      // Delete user's database file
      const userDbPath = path.join(this.dbDirectory, dbFilename);
      if (fs.existsSync(userDbPath)) {
        fs.unlinkSync(userDbPath);
        console.log(`[UserDbManager] Deleted database file: ${dbFilename}`);
      }

      console.log(`[UserDbManager] User deleted successfully ✓`);
    } catch (error) {
      console.error('[UserDbManager] User deletion failed:', error);
      throw error;
    }
  }

  /**
   * Check if any users exist
   */
  hasUsers(): boolean {
    try {
      const stmt = this.masterDb.prepare('SELECT COUNT(*) as count FROM user_accounts WHERE is_active = 1');
      stmt.step();
      const result = stmt.getAsObject();
      stmt.free();
      return (result.count as number) > 0;
    } catch (error) {
      return false;
    }
  }

  /**
   * Get user by ID
   */
  getUserById(userId: string): UserAccount | null {
    try {
      const stmt = this.masterDb.prepare('SELECT * FROM user_accounts WHERE id = ?');
      stmt.bind([userId]);
      
      if (!stmt.step()) {
        stmt.free();
        return null;
      }

      const user = stmt.getAsObject() as any;
      stmt.free();
      return user;
    } catch (error) {
      console.error('[UserDbManager] Failed to get user:', error);
      return null;
    }
  }

  /**
   * Get user by email
   */
  getUserByEmail(email: string): UserAccount | null {
    try {
      const stmt = this.masterDb.prepare('SELECT * FROM user_accounts WHERE email = ?');
      stmt.bind([email]);
      
      if (!stmt.step()) {
        stmt.free();
        return null;
      }

      const user = stmt.getAsObject() as any;
      stmt.free();
      return user;
    } catch (error) {
      console.error('[UserDbManager] Failed to get user by email:', error);
      return null;
    }
  }

  /**
   * Hash password using SHA-256
   */
  private hashPassword(password: string): string {
    return crypto.createHash('sha256').update(password).digest('hex');
  }

  /**
   * Verify password against hash
   */
  private verifyPassword(password: string, hash: string): boolean {
    const inputHash = this.hashPassword(password);
    return inputHash === hash;
  }

  /**
   * Close master database
   */
  close(): void {
    if (this.masterDb) {
      this.saveMasterDb();
      this.masterDb.close();
      this.masterDb = null;
    }
  }
}

export default UserDatabaseManager;
