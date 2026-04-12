-- =====================================================
-- MIGRATION 004: Update Files Table Schema
-- =====================================================
-- Purpose: Add missing columns to files table for proper file management
-- Issue: FileRepository was referencing columns that don't exist in schema
-- Solution: Add all required columns and indexes
-- Created: 2025-12-17
-- =====================================================

-- Backup old files table data
CREATE TABLE IF NOT EXISTS files_backup AS SELECT * FROM files WHERE 1=0;

-- Get existing files data
INSERT INTO files_backup SELECT * FROM files;

-- Drop old files table
DROP TABLE IF EXISTS files;
DROP INDEX IF EXISTS idx_files_user;
DROP INDEX IF EXISTS idx_files_conversation;

-- Create new files table with complete schema
CREATE TABLE files (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  filename TEXT NOT NULL,
  original_name TEXT NOT NULL,
  file_type TEXT NOT NULL,
  mime_type TEXT,
  file_size INTEGER NOT NULL,
  local_path TEXT NOT NULL,
  folder_path TEXT DEFAULT '/',
  parsed_content TEXT,
  upload_date INTEGER NOT NULL,
  last_accessed INTEGER,
  is_deleted INTEGER DEFAULT 0,
  created_at INTEGER,
  updated_at INTEGER,
  FOREIGN KEY (user_id) REFERENCES user_settings(user_id) ON DELETE CASCADE
);

-- Create indexes for performance
CREATE INDEX idx_files_user ON files(user_id);
CREATE INDEX idx_files_user_deleted ON files(user_id, is_deleted);
CREATE INDEX idx_files_folder ON files(folder_path);

-- =====================================================
-- TABLE: FILE_PARSING (Parsed file content status)
-- =====================================================
DROP TABLE IF EXISTS file_parsing;

CREATE TABLE IF NOT EXISTS file_parsing (
  id TEXT PRIMARY KEY,
  file_id TEXT NOT NULL,
  status TEXT DEFAULT 'pending',
  progress INTEGER DEFAULT 0,
  error_message TEXT,
  started_at INTEGER,
  completed_at INTEGER,
  parser_version TEXT DEFAULT '1.0',
  created_at INTEGER,
  updated_at INTEGER,
  FOREIGN KEY (file_id) REFERENCES files(id) ON DELETE CASCADE
);

CREATE INDEX idx_file_parsing_file ON file_parsing(file_id);
CREATE INDEX idx_file_parsing_status ON file_parsing(status);

-- =====================================================
-- TABLE: USER_ENTITLEMENTS (Subscription Features)
-- =====================================================
-- Purpose: Store user limits and capabilities by category
-- Source: Server JSON response
-- =====================================================
DROP TABLE IF EXISTS user_entitlements;

CREATE TABLE user_entitlements (
  user_id TEXT PRIMARY KEY,
  plan_id TEXT,
  plan_name TEXT,
  
  -- Category-wise blobs (Stored as JSON Strings)
  capabilities TEXT DEFAULT '{}',
  limits TEXT DEFAULT '{}',
  resources TEXT DEFAULT '{}',
  deployment TEXT DEFAULT '{}',
  support TEXT DEFAULT '{}',
  
  -- Validation & Offline fields
  valid_until INTEGER,
  offline_allowed INTEGER DEFAULT 0,
  
  -- Metadata
  synced_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  
  FOREIGN KEY (user_id) REFERENCES user_profile(id) ON DELETE CASCADE
);

CREATE INDEX idx_entitlements_user ON user_entitlements(user_id);

-- Clean up
DROP TABLE IF EXISTS files_backup;
VACUUM;
