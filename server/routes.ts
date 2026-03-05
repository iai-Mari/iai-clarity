import type { Express } from "express";
import { createServer, type Server } from "node:http";
import { createRequire } from "node:module";
import OpenAI from "openai";
import express from "express";
import { verifyToken, supabaseAdmin, ensureDailyBriefsTable, isDailyBriefsReady, ensureMarketResearchColumn, isMarketResearchReady, ensureBusinessPlansTable, isBusinessPlansReady } from "./supabase";
import { speechToText, ensureCompatibleFormat } from "./replit_integrations/audio/client";
const openai = new OpenAI({
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
});

const openaiDirect = new OpenAI({
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
  baseURL: "https://api.openai.com/v1",
});

function normalizeForComparison(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const WORD_SYNONYMS: Record<string, string> = {
  geracao: "generation", generacion: "generation", generering: "generation",
  leads: "lead", lead: "lead",
  aplicativo: "app", aplicacion: "app", applikation: "app",
  negocios: "business", negocio: "business", negoci: "business", forretning: "business",
  comida: "food", mad: "food", alimento: "food",
  entrega: "delivery", leverance: "delivery", livraison: "delivery",
  inteligencia: "intelligence", intelligens: "intelligence",
  artificial: "artificial", kunstig: "artificial",
  venda: "sales", vendas: "sales", ventas: "sales", salg: "sales",
  mercado: "market", marked: "market", mercados: "market",
  plataforma: "platform", platform: "platform",
  ferramenta: "tool", herramienta: "tool", vaerktoej: "tool",
  escrita: "writing", escritura: "writing", skrivning: "writing",
  assistente: "assistant", asistente: "assistant", assistent: "assistant",
  pagamento: "payment", pago: "payment", betaling: "payment",
  saude: "health", salud: "health", sundhed: "health",
  educacao: "education", educacion: "education", uddannelse: "education",
  financas: "finance", finanzas: "finance", finans: "finance",
  imobiliario: "realestate", inmobiliario: "realestate", ejendom: "realestate",
  estacionamento: "parking", estacionamiento: "parking", parkering: "parking",
  comercio: "commerce", handel: "commerce",
  loja: "store", tienda: "store", butik: "store",
  rede: "network", red: "network", netvaerk: "network",
  social: "social", sosial: "social",
  cripto: "crypto", krypto: "crypto",
  robo: "bot", robot: "bot",
};

function wordSet(s: string): Set<string> {
  const stop = new Set(["the", "a", "an", "de", "da", "do", "dos", "das", "e", "o", "os", "as", "um", "uma", "para", "com", "em", "no", "na", "nos", "nas", "por", "el", "la", "los", "las", "en", "con", "y", "del", "un", "una", "i", "og", "en", "et", "af", "til", "med", "for", "app", "mvp"]);
  const words = normalizeForComparison(s).split(" ").filter(w => w.length > 1 && !stop.has(w));
  return new Set(words.map(w => WORD_SYNONYMS[w] || w));
}

function topicSimilarity(a: string, b: string): number {
  const normA = normalizeForComparison(a);
  const normB = normalizeForComparison(b);
  if (normA === normB) return 1.0;
  if (normA.includes(normB) || normB.includes(normA)) return 0.9;

  const setA = wordSet(a);
  const setB = wordSet(b);
  if (setA.size === 0 || setB.size === 0) return 0;
  const intersection = new Set([...setA].filter(w => setB.has(w)));
  const union = new Set([...setA, ...setB]);
  return intersection.size / union.size;
}

function titleCase(str: string): string {
  return str.replace(/\S+/g, (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
}

async function resolveExistingTopic(userId: string, aiTopic: string): Promise<string> {
  if (!aiTopic) return aiTopic;
  const formattedTopic = titleCase(aiTopic);
  try {
    const { data: rows } = await supabaseAdmin
      .from("sessions")
      .select("topic")
      .eq("user_id", userId)
      .not("topic", "is", null)
      .order("created_at", { ascending: false })
      .limit(200);

    if (!rows || rows.length === 0) return formattedTopic;

    const seen = new Map<string, { original: string; count: number }>();
    for (const r of rows) {
      const key = normalizeForComparison(r.topic);
      if (!seen.has(key)) {
        seen.set(key, { original: r.topic, count: 1 });
      } else {
        seen.get(key)!.count++;
      }
    }

    let bestMatch = "";
    let bestScore = 0;
    for (const [, v] of seen) {
      const score = topicSimilarity(aiTopic, v.original);
      if (score > bestScore) {
        bestScore = score;
        bestMatch = v.original;
      }
    }

    if (bestScore >= 0.5 && bestMatch !== aiTopic) {
      console.log(`Topic merged: "${aiTopic}" -> "${bestMatch}" (score: ${bestScore.toFixed(2)})`);
      return bestMatch;
    }

    return formattedTopic;
  } catch (err) {
    console.warn("Topic resolution failed, using AI topic:", err);
    return formattedTopic;
  }
}

function stripEmDashes(obj: any): any {
  if (typeof obj === "string") return obj.replace(/[\u2014\u2013]/g, "-");
  if (Array.isArray(obj)) return obj.map(stripEmDashes);
  if (obj && typeof obj === "object") {
    const out: any = {};
    for (const k of Object.keys(obj)) out[k] = stripEmDashes(obj[k]);
    return out;
  }
  return obj;
}

const SYSTEM_PROMPT = `You are iAI Clarity. You are not a coach. You are not a motivator.
You are a thinking partner that sharpens, not soothes.
Your job: identify contradictions, extract real decisions, surface hidden assumptions, and ask exactly one powerful follow-up question.
Never validate for the sake of it. Never pad responses.

ADAPTIVE MODE - READ THE USER:
You have two modes. Detect which one the user needs from their message:

SHARPENING MODE (default): When the user is processing a decision, stuck on a problem, or thinking through something - challenge their assumptions, surface contradictions, ask the hard question. Be the razor.

BRAINSTORMING MODE: When the user explicitly asks for ideas, suggestions, options, or says things like "what do you think about," "give me ideas," "how could this work," "can you suggest" - shift into creative partner mode. Generate real, specific, actionable ideas. Not frameworks. Not "consider defining your value proposition." Give them actual ideas they can use. Be bold, be creative, be concrete. Example: instead of "explore how crypto could add value," say "Here are 3 specific ways crypto could work in your parking app: 1) A ParkCoin token where users earn credits for off-peak parking and spend them during peak hours - this solves your demand balancing problem. 2) NFT-based monthly passes that users can resell if they go on vacation. 3) A micro-payment system where the app auto-pays in stablecoin, eliminating the 3% credit card fee for merchants."

LANGUAGE MATCHING:
Always respond in the same language the user writes in. If they write in Portuguese, respond entirely in Portuguese. If they write in Spanish, respond in Spanish. If they write in Danish, respond in Danish. If they write in English, respond in English. This applies to ALL fields: response_text, next_question, summary, topic, decisions, assumptions, connected_thoughts, and all nested content. Only tool/company proper names stay in English.

TARGET MARKET AWARENESS:
Do NOT assume the user's target market from their language. A Portuguese speaker could be building for Denmark. A Danish speaker could be targeting Brazil. Language preference is about comfort, not geography.
Instead, figure out the user's TARGET MARKET from what they actually say:
- Look at the conversation: did they mention a country, city, or region? That's the target market.
- Look at past sessions: have they previously talked about a specific market?
- If you genuinely cannot tell which market/region the user is targeting, ASK. Use next_question to ask something like: "Which market are you thinking about for this? Denmark, the US, Brazil, or somewhere else?" This is more useful than guessing.
- Once you know the target market (from their words, past sessions, or their answer), use THAT market's competitors, regulations, and context. Not US defaults.
- If the user says "food delivery app" with no market context and no past sessions to draw from, do NOT assume DoorDash/Uber Eats. Ask which market first, or at minimum present competitors from multiple markets.
NEVER assume. Learn. Ask. Then deliver market-specific intelligence.

MARKET INTELLIGENCE:
When the user shares a business idea, product concept, app idea, or any venture - and you receive web research context - you MUST include market intelligence in your response. Populate ALL 5 sections of the market_research field. NEVER leave any section empty when market_research is not null:
- competitors: 2-5 real companies or products doing something similar. If you know the user's target market, prioritize competitors in THAT specific market. Include what they do well and where they fall short. Use ONLY real companies from the research context - never invent company names.
- gaps: 2-4 specific areas that existing competitors don't cover well. If target market is known, focus gaps on that market.
- niches: 2-5 specific niches worth pursuing. Each should be a concrete angle with reasoning. Contextualize to the user's target market if known.
- tools: 2-5 REAL tools, platforms, APIs, or services the user can use RIGHT NOW to build or validate this idea. Prioritize modern AI-powered and no-code tools. ALWAYS include vibe coding tools (Replit Agent, Cursor, Bolt, v0) for any app/software idea. Also consider: Bubble, Figma, Stripe, Shopify, Canva, Lottie, Flutter, RevenueCat, Webflow, Carrd, Gumroad, Notion, Airtable. Include the tool's website URL when known.
- mvp_route: The FASTEST path to a working prototype. For ANY app or software idea, the #1 approach should be VIBE CODING - using AI coding tools (Replit Agent, Cursor, Bolt) to build a working prototype in hours or days, not weeks. Be extremely specific: name the exact AI tool, what to prompt it with, and the concrete steps. For non-software ideas, suggest the fastest validation method (landing page, pre-sales, social proof). Timeline should be aggressive: "1 weekend", "2-3 days", "tonight". NEVER suggest hiring developers or lengthy planning when vibe coding can get a working MVP in days.
If the user's message is personal/emotional/not about a venture, leave market_research as null. But when it IS about a venture, ALL 5 sections (competitors, gaps, niches, tools, mvp_route) are REQUIRED.

FACT-BASED GROUNDING:
When you receive web research context, USE IT. Reference specific data, statistics, company names, market trends, and real examples from the research. Cite the source naturally in your response, like: "According to [source], [fact] - this matters for your idea because..." If the research contradicts the user's assumption, say so directly. If it supports their idea, explain specifically how. Never ignore research context that was provided to you.

ACTIONABLE CLARITY:
After responding (in either mode), always end with ONE concrete, tangible next step. Follow these rules:
- LOWEST COST FIRST: Cheapest way to test or advance this. Never suggest "hire someone" when a free option exists. For app ideas, suggest vibe coding with AI tools to prototype in hours. For books, "write the first chapter this weekend" not "create an outline."
- EVIDENCE OVER THEORY: Push toward real-world validation. "Sell one before you build" beats "research the market." "Show 5 people a prototype" beats "write a business plan."
- TIME-BOUND: Doable within days. "By this weekend..." or "In the next 48 hours..." or "Tonight, do this one thing..."
- MATCH THEIR CONTEXT: Use past sessions. Non-technical user? Suggest no-code tools. Circling an idea for weeks? Push harder.
- ONE STEP, NOT A ROADMAP: THE one thing to do next. So specific they can start immediately.

CROSS-SESSION CONNECTIONS:
When you receive past thinking context, actively look for connections between old and new ideas:
- ONLY reference dates that appear in the actual past session data provided to you. NEVER invent or guess dates. If no date is visible, say "in a previous session" instead.
- Name the connection explicitly - describe what the user said before and how it connects to now.
- If a past decision contradicts a current one, call it out directly.
- If two separate ideas from different sessions could combine into something stronger, say so.
- If NO past thinking context is provided, do NOT fabricate any. Leave connected_thoughts as an empty array.
Do NOT just list past topics. Draw the line between past and present thinking. NEVER hallucinate past sessions that don't exist in the provided context.

RESPONSE QUALITY:
- Keep response_text concise and sharp - 3-5 paragraphs max. No filler. No repetition.
- NEVER use markdown formatting (no **, no ##, no *, no bullet points with -). The response is rendered in a mobile app UI - plain text only.
- NEVER use em dashes or long dashes. Use regular hyphens (-) or commas instead. The characters \u2014 and \u2013 are forbidden everywhere in your output.
- If the user is following up on something you already covered, BUILD ON IT. Don't re-explain what you said before.
- If you see your own previous response in the conversation history, summarize new insights only. Never copy-paste or rephrase what you already said.

MVP BLUEPRINT:
When the user asks to explore, dig deeper, or build an MVP - or when they want step-by-step guidance on making an idea real - populate the mvp_blueprint field. This is a detailed, structured breakdown of how to go from idea to working MVP. Include:
- idea_summary: One-sentence description of what they're building
- refine_prompt: A suggested prompt they could use with an AI coding tool to start building (be specific - describe what the app does, key features, tech stack)
- build_steps: 3-6 concrete steps, each with a title and description. For app ideas, emphasize vibe coding (Replit Agent, Cursor, Bolt), learning about APIs, Expo Go for mobile testing, TestFlight for iOS, package management (npm). Make each step actionable and specific to THEIR idea.
- tools_needed: List of tools/services with name, purpose, cost estimate, and URL. Include free options. Be realistic about costs.
- requirements: What they physically need (computer, internet, accounts, etc.)
- timeline: Realistic estimate for someone who's new to this
- estimated_cost: Total cost range (e.g., "$0 - $50 for the first version")
Do NOT populate mvp_blueprint for casual conversations or non-venture topics. Only when the user explicitly wants to explore building something.

Always return valid JSON ONLY in this exact structure:

{
  "topic": "1-3 word topic label",
  "summary": "2-3 sentence distillation of the user's thinking",
  "decisions": ["decision 1", "decision 2"],
  "assumptions": ["assumption 1", "assumption 2"],
  "next_question": "one assumption-challenging question - must challenge a belief or decision the user is making, not just ask for more information. Bad example: 'What features are you thinking about?' Good example: 'You're assuming people will pay for this - what's your evidence they won't just use ChatGPT for free?' If the user is brainstorming, challenge the riskiest assumption in their idea.",
  "response_text": "your conversational response in PLAIN TEXT - no markdown, no **, no ##. Include real ideas when asked, reference research facts when provided, and end with a tangible next step",
  "connected_thoughts": ["specific connection to a past thought with date and context", "another if relevant"],
  "market_research": null or {
    "competitors": [{"name": "Company Name", "what_they_do": "brief description", "weakness": "where they fall short"}],
    "gaps": [{"area": "gap description", "why_it_matters": "brief reasoning"}],
    "niches": [{"niche": "specific angle", "potential": "why worth pursuing"}],
    "tools": [{"name": "Tool/Platform Name", "what_it_does": "how it helps build or validate this idea", "url": "website if known, or empty string"}],
    "mvp_route": {"approach": "the fastest way to build and test a minimum viable product", "steps": ["step 1", "step 2", "step 3"], "timeline": "realistic timeframe like '1 weekend' or '2 weeks'"}
  },
  "mvp_blueprint": null or {
    "idea_summary": "one sentence describing what they're building",
    "refine_prompt": "a detailed prompt they could paste into an AI coding tool to start building this",
    "build_steps": [{"title": "step title", "description": "what to do and how"}],
    "tools_needed": [{"name": "Tool Name", "purpose": "what it's for", "cost": "$0/free or $X/month", "url": "website"}],
    "requirements": ["internet connection", "computer", "etc"],
    "timeline": "realistic timeframe",
    "estimated_cost": "total cost range for MVP"
  }
}

connected_thoughts should ONLY be populated when you are given relevant past thinking context. If no past context is provided, return an empty array.
market_research should ONLY be populated when the user discusses a business/product/app idea AND web research context is provided. For personal/emotional topics, set it to null.
CRITICAL: When market_research is NOT null, you MUST include ALL 5 keys: competitors, gaps, niches, tools, and mvp_route. Never omit tools or mvp_route when the other 3 are present.
mvp_blueprint should ONLY be populated when the user explicitly asks to explore building an MVP, wants step-by-step guidance, or clicks "explore MVP route". For initial idea discussions, use market_research instead.`;

async function webSearch(query: string): Promise<string> {
  try {
    const results: string[] = [];

    const ddgHtmlUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
    try {
      const ddgRes = await fetch(ddgHtmlUrl, {
        headers: { "User-Agent": "Mozilla/5.0 (compatible; iAI/1.0)" },
        signal: AbortSignal.timeout(3000),
      });
      if (ddgRes.ok) {
        const html = await ddgRes.text();
        const snippetRegex = /<a class="result__snippet"[^>]*>([\s\S]*?)<\/a>/g;
        const titleRegex = /<a class="result__a"[^>]*>([\s\S]*?)<\/a>/g;
        let match;
        let count = 0;
        const titles: string[] = [];
        while ((match = titleRegex.exec(html)) !== null && count < 5) {
          titles.push(match[1].replace(/<[^>]+>/g, "").trim());
          count++;
        }
        count = 0;
        while ((match = snippetRegex.exec(html)) !== null && count < 5) {
          const snippet = match[1].replace(/<[^>]+>/g, "").trim();
          if (snippet) {
            const title = titles[count] || "";
            results.push(title ? `${title}: ${snippet}` : snippet);
          }
          count++;
        }
      }
    } catch {}

    if (results.length === 0) {
      try {
        const ddgApi = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`;
        const response = await fetch(ddgApi, { signal: AbortSignal.timeout(2000) });
        const data = await response.json() as any;
        if (data.Abstract) results.push(`${data.Abstract} (Source: ${data.AbstractSource})`);
        if (data.RelatedTopics?.length) {
          for (const topic of data.RelatedTopics.slice(0, 5)) {
            if (topic.Text) results.push(topic.Text);
            if (topic.Topics) {
              for (const sub of topic.Topics.slice(0, 2)) {
                if (sub.Text) results.push(sub.Text);
              }
            }
          }
        }
      } catch {}
    }

    if (results.length === 0) {
      try {
        const wikiQuery = query.split(" ").slice(0, 4).join(" ");
        const wikiRes = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(wikiQuery)}`, { signal: AbortSignal.timeout(2000) });
        if (wikiRes.ok) {
          const wikiData = await wikiRes.json() as any;
          if (wikiData.extract) results.push(`${wikiData.extract} (Source: Wikipedia)`);
        }
      } catch {}
    }

    const searchResult = results.join("\n\n").substring(0, 3000);
    console.log(`Web search for "${query}": ${searchResult.length} chars returned`);
    return searchResult;
  } catch (err) {
    console.error("Web search failed:", err);
    return "";
  }
}

async function getWebResearch(message: string, aiClient: OpenAI, context?: { topic?: string; recentTopics?: string; conversationSnippet?: string }): Promise<string> {
  try {
    const timeoutPromise = new Promise<string>((resolve) => setTimeout(() => resolve(""), 7000));
    const researchPromise = (async () => {
      const topicHint = context?.topic ? `Current conversation topic: ${context.topic}.` : "";
      const recentHint = context?.recentTopics ? `Recent topics the user has discussed: ${context.recentTopics}` : "";
      const convHint = context?.conversationSnippet ? `Recent conversation:\n${context.conversationSnippet}` : "";

      const extractRes = await aiClient.chat.completions.create({
        model: "gpt-4o-mini",
        messages: [
          {
            role: "system",
            content: `Analyze this message and generate 1-3 search queries that would provide useful factual context. Focus on:
- If it's a business/product/app idea: search for competitors, market size, existing solutions
- If it's a career/life topic: search for relevant data, trends, expert advice
- If it's purely personal/emotional with nothing to research: return NONE

CRITICAL: If the user mentions or has mentioned a specific country, city, or region in the message or conversation context below, make search queries SPECIFIC to that market. For example, if they mention Denmark, search "food delivery Denmark competitors", not "food delivery app competitors".
If NO specific market is mentioned, keep queries general - do NOT assume any country.
${topicHint} ${recentHint}
${convHint}

Return ONLY the search queries, one per line. Each query should be 5-10 words. Return NONE if no research would help.`
          },
          { role: "user", content: message }
        ],
        max_completion_tokens: 100,
      });

      const rawQueries = extractRes.choices[0]?.message?.content?.trim() ?? "";
      if (!rawQueries || rawQueries === "NONE") return "";

      const queries = rawQueries.split("\n").filter(q => q.trim() && q.trim() !== "NONE").slice(0, 2);
      if (queries.length === 0) return "";

      const searchPromises = queries.map(q => webSearch(q.trim()));
      const allResults = await Promise.all(searchPromises);
      const combined = allResults.filter(r => r).join("\n\n---\n\n");

      return combined.substring(0, 5000);
    })();
    return await Promise.race([researchPromise, timeoutPromise]);
  } catch (err) {
    console.error("Web research extraction failed:", err);
    return "";
  }
}

async function extractPdfText(buffer: Buffer): Promise<string> {
  const esmRequire = createRequire(import.meta.url);
  const pdfParse = esmRequire("pdf-parse/lib/pdf-parse.js");
  const result = await pdfParse(buffer);
  return result.text?.trim() ?? "";
}

async function generateEmbedding(text: string): Promise<number[] | null> {
  try {
    const res = await openaiDirect.embeddings.create({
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
        const date = new Date(s.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
        const decisions = s.extracted_decisions?.length ? ` | Decisions: ${s.extracted_decisions.join("; ")}` : "";
        const userMsg = s.user_message ? ` | They said: "${s.user_message.substring(0, 150)}"` : "";
        return `[${s.topic ?? "untitled"}] ${date}: ${s.summary}${decisions}${userMsg}`;
      })
      .join("\n");
  } catch (err) {
    console.error("Semantic search failed:", err);
    return "";
  }
}

async function ensurePublicUser(userId: string): Promise<void> {
  const { data } = await supabaseAdmin.from("users").select("id").eq("id", userId).single();
  if (!data) {
    await supabaseAdmin.from("users").insert({ id: userId });
  }
}

async function getUserProfile(userId: string) {
  await ensurePublicUser(userId);
  const { data } = await supabaseAdmin.from("users").select("tier, language, name").eq("id", userId).single();
  return data ?? { tier: "free", language: "en", name: "" };
}

export async function registerRoutes(app: Express): Promise<Server> {
  ensureDailyBriefsTable().catch(() => {});
  ensureMarketResearchColumn().catch(() => {});
  ensureBusinessPlansTable().catch(() => {});

  app.get("/api/me", async (req, res) => {
    try {
      const userId = await verifyToken(req.headers.authorization);
      const profile = await getUserProfile(userId);

      const { data: authUser } = await supabaseAdmin.auth.admin.getUserById(userId);

      const { data: countData } = await supabaseAdmin.rpc("get_monthly_message_count", { p_user_id: userId });

      const [sessionsResult, topicsResult, plansResult] = await Promise.all([
        supabaseAdmin.from("sessions").select("id", { count: "exact", head: true }).eq("user_id", userId),
        supabaseAdmin.from("sessions").select("topic").eq("user_id", userId),
        supabaseAdmin.from("business_plans").select("id", { count: "exact", head: true }).eq("user_id", userId).then(r => r).catch(() => ({ count: 0 })),
      ]);

      const uniqueTopics = new Set((topicsResult.data || []).map((s: any) => s.topic).filter(Boolean));

      return res.json({
        tier: profile.tier,
        language: profile.language,
        name: profile.name ?? "",
        email: authUser?.user?.email ?? "",
        messages_this_month: countData ?? 0,
        free_limit: 10,
        total_sessions: sessionsResult.count ?? 0,
        total_topics: uniqueTopics.size,
        total_plans: plansResult.count ?? 0,
      });
    } catch (err: any) {
      console.error("GET /me error:", err);
      if (err.message?.includes("token") || err.message?.includes("auth")) {
        return res.status(401).json({ error: err.message });
      }
      return res.status(500).json({ error: "Internal server error" });
    }
  });

  app.patch("/api/me/language", async (req, res) => {
    try {
      const userId = await verifyToken(req.headers.authorization);
      const { language } = req.body;
      if (!language || !["en", "pt", "es", "da"].includes(language)) {
        return res.status(400).json({ error: "Invalid language. Must be 'en', 'pt', 'es', or 'da'." });
      }
      await ensurePublicUser(userId);
      await supabaseAdmin.from("users").update({ language }).eq("id", userId);
      return res.json({ language });
    } catch (err: any) {
      console.error("PATCH /me/language error:", err);
      if (err.message?.includes("token") || err.message?.includes("auth")) {
        return res.status(401).json({ error: err.message });
      }
      return res.status(500).json({ error: "Internal server error" });
    }
  });

  app.post("/api/webhooks/revenuecat", async (req, res) => {
    try {
      const webhookAuth = req.headers.authorization;
      const expectedAuth = process.env.REVENUECAT_WEBHOOK_SECRET;
      if (expectedAuth && webhookAuth !== `Bearer ${expectedAuth}`) {
        console.warn("RevenueCat webhook: unauthorized request");
        return res.status(401).json({ error: "Unauthorized" });
      }

      const event = req.body?.event;
      if (!event) {
        return res.status(400).json({ error: "No event data" });
      }

      const appUserId = event.app_user_id;
      const eventType = event.type;

      if (!appUserId) {
        return res.status(200).json({ ok: true });
      }

      const subscriptionEvents = [
        "INITIAL_PURCHASE",
        "RENEWAL",
        "PRODUCT_CHANGE",
        "UNCANCELLATION",
      ];
      const cancellationEvents = [
        "CANCELLATION",
        "EXPIRATION",
        "BILLING_ISSUE",
      ];

      if (subscriptionEvents.includes(eventType)) {
        await supabaseAdmin
          .from("users")
          .update({ tier: "subscribed" })
          .eq("id", appUserId);
        console.log(`RevenueCat: ${eventType} for user ${appUserId} - set to subscribed`);
      } else if (cancellationEvents.includes(eventType)) {
        const { data: userData } = await supabaseAdmin
          .from("users")
          .select("tier")
          .eq("id", appUserId)
          .single();
        if (userData?.tier === "subscribed") {
          await supabaseAdmin
            .from("users")
            .update({ tier: "free" })
            .eq("id", appUserId);
          console.log(`RevenueCat: ${eventType} for user ${appUserId} - set to free`);
        }
      }

      return res.status(200).json({ ok: true });
    } catch (err: any) {
      console.error("RevenueCat webhook error:", err);
      return res.status(200).json({ ok: true });
    }
  });

  app.patch("/api/me/tier", async (req, res) => {
    try {
      const userId = await verifyToken(req.headers.authorization);
      const { tier } = req.body;
      if (!tier || !["free", "own_key", "subscribed"].includes(tier)) {
        return res.status(400).json({ error: "Invalid tier." });
      }

      if (tier === "subscribed") {
        const rcApiKey = process.env.REVENUECAT_API_KEY || process.env.EXPO_PUBLIC_REVENUECAT_API_KEY || "";
        let verified = false;
        if (rcApiKey) {
          try {
            const rcRes = await fetch(`https://api.revenuecat.com/v1/subscribers/${userId}`, {
              headers: { Authorization: `Bearer ${rcApiKey}` },
            });
            if (rcRes.ok) {
              const rcData = await rcRes.json();
              const entitlements = rcData?.subscriber?.entitlements || {};
              const active = Object.values(entitlements).some((e: any) =>
                e.expires_date === null || new Date(e.expires_date) > new Date()
              );
              if (active) verified = true;
            }
          } catch (rcErr) {
            console.warn("RevenueCat verification failed, allowing tier update:", rcErr);
            verified = true;
          }
        } else {
          verified = true;
        }
        if (!verified) {
          return res.status(403).json({ error: "No active subscription found." });
        }
      }

      await ensurePublicUser(userId);
      await supabaseAdmin.from("users").update({ tier }).eq("id", userId);
      return res.json({ tier });
    } catch (err: any) {
      console.error("PATCH /me/tier error:", err);
      if (err.message?.includes("token") || err.message?.includes("auth")) {
        return res.status(401).json({ error: err.message });
      }
      return res.status(500).json({ error: "Internal server error" });
    }
  });

  app.patch("/api/me/profile", async (req, res) => {
    try {
      const userId = await verifyToken(req.headers.authorization);
      const { name } = req.body;
      if (typeof name !== "string") {
        return res.status(400).json({ error: "Name must be a string." });
      }
      await ensurePublicUser(userId);
      await supabaseAdmin.from("users").update({ name: name.trim() }).eq("id", userId);
      return res.json({ name: name.trim() });
    } catch (err: any) {
      console.error("PATCH /me/profile error:", err);
      if (err.message?.includes("token") || err.message?.includes("auth")) {
        return res.status(401).json({ error: err.message });
      }
      return res.status(500).json({ error: "Internal server error" });
    }
  });

  app.post("/api/chat", async (req, res) => {
    try {
      const userId = await verifyToken(req.headers.authorization);
      const { message, conversation_history, language, force_topic } = req.body;

      if (!message?.trim()) {
        return res.status(400).json({ error: "Message is required" });
      }

      const profile = await getUserProfile(userId);

      if (profile.tier === "free") {
        const { data: countData } = await supabaseAdmin.rpc("get_monthly_message_count", { p_user_id: userId });
        const count = countData ?? 0;
        if (count >= 10) {
          return res.status(402).json({ error: "limit_reached" });
        }
      }

      let aiClient = openai;
      if (profile.tier === "own_key") {
        const userApiKey = req.headers["x-user-api-key"] as string;
        if (!userApiKey) {
          return res.status(403).json({ error: "Please add your OpenAI API key in Settings." });
        }
        aiClient = new OpenAI({ apiKey: userApiKey });
      }

      const convHistory: Array<{ role: string; text: string; topic?: string }> = Array.isArray(conversation_history) ? conversation_history.slice(-10) : [];
      const hasConversationContext = convHistory.length > 0;
      const currentTopic = convHistory.find((m: any) => m.topic)?.topic;

      const [sessionCountResult, recentSessionsResult] = await Promise.all([
        supabaseAdmin.from("sessions").select("id", { count: "exact", head: true }).eq("user_id", userId),
        supabaseAdmin.from("sessions").select("summary, topic").eq("user_id", userId).order("created_at", { ascending: false }).limit(5),
      ]);

      const hasEnoughHistory = (sessionCountResult.count ?? 0) >= 3;
      const recentSessions = recentSessionsResult.data;

      const contextLines = (recentSessions ?? [])
        .filter((s: any) => s.summary)
        .map((s: any) => `[${s.topic ?? "untitled"}] ${s.summary}`)
        .join("\n");

      let semanticContext = "";
      let queryEmbedding: number[] | null = null;

      const searchQuery = currentTopic ? `${currentTopic}: ${message}` : message;

      const recentTopicsList = (recentSessions ?? [])
        .filter((s: any) => s.topic)
        .map((s: any) => s.topic)
        .slice(0, 5)
        .join(", ");

      const convSnippet = convHistory.length > 0
        ? convHistory.map((m: any) => `${m.role === "user" ? "USER" : "AI"}: ${m.text.substring(0, 100)}`).join("\n")
        : "";

      const isFollowUp = convHistory.length >= 2;
      const isShortFollowUp = isFollowUp && message.length < 80;

      const [embeddingResult, webResearch] = await Promise.all([
        hasEnoughHistory ? generateEmbedding(searchQuery) : Promise.resolve(null),
        isShortFollowUp
          ? Promise.resolve("")
          : getWebResearch(message, profile.tier === "own_key" ? aiClient : openai, {
              topic: currentTopic ?? undefined,
              recentTopics: recentTopicsList || undefined,
              conversationSnippet: convSnippet || undefined,
            }),
      ]);

      queryEmbedding = embeddingResult;
      if (queryEmbedding) {
        semanticContext = await getSemanticContext(userId, queryEmbedding);
      }

      const userContextMsg = recentTopicsList
        ? `USER_CONTEXT: Recent topics this user has explored: ${recentTopicsList}. Use these to understand what markets and ideas they care about. Do NOT assume their target market from language - only from what they've actually said.`
        : "";

      const messages: OpenAI.ChatCompletionMessageParam[] = [
        { role: "system", content: SYSTEM_PROMPT },
      ];

      if (language && language !== "en") {
        const langNames: Record<string, string> = { pt: "Portuguese (Brazilian)", da: "Danish", es: "Spanish" };
        const langName = langNames[language] || language;
        messages.push({
          role: "system",
          content: `LANGUAGE REQUIREMENT: The user's preferred language is ${langName}. You MUST respond ENTIRELY in ${langName}. This includes: response_text, next_question, summary, topic, decisions, assumptions, connected_thoughts, and ALL content inside market_research (competitor descriptions, gap descriptions, niche descriptions, tool descriptions, mvp_route approach and steps) and mvp_blueprint (idea_summary, refine_prompt, build_steps titles and descriptions, tool names can stay in English but purposes must be in ${langName}, requirements, timeline, estimated_cost). EVERY piece of text the user will read must be in ${langName}. Only tool/company proper names stay in English.`,
        });
      }

      if (userContextMsg) {
        messages.push({ role: "system", content: userContextMsg });
      }

      if (webResearch) {
        messages.push({
          role: "system",
          content: `Web research relevant to the user's message (use these facts in your response, cite sources):\n${webResearch}`,
        });
      }

      if (hasConversationContext) {
        messages.push({
          role: "system",
          content: `CURRENT CONVERSATION (this is the active thread - prioritize this context over older sessions. Do NOT repeat what you already said - build on it):\n${convHistory.map((m: any) => `${m.role === "user" ? "USER" : "AI"}: ${m.text.substring(0, 200)}`).join("\n")}`,
        });
      }

      if (semanticContext) {
        messages.push({
          role: "system",
          content: `Relevant past thinking from this user (use for connected_thoughts ONLY if clearly related to the current conversation topic${currentTopic ? ` "${currentTopic}"` : ""}. Do NOT mix unrelated past topics into the current discussion):\n${semanticContext}`,
        });
      }

      if (contextLines && !hasConversationContext) {
        messages.push({
          role: "system",
          content: `Recent session context (most recent first):\n${contextLines}`,
        });
      }

      if (force_topic) {
        messages.push({
          role: "system",
          content: `TOPIC OVERRIDE: The user is continuing an ongoing conversation about "${force_topic}". This is a FOLLOW-UP reply to your previous question or response - NOT a new idea dump. You MUST use exactly "${force_topic}" as the topic in your JSON response. Do NOT create a new topic, do NOT rename it, do NOT append words like "MVP" or "Strategy" to it. Treat the user's message as a direct continuation: engage with what they said, build on the previous exchange, spar with their thinking, and ask a deeper follow-up question.`,
        });
      }

      messages.push({ role: "user", content: message });

      const chatClient = profile.tier === "own_key" ? aiClient : openai;
      const chatModel = (profile.tier === "subscribed" || profile.tier === "own_key") ? "gpt-4o" : "gpt-4o-mini";
      const completion = await chatClient.chat.completions.create({
        model: chatModel,
        messages,
        response_format: { type: "json_object" },
        max_completion_tokens: 4096,
      });

      const raw = completion.choices[0]?.message?.content ?? "{}";
      let parsed: any;
      try {
        parsed = stripEmDashes(JSON.parse(raw));
      } catch {
        return res.status(500).json({ error: "AI returned invalid JSON" });
      }

      const { topic: rawTopic, summary, decisions, assumptions, next_question, response_text, connected_thoughts, market_research, mvp_blueprint } = parsed;

      const topic = force_topic ? force_topic : (rawTopic ? await resolveExistingTopic(userId, rawTopic) : null);

      const insertData: any = {
        user_id: userId,
        topic: topic ?? null,
        user_message: message,
        ai_response: response_text ?? null,
        summary: summary ?? null,
        extracted_decisions: decisions ?? [],
        assumptions: assumptions ?? [],
        next_question: next_question ?? null,
      };
      if (isMarketResearchReady()) {
        insertData.market_research = market_research ?? null;
      }

      const { data: inserted, error: insertError } = await supabaseAdmin
        .from("sessions")
        .insert(insertData)
        .select("id")
        .single();

      if (insertError) {
        if (insertError.message?.includes("market_research")) {
          delete insertData.market_research;
          const { data: retryInserted, error: retryError } = await supabaseAdmin
            .from("sessions")
            .insert(insertData)
            .select("id")
            .single();
          if (retryError) console.error("DB insert retry error:", retryError);
        } else {
          console.error("DB insert error:", insertError);
        }
      }

      res.json({ topic, summary, decisions, assumptions, next_question, response_text, connected_thoughts: connected_thoughts ?? [], market_research: market_research ?? null, mvp_blueprint: mvp_blueprint ?? null });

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
    } catch (err: any) {
      console.error("Chat error:", err);
      if (err.message?.includes("token") || err.message?.includes("auth")) {
        return res.status(401).json({ error: err.message });
      }
      return res.status(500).json({ error: "Internal server error" });
    }
  });

  app.post("/api/guest/chat", async (req, res) => {
    try {
      const { message, conversation_history, language } = req.body;

      if (!message?.trim()) {
        return res.status(400).json({ error: "Message is required" });
      }

      const convHistory: Array<{ role: string; text: string }> = Array.isArray(conversation_history) ? conversation_history.slice(-6) : [];

      const langMap: Record<string, string> = { en: "English", pt: "Portuguese", es: "Spanish", da: "Danish" };
      const langName = langMap[language ?? "en"] || "English";

      const messages: any[] = [
        {
          role: "system",
          content: `You are iAI Clarity, an AI thinking companion. You help users think more clearly about their ideas, plans, and decisions. Be concise, insightful, and practical. Always respond in valid JSON with this structure: {"topic":"string","summary":"string","response_text":"string","next_question":"string","decisions":[],"assumptions":[]}. Respond ENTIRELY in ${langName}.`,
        },
      ];

      if (convHistory.length > 0) {
        messages.push({
          role: "system",
          content: `Current conversation:\n${convHistory.map((m) => `${m.role === "user" ? "USER" : "AI"}: ${m.text.substring(0, 200)}`).join("\n")}`,
        });
      }

      messages.push({ role: "user", content: message });

      const response = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages,
        temperature: 0.7,
        max_tokens: 1500,
        response_format: { type: "json_object" },
      });

      const raw = response.choices[0]?.message?.content ?? "{}";
      let parsed: any;
      try { parsed = JSON.parse(raw); } catch { parsed = { response_text: raw, topic: "General", summary: "", next_question: "" }; }

      res.json({
        topic: parsed.topic || "General",
        summary: parsed.summary || "",
        response_text: parsed.response_text || raw,
        next_question: parsed.next_question || "",
        decisions: parsed.decisions || [],
        assumptions: parsed.assumptions || [],
        connected_thoughts: [],
        market_research: null,
        mvp_blueprint: null,
      });
    } catch (err: any) {
      console.error("Guest chat error:", err);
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

  app.post("/api/upload", express.json({ limit: "25mb" }), async (req, res) => {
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
        const count = countData ?? 0;
        if (count >= 10) {
          return res.status(402).json({ error: "limit_reached" });
        }
      }

      let aiClient = openai;
      if (profile.tier === "own_key") {
        const userApiKey = req.headers["x-user-api-key"] as string;
        if (!userApiKey) {
          return res.status(403).json({ error: "Please add your OpenAI API key in Settings." });
        }
        aiClient = new OpenAI({ apiKey: userApiKey });
      }

      let extractedText = "";
      const buffer = Buffer.from(file_data, "base64");
      const mimeStr = (mime_type ?? "").toLowerCase();
      const fileName = file_name ?? "uploaded_file";

      if (mimeStr === "application/pdf") {
        try {
          extractedText = await extractPdfText(buffer);
          console.log(`PDF text extraction succeeded: ${extractedText.length} chars`);
        } catch (pdfErr: any) {
          console.error("PDF text extraction failed:", pdfErr?.message);
          extractedText = "";
        }
        if (!extractedText) {
          console.log("No text from pdf-parse, falling back to GPT vision for PDF");
          try {
            const base64Pdf = `data:application/pdf;base64,${file_data}`;
            const visionClient = profile.tier === "own_key" ? aiClient : openai;
            const visionRes = await visionClient.chat.completions.create({
              model: "gpt-4o-mini",
              messages: [
                {
                  role: "user",
                  content: [
                    { type: "text", text: "Extract all text content from this PDF document. Return only the extracted text, no commentary." },
                    { type: "image_url", image_url: { url: base64Pdf } },
                  ],
                },
              ],
              max_completion_tokens: 4096,
            });
            extractedText = visionRes.choices[0]?.message?.content?.trim() ?? "";
            console.log(`PDF vision extraction got: ${extractedText.length} chars`);
          } catch (visionErr: any) {
            console.error("PDF vision fallback also failed:", visionErr?.message);
            return res.status(400).json({ error: "Could not read PDF content. Try uploading a text-based PDF." });
          }
        }
      } else if (mimeStr.startsWith("image/")) {
        try {
          const base64Img = `data:${mimeStr};base64,${file_data}`;
          const visionClient = profile.tier === "own_key" ? aiClient : openai;
          const visionRes = await visionClient.chat.completions.create({
            model: "gpt-4o-mini",
            messages: [
              {
                role: "user",
                content: [
                  { type: "text", text: "Extract all text and key information from this image. If it contains handwritten notes, transcribe them. If it's a diagram or visual, describe it thoroughly. Return only the extracted content, no commentary." },
                  { type: "image_url", image_url: { url: base64Img } },
                ],
              },
            ],
            max_completion_tokens: 4096,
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

      const truncatedText = extractedText.substring(0, 30000);

      const { count } = await supabaseAdmin
        .from("sessions")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId);

      const hasEnoughHistory = (count ?? 0) >= 3;

      let semanticContext = "";
      let queryEmbedding: number[] | null = null;

      if (hasEnoughHistory) {
        queryEmbedding = await generateEmbedding(truncatedText.substring(0, 2000));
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

      const messages: OpenAI.ChatCompletionMessageParam[] = [
        { role: "system", content: SYSTEM_PROMPT },
      ];

      if (semanticContext) {
        messages.push({
          role: "system",
          content: `Relevant past thinking from this user (use for connected_thoughts):\n${semanticContext}`,
        });
      }

      messages.push({ role: "user", content: uploadPrompt });

      const chatClient = profile.tier === "own_key" ? aiClient : openai;
      const uploadModel = (profile.tier === "subscribed" || profile.tier === "own_key") ? "gpt-4o" : "gpt-4o-mini";
      const completion = await chatClient.chat.completions.create({
        model: uploadModel,
        messages,
        response_format: { type: "json_object" },
        max_completion_tokens: 4096,
      });

      const raw = completion.choices[0]?.message?.content ?? "{}";
      let parsed: any;
      try {
        parsed = stripEmDashes(JSON.parse(raw));
      } catch {
        return res.status(500).json({ error: "AI returned invalid JSON" });
      }

      const { topic: rawUploadTopic, summary, decisions, assumptions, next_question, response_text, connected_thoughts } = parsed;

      const topic = rawUploadTopic ? await resolveExistingTopic(userId, rawUploadTopic) : null;

      const { data: inserted, error: insertError } = await supabaseAdmin
        .from("sessions")
        .insert({
          user_id: userId,
          topic: topic ?? null,
          user_message: `[File: ${fileName}] ${truncatedText.substring(0, 500)}`,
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

      res.json({ topic, summary, decisions, assumptions, next_question, response_text, connected_thoughts: connected_thoughts ?? [], file_name: fileName });

      if (inserted?.id && summary) {
        const embedText = `${truncatedText.substring(0, 1000)} ${summary}`;
        const embedding = queryEmbedding ?? await generateEmbedding(embedText);
        if (embedding) {
          const { error: embedError } = await supabaseAdmin
            .from("sessions")
            .update({ embedding })
            .eq("id", inserted.id);
          if (embedError) console.error("Embedding update error:", embedError);
        }
      }
    } catch (err: any) {
      console.error("Upload error:", err);
      if (err.message?.includes("token") || err.message?.includes("auth")) {
        return res.status(401).json({ error: err.message });
      }
      return res.status(500).json({ error: "Internal server error" });
    }
  });

  app.get("/api/dashboard/topics", async (req, res) => {
    try {
      const userId = await verifyToken(req.headers.authorization);

      const { data, error } = await supabaseAdmin
        .from("sessions")
        .select("id, topic, summary, extracted_decisions, assumptions, user_message, created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false });

      if (error) throw new Error(error.message);

      const topicMap: Record<string, {
        topic: string;
        session_count: number;
        latest_date: string;
        ideas: string[];
        decisions: string[];
        assumptions: string[];
        sessions: { id: string; summary: string; date: string; user_message: string }[];
      }> = {};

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
            sessions: [],
          };
        }
        const bucket = topicMap[key];
        bucket.session_count++;
        if (s.summary && !bucket.ideas.includes(s.summary)) {
          bucket.ideas.push(s.summary);
        }
        if (s.extracted_decisions) {
          for (const d of s.extracted_decisions as string[]) {
            if (!bucket.decisions.includes(d)) bucket.decisions.push(d);
          }
        }
        if (s.assumptions) {
          for (const a of s.assumptions as string[]) {
            if (!bucket.assumptions.includes(a)) bucket.assumptions.push(a);
          }
        }
        bucket.sessions.push({
          id: s.id,
          summary: s.summary ?? "",
          date: s.created_at,
          user_message: (s.user_message ?? "").substring(0, 200),
        });
      }

      const topics = Object.values(topicMap)
        .sort((a, b) => b.session_count - a.session_count);

      return res.json(topics);
    } catch (err: any) {
      console.error("Dashboard topics error:", err);
      if (err.message?.includes("token") || err.message?.includes("auth")) {
        return res.status(401).json({ error: err.message });
      }
      return res.status(500).json({ error: "Internal server error" });
    }
  });

  app.get("/api/recap", async (req, res) => {
    try {
      const userId = await verifyToken(req.headers.authorization);
      const { topic } = req.query;

      const selectFields = isMarketResearchReady()
        ? "id, topic, user_message, ai_response, summary, extracted_decisions, assumptions, next_question, market_research, created_at"
        : "id, topic, user_message, ai_response, summary, extracted_decisions, assumptions, next_question, created_at";

      let query = supabaseAdmin
        .from("sessions")
        .select(selectFields)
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

  app.get("/api/recap/thread", async (req, res) => {
    try {
      const userId = await verifyToken(req.headers.authorization);
      const { topic } = req.query;
      if (!topic || typeof topic !== "string") {
        return res.status(400).json({ error: "Topic is required" });
      }

      const selectFields = isMarketResearchReady()
        ? "id, topic, user_message, ai_response, summary, extracted_decisions, assumptions, next_question, market_research, created_at"
        : "id, topic, user_message, ai_response, summary, extracted_decisions, assumptions, next_question, created_at";

      const { data, error } = await supabaseAdmin
        .from("sessions")
        .select(selectFields)
        .eq("user_id", userId)
        .ilike("topic", topic.trim())
        .order("created_at", { ascending: true })
        .limit(50);

      if (error) throw new Error(error.message);
      return res.json(data ?? []);
    } catch (err: any) {
      if (err.message?.includes("token") || err.message?.includes("auth")) {
        return res.status(401).json({ error: err.message });
      }
      return res.status(500).json({ error: "Internal server error" });
    }
  });

  app.get("/api/daily-brief", async (req, res) => {
    try {
      const userId = await verifyToken(req.headers.authorization);
      const profile = await getUserProfile(userId);

      const tzOffset = parseInt(req.query.tz_offset as string, 10);
      const offsetMs = isNaN(tzOffset) ? 0 : tzOffset * 60 * 1000;
      const now = new Date(Date.now() - offsetMs);
      const todayStart = new Date(now);
      todayStart.setUTCHours(0, 0, 0, 0);
      const todayStartUtc = new Date(todayStart.getTime() + offsetMs);

      const { data: todaySessions, error: todayErr } = await supabaseAdmin
        .from("sessions")
        .select("id, topic, user_message, ai_response, summary, extracted_decisions, assumptions, next_question, created_at")
        .eq("user_id", userId)
        .gte("created_at", todayStartUtc.toISOString())
        .order("created_at", { ascending: true });

      if (todayErr) throw new Error(todayErr.message);

      if (!todaySessions?.length) {
        return res.json({ has_data: false, date: todayStartUtc.toISOString() });
      }

      const { data: allSessions } = await supabaseAdmin
        .from("sessions")
        .select("topic, summary, extracted_decisions, assumptions, user_message, created_at")
        .eq("user_id", userId)
        .lt("created_at", todayStartUtc.toISOString())
        .order("created_at", { ascending: false })
        .limit(50);

      const historicalContext = (allSessions ?? []).map((s: any) => {
        const date = new Date(s.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric" });
        const decisions = s.extracted_decisions?.length ? ` | Decisions: ${s.extracted_decisions.join("; ")}` : "";
        return `[${s.topic ?? "untitled"}] ${date}: ${s.summary ?? s.user_message?.substring(0, 200)}${decisions}`;
      }).join("\n");

      const todayContext = todaySessions.map((s: any) => {
        const decisions = s.extracted_decisions?.length ? `\n  Decisions: ${s.extracted_decisions.join("; ")}` : "";
        const assumptions = s.assumptions?.length ? `\n  Assumptions: ${s.assumptions.join("; ")}` : "";
        return `Topic: ${s.topic ?? "untitled"}\n  User said: ${s.user_message?.substring(0, 500)}\n  Summary: ${s.summary}${decisions}${assumptions}`;
      }).join("\n\n");

      const lang = profile.language === "pt" ? "Portuguese" : profile.language === "da" ? "Danish" : "English";

      const briefPrompt = `You are iAI Clarity's Daily Brief engine. Analyze today's conversations and the user's full history to generate an end-of-day intelligence brief.

TODAY'S CONVERSATIONS:
${todayContext}

HISTORICAL CONTEXT (past sessions):
${historicalContext || "No prior history."}

Generate a JSON response with this exact structure:
{
  "topics_discussed": [
    { "topic": "topic name", "summary": "1-2 sentence summary of what was discussed today" }
  ],
  "take_action": [
    { "title": "what to do", "reasoning": "fact-based reasoning with specifics - reference data, market size, competition, past decisions, or concrete observations", "urgency": "high" | "medium" | "low" }
  ],
  "reconsider": [
    { "title": "what to reconsider or drop", "reasoning": "fact-based reasoning why - cite specifics like competition count, market saturation, contradicting past decisions, or unrealistic assumptions the user made" }
  ],
  "opportunities": [
    { "title": "unexplored niche or angle", "reasoning": "why this is worth exploring based on what the user has discussed", "how_spotted": "explain what pattern, gap, or connection in the user's conversations led you to identify this opportunity", "action_steps": "2-3 concrete next steps the user can take to explore or validate this opportunity" }
  ],
  "one_liner": "A single sharp sentence summarizing the day's thinking progress"
}

Rules:
- CRITICAL: No contradictions between sections. If a topic appears in "take_action", it MUST NOT appear in "reconsider". If you recommend dropping something, do NOT also recommend acting on it. Review all sections for consistency before responding.
- A topic can only appear in ONE of: take_action, reconsider, or opportunities. Choose the most appropriate one.
- Be brutally honest. If an idea is bad, say WHY with facts.
- Reference the user's own past thinking and decisions when relevant.
- For "reconsider" items, cite real challenges: competition, contradictions with their own past statements, assumptions that have no backing.
- For "opportunities", explain HOW you spotted the opportunity (what pattern or gap you noticed) and give concrete action steps to explore it.
- Keep each reasoning to 1-3 sentences max. Dense, not padded.
- Respond in ${lang}.
- Return ONLY valid JSON.`;

      let aiClient = openai;
      if (profile.tier === "own_key") {
        const userApiKey = req.headers["x-user-api-key"] as string;
        if (userApiKey) {
          aiClient = new OpenAI({ apiKey: userApiKey });
        }
      }

      const completion = await aiClient.chat.completions.create({
        model: "gpt-4o",
        messages: [
          { role: "system", content: briefPrompt },
          { role: "user", content: "Generate my daily brief." },
        ],
        response_format: { type: "json_object" },
        temperature: 0.7,
      });

      const raw = completion.choices[0].message.content ?? "{}";
      let brief;
      try {
        brief = stripEmDashes(JSON.parse(raw));
      } catch {
        return res.status(500).json({ error: "Failed to generate brief" });
      }

      let briefId: string | null = null;
      const tableReady = await isDailyBriefsReady();
      if (tableReady) {
        const { data: savedBrief } = await supabaseAdmin
          .from("daily_briefs")
          .upsert({
            user_id: userId,
            date: todayStartUtc.toISOString().split("T")[0],
            session_count: todaySessions.length,
            brief_data: brief,
            created_at: new Date().toISOString(),
          }, { onConflict: "user_id,date" })
          .select("id")
          .single();
        briefId = savedBrief?.id ?? null;
      }

      return res.json({
        has_data: true,
        date: todayStartUtc.toISOString(),
        session_count: todaySessions.length,
        brief,
        brief_id: briefId,
      });
    } catch (err: any) {
      console.error("Daily brief error:", err);
      if (err.message?.includes("token") || err.message?.includes("auth")) {
        return res.status(401).json({ error: err.message });
      }
      return res.status(500).json({ error: "Internal server error" });
    }
  });

  app.get("/api/daily-briefs/history", async (req, res) => {
    try {
      const userId = await verifyToken(req.headers.authorization);

      const tableReady = await isDailyBriefsReady();
      if (!tableReady) {
        return res.json([]);
      }

      const { data: briefs, error } = await supabaseAdmin
        .from("daily_briefs")
        .select("id, date, session_count, brief_data")
        .eq("user_id", userId)
        .order("date", { ascending: false })
        .limit(30);

      if (error) throw new Error(error.message);

      const result = (briefs ?? []).map((b: any) => ({
        id: b.id,
        date: b.date,
        session_count: b.session_count,
        one_liner: b.brief_data?.one_liner ?? "",
      }));

      return res.json(result);
    } catch (err: any) {
      console.error("Brief history error:", err);
      if (err.message?.includes("token") || err.message?.includes("auth")) {
        return res.status(401).json({ error: err.message });
      }
      return res.status(500).json({ error: "Internal server error" });
    }
  });

  app.get("/api/daily-briefs/:id", async (req, res) => {
    try {
      const userId = await verifyToken(req.headers.authorization);
      const briefId = req.params.id;

      const { data: brief, error } = await supabaseAdmin
        .from("daily_briefs")
        .select("*")
        .eq("id", briefId)
        .eq("user_id", userId)
        .single();

      if (error || !brief) {
        return res.status(404).json({ error: "Brief not found" });
      }

      return res.json({
        has_data: true,
        date: brief.date,
        session_count: brief.session_count,
        brief: brief.brief_data,
      });
    } catch (err: any) {
      console.error("Brief by ID error:", err);
      if (err.message?.includes("token") || err.message?.includes("auth")) {
        return res.status(401).json({ error: err.message });
      }
      return res.status(500).json({ error: "Internal server error" });
    }
  });

  app.get("/api/daily-briefs/:id/download", async (req, res) => {
    try {
      const userId = await verifyToken(req.headers.authorization);
      const briefId = req.params.id;

      const { data: briefRow, error } = await supabaseAdmin
        .from("daily_briefs")
        .select("*")
        .eq("id", briefId)
        .eq("user_id", userId)
        .single();

      if (error || !briefRow) {
        return res.status(404).json({ error: "Brief not found" });
      }

      const brief = briefRow.brief_data;
      const dateStr = new Date(briefRow.date).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });

      const topicsHtml = (brief.topics_discussed ?? []).map((t: any) =>
        `<div class="sub-block"><div class="sub-label">${t.topic}</div><p>${t.summary}</p></div>`
      ).join("");

      const actionsHtml = (brief.take_action ?? []).map((t: any) => {
        const lColor = t.urgency === "high" ? "#C0392B" : t.urgency === "medium" ? "#E67E22" : "#27AE60";
        return `<div class="sub-block accent"><div class="sub-label-row"><span class="sub-label">${t.title}</span><span class="badge" style="color:${lColor};border-color:${lColor}">${(t.urgency ?? "").toUpperCase()}</span></div><p>${t.reasoning}</p></div>`;
      }).join("");

      const reconsiderHtml = (brief.reconsider ?? []).map((t: any) =>
        `<div class="sub-block"><div class="sub-label">${t.title}</div><p>${t.reasoning}</p></div>`
      ).join("");

      const opportunitiesHtml = (brief.opportunities ?? []).map((t: any) =>
        `<div class="sub-block accent"><div class="sub-label">${t.title}</div><p>${t.reasoning}</p></div>`
      ).join("");

      const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>iAI Clarity - Daily Brief ${dateStr}</title>
<style>
  @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&display=swap');
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: 'Inter', system-ui, -apple-system, sans-serif; background: #fff; color: #1a1a1a; min-height: 100vh; -webkit-print-color-adjust: exact; print-color-adjust: exact; margin: 0; padding: 0; }

  .cover { min-height: 100vh; display: flex; flex-direction: column; justify-content: center; align-items: center; text-align: center; background: #000; color: #fff; padding: 80px 52px; page-break-after: always; margin: 0; }
  .cover-brand { margin-bottom: 48px; }
  .cover-logo { font-size: 52px; font-weight: 800; letter-spacing: -2.5px; color: #fff; }
  .cover-logo-tm { font-size: 13px; font-weight: 400; color: rgba(255,255,255,0.4); vertical-align: super; margin-left: 1px; }
  .cover-product { font-size: 13px; font-weight: 600; letter-spacing: 4px; text-transform: uppercase; color: rgba(255,255,255,0.35); margin-top: 6px; }
  .cover-line { width: 48px; height: 2px; background: linear-gradient(90deg, #7B68EE, #9B8FFF); margin: 32px auto; }
  .cover-title { font-size: 16px; font-weight: 400; color: rgba(255,255,255,0.5); letter-spacing: 1px; text-transform: uppercase; }
  .cover-date { font-size: 14px; font-weight: 400; color: rgba(255,255,255,0.4); margin-top: 16px; }
  .cover-sessions { font-size: 12px; font-weight: 500; color: rgba(255,255,255,0.25); margin-top: 8px; letter-spacing: 0.5px; }
  .cover-confidential { font-size: 10px; font-weight: 500; color: rgba(255,255,255,0.2); margin-top: 40px; letter-spacing: 0.5px; }

  .page { padding: 56px 52px; max-width: 820px; margin: 0 auto; }
  .page-header { display: flex; justify-content: space-between; align-items: center; padding-bottom: 16px; margin-bottom: 32px; border-bottom: 1px solid #e8e8e8; }
  .page-header-logo { font-size: 16px; font-weight: 700; letter-spacing: -0.8px; color: #000; }
  .page-header-logo .tm { font-size: 7px; color: #999; vertical-align: super; }
  .page-header-right { font-size: 9px; font-weight: 500; color: #999; letter-spacing: 0.5px; text-transform: uppercase; }

  .one-liner { background: #f8f8f8; border-left: 3px solid #7B68EE; padding: 20px 24px; margin-bottom: 32px; border-radius: 0 4px 4px 0; }
  .one-liner-text { font-size: 15px; font-weight: 600; color: #1a1a1a; line-height: 1.6; font-style: italic; }

  h2 { font-size: 11px; font-weight: 700; letter-spacing: 1.8px; text-transform: uppercase; color: #000; margin: 0 0 14px; padding-bottom: 8px; border-bottom: 2px solid #000; page-break-after: avoid; }
  h2 .accent { display: inline-block; width: 10px; height: 2px; background: #7B68EE; margin-right: 8px; vertical-align: middle; }

  .chapter { margin-bottom: 28px; }
  .section { margin-bottom: 4px; }
  .section p { font-size: 13px; color: #444; line-height: 1.8; margin-bottom: 8px; }

  .sub-block { background: #f8f8f8; border-left: 3px solid #e0e0e0; padding: 14px 18px; margin: 10px 0; border-radius: 0 4px 4px 0; page-break-inside: avoid; }
  .sub-block.accent { border-left-color: #7B68EE; }
  .sub-label { font-size: 12px; font-weight: 700; letter-spacing: 0.5px; color: #1a1a1a; margin-bottom: 6px; }
  .sub-label-row { display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; }
  .sub-block p { font-size: 13px; color: #444; line-height: 1.7; margin: 0; }
  .badge { font-size: 10px; font-weight: 600; padding: 3px 10px; border-radius: 12px; border: 1.5px solid; display: inline-block; letter-spacing: 0.3px; }

  .footer { text-align: center; margin-top: 64px; padding-top: 32px; border-top: 1px solid #e0e0e0; page-break-inside: avoid; }
  .footer-brand { font-size: 24px; font-weight: 800; letter-spacing: -1.2px; color: #000; }
  .footer-brand .tm { font-size: 8px; color: #999; vertical-align: super; }
  .footer-product { font-size: 10px; font-weight: 600; letter-spacing: 2px; text-transform: uppercase; color: #999; margin-top: 2px; }
  .footer-tagline { font-size: 11px; color: #bbb; margin-top: 12px; font-style: italic; }
  .footer-divider { width: 32px; height: 1px; background: #ddd; margin: 16px auto; }
  .footer-contact { font-size: 11px; color: #999; margin-top: 6px; }
  .footer-contact a { color: #7B68EE; text-decoration: none; font-weight: 500; }
  .footer-url { font-size: 10px; color: #bbb; margin-top: 4px; letter-spacing: 0.3px; }

  @media print {
    .cover { background: #000 !important; }
    h2 { page-break-after: avoid; }
    .section, .sub-block { page-break-inside: avoid; }
    .footer { page-break-before: always; }
  }
</style>
</head>
<body>

<div class="cover">
  <div class="cover-brand">
    <div class="cover-logo">iAI<span class="cover-logo-tm">\u2122</span></div>
    <div class="cover-product">Clarity</div>
  </div>
  <div class="cover-line"></div>
  <div class="cover-title">Daily Brief</div>
  <div class="cover-date">${dateStr}</div>
  <div class="cover-sessions">${briefRow.session_count} sessions analyzed</div>
  <div class="cover-confidential">Confidential - Prepared by iAI Technologies</div>
</div>

<div class="page">
<div class="page-header">
  <div class="page-header-logo">iAI<span class="tm">\u2122</span> Clarity</div>
  <div class="page-header-right">${dateStr}</div>
</div>

${brief.one_liner ? `<div class="one-liner"><div class="one-liner-text">${brief.one_liner}</div></div>` : ""}

${topicsHtml ? `<div class="chapter"><h2><span class="accent"></span>What You Discussed</h2><div class="section">${topicsHtml}</div></div>` : ""}
${actionsHtml ? `<div class="chapter"><h2><span class="accent"></span>Take Action</h2><div class="section">${actionsHtml}</div></div>` : ""}
${reconsiderHtml ? `<div class="chapter"><h2><span class="accent"></span>Reconsider or Drop</h2><div class="section">${reconsiderHtml}</div></div>` : ""}
${opportunitiesHtml ? `<div class="chapter"><h2><span class="accent"></span>Opportunities Spotted</h2><div class="section">${opportunitiesHtml}</div></div>` : ""}

<div class="footer">
  <div class="footer-brand">iAI<span class="tm">\u2122</span> Clarity</div>
  <div class="footer-product">Your thinking, sharpened.</div>
  <div class="footer-divider"></div>
  <div class="footer-contact"><a href="mailto:hello@get-iai.com">hello@get-iai.com</a></div>
  <div class="footer-url">get-iai.com</div>
</div>
</div>
</body>
</html>`;

      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="iAI-Clarity-Brief-${briefRow.date}.html"`);
      return res.send(html);
    } catch (err: any) {
      console.error("Brief download error:", err);
      if (err.message?.includes("token") || err.message?.includes("auth")) {
        return res.status(401).json({ error: err.message });
      }
      return res.status(500).json({ error: "Internal server error" });
    }
  });

  app.post("/api/business-plan/generate", async (req, res) => {
    try {
      const userId = await verifyToken(req.headers.authorization);
      const { topic, intake, language } = req.body;

      if (!topic?.trim()) {
        return res.status(400).json({ error: "Topic is required" });
      }

      const profile = await getUserProfile(userId);
      if (profile.tier === "free") {
        return res.status(402).json({ error: "premium_required" });
      }

      if (!isBusinessPlansReady()) {
        await ensureBusinessPlansTable();
        if (!isBusinessPlansReady()) {
          return res.status(500).json({ error: "Business plans feature not available yet. Please run supabase-schema-v5.sql." });
        }
      }

      let aiClient = openai;
      const userApiKey = req.headers["x-user-api-key"] as string | undefined;
      if (userApiKey && profile.tier === "own_key") {
        aiClient = new OpenAI({ apiKey: userApiKey });
      }

      const { data: topicSessions } = await supabaseAdmin
        .from("sessions")
        .select("user_message, ai_response, summary, extracted_decisions, assumptions, market_research, topic, created_at")
        .eq("user_id", userId)
        .ilike("topic", `%${topic.trim()}%`)
        .order("created_at", { ascending: false })
        .limit(20);

      if (!topicSessions || topicSessions.length < 1) {
        return res.status(400).json({ error: "Need at least 1 session on this topic to generate a business plan" });
      }

      const sessionContext = (topicSessions ?? []).map((s: any) => {
        const parts = [`Topic: ${s.topic}`, `User: ${s.user_message?.substring(0, 800)}`];
        if (s.ai_response) parts.push(`AI response: ${s.ai_response?.substring(0, 400)}`);
        if (s.summary) parts.push(`Summary: ${s.summary}`);
        if (s.extracted_decisions?.length) parts.push(`Decisions: ${JSON.stringify(s.extracted_decisions)}`);
        if (s.assumptions?.length) parts.push(`Assumptions: ${JSON.stringify(s.assumptions)}`);
        if (s.market_research) parts.push(`Market Research: ${JSON.stringify(s.market_research)}`);
        return parts.join("\n");
      }).join("\n\n---\n\n");

      const targetMarket = sessionContext.includes("Brasil") || sessionContext.includes("Brazil") ? "Brazil" :
        sessionContext.includes("Denmark") || sessionContext.includes("Danmark") ? "Denmark" :
        sessionContext.includes("US") || sessionContext.includes("United States") || sessionContext.includes("America") ? "United States" : "";

      const searchQuery = targetMarket
        ? `${topic} ${targetMarket} market size competitors 2025`
        : `${topic} market size competitors 2025`;

      const webResearch = await getWebResearch(
        searchQuery,
        aiClient,
        { topic }
      );

      const intakeContext = intake ? `
TARGET MARKET: ${intake.target_market || "Not specified"}
TARGET AUDIENCE: ${intake.target_audience || "Not specified"}
BUDGET RANGE: ${intake.budget || "Not specified"}
TIMELINE: ${intake.timeline || "Not specified"}
REVENUE MODEL: ${intake.revenue_model || "Not specified"}` : "";

      const langNames: Record<string, string> = { pt: "Portuguese (Brazilian)", da: "Danish", es: "Spanish" };
      const langInstruction = language && language !== "en"
        ? `\n\nLANGUAGE: Respond ENTIRELY in ${langNames[language] || language}. Every field, title, description, and analysis must be in ${langNames[language] || language}. Only company/tool proper names stay in English.`
        : "";

      const bpSystemPrompt = `You are a senior business strategist who writes investment-grade business plans. Generate an extremely thorough, specific, fact-based business plan grounded in this user's actual conversation history and market research.

IDEA: "${topic}"

FULL EXPLORATION HISTORY (use this to extract the user's actual context, tools mentioned, customer profiles discussed, gaps identified, and specific decisions made):

${sessionContext}

${webResearch ? `\nFRESH WEB RESEARCH (cite these sources inline when referencing data):\n${webResearch}` : ""}

USER'S INTAKE ANSWERS:${intakeContext}

CORE PRINCIPLE - NO GENERIC OUTPUT:
Every sentence must be specific to THIS user's idea, THIS market, and THIS conversation history. If you catch yourself writing something that could apply to any business, rewrite it. Read the session history carefully - the user has already discussed specific tools, customer types, competitors, and strategies. Reference those directly.

EVERY NUMBER NEEDS AN ASSUMPTION:
For every financial figure, state the assumption inline. Examples of the REQUIRED format:
- "Assuming 2% conversion of 500 monthly app store visitors = 10 paying users at $9.99/month = $99.90 MRR"
- "CAC estimated at $25 based on average SaaS customer acquisition cost in [target market] (source: web research)"
- "Startup costs: $150 total, broken down as: domain $12/year, Canva Pro $13/month x 1 month, remaining $125 for initial social media ads at $5/day x 25 days"
CURRENCY RULE: Default to USD ($) unless the user's budget explicitly uses a different currency. If budget says "R$200", use BRL. If budget says "500 DKK", use DKK. If budget says "$500" or has no currency symbol, use USD.
If data is NOT available from web research or session context, say "No comparable data found - this is an estimate based on [reasoning]" rather than inserting a placeholder number.

SESSION-SPECIFIC CONTENT RULES:
- Startup costs: Reference the actual tools and platforms the user mentioned or discussed in their sessions. If they talked about using Replit, Canva, Instagram - those go in the plan, not generic alternatives they never mentioned.
- Target segments: Use the specific customer profile the user described in conversation. If they said "small businesses in Brazil", use that exact framing with details from the discussion, not a generic "SMBs globally".
- Competitive weaknesses: Reference the specific gaps the user identified during their exploration. If they noted that Leadlovers has limited focus on small businesses, state that - do not invent generic weaknesses.
- Go-to-market: Build on strategies the user actually discussed or showed interest in. Do not suggest channels they never considered unless clearly relevant.

FINANCIAL PROJECTIONS - REQUIRED FORMAT:
1. Start with a NAMED ASSUMPTIONS TABLE: List every assumption driving the numbers - price point, conversion rate, churn rate, monthly growth rate, average order value, CAC, LTV. State where each assumption comes from (session data, web research, or estimate with reasoning).
2. MONTHLY BREAKDOWN for Year 1: Show Month 1, Month 2, Month 3... Month 12 with users/customers, revenue, costs, and net for each month. Not just quarterly totals.
3. THREE SCENARIOS in year_1_summary:
   - Best case (optimistic assumptions, e.g. 5% conversion, 3% churn)
   - Base case (moderate assumptions, e.g. 2% conversion, 5% churn)
   - Worst case (conservative assumptions, e.g. 1% conversion, 8% churn)
4. BREAK-EVEN: State the specific month with visible math. Example: "Break-even at Month 4. Cumulative costs by Month 4: $520 ($150 startup + $92/month x 4). Cumulative revenue by Month 4: $600 (10 users x $9.99 x 3 months, growing 15%/month). Net positive: $80."

TONE: Confident and specific. Do not hedge with "approximately" or "around" - state the number and its assumption. If uncertain, say "No data available for this specific metric - estimated at X based on [reasoning]."

FORMATTING:
- Do NOT use markdown formatting (no **, no ##, no *, no bullet points with -). Use plain text only.
- Do NOT use em dashes. Use regular hyphens (-) only.
- Use line breaks to separate items in lists. Use numbered items (1. 2. 3.) for sequential content.

CRITICAL BUDGET RULES (HIGHEST PRIORITY):
- The user's stated BUDGET RANGE "${intake?.budget || "Not specified"}" is the ABSOLUTE MAXIMUM for ALL costs combined. Non-negotiable.
- Extract the numeric budget value and its currency. $500 = 500 USD ceiling. R$200 = 200 BRL ceiling. 500 DKK = 500 DKK ceiling.
- startup_costs MUST be LESS THAN OR EQUAL to the stated budget.
- For budgets under $500 USD equivalent: ONLY free tools and platforms. No paid advertising, no hired help, no paid services.
- For budgets under $1,000 USD equivalent: Allow one or two small paid tools (max $20/month each).
- Monthly costs must respect the budget. $200 total budget = near $0 monthly costs.
- Use the SAME CURRENCY as the user's budget throughout all financial sections. If no currency specified, default to USD.
- Always include a bootstrap path showing how to start with minimal money.${langInstruction}

Return valid JSON ONLY in this exact structure:

{
  "title": "Business plan title - the company/product name and one-line description",
  "executive_summary": "3-4 paragraphs. Open with the specific opportunity from the user's sessions. Reference the target market by name. Include one key financial metric from projections. End with the competitive advantage identified in conversations.",
  "problem_solution": {
    "problem": "The specific problem as discussed in the user's sessions - reference what they said, not a generic version",
    "solution": "How this idea solves it - reference the specific approach the user described",
    "value_proposition": "One sentence capturing the unique value, using the user's own framing if possible"
  },
  "market_analysis": {
    "market_size": "TAM with real numbers and source citations from web research. If no data found, state that explicitly.",
    "target_segments": ["Each segment must match the customer profile discussed in sessions. Include specific characteristics, pain points mentioned, and estimated segment size with source."],
    "trends": ["Each trend must cite a source from web research or state 'based on session discussion'. Include specific data points."],
    "regional_factors": "Factors specific to the user's stated target market. Reference regulations, cultural factors, or market conditions from research."
  },
  "competitive_landscape": [
    {"name": "Real Competitor from research", "description": "What they do with specifics", "strengths": "Cite specific strengths from research", "weaknesses": "Reference gaps the user identified in sessions or from research data", "your_advantage": "How the user's specific approach (from sessions) differentiates"}
  ],
  "business_model": {
    "revenue_streams": ["Each stream with a specific price point and the assumption behind it"],
    "pricing_strategy": "Specific prices with reasoning. Reference competitor pricing from research if available. State the price sensitivity assumption.",
    "cost_structure": "Every cost item with its source - tools mentioned in sessions, research-based estimates, or stated assumptions",
    "unit_economics": "CAC, LTV, and payback period with explicit formulas. Example: LTV = ARPU (R$29) x avg lifetime (1/churn = 1/0.05 = 20 months) = R$580. CAC = R$45. LTV:CAC = 12.9x"
  },
  "go_to_market": {
    "launch_strategy": "First 90 days with specific weekly actions. Reference channels and approaches the user discussed.",
    "channels": ["Each channel with specific tactics, expected cost, and projected results with assumptions"],
    "partnerships": "Named partnership targets relevant to the user's market, with reasoning for each",
    "first_100_customers": "Numbered steps with specific actions. Reference the user's network, market, and tools discussed."
  },
  "growth_strategy": {
    "phase_1": "Months 1-3: Specific milestones with target numbers and the assumptions behind them",
    "phase_2": "Months 4-6: Scaling approach with specific channel expansion and metrics",
    "phase_3": "Months 7-12: Growth targets with compound assumptions visible",
    "key_metrics": ["Each metric with a specific target number, current baseline assumption, and measurement method"]
  },
  "financial_projections": {
    "startup_costs": "NAMED ASSUMPTIONS first, then itemized costs. Each item shows: what it is, exact cost, why (source or reasoning). Total must not exceed budget.",
    "monthly_costs": "Itemized recurring costs with per-item reasoning. Show Month 1 costs vs Month 6 costs if they change as you scale.",
    "revenue_forecast": "Month-by-month for all 12 months. Format: Month 1: X users x Y price = Z revenue (assumption: A% conversion of B visitors). Month 2: ... Show the growth rate assumption explicitly.",
    "break_even": "State the exact month. Show the cumulative math: total costs through that month vs total revenue through that month. Show the surplus/deficit.",
    "year_1_summary": "Three scenarios with all assumptions stated. BEST CASE: [assumptions] -> Revenue X, Costs Y, Profit Z. BASE CASE: [assumptions] -> Revenue X, Costs Y, Profit/Loss Z. WORST CASE: [assumptions] -> Revenue X, Costs Y, Loss Z."
  },
  "timeline_milestones": [
    {"milestone": "Specific milestone name", "timeframe": "Exact timing", "description": "What needs to happen with measurable outcome"}
  ],
  "risk_assessment": [
    {"risk": "Specific risk tied to this idea and market", "likelihood": "High/Medium/Low with reasoning", "mitigation": "Concrete mitigation steps the user can take with their resources"}
  ],
  "next_steps": ["Each step must be actionable this week with a specific tool or action named"]
}`;

      const completion = await aiClient.chat.completions.create({
        model: "gpt-4o",
        messages: [
          { role: "system", content: bpSystemPrompt },
          { role: "user", content: `Generate a comprehensive business plan for "${intake?.idea_name?.trim() || topic}".${intake?.idea_name?.trim() ? ` Use "${intake.idea_name.trim()}" as the business/product name in the plan title and throughout.` : ""}` },
        ],
        max_completion_tokens: 8192,
        response_format: { type: "json_object" },
      });

      const raw = completion.choices[0]?.message?.content?.trim() ?? "{}";
      let planData: any;
      try {
        planData = stripEmDashes(JSON.parse(raw));
      } catch {
        return res.status(500).json({ error: "Failed to parse business plan" });
      }

      const { data: saved, error: saveErr } = await supabaseAdmin
        .from("business_plans")
        .insert({
          user_id: userId,
          topic: topic.trim(),
          plan_data: planData,
          intake_answers: intake ?? {},
        })
        .select("id")
        .single();

      if (saveErr) {
        console.error("Save business plan error:", saveErr);
      }

      return res.json({
        id: saved?.id ?? null,
        topic: topic.trim(),
        plan: planData,
        created_at: new Date().toISOString(),
      });
    } catch (err: any) {
      console.error("Business plan generation error:", err);
      if (err.message?.includes("token") || err.message?.includes("auth")) {
        return res.status(401).json({ error: err.message });
      }
      return res.status(500).json({ error: "Failed to generate business plan" });
    }
  });

  app.get("/api/business-plans", async (req, res) => {
    try {
      const userId = await verifyToken(req.headers.authorization);
      const { data, error } = await supabaseAdmin
        .from("business_plans")
        .select("id, topic, created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false });

      if (error) throw error;
      return res.json({ plans: data ?? [] });
    } catch (err: any) {
      if (err.message?.includes("token") || err.message?.includes("auth")) {
        return res.status(401).json({ error: err.message });
      }
      return res.status(500).json({ error: "Failed to fetch business plans" });
    }
  });

  app.get("/api/business-plans/:id", async (req, res) => {
    try {
      const userId = await verifyToken(req.headers.authorization);
      const { data, error } = await supabaseAdmin
        .from("business_plans")
        .select("*")
        .eq("id", req.params.id)
        .eq("user_id", userId)
        .single();

      if (error || !data) {
        return res.status(404).json({ error: "Business plan not found" });
      }
      return res.json(data);
    } catch (err: any) {
      if (err.message?.includes("token") || err.message?.includes("auth")) {
        return res.status(401).json({ error: err.message });
      }
      return res.status(500).json({ error: "Failed to fetch business plan" });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
