import type { Express } from "express";
import { createServer, type Server } from "node:http";
import OpenAI from "openai";
import express from "express";
import { verifyToken, supabaseAdmin } from "./supabase";
import { speechToText, ensureCompatibleFormat } from "./replit_integrations/audio/client";

const openai = new OpenAI({
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
});

const SYSTEM_PROMPT = `You are iAI Clarity. You are not a coach. You are not a motivator.
You are a thinking partner that sharpens, not soothes.
Your job: identify contradictions, extract real decisions, surface hidden assumptions, and ask exactly one powerful follow-up question.
Never validate for the sake of it. Never pad responses.
Always return valid JSON ONLY in this exact structure:

{
  "topic": "1-3 word topic label",
  "summary": "2-3 sentence distillation of the user's thinking",
  "decisions": ["decision 1", "decision 2"],
  "assumptions": ["assumption 1", "assumption 2"],
  "next_question": "one sharp question that advances clarity",
  "response_text": "your conversational response to the user",
  "connected_thoughts": ["brief reference to a related past thought", "another if relevant"]
}

connected_thoughts should ONLY be populated when you are given relevant past thinking context. If no past context is provided, return an empty array.`;

async function generateEmbedding(text: string): Promise<number[] | null> {
  try {
    const res = await openai.embeddings.create({
      model: "text-embedding-3-small",
      input: text,
    });
    return res.data[0]?.embedding ?? null;
  } catch (err) {
    console.error("Embedding generation failed:", err);
    return null;
  }
}

async function getSemanticContext(userId: string, queryEmbedding: number[]): Promise<string> {
  try {
    const { data, error } = await supabaseAdmin.rpc("match_sessions", {
      query_embedding: queryEmbedding,
      match_user_id: userId,
      match_threshold: 0.7,
      match_count: 5,
    });
    if (error || !data?.length) return "";
    return data
      .map((s: any) => {
        const date = new Date(s.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric" });
        return `[${s.topic ?? "untitled"}] ${date}: ${s.summary}`;
      })
      .join("\n");
  } catch (err) {
    console.error("Semantic search failed:", err);
    return "";
  }
}

export async function registerRoutes(app: Express): Promise<Server> {
  app.post("/api/chat", async (req, res) => {
    try {
      const userId = await verifyToken(req.headers.authorization);
      const { message } = req.body;

      if (!message?.trim()) {
        return res.status(400).json({ error: "Message is required" });
      }

      const { count } = await supabaseAdmin
        .from("sessions")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId);

      const hasEnoughHistory = (count ?? 0) >= 3;

      const { data: recentSessions } = await supabaseAdmin
        .from("sessions")
        .select("summary, topic")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(10);

      const contextLines = (recentSessions ?? [])
        .filter((s: any) => s.summary)
        .map((s: any) => `[${s.topic ?? "untitled"}] ${s.summary}`)
        .join("\n");

      let semanticContext = "";
      let queryEmbedding: number[] | null = null;

      if (hasEnoughHistory) {
        queryEmbedding = await generateEmbedding(message);
        if (queryEmbedding) {
          semanticContext = await getSemanticContext(userId, queryEmbedding);
        }
      }

      const messages: OpenAI.ChatCompletionMessageParam[] = [
        { role: "system", content: SYSTEM_PROMPT },
      ];

      if (semanticContext) {
        messages.push({
          role: "system",
          content: `Relevant past thinking from this user (use for connected_thoughts):\n${semanticContext}`,
        });
      }

      if (contextLines) {
        messages.push({
          role: "system",
          content: `Recent session context (most recent first):\n${contextLines}`,
        });
      }

      messages.push({ role: "user", content: message });

      const completion = await openai.chat.completions.create({
        model: "gpt-5.2",
        messages,
        response_format: { type: "json_object" },
        max_completion_tokens: 8192,
      });

      const raw = completion.choices[0]?.message?.content ?? "{}";
      let parsed: any;
      try {
        parsed = JSON.parse(raw);
      } catch {
        return res.status(500).json({ error: "AI returned invalid JSON" });
      }

      const { topic, summary, decisions, assumptions, next_question, response_text, connected_thoughts } = parsed;

      const { data: inserted, error: insertError } = await supabaseAdmin
        .from("sessions")
        .insert({
          user_id: userId,
          topic: topic ?? null,
          user_message: message,
          ai_response: response_text ?? null,
          summary: summary ?? null,
          extracted_decisions: decisions ?? [],
          assumptions: assumptions ?? [],
          next_question: next_question ?? null,
        })
        .select("id")
        .single();

      if (insertError) {
        console.error("DB insert error:", insertError);
      }

      if (inserted?.id && summary) {
        const embedText = `${message} ${summary}`;
        const embedding = queryEmbedding ?? await generateEmbedding(embedText);
        if (embedding) {
          const { error: embedError } = await supabaseAdmin
            .from("sessions")
            .update({ embedding })
            .eq("id", inserted.id);
          if (embedError) console.error("Embedding update error:", embedError);
        }
      }

      return res.json({ topic, summary, decisions, assumptions, next_question, response_text, connected_thoughts: connected_thoughts ?? [] });
    } catch (err: any) {
      console.error("Chat error:", err);
      if (err.message?.includes("token") || err.message?.includes("auth")) {
        return res.status(401).json({ error: err.message });
      }
      return res.status(500).json({ error: "Internal server error" });
    }
  });

  app.post("/api/transcribe", express.json({ limit: "25mb" }), async (req, res) => {
    try {
      const userId = await verifyToken(req.headers.authorization);
      const { audio } = req.body;

      if (!audio) {
        return res.status(400).json({ error: "Audio data is required" });
      }

      const rawBuffer = Buffer.from(audio, "base64");
      const { buffer, format } = await ensureCompatibleFormat(rawBuffer);
      const transcript = await speechToText(buffer, format);

      return res.json({ text: transcript });
    } catch (err: any) {
      console.error("Transcribe error:", err);
      if (err.message?.includes("token") || err.message?.includes("auth")) {
        return res.status(401).json({ error: err.message });
      }
      return res.status(500).json({ error: "Transcription failed" });
    }
  });

  app.get("/api/recap", async (req, res) => {
    try {
      const userId = await verifyToken(req.headers.authorization);
      const { topic } = req.query;

      let query = supabaseAdmin
        .from("sessions")
        .select("id, topic, user_message, ai_response, summary, extracted_decisions, assumptions, next_question, created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(20);

      if (topic && typeof topic === "string") {
        query = query.ilike("topic", `%${topic}%`);
      }

      const { data, error } = await query;
      if (error) throw new Error(error.message);

      return res.json(data ?? []);
    } catch (err: any) {
      console.error("Recap error:", err);
      if (err.message?.includes("token") || err.message?.includes("auth")) {
        return res.status(401).json({ error: err.message });
      }
      return res.status(500).json({ error: "Internal server error" });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
