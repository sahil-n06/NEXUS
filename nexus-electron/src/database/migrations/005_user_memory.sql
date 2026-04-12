-- MIGRATION 005: User AI Memory Context
--
-- Adds a persistent AI memory column to user_profile.
-- This stores a JSON document that accumulates insights about
-- the user's work, topics, goals, and preferences across all
-- conversations and model switches.
--
-- Structure of ai_user_context JSON:
-- {
--   "summary": "Brief description of who this user is",
--   "topics": ["topic1", "topic2"],
--   "recent_goals": ["goal1", "goal2"],
--   "preferences": {},
--   "conversation_count": 0,
--   "last_updated": "ISO timestamp"
-- }

ALTER TABLE user_profile ADD COLUMN ai_user_context TEXT DEFAULT NULL;
