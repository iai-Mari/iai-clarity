import { fetch } from "expo/fetch";
import { getApiUrl } from "@/lib/query-client";
import { supabase } from "@/lib/supabase";

export interface ChatResponse {
  topic: string;
  summary: string;
  decisions: string[];
  assumptions: string[];
  next_question: string;
  response_text: string;
  connected_thoughts: string[];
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
  created_at: string;
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error("Not authenticated");
  return {
    "Content-Type": "application/json",
    "Authorization": `Bearer ${session.access_token}`,
  };
}

export async function sendMessage(userMessage: string): Promise<ChatResponse> {
  const headers = await getAuthHeaders();
  const baseUrl = getApiUrl();
  const url = new URL("/api/chat", baseUrl);

  const res = await fetch(url.toString(), {
    method: "POST",
    headers,
    body: JSON.stringify({ message: userMessage }),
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
