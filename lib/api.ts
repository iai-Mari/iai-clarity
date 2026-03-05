import { fetch } from "expo/fetch";
import { getApiUrl } from "@/lib/query-client";
import { supabase } from "@/lib/supabase";

export interface MarketCompetitor {
  name: string;
  what_they_do: string;
  weakness: string;
}

export interface MarketGap {
  area: string;
  why_it_matters: string;
}

export interface MarketNiche {
  niche: string;
  potential: string;
}

export interface MarketTool {
  name: string;
  what_it_does: string;
  url: string;
}

export interface MvpRoute {
  approach: string;
  steps: string[];
  timeline: string;
}

export interface MarketResearch {
  competitors: MarketCompetitor[];
  gaps: MarketGap[];
  niches: MarketNiche[];
  tools?: MarketTool[];
  mvp_route?: MvpRoute | null;
}

export interface MvpBlueprintTool {
  name: string;
  purpose: string;
  cost: string;
  url: string;
}

export interface MvpBlueprintStep {
  title: string;
  description: string;
}

export interface MvpBlueprint {
  idea_summary: string;
  refine_prompt: string;
  build_steps: MvpBlueprintStep[];
  tools_needed: MvpBlueprintTool[];
  requirements: string[];
  timeline: string;
  estimated_cost: string;
}

export interface ChatResponse {
  topic: string;
  summary: string;
  decisions: string[];
  assumptions: string[];
  next_question: string;
  response_text: string;
  connected_thoughts: string[];
  market_research?: MarketResearch | null;
  mvp_blueprint?: MvpBlueprint | null;
}

export interface RecapSession {
  id: string;
  topic: string;
  user_message: string;
  ai_response: string;
  summary: string;
  extracted_decisions: string[];
  assumptions: string[];
  next_question: string;
  market_research?: MarketResearch | null;
  created_at: string;
}

export interface ThreadMessage {
  id: string;
  topic: string;
  user_message: string;
  ai_response: string;
  summary: string;
  extracted_decisions: string[];
  assumptions: string[];
  next_question: string;
  market_research?: MarketResearch | null;
  created_at: string;
}

export async function fetchThread(topic: string): Promise<ThreadMessage[]> {
  const headers = await getAuthHeaders();
  const baseUrl = getApiUrl();
  const url = new URL("/api/recap/thread", baseUrl);
  url.searchParams.set("topic", topic);
  const res = await fetch(url.toString(), { headers });
  if (!res.ok) throw new Error("Failed to load thread");
  return res.json();
}

