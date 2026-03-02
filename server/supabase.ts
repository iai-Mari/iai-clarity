import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

export const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

export async function ensureDailyBriefsTable() {
  try {
    const { error } = await supabaseAdmin.from("daily_briefs").select("id").limit(1);
    if (error && error.message.includes("does not exist")) {
      console.log("daily_briefs table not found — creating via Supabase REST SQL...");
      const res = await fetch(`${supabaseUrl}/rest/v1/rpc/exec_sql`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "apikey": supabaseServiceKey,
          "Authorization": `Bearer ${supabaseServiceKey}`,
        },
        body: JSON.stringify({
          query: `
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
          `
        }),
      });
      if (!res.ok) {
        console.log("Auto-create daily_briefs failed (user should run supabase-schema-v3.sql manually)");
      } else {
        console.log("daily_briefs table created successfully");
      }
    } else {
      console.log("daily_briefs table exists");
    }
  } catch (err) {
    console.log("daily_briefs table check skipped:", err);
  }
}

export async function verifyToken(authHeader: string | undefined): Promise<string> {
  if (!authHeader?.startsWith("Bearer ")) {
    throw new Error("Missing or invalid Authorization header");
  }
  const token = authHeader.slice(7);
  const { data: { user }, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !user) throw new Error("Invalid or expired token");
  return user.id;
}
