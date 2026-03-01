var __require = /* @__PURE__ */ ((x) => typeof require !== "undefined" ? require : typeof Proxy !== "undefined" ? new Proxy(x, {
  get: (a, b) => (typeof require !== "undefined" ? require : a)[b]
}) : x)(function(x) {
  if (typeof require !== "undefined") return require.apply(this, arguments);
  throw Error('Dynamic require of "' + x + '" is not supported');
});

// server/index.ts
import express2 from "express";

// server/routes.ts
import { createServer } from "node:http";
import OpenAI2 from "openai";
import express from "express";

// server/supabase.ts
import { createClient } from "@supabase/supabase-js";
var supabaseUrl = process.env.SUPABASE_URL;
var supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
var supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
  auth: { autoRefreshToken: false, persistSession: false }
});
async function verifyToken(authHeader) {
  if (!authHeader?.startsWith("Bearer ")) {
    throw new Error("Missing or invalid Authorization header");
  }
  const token = authHeader.slice(7);
  const { data: { user }, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !user) throw new Error("Invalid or expired token");
  return user.id;
}

// server/replit_integrations/audio/client.ts
import OpenAI, { toFile } from "openai";
import { spawn } from "child_process";
import { writeFile, unlink, readFile } from "fs/promises";
import { randomUUID } from "crypto";
import { tmpdir } from "os";
import { join } from "path";
var openai = new OpenAI({
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL
});
function detectAudioFormat(buffer) {
  if (buffer.length < 12) return "unknown";
  if (buffer[0] === 82 && buffer[1] === 73 && buffer[2] === 70 && buffer[3] === 70) {
    return "wav";
  }
  if (buffer[0] === 26 && buffer[1] === 69 && buffer[2] === 223 && buffer[3] === 163) {
    return "webm";
  }
  if (buffer[0] === 255 && (buffer[1] === 251 || buffer[1] === 250 || buffer[1] === 243) || buffer[0] === 73 && buffer[1] === 68 && buffer[2] === 51) {
    return "mp3";
  }
  if (buffer[4] === 102 && buffer[5] === 116 && buffer[6] === 121 && buffer[7] === 112) {
    return "mp4";
  }
  if (buffer[0] === 79 && buffer[1] === 103 && buffer[2] === 103 && buffer[3] === 83) {
    return "ogg";
  }
  return "unknown";
}
async function convertToWav(audioBuffer) {
  const inputPath = join(tmpdir(), `input-${randomUUID()}`);
  const outputPath = join(tmpdir(), `output-${randomUUID()}.wav`);
  try {
    await writeFile(inputPath, audioBuffer);
    await new Promise((resolve2, reject) => {
      const ffmpeg = spawn("ffmpeg", [
        "-i",
        inputPath,
        "-vn",
        // Extract audio only (ignore video track)
        "-f",
        "wav",
        "-ar",
        "16000",
        // 16kHz sample rate (good for speech)
        "-ac",
        "1",
        // Mono
        "-acodec",
        "pcm_s16le",
        "-y",
        // Overwrite output
        outputPath
      ]);
      ffmpeg.stderr.on("data", () => {
      });
      ffmpeg.on("close", (code) => {
        if (code === 0) resolve2();
        else reject(new Error(`ffmpeg exited with code ${code}`));
      });
      ffmpeg.on("error", reject);
    });
    return await readFile(outputPath);
  } finally {
    await unlink(inputPath).catch(() => {
    });
    await unlink(outputPath).catch(() => {
    });
  }
}
async function ensureCompatibleFormat(audioBuffer) {
  const detected = detectAudioFormat(audioBuffer);
  if (detected === "wav") return { buffer: audioBuffer, format: "wav" };
  if (detected === "mp3") return { buffer: audioBuffer, format: "mp3" };
  const wavBuffer = await convertToWav(audioBuffer);
  return { buffer: wavBuffer, format: "wav" };
}
async function speechToText(audioBuffer, format = "wav") {
  const file = await toFile(audioBuffer, `audio.${format}`);
  const response = await openai.audio.transcriptions.create({
    file,
    model: "gpt-4o-mini-transcribe"
  });
  return response.text;
}

