-- iAI Clarity — Daily Brief History
-- Run this in the Supabase SQL Editor

CREATE TABLE IF NOT EXISTS public.daily_briefs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id),
  date DATE NOT NULL,
  session_count INT DEFAULT 0,
  brief_data JSONB NOT NULL,
  created_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(user_id, date)
);

CREATE INDEX IF NOT EXISTS idx_daily_briefs_user_date ON public.daily_briefs(user_id, date DESC);