export interface UserProfile {
  tier: "free" | "subscribed" | "own_key";
  language: string;
  name: string;
  email: string;
  messages_this_month: number;
  free_limit: number;
  total_sessions?: number;
  total_topics?: number;
  total_plans?: number;
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  try {
    const { data } = await supabase.auth.getSession();
    const token = data?.session?.access_token;
    if (!token) throw new Error("Not authenticated");
    return {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${token}`,
    };
  } catch (e: any) {
    if (e?.message === "Not authenticated") throw e;
    console.warn("getAuthHeaders failed:", e);
    throw new Error("Not authenticated");
  }
}

export async function sendMessage(userMessage: string, userApiKey?: string, conversationHistory?: Array<{ role: string; text: string; topic?: string }>, language?: string, forceTopic?: string): Promise<ChatResponse> {
  const headers = await getAuthHeaders();
  if (userApiKey) {
    headers["X-User-Api-Key"] = userApiKey;
  }
  const baseUrl = getApiUrl();
  const url = new URL("/api/chat", baseUrl);

  const body: any = { message: userMessage };
  if (conversationHistory && conversationHistory.length > 0) {
    body.conversation_history = conversationHistory;
  }
  if (language) {
    body.language = language;
  }
  if (forceTopic) {
    body.force_topic = forceTopic;
  }

  const res = await fetch(url.toString(), {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: "Unknown error" }));
    if (res.status === 402) {
      throw Object.assign(new Error(err.error || "limit_reached"), { status: 402 });
    }
    throw new Error(err.error || `Request failed: ${res.status}`);
  }

  return res.json();
}

export async function sendGuestMessage(userMessage: string, conversationHistory?: Array<{ role: string; text: string }>, language?: string): Promise<ChatResponse> {
  const baseUrl = getApiUrl();
  const url = new URL("/api/guest/chat", baseUrl);

  const body: any = { message: userMessage };
  if (conversationHistory && conversationHistory.length > 0) {
    body.conversation_history = conversationHistory;
  }
  if (language) {
    body.language = language;
  }

  const res = await fetch(url.toString(), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: "Unknown error" }));
    throw new Error(err.error || `Request failed: ${res.status}`);
  }

  return res.json();
}

export async function transcribeAudio(base64Audio: string): Promise<string> {
  const headers = await getAuthHeaders();
  const baseUrl = getApiUrl();
  const url = new URL("/api/transcribe", baseUrl);

  const res = await fetch(url.toString(), {
    method: "POST",
    headers,
    body: JSON.stringify({ audio: base64Audio }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: "Unknown error" }));
    throw new Error(err.error || `Transcription failed: ${res.status}`);
  }

  const data = await res.json();
  return data.text;
}

export async function fetchRecap(topic?: string): Promise<RecapSession[]> {
  const headers = await getAuthHeaders();
  const baseUrl = getApiUrl();
  const url = new URL("/api/recap", baseUrl);
  if (topic) url.searchParams.set("topic", topic);

  const res = await fetch(url.toString(), { headers });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: "Unknown error" }));
    throw new Error(err.error || `Request failed: ${res.status}`);
  }

  return res.json();
}

export async function fetchProfile(): Promise<UserProfile> {
  const headers = await getAuthHeaders();
  const baseUrl = getApiUrl();
  const url = new URL("/api/me", baseUrl);

  const res = await fetch(url.toString(), { headers });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: "Unknown error" }));
    throw new Error(err.error || `Request failed: ${res.status}`);
  }

  return res.json();
}

export async function updateLanguage(language: string): Promise<void> {
  const headers = await getAuthHeaders();
  const baseUrl = getApiUrl();
  const url = new URL("/api/me/language", baseUrl);

  const res = await fetch(url.toString(), {
    method: "PATCH",
    headers,
    body: JSON.stringify({ language }),
  });
  if (!res.ok) throw new Error("Failed to update language");
}

export async function updateTier(tier: string): Promise<void> {
  const headers = await getAuthHeaders();
  const baseUrl = getApiUrl();
  const url = new URL("/api/me/tier", baseUrl);

  const res = await fetch(url.toString(), {
    method: "PATCH",
    headers,
    body: JSON.stringify({ tier }),
  });
  if (!res.ok) throw new Error("Failed to update tier");
}

export interface DashboardTopic {
  topic: string;
  session_count: number;
  latest_date: string;
  ideas: string[];
  decisions: string[];
  assumptions: string[];
  sessions: { id: string; summary: string; date: string; user_message: string }[];
}

export async function fetchDashboardTopics(): Promise<DashboardTopic[]> {
  const headers = await getAuthHeaders();
  const baseUrl = getApiUrl();
  const url = new URL("/api/dashboard/topics", baseUrl);

  const res = await fetch(url.toString(), { headers });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: "Unknown error" }));
    throw new Error(err.error || `Request failed: ${res.status}`);
  }

  return res.json();
}

export interface UploadResponse extends ChatResponse {
  file_name: string;
}

export async function uploadFile(fileData: string, fileName: string, mimeType: string, userApiKey?: string): Promise<UploadResponse> {
  const headers = await getAuthHeaders();
  if (userApiKey) {
    headers["X-User-Api-Key"] = userApiKey;
  }
  const baseUrl = getApiUrl();
  const url = new URL("/api/upload", baseUrl);

  const res = await fetch(url.toString(), {
    method: "POST",
    headers,
    body: JSON.stringify({ file_data: fileData, file_name: fileName, mime_type: mimeType }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: "Unknown error" }));
    if (res.status === 402) {
      throw Object.assign(new Error(err.error || "limit_reached"), { status: 402 });
    }
    throw new Error(err.error || `Upload failed: ${res.status}`);
  }

  return res.json();
}

export interface DailyBriefResponse {
  has_data: boolean;
  date: string;
  session_count?: number;
  brief_id?: string | null;
  brief?: {
    topics_discussed: { topic: string; summary: string }[];
    take_action: { title: string; reasoning: string; urgency: "high" | "medium" | "low" }[];
    reconsider: { title: string; reasoning: string }[];
    opportunities: { title: string; reasoning: string; how_spotted?: string; action_steps?: string }[];
    one_liner: string;
  };
}

export async function fetchDailyBrief(userApiKey?: string): Promise<DailyBriefResponse> {
  const headers = await getAuthHeaders();
  if (userApiKey) {
    headers["X-User-Api-Key"] = userApiKey;
  }
  const baseUrl = getApiUrl();
  const url = new URL("/api/daily-brief", baseUrl);
  url.searchParams.set("tz_offset", String(new Date().getTimezoneOffset()));

  const res = await fetch(url.toString(), { headers });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: "Unknown error" }));
    throw new Error(err.error || `Request failed: ${res.status}`);
  }

  return res.json();
}

export async function updateProfileName(name: string): Promise<void> {
  const headers = await getAuthHeaders();
  const baseUrl = getApiUrl();
  const url = new URL("/api/me/profile", baseUrl);

  const res = await fetch(url.toString(), {
    method: "PATCH",
    headers,
    body: JSON.stringify({ name }),
  });
  if (!res.ok) throw new Error("Failed to update profile");
}

export interface BriefHistoryItem {
  id: string;
  date: string;
  session_count: number;
  one_liner: string;
}

export async function fetchBriefHistory(): Promise<BriefHistoryItem[]> {
  const headers = await getAuthHeaders();
  const baseUrl = getApiUrl();
  const url = new URL("/api/daily-briefs/history", baseUrl);

  const res = await fetch(url.toString(), { headers });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: "Unknown error" }));
    throw new Error(err.error || `Request failed: ${res.status}`);
  }

  return res.json();
}

export async function fetchBriefById(briefId: string, userApiKey?: string): Promise<DailyBriefResponse> {
  const headers = await getAuthHeaders();
  if (userApiKey) {
    headers["X-User-Api-Key"] = userApiKey;
  }
  const baseUrl = getApiUrl();
  const url = new URL(`/api/daily-briefs/${briefId}`, baseUrl);

  const res = await fetch(url.toString(), { headers });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: "Unknown error" }));
    throw new Error(err.error || `Request failed: ${res.status}`);
  }

  return res.json();
}

export interface BusinessPlanSummary {
  id: string;
  topic: string;
  created_at: string;
}

export interface BusinessPlanResult {
  id: string | null;
  topic: string;
  plan: any;
  created_at: string;
}

export async function generateBusinessPlan(
  topic: string,
  intake: { idea_name?: string; target_market: string; target_audience: string; budget: string; timeline: string; revenue_model: string },
  language?: string,
  userApiKey?: string
): Promise<BusinessPlanResult> {
  const headers = await getAuthHeaders();
  if (userApiKey) {
    headers["X-User-Api-Key"] = userApiKey;
  }
  const baseUrl = getApiUrl();
  const url = new URL("/api/business-plan/generate", baseUrl);

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 300000);
  const res = await fetch(url.toString(), {
    method: "POST",
    headers,
    body: JSON.stringify({ topic, intake, language }),
    signal: controller.signal,
  });
  clearTimeout(timeoutId);

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: "Unknown error" }));
    if (res.status === 402) {
      throw Object.assign(new Error(err.error || "premium_required"), { status: 402 });
    }
    throw new Error(err.error || `Request failed: ${res.status}`);
  }

  return res.json();
}

export async function fetchBusinessPlans(): Promise<BusinessPlanSummary[]> {
  const headers = await getAuthHeaders();
  const baseUrl = getApiUrl();
  const url = new URL("/api/business-plans", baseUrl);

  const res = await fetch(url.toString(), { headers });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: "Unknown error" }));
    throw new Error(err.error || `Request failed: ${res.status}`);
  }

  const data = await res.json();
  return data.plans;
}

export async function fetchBusinessPlan(id: string): Promise<any> {
  const headers = await getAuthHeaders();
  const baseUrl = getApiUrl();
  const url = new URL(`/api/business-plans/${id}`, baseUrl);

  const res = await fetch(url.toString(), { headers });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: "Unknown error" }));
    throw new Error(err.error || `Request failed: ${res.status}`);
  }

  return res.json();
}

export async function downloadBriefHtml(briefId: string): Promise<string> {
  const headers = await getAuthHeaders();
  const baseUrl = getApiUrl();
  const url = new URL(`/api/daily-briefs/${briefId}/download`, baseUrl);

  const res = await fetch(url.toString(), { headers });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: "Unknown error" }));
    throw new Error(err.error || `Request failed: ${res.status}`);
  }

  return res.text();
}
