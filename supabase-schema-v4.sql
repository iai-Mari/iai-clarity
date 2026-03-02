-- iAI Clarity — Add market_research to sessions
-- Run this in the Supabase SQL Editor

ALTER TABLE public.sessions ADD COLUMN IF NOT EXISTS market_research JSONB DEFAULT NULL;
