import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

export const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

export async function ensureDailyBriefsTable() {
  try {
    const { error } = await supabaseAdmin.from("daily_briefs").select("id").limit(1);
    if (error && (error.message.includes("does not exist") || error.code === "42P01")) {
      console.log("daily_briefs table not found — please run supabase-schema-v3.sql in your Supabase SQL editor");
      return false;
    }
    console.log("daily_briefs table exists");
    return true;
  } catch (err) {
    console.log("daily_briefs table check skipped:", err);
    return false;
  }
}

let dailyBriefsTableExists: boolean | null = null;
let lastTableCheck = 0;
export async function isDailyBriefsReady(): Promise<boolean> {
  if (dailyBriefsTableExists === true) return true;
  const now = Date.now();
  if (dailyBriefsTableExists === false && now - lastTableCheck < 60000) return false;
  lastTableCheck = now;
  dailyBriefsTableExists = await ensureDailyBriefsTable();
  return dailyBriefsTableExists;
}

let marketResearchColumnExists = false;

async function runSupabaseSQL(sql: string): Promise<boolean> {
  const supabaseUrl = process.env.SUPABASE_URL!;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

  const endpoints = [
    { url: `${supabaseUrl}/rest/v1/rpc/exec_sql`, body: JSON.stringify({ query: sql }) },
  ];

  for (const ep of endpoints) {
    try {
      const res = await fetch(ep.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "apikey": serviceKey,
          "Authorization": `Bearer ${serviceKey}`,
          "Prefer": "return=minimal",
        },
        body: ep.body,
      });
      if (res.ok || res.status === 204) return true;
    } catch {}
  }
  return false;
}

export async function ensureMarketResearchColumn(): Promise<boolean> {
  if (marketResearchColumnExists) return true;
  try {
    const { data, error } = await supabaseAdmin
      .from("sessions")
      .select("market_research")
      .limit(1);
    if (error && (error.message.includes("market_research") || error.code === "42703")) {
      console.log("market_research column not found on sessions — attempting to add it");
      const added = await runSupabaseSQL("ALTER TABLE public.sessions ADD COLUMN IF NOT EXISTS market_research JSONB DEFAULT NULL;");
      if (added) {
        const { error: checkErr } = await supabaseAdmin.from("sessions").select("market_research").limit(1);
        if (!checkErr) {
          console.log("market_research column added successfully");
          marketResearchColumnExists = true;
          return true;
        }
      }
      console.log("Auto-add failed — please run in Supabase SQL Editor: ALTER TABLE public.sessions ADD COLUMN IF NOT EXISTS market_research JSONB DEFAULT NULL;");
      return false;
    }
    if (!error) {
      console.log("market_research column ready");
      marketResearchColumnExists = true;
      return true;
    }
    return false;
  } catch (err) {
    console.log("market_research column check error:", err);
    return false;
  }
}

export function isMarketResearchReady(): boolean {
  return marketResearchColumnExists;
}

let businessPlansTableExists = false;

export async function ensureBusinessPlansTable(): Promise<boolean> {
  if (businessPlansTableExists) return true;
  try {
    const { error } = await supabaseAdmin.from("business_plans").select("id").limit(1);
    if (error && (error.message.includes("does not exist") || error.code === "42P01")) {
      console.log("business_plans table not found — please run supabase-schema-v5.sql in your Supabase SQL editor");
      return false;
    }
    if (!error) {
      console.log("business_plans table ready");
      businessPlansTableExists = true;
      return true;
    }
    return false;
  } catch (err) {
    console.log("business_plans table check error:", err);
    return false;
  }
}

export function isBusinessPlansReady(): boolean {
  return businessPlansTableExists;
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
