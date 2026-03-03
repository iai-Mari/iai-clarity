-- Business Plans table
CREATE TABLE IF NOT EXISTS public.business_plans (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  topic TEXT NOT NULL,
  plan_data JSONB NOT NULL DEFAULT '{}',
  intake_answers JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

ALTER TABLE public.business_plans ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read own business plans" ON public.business_plans
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own business plans" ON public.business_plans
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_business_plans_user_id ON public.business_plans(user_id);
CREATE INDEX IF NOT EXISTS idx_business_plans_topic ON public.business_plans(user_id, topic);
