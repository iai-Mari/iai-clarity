-- iAI Clarity — Supabase SQL Schema
-- Paste this into Supabase SQL Editor and run it once.

CREATE TABLE IF NOT EXISTS sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  topic TEXT,
  user_message TEXT NOT NULL,
  ai_response TEXT,
  summary TEXT,
  extracted_decisions JSONB DEFAULT '[]',
  assumptions JSONB DEFAULT '[]',
  next_question TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS sessions_user_id_idx ON sessions(user_id);
CREATE INDEX IF NOT EXISTS sessions_topic_idx ON sessions(topic);
CREATE INDEX IF NOT EXISTS sessions_created_at_idx ON sessions(created_at);

-- Enable Row Level Security
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;

-- Users can only access their own sessions
CREATE POLICY "Users can read own sessions"
  ON sessions FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own sessions"
  ON sessions FOR INSERT
  WITH CHECK (auth.uid() = user_id);
