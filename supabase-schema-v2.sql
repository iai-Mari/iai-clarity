-- iAI Clarity — Prompt 5: Tier System, Bilingual, Profile
-- Run this in the Supabase SQL Editor AFTER the initial schema

-- 1. Create public.users table for tier/profile tracking
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY REFERENCES auth.users(id),
  tier TEXT DEFAULT 'free' CHECK (tier IN ('free', 'subscribed', 'own_key')),
  language TEXT DEFAULT 'en' CHECK (language IN ('en', 'pt', 'da')),
  name TEXT DEFAULT '',
  created_at TIMESTAMP DEFAULT NOW()
);

-- 2. Auto-create a public.users row when a new auth user signs up
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
BEGIN
  INSERT INTO public.users (id)
  VALUES (NEW.id)
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 3. Backfill: create public.users rows for any existing auth users
INSERT INTO public.users (id)
SELECT id FROM auth.users
ON CONFLICT (id) DO NOTHING;

-- 4. Monthly message count function (uses sessions table)
CREATE OR REPLACE FUNCTION get_monthly_message_count(p_user_id uuid)
RETURNS int
LANGUAGE sql STABLE
AS $$
  SELECT COUNT(*)::int
  FROM sessions
  WHERE user_id = p_user_id
    AND created_at >= date_trunc('month', NOW());
$$;
