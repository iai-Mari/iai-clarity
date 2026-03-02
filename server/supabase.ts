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

export async function verifyToken(authHeader: string | undefined): Promise<string> {
  if (!authHeader?.startsWith("Bearer ")) {
    throw new Error("Missing or invalid Authorization header");
  }
  const token = authHeader.slice(7);
  const { data: { user }, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !user) throw new Error("Invalid or expired token");
  return user.id;
}
