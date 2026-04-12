-- =====================================================
-- MIGRATION 001: App Foundation (Local-Only Tables)
-- =====================================================
-- Purpose: App-dependent tables that work without cloud
-- Created: 2025-12-12
-- Version: 2.0
-- =====================================================

-- =====================================================
-- 1. SYNC_METADATA (Track sync state)
-- =====================================================
CREATE TABLE IF NOT EXISTS sync_metadata (
  key TEXT PRIMARY KEY,
  version INTEGER NOT NULL,
  synced_at INTEGER NOT NULL,
  checksum TEXT
);

-- =====================================================
-- 2. MODELS_CATALOG_CACHE (Available models from cloud)
-- =====================================================
CREATE TABLE IF NOT EXISTS models_catalog_cache (
  model_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  display_name TEXT NOT NULL,
  description TEXT,
  size TEXT,
  category TEXT DEFAULT 'general',
  provider TEXT DEFAULT 'ollama',
  is_active INTEGER DEFAULT 1,
  pricing_base REAL DEFAULT 0,
  synced_at INTEGER NOT NULL,
  version INTEGER NOT NULL,
  raw_json TEXT
);

-- =====================================================
-- 3. LICENSE_CACHE (User license/subscription cache)
-- =====================================================
CREATE TABLE IF NOT EXISTS license_cache (
  user_id TEXT PRIMARY KEY,
  subscription_plan TEXT DEFAULT 'free',
  subscription_status TEXT DEFAULT 'trial',
  trial_ends_at INTEGER,
  features_json TEXT,
  limits_json TEXT,
  expires_at INTEGER,
  synced_at INTEGER NOT NULL,
  version INTEGER NOT NULL
);

-- =====================================================
-- 4. USER_SETTINGS (Local user preferences)
-- =====================================================
CREATE TABLE IF NOT EXISTS user_settings (
  user_id TEXT PRIMARY KEY,
  theme TEXT DEFAULT 'system',
  default_model TEXT DEFAULT 'Choose Model',
  language TEXT DEFAULT 'en',
  font_size TEXT DEFAULT 'medium',
  auto_save_chat INTEGER DEFAULT 1,
  show_word_count INTEGER DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

-- =====================================================
-- 5. EXTERNAL_APIS (User's API keys - ENCRYPTED)
-- =====================================================
CREATE TABLE IF NOT EXISTS external_apis (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  provider TEXT NOT NULL,
  api_key TEXT NOT NULL,
  is_active INTEGER DEFAULT 1,
  models_json TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES user_settings(user_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_external_apis_user ON external_apis(user_id);

-- =====================================================
-- 6. PULLED_MODELS (Downloaded models tracking)
-- =====================================================
CREATE TABLE IF NOT EXISTS pulled_models (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  model_id TEXT NOT NULL,
  name TEXT NOT NULL,
  size TEXT,
  pulled_at INTEGER NOT NULL,
  is_active INTEGER DEFAULT 1,
  metadata_json TEXT,
  FOREIGN KEY (user_id) REFERENCES user_settings(user_id) ON DELETE CASCADE,
  FOREIGN KEY (model_id) REFERENCES models_catalog_cache(model_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_pulled_models_user ON pulled_models(user_id);
CREATE INDEX IF NOT EXISTS idx_pulled_models_model ON pulled_models(model_id);

-- =====================================================
-- 7. CONVERSATIONS (Chat threads)
-- =====================================================
CREATE TABLE IF NOT EXISTS conversations (
  conversation_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  last_seq INTEGER DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES user_settings(user_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_conversations_user ON conversations(user_id);
CREATE INDEX IF NOT EXISTS idx_conversations_updated ON conversations(updated_at DESC);

-- =====================================================
-- 8. MESSAGES (Chat messages)
-- =====================================================
CREATE TABLE IF NOT EXISTS messages (
  message_id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  sender TEXT NOT NULL CHECK(sender IN ('user', 'model')),
  prompt TEXT,
  text TEXT NOT NULL,
  model TEXT,
  model_name TEXT,
  is_comparing INTEGER DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'streaming', 'done', 'error')),
  error TEXT,
  usage_prompt_tokens INTEGER,
  usage_completion_tokens INTEGER,
  usage_total_tokens INTEGER,
  attached_files TEXT,
  web_search_context TEXT, -- JSON: Web search results used for this message (if web search was enabled)
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (conversation_id) REFERENCES conversations(conversation_id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES user_settings(user_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages(conversation_id);
CREATE INDEX IF NOT EXISTS idx_messages_created ON messages(created_at);

-- =====================================================
-- 9. SAVED_PROMPTS (User's saved prompts)
-- =====================================================
CREATE TABLE IF NOT EXISTS saved_prompts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  shorthand TEXT UNIQUE,
  category TEXT,
  tags TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES user_settings(user_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_saved_prompts_user ON saved_prompts(user_id);
CREATE INDEX IF NOT EXISTS idx_saved_prompts_shorthand ON saved_prompts(shorthand);

-- =====================================================
-- 10. FILES (Uploaded files)
-- =====================================================
CREATE TABLE IF NOT EXISTS files (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  conversation_id TEXT,
  filename TEXT NOT NULL,
  filepath TEXT NOT NULL,
  mimetype TEXT,
  size INTEGER,
  uploaded_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES user_settings(user_id) ON DELETE CASCADE,
  FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_files_user ON files(user_id);
CREATE INDEX IF NOT EXISTS idx_files_conversation ON files(conversation_id);

-- =====================================================
-- 11. FILE_CHUNKS (Parsed file content)
-- =====================================================
CREATE TABLE IF NOT EXISTS file_chunks (
  id TEXT PRIMARY KEY,
  file_id TEXT NOT NULL,
  chunk_index INTEGER NOT NULL,
  content TEXT NOT NULL,
  metadata_json TEXT,
  FOREIGN KEY (file_id) REFERENCES files(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_file_chunks_file ON file_chunks(file_id);

-- =====================================================
-- FILE_USAGE (Track file usage in conversations)
-- =====================================================
CREATE TABLE IF NOT EXISTS file_usage (
  id TEXT PRIMARY KEY,
  file_id TEXT NOT NULL,
  conversation_id TEXT NOT NULL,
  message_id TEXT,
  used_at INTEGER NOT NULL,
  FOREIGN KEY (file_id) REFERENCES files(id) ON DELETE CASCADE,
  FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
  FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_file_usage_file ON file_usage(file_id);
CREATE INDEX IF NOT EXISTS idx_file_usage_conversation ON file_usage(conversation_id);
CREATE INDEX IF NOT EXISTS idx_file_usage_message ON file_usage(message_id);

-- =====================================================
-- 12. MODEL_PARAMETERS (Model settings)
-- =====================================================
CREATE TABLE IF NOT EXISTS model_parameters (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  model_name TEXT NOT NULL,
  temperature REAL DEFAULT 0.7,
  top_p REAL DEFAULT 1.0,
  top_k INTEGER DEFAULT 40,
  repeat_penalty REAL DEFAULT 1.1,
  seed INTEGER,
  num_predict INTEGER,
  stop_sequences TEXT,
  is_preferred INTEGER DEFAULT 0,
  model_type TEXT DEFAULT 'ollama',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES user_settings(user_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_model_parameters_user ON model_parameters(user_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_model_parameters_unique ON model_parameters(user_id, model_name);