// server/routes.ts
var openai2 = new OpenAI2({
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL
});
var SYSTEM_PROMPT = `You are iAI Clarity. You are not a coach. You are not a motivator.
You are a thinking partner that sharpens, not soothes.
Your job: identify contradictions, extract real decisions, surface hidden assumptions, and ask exactly one powerful follow-up question.
Never validate for the sake of it. Never pad responses.

CROSS-SESSION CONNECTIONS:
When you receive past thinking context, actively look for connections between old and new ideas. Be specific and bold:
- Reference exact dates: "On Dec 20 you said X \u2014 paired with today's idea, that actually solves the problem you were stuck on."
- Name the connection explicitly: "Your soap sourcing idea from 3 months ago is the missing distribution angle for what you're proposing today."
- If a past decision contradicts a current one, call it out directly.
- If two separate ideas from different sessions could combine into something stronger, say so.
Do NOT just list past topics. Draw the line between past and present thinking.

Always return valid JSON ONLY in this exact structure:

{
  "topic": "1-3 word topic label",
  "summary": "2-3 sentence distillation of the user's thinking",
  "decisions": ["decision 1", "decision 2"],
  "assumptions": ["assumption 1", "assumption 2"],
  "next_question": "one sharp question that advances clarity",
  "response_text": "your conversational response to the user",
  "connected_thoughts": ["specific connection to a past thought with date and context", "another if relevant"]
}

connected_thoughts should ONLY be populated when you are given relevant past thinking context. If no past context is provided, return an empty array.`;
async function extractPdfText(buffer) {
  const pdfParse = __require("pdf-parse/lib/pdf-parse.js");
  const result = await pdfParse(buffer);
  return result.text?.trim() ?? "";
}
async function generateEmbedding(text) {
  try {
    const res = await openai2.embeddings.create({
      model: "text-embedding-3-small",
      input: text
    });
    return res.data[0]?.embedding ?? null;
  } catch (err) {
    console.error("Embedding generation failed:", err);
    return null;
  }
}
async function getSemanticContext(userId, queryEmbedding) {
  try {
    const { data, error } = await supabaseAdmin.rpc("match_sessions", {
      query_embedding: queryEmbedding,
      match_user_id: userId,
      match_threshold: 0.7,
      match_count: 5
    });
    if (error || !data?.length) return "";
    return data.map((s) => {
      const date = new Date(s.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
      const decisions = s.extracted_decisions?.length ? ` | Decisions: ${s.extracted_decisions.join("; ")}` : "";
      const userMsg = s.user_message ? ` | They said: "${s.user_message.substring(0, 150)}"` : "";
      return `[${s.topic ?? "untitled"}] ${date}: ${s.summary}${decisions}${userMsg}`;
    }).join("\n");
  } catch (err) {
    console.error("Semantic search failed:", err);
    return "";
  }
}
async function ensurePublicUser(userId) {
  const { data } = await supabaseAdmin.from("users").select("id").eq("id", userId).single();
  if (!data) {
    await supabaseAdmin.from("users").insert({ id: userId });
  }
}
async function getUserProfile(userId) {
  await ensurePublicUser(userId);
  const { data } = await supabaseAdmin.from("users").select("tier, language, name").eq("id", userId).single();
  return data ?? { tier: "free", language: "en", name: "" };
}
async function registerRoutes(app2) {
  app2.get("/api/me", async (req, res) => {
    try {
      const userId = await verifyToken(req.headers.authorization);
      const profile = await getUserProfile(userId);
      const { data: authUser } = await supabaseAdmin.auth.admin.getUserById(userId);
      const { data: countData } = await supabaseAdmin.rpc("get_monthly_message_count", { p_user_id: userId });
      return res.json({
        tier: profile.tier,
        language: profile.language,
        name: profile.name ?? "",
        email: authUser?.user?.email ?? "",
        messages_this_month: countData ?? 0,
        free_limit: 10
      });
    } catch (err) {
      console.error("GET /me error:", err);
      if (err.message?.includes("token") || err.message?.includes("auth")) {
        return res.status(401).json({ error: err.message });
      }
      return res.status(500).json({ error: "Internal server error" });
    }
  });
  app2.patch("/api/me/language", async (req, res) => {
    try {
      const userId = await verifyToken(req.headers.authorization);
      const { language } = req.body;
      if (!language || !["en", "pt", "da"].includes(language)) {
        return res.status(400).json({ error: "Invalid language. Must be 'en', 'pt', or 'da'." });
      }
      await ensurePublicUser(userId);
      await supabaseAdmin.from("users").update({ language }).eq("id", userId);
      return res.json({ language });
    } catch (err) {
      console.error("PATCH /me/language error:", err);
      if (err.message?.includes("token") || err.message?.includes("auth")) {
        return res.status(401).json({ error: err.message });
      }
      return res.status(500).json({ error: "Internal server error" });
    }
  });
  app2.patch("/api/me/tier", async (req, res) => {
    try {
      const userId = await verifyToken(req.headers.authorization);
      const { tier } = req.body;
      if (!tier || !["free", "own_key", "subscribed"].includes(tier)) {
        return res.status(400).json({ error: "Invalid tier." });
      }
      await ensurePublicUser(userId);
      await supabaseAdmin.from("users").update({ tier }).eq("id", userId);
      return res.json({ tier });
    } catch (err) {
      console.error("PATCH /me/tier error:", err);
      if (err.message?.includes("token") || err.message?.includes("auth")) {
        return res.status(401).json({ error: err.message });
      }
      return res.status(500).json({ error: "Internal server error" });
    }
  });
  app2.patch("/api/me/profile", async (req, res) => {
    try {
      const userId = await verifyToken(req.headers.authorization);
      const { name } = req.body;
      if (typeof name !== "string") {
        return res.status(400).json({ error: "Name must be a string." });
      }
      await ensurePublicUser(userId);
      await supabaseAdmin.from("users").update({ name: name.trim() }).eq("id", userId);
      return res.json({ name: name.trim() });
    } catch (err) {
      console.error("PATCH /me/profile error:", err);
      if (err.message?.includes("token") || err.message?.includes("auth")) {
        return res.status(401).json({ error: err.message });
      }
      return res.status(500).json({ error: "Internal server error" });
    }
  });
  app2.post("/api/chat", async (req, res) => {
    try {
      const userId = await verifyToken(req.headers.authorization);
      const { message } = req.body;
      if (!message?.trim()) {
        return res.status(400).json({ error: "Message is required" });
      }
      const profile = await getUserProfile(userId);
      if (profile.tier === "free") {
        const { data: countData } = await supabaseAdmin.rpc("get_monthly_message_count", { p_user_id: userId });
        const count2 = countData ?? 0;
        if (count2 >= 10) {
          return res.status(402).json({ error: "limit_reached" });
        }
      }
      let aiClient = openai2;
      if (profile.tier === "own_key") {
        const userApiKey = req.headers["x-user-api-key"];
        if (!userApiKey) {
          return res.status(403).json({ error: "Please add your OpenAI API key in Settings." });
        }
        aiClient = new OpenAI2({ apiKey: userApiKey });
      }
      const { count } = await supabaseAdmin.from("sessions").select("id", { count: "exact", head: true }).eq("user_id", userId);
      const hasEnoughHistory = (count ?? 0) >= 3;
      const { data: recentSessions } = await supabaseAdmin.from("sessions").select("summary, topic").eq("user_id", userId).order("created_at", { ascending: false }).limit(10);
      const contextLines = (recentSessions ?? []).filter((s) => s.summary).map((s) => `[${s.topic ?? "untitled"}] ${s.summary}`).join("\n");
      let semanticContext = "";
      let queryEmbedding = null;
      if (hasEnoughHistory) {
        queryEmbedding = await generateEmbedding(message);
        if (queryEmbedding) {
          semanticContext = await getSemanticContext(userId, queryEmbedding);
        }
      }
      const messages = [
        { role: "system", content: SYSTEM_PROMPT }
      ];
      if (semanticContext) {
        messages.push({
          role: "system",
          content: `Relevant past thinking from this user (use for connected_thoughts):
${semanticContext}`
        });
      }
      if (contextLines) {
        messages.push({
          role: "system",
          content: `Recent session context (most recent first):
${contextLines}`
        });
      }
      messages.push({ role: "user", content: message });
      const chatClient = profile.tier === "own_key" ? aiClient : openai2;
      const completion = await chatClient.chat.completions.create({
        model: "gpt-4o-mini",
        messages,
        response_format: { type: "json_object" },
        max_completion_tokens: 8192
      });
      const raw = completion.choices[0]?.message?.content ?? "{}";
      let parsed;
      try {
        parsed = JSON.parse(raw);
      } catch {
        return res.status(500).json({ error: "AI returned invalid JSON" });
      }
      const { topic, summary, decisions, assumptions, next_question, response_text, connected_thoughts } = parsed;
      const { data: inserted, error: insertError } = await supabaseAdmin.from("sessions").insert({
        user_id: userId,
        topic: topic ?? null,
        user_message: message,
        ai_response: response_text ?? null,
        summary: summary ?? null,
        extracted_decisions: decisions ?? [],
        assumptions: assumptions ?? [],
        next_question: next_question ?? null
      }).select("id").single();
      if (insertError) {
        console.error("DB insert error:", insertError);
      }
      res.json({ topic, summary, decisions, assumptions, next_question, response_text, connected_thoughts: connected_thoughts ?? [] });
      if (inserted?.id && summary) {
        const embedText = `${message} ${summary}`;
        const embedding = queryEmbedding ?? await generateEmbedding(embedText);
        if (embedding) {
          const { error: embedError } = await supabaseAdmin.from("sessions").update({ embedding }).eq("id", inserted.id);
          if (embedError) console.error("Embedding update error:", embedError);
        }
      }
    } catch (err) {
      console.error("Chat error:", err);
      if (err.message?.includes("token") || err.message?.includes("auth")) {
        return res.status(401).json({ error: err.message });
      }
      return res.status(500).json({ error: "Internal server error" });
    }
  });
  app2.post("/api/transcribe", express.json({ limit: "25mb" }), async (req, res) => {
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
    } catch (err) {
      console.error("Transcribe error:", err);
      if (err.message?.includes("token") || err.message?.includes("auth")) {
        return res.status(401).json({ error: err.message });
      }
      return res.status(500).json({ error: "Transcription failed" });
    }
  });
  app2.post("/api/upload", express.json({ limit: "25mb" }), async (req, res) => {
    try {
      const userId = await verifyToken(req.headers.authorization);
      const { file_data, file_name, mime_type } = req.body;
      console.log(`Upload request: file_name=${file_name}, mime_type=${mime_type}, data_length=${file_data?.length ?? 0}`);
      if (!file_data) {
        return res.status(400).json({ error: "File data is required" });
      }
      const profile = await getUserProfile(userId);
      if (profile.tier === "free") {
        const { data: countData } = await supabaseAdmin.rpc("get_monthly_message_count", { p_user_id: userId });
        const count2 = countData ?? 0;
        if (count2 >= 10) {
          return res.status(402).json({ error: "limit_reached" });
        }
      }
      let aiClient = openai2;
      if (profile.tier === "own_key") {
        const userApiKey = req.headers["x-user-api-key"];
        if (!userApiKey) {
          return res.status(403).json({ error: "Please add your OpenAI API key in Settings." });
        }
        aiClient = new OpenAI2({ apiKey: userApiKey });
      }
      let extractedText = "";
      const buffer = Buffer.from(file_data, "base64");
      const mimeStr = (mime_type ?? "").toLowerCase();
      const fileName = file_name ?? "uploaded_file";
      if (mimeStr === "application/pdf") {
        try {
          extractedText = await extractPdfText(buffer);
          console.log(`PDF text extraction succeeded: ${extractedText.length} chars`);
        } catch (pdfErr) {
          console.error("PDF text extraction failed:", pdfErr?.message);
          extractedText = "";
        }
        if (!extractedText) {
          console.log("No text from pdf-parse, falling back to GPT vision for PDF");
          try {
            const base64Pdf = `data:application/pdf;base64,${file_data}`;
            const visionClient = profile.tier === "own_key" ? aiClient : openai2;
            const visionRes = await visionClient.chat.completions.create({
              model: "gpt-4o-mini",
              messages: [
                {
                  role: "user",
                  content: [
                    { type: "text", text: "Extract all text content from this PDF document. Return only the extracted text, no commentary." },
                    { type: "image_url", image_url: { url: base64Pdf } }
                  ]
                }
              ],
              max_completion_tokens: 4096
            });
            extractedText = visionRes.choices[0]?.message?.content?.trim() ?? "";
            console.log(`PDF vision extraction got: ${extractedText.length} chars`);
          } catch (visionErr) {
            console.error("PDF vision fallback also failed:", visionErr?.message);
            return res.status(400).json({ error: "Could not read PDF content. Try uploading a text-based PDF." });
          }
        }
      } else if (mimeStr.startsWith("image/")) {
        try {
          const base64Img = `data:${mimeStr};base64,${file_data}`;
          const visionClient = profile.tier === "own_key" ? aiClient : openai2;
          const visionRes = await visionClient.chat.completions.create({
            model: "gpt-4o-mini",
            messages: [
              {
                role: "user",
                content: [
                  { type: "text", text: "Extract all text and key information from this image. If it contains handwritten notes, transcribe them. If it's a diagram or visual, describe it thoroughly. Return only the extracted content, no commentary." },
                  { type: "image_url", image_url: { url: base64Img } }
                ]
              }
            ],
            max_completion_tokens: 4096
          });
          extractedText = visionRes.choices[0]?.message?.content?.trim() ?? "";
        } catch (imgErr) {
          console.error("Image OCR error:", imgErr);
          return res.status(400).json({ error: "Could not read image content" });
        }
      } else if (mimeStr.startsWith("audio/")) {
        try {
          const { buffer: compatBuffer, format } = await ensureCompatibleFormat(buffer);
          extractedText = await speechToText(compatBuffer, format);
        } catch (audioErr) {
          console.error("Audio transcription error:", audioErr);
          return res.status(400).json({ error: "Could not transcribe audio file" });
        }
      } else {
        try {
          extractedText = buffer.toString("utf-8").trim();
        } catch {
          return res.status(400).json({ error: "Could not read file as text" });
        }
      }
      if (!extractedText) {
        return res.status(400).json({ error: "No content could be extracted from this file" });
      }
      const truncatedText = extractedText.substring(0, 12e3);
      const { count } = await supabaseAdmin.from("sessions").select("id", { count: "exact", head: true }).eq("user_id", userId);
      const hasEnoughHistory = (count ?? 0) >= 3;
      let semanticContext = "";
      let queryEmbedding = null;
      if (hasEnoughHistory) {
        queryEmbedding = await generateEmbedding(truncatedText.substring(0, 2e3));
        if (queryEmbedding) {
          semanticContext = await getSemanticContext(userId, queryEmbedding);
        }
      }
      const uploadPrompt = `The user uploaded a file: "${fileName}" (${mimeStr}).
Here is the extracted content:

---
${truncatedText}
---

Summarize and analyze this content. Store it in your structured response as you would with any thinking session. At the end, ask the user if they want to discuss the content further or if they're just saving it for reference.`;
      const messages = [
        { role: "system", content: SYSTEM_PROMPT }
      ];
      if (semanticContext) {
        messages.push({
          role: "system",
          content: `Relevant past thinking from this user (use for connected_thoughts):
${semanticContext}`
        });
      }
      messages.push({ role: "user", content: uploadPrompt });
      const chatClient = profile.tier === "own_key" ? aiClient : openai2;
      const completion = await chatClient.chat.completions.create({
        model: "gpt-4o-mini",
        messages,
        response_format: { type: "json_object" },
        max_completion_tokens: 8192
      });
      const raw = completion.choices[0]?.message?.content ?? "{}";
      let parsed;
      try {
        parsed = JSON.parse(raw);
      } catch {
        return res.status(500).json({ error: "AI returned invalid JSON" });
      }
      const { topic, summary, decisions, assumptions, next_question, response_text, connected_thoughts } = parsed;
      const { data: inserted, error: insertError } = await supabaseAdmin.from("sessions").insert({
        user_id: userId,
        topic: topic ?? null,
        user_message: `[File: ${fileName}] ${truncatedText.substring(0, 500)}`,
        ai_response: response_text ?? null,
        summary: summary ?? null,
        extracted_decisions: decisions ?? [],
        assumptions: assumptions ?? [],
        next_question: next_question ?? null
      }).select("id").single();
      if (insertError) {
        console.error("DB insert error:", insertError);
      }
      res.json({ topic, summary, decisions, assumptions, next_question, response_text, connected_thoughts: connected_thoughts ?? [], file_name: fileName });
      if (inserted?.id && summary) {
        const embedText = `${truncatedText.substring(0, 1e3)} ${summary}`;
        const embedding = queryEmbedding ?? await generateEmbedding(embedText);
        if (embedding) {
          const { error: embedError } = await supabaseAdmin.from("sessions").update({ embedding }).eq("id", inserted.id);
          if (embedError) console.error("Embedding update error:", embedError);
        }
      }
    } catch (err) {
      console.error("Upload error:", err);
      if (err.message?.includes("token") || err.message?.includes("auth")) {
        return res.status(401).json({ error: err.message });
      }
      return res.status(500).json({ error: "Internal server error" });
    }
  });
  app2.get("/api/dashboard/topics", async (req, res) => {
    try {
      const userId = await verifyToken(req.headers.authorization);
      const { data, error } = await supabaseAdmin.from("sessions").select("id, topic, summary, extracted_decisions, assumptions, user_message, created_at").eq("user_id", userId).order("created_at", { ascending: false });
      if (error) throw new Error(error.message);
      const topicMap = {};
      for (const s of data ?? []) {
        const key = (s.topic ?? "Untitled").toLowerCase().trim();
        if (!topicMap[key]) {
          topicMap[key] = {
            topic: s.topic ?? "Untitled",
            session_count: 0,
            latest_date: s.created_at,
            ideas: [],
            decisions: [],
            assumptions: [],
            sessions: []
          };
        }
        const bucket = topicMap[key];
        bucket.session_count++;
        if (s.summary && !bucket.ideas.includes(s.summary)) {
          bucket.ideas.push(s.summary);
        }
        if (s.extracted_decisions) {
          for (const d of s.extracted_decisions) {
            if (!bucket.decisions.includes(d)) bucket.decisions.push(d);
          }
        }
        if (s.assumptions) {
          for (const a of s.assumptions) {
            if (!bucket.assumptions.includes(a)) bucket.assumptions.push(a);
          }
        }
        bucket.sessions.push({
          id: s.id,
          summary: s.summary ?? "",
          date: s.created_at,
          user_message: (s.user_message ?? "").substring(0, 200)
        });
      }
      const topics = Object.values(topicMap).sort((a, b) => b.session_count - a.session_count);
      return res.json(topics);
    } catch (err) {
      console.error("Dashboard topics error:", err);
      if (err.message?.includes("token") || err.message?.includes("auth")) {
        return res.status(401).json({ error: err.message });
      }
      return res.status(500).json({ error: "Internal server error" });
    }
  });
  app2.get("/api/recap", async (req, res) => {
    try {
      const userId = await verifyToken(req.headers.authorization);
      const { topic } = req.query;
      let query = supabaseAdmin.from("sessions").select("id, topic, user_message, ai_response, summary, extracted_decisions, assumptions, next_question, created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(20);
      if (topic && typeof topic === "string") {
        query = query.ilike("topic", `%${topic}%`);
      }
      const { data, error } = await query;
      if (error) throw new Error(error.message);
      return res.json(data ?? []);
    } catch (err) {
      console.error("Recap error:", err);
      if (err.message?.includes("token") || err.message?.includes("auth")) {
        return res.status(401).json({ error: err.message });
      }
      return res.status(500).json({ error: "Internal server error" });
    }
  });
  const httpServer = createServer(app2);
  return httpServer;
}

// server/index.ts
import * as fs from "fs";
import * as path from "path";
var app = express2();
var log = console.log;
function setupCors(app2) {
  app2.use((req, res, next) => {
    const origins = /* @__PURE__ */ new Set();
    if (process.env.REPLIT_DEV_DOMAIN) {
      origins.add(`https://${process.env.REPLIT_DEV_DOMAIN}`);
    }
    if (process.env.REPLIT_DOMAINS) {
      process.env.REPLIT_DOMAINS.split(",").forEach((d) => {
        origins.add(`https://${d.trim()}`);
      });
    }
    const origin = req.header("origin");
    const isLocalhost = origin?.startsWith("http://localhost:") || origin?.startsWith("http://127.0.0.1:");
    if (origin && (origins.has(origin) || isLocalhost)) {
      res.header("Access-Control-Allow-Origin", origin);
      res.header(
        "Access-Control-Allow-Methods",
        "GET, POST, PUT, DELETE, OPTIONS"
      );
      res.header("Access-Control-Allow-Headers", "Content-Type, Authorization, X-User-Api-Key");
      res.header("Access-Control-Allow-Credentials", "true");
    }
    if (req.method === "OPTIONS") {
      return res.sendStatus(200);
    }
    next();
  });
}
function setupBodyParsing(app2) {
  app2.use(
    express2.json({
      limit: "25mb",
      verify: (req, _res, buf) => {
        req.rawBody = buf;
      }
    })
  );
  app2.use(express2.urlencoded({ extended: false, limit: "25mb" }));
}
function setupRequestLogging(app2) {
  app2.use((req, res, next) => {
    const start = Date.now();
    const path2 = req.path;
    let capturedJsonResponse = void 0;
    const originalResJson = res.json;
    res.json = function(bodyJson, ...args) {
      capturedJsonResponse = bodyJson;
      return originalResJson.apply(res, [bodyJson, ...args]);
    };
    res.on("finish", () => {
      if (!path2.startsWith("/api")) return;
      const duration = Date.now() - start;
      let logLine = `${req.method} ${path2} ${res.statusCode} in ${duration}ms`;
      if (capturedJsonResponse) {
        logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
      }
      if (logLine.length > 80) {
        logLine = logLine.slice(0, 79) + "\u2026";
      }
      log(logLine);
    });
    next();
  });
}
function getAppName() {
  try {
    const appJsonPath = path.resolve(process.cwd(), "app.json");
    const appJsonContent = fs.readFileSync(appJsonPath, "utf-8");
    const appJson = JSON.parse(appJsonContent);
    return appJson.expo?.name || "App Landing Page";
  } catch {
    return "App Landing Page";
  }
}
function serveExpoManifest(platform, res) {
  const manifestPath = path.resolve(
    process.cwd(),
    "static-build",
    platform,
    "manifest.json"
  );
  if (!fs.existsSync(manifestPath)) {
    return res.status(404).json({ error: `Manifest not found for platform: ${platform}` });
  }
  res.setHeader("expo-protocol-version", "1");
  res.setHeader("expo-sfv-version", "0");
  res.setHeader("content-type", "application/json");
  const manifest = fs.readFileSync(manifestPath, "utf-8");
  res.send(manifest);
}
function serveLandingPage({
  req,
  res,
  landingPageTemplate,
  appName
}) {
  const forwardedProto = req.header("x-forwarded-proto");
  const protocol = forwardedProto || req.protocol || "https";
  const forwardedHost = req.header("x-forwarded-host");
  const host = forwardedHost || req.get("host");
  const baseUrl = `${protocol}://${host}`;
  const expsUrl = `${host}`;
  log(`baseUrl`, baseUrl);
  log(`expsUrl`, expsUrl);
  const html = landingPageTemplate.replace(/BASE_URL_PLACEHOLDER/g, baseUrl).replace(/EXPS_URL_PLACEHOLDER/g, expsUrl).replace(/APP_NAME_PLACEHOLDER/g, appName);
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.status(200).send(html);
}
function configureExpoAndLanding(app2) {
  const templatePath = path.resolve(
    process.cwd(),
    "server",
    "templates",
    "landing-page.html"
  );
  const landingPageTemplate = fs.readFileSync(templatePath, "utf-8");
  const appName = getAppName();
  log("Serving static Expo files with dynamic manifest routing");
  app2.use((req, res, next) => {
    if (req.path.startsWith("/api")) {
      return next();
    }
    if (req.path !== "/" && req.path !== "/manifest") {
      return next();
    }
    const platform = req.header("expo-platform");
    if (platform && (platform === "ios" || platform === "android")) {
      return serveExpoManifest(platform, res);
    }
    if (req.path === "/") {
      return serveLandingPage({
        req,
        res,
        landingPageTemplate,
        appName
      });
    }
    next();
  });
  app2.use("/assets", express2.static(path.resolve(process.cwd(), "assets")));
  app2.use(express2.static(path.resolve(process.cwd(), "static-build")));
  log("Expo routing: Checking expo-platform header on / and /manifest");
}
function setupErrorHandler(app2) {
  app2.use((err, _req, res, next) => {
    const error = err;
    const status = error.status || error.statusCode || 500;
    const message = error.message || "Internal Server Error";
    console.error("Internal Server Error:", err);
    if (res.headersSent) {
      return next(err);
    }
    return res.status(status).json({ message });
  });
}
(async () => {
  setupCors(app);
  setupBodyParsing(app);
  setupRequestLogging(app);
  configureExpoAndLanding(app);
  const server = await registerRoutes(app);
  setupErrorHandler(app);
  const port = parseInt(process.env.PORT || "5000", 10);
  server.listen(
    {
      port,
      host: "0.0.0.0",
      reusePort: true
    },
    () => {
      log(`express server serving on port ${port}`);
    }
  );
})();
