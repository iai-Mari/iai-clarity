# iAI Clarity

An AI thinking companion with memory. The AI does NOT motivate or comfort — it sharpens thinking by summarizing, extracting decisions, identifying assumptions, and asking one powerful follow-up question per session.

## Architecture

- **Backend**: Node.js + Express (TypeScript), port 5000
- **Frontend**: React Native + Expo Router, port 8082
- **Database/Auth**: Supabase (Postgres + email/password auth + pgvector)
- **AI**: OpenAI gpt-4o-mini via Replit AI Integrations (all tiers)
- **Speech-to-Text**: OpenAI gpt-4o-mini-transcribe via backend
- **Web Search**: DuckDuckGo HTML search (primary), DDG instant API (fallback), Wikipedia (fallback)

## Project Structure

```
app/
  _layout.tsx        # Root layout: fonts, providers (LocaleProvider, AuthProvider)
  index.tsx          # Login screen (checks onboarding first)
  onboarding.tsx     # 3-slide onboarding flow (first launch only)
  chat.tsx           # Chat screen (main thinking interface + voice input)
  daily-brief.tsx    # Daily Brief — AI-generated end-of-day intelligence brief
  dashboard.tsx      # Topic Dashboard — ideas grouped by topic with timeline + business plan trigger
  business-plan.tsx  # Business Plan Generator — intake form, AI plan, branded PDF download
  recap.tsx          # Session history with topic filtering
  profile.tsx        # Profile/settings (name, email, plan, language, API key)
  paywall.tsx        # Paywall screen (shown when free limit reached)

lib/
  supabase.ts        # Supabase client (anon key, AsyncStorage sessions)
  auth-context.tsx   # Auth context/provider
  guest-context.tsx  # Guest mode context (AsyncStorage, 10 msg limit, no session saving)
  locale-context.tsx # Language/locale context (EN/PT/ES/DA detection, priceString)
  revenuecat.tsx     # RevenueCat provider (purchases, entitlements, customer info)
  i18n.ts            # All UI translations (English, Portuguese, Spanish, Danish)
  api.ts             # API calls to backend (chat, recap, transcribe, profile, guest chat)
  query-client.ts    # React Query client + apiRequest helper

server/
  index.ts           # Express server setup (CORS, body parsing 25mb, logging)
  routes.ts          # /api/chat, /api/recap, /api/transcribe, /api/me routes
  supabase.ts        # Supabase admin client + JWT verification
  replit_integrations/audio/  # Audio processing (format detection, ffmpeg, Whisper STT)

constants/
  colors.ts          # Dark theme color palette

supabase-schema.sql    # SQL for sessions table
supabase-schema-v2.sql # SQL for public.users (tier, language, name), triggers, monthly count
supabase-schema-v3.sql # SQL for daily_briefs table (brief history)
supabase-schema-v5.sql # SQL for business_plans table (plan storage)
```

## Setup

### 1. Supabase Database
Run `supabase-schema.sql` then `supabase-schema-v2.sql` in your Supabase project's SQL Editor.

For semantic memory, also run:
```sql
CREATE EXTENSION IF NOT EXISTS vector;
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS embedding vector(1536);
CREATE INDEX ON sessions USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100);
```
And create the `match_sessions` RPC function (see Prompt 4).

### 2. Environment Variables (already set in Replit Secrets)
- `SUPABASE_URL` — Supabase project URL
- `SUPABASE_SERVICE_ROLE_KEY` — Supabase service role key (backend only)
- `SUPABASE_ANON_KEY` — Supabase anon/public key
- `AI_INTEGRATIONS_OPENAI_API_KEY` / `AI_INTEGRATIONS_OPENAI_BASE_URL` — set by Replit AI Integration
- `EXPO_PUBLIC_REVENUECAT_API_KEY` — RevenueCat API key (client-side, for SDK init)
- `REVENUECAT_WEBHOOK_SECRET` — Secret for validating RevenueCat webhook requests (server-side)

Frontend env vars (passed via Start Frontend workflow command):
- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_ANON_KEY`
- `EXPO_PUBLIC_DOMAIN` — Replit dev domain for API calls

## Workflows

- **Start Backend**: `npm run server:dev` — Express API server
- **Start Frontend**: Expo dev server with SUPABASE env vars injected inline (port 8082)

## API Routes

### POST /api/chat
- Auth: Bearer token (Supabase JWT)
- Body: `{ message: string }`
- Headers: `X-User-Api-Key` (optional, for own_key tier)
- Returns: `{ topic, summary, decisions[], assumptions[], next_question, response_text, connected_thoughts[], market_research? }`
- `market_research` (when present): `{ competitors[{name, what_they_do, weakness}], gaps[{area, why_it_matters}], niches[{niche, potential}] }` — only populated for business/product ideas with web research
- Tier enforcement: free = 10/month (402 on limit), own_key requires API key header, subscribed = unlimited
- Generates embeddings for semantic memory after each message

### POST /api/transcribe
- Auth: Bearer token (Supabase JWT)
- Body: `{ audio: string }` (base64-encoded audio, low bitrate 32kbps)
- Returns: `{ text: string }` (transcribed text)

### GET /api/recap
- Auth: Bearer token (Supabase JWT)
- Query: `?topic=string` (optional filter)
- Returns: last 20 sessions ordered by date

### POST /api/upload
- Auth: Bearer token (Supabase JWT)
- Body: `{ file_data: string (base64), file_name: string, mime_type: string }`
- Headers: `X-User-Api-Key` (optional, for own_key tier)
- Supports: PDF (text extraction), images (OCR via GPT-4o-mini vision), audio (Whisper transcription), text files
- Returns: same structure as /api/chat plus `file_name`
- Extracted content is summarized, stored in sessions with embedding for memory

### GET /api/dashboard/topics
- Auth: Bearer token
- Returns: array of `{ topic, session_count, latest_date, ideas[], decisions[], assumptions[], sessions[] }`
- Groups all sessions by topic, sorted by session count (most active first)

### GET /api/daily-brief
- Auth: Bearer token
- Query: `?tz_offset=number` (client timezone offset in minutes, from `new Date().getTimezoneOffset()`)
- Headers: `X-User-Api-Key` (optional, for own_key tier)
- Returns: `{ has_data: boolean, date: string, session_count?: number, brief_id?: string, brief?: { topics_discussed[], take_action[], reconsider[], opportunities[], one_liner } }`
- Pulls today's sessions (timezone-adjusted), cross-references full history (last 50 sessions), uses GPT-4o-mini to generate structured actionable insights
- Automatically saves brief to `daily_briefs` table for history
- Responds in user's preferred language (en/pt/da)

### GET /api/daily-briefs/history
- Auth: Bearer token
- Returns: array of `{ id, date, session_count, one_liner }` — last 30 briefs, most recent first

### GET /api/daily-briefs/:id
- Auth: Bearer token
- Returns: full brief data for a specific past brief

### GET /api/daily-briefs/:id/download
- Auth: Bearer token
- Returns: branded HTML document with iAI watermark, dark theme, contact info (hello@get-iai.com)

### POST /api/business-plan/generate
- Auth: Bearer token
- Body: `{ topic: string, intake: { target_market, target_audience, budget, timeline, revenue_model }, language?: string }`
- Headers: `X-User-Api-Key` (optional, for own_key tier)
- Returns: `{ id, topic, plan: {...planJSON}, created_at }`
- Premium only (subscribed/own_key) — returns 402 for free tier
- Plan structure: executive_summary, problem_solution, market_analysis, competitive_landscape, business_model, go_to_market, growth_strategy, financial_projections, timeline_milestones, risk_assessment, next_steps
- Pulls all user sessions on topic + fresh web research, generates comprehensive plan
- Saves to `business_plans` table (requires supabase-schema-v5.sql)

### GET /api/business-plans
- Auth: Bearer token
- Returns: `{ plans: [{ id, topic, created_at }] }`

### GET /api/business-plans/:id
- Auth: Bearer token
- Returns: full business plan record with plan_data and intake_answers

### GET /api/me
- Auth: Bearer token
- Returns: `{ tier, language, name, email, messages_this_month, free_limit }`

### PATCH /api/me/language
- Auth: Bearer token
- Body: `{ language: "en" | "pt" | "da" }`

### PATCH /api/me/tier
- Auth: Bearer token
- Body: `{ tier: "free" | "own_key" }`

### PATCH /api/me/profile
- Auth: Bearer token
- Body: `{ name: string }`

## Features

- **Three-Tier Access**: Free (10 msgs/month), Subscribed (unlimited, via RevenueCat IAP), Own API Key (unlimited, user's key)
- **RevenueCat Integration**: SDK for in-app purchases (react-native-purchases + react-native-purchases-ui). Provider in lib/revenuecat.tsx wraps the app. Paywall uses RevenueCatUI.presentPaywallIfNeeded. Customer Center for managing subscriptions. Webhook at POST /api/webhooks/revenuecat syncs subscription state with server DB. Entitlement: "iAI Technologies Premium". Products: monthly, yearly.
- **Trilingual**: English, Portuguese, and Danish. Language detected from device, overridable in profile.
- **Onboarding**: 3-slide intro shown on first launch, before login.
- **Profile Page**: Accessible by tapping iAI logo. Shows email, editable name, plan info, language toggle, API key input, upgrade button, sign out.
- **Paywall**: Shown when free limit hit (402 from backend). Three cards: Subscribe (opens RevenueCat paywall), BYOK, Stay Free. Restore Purchases link at bottom. Already-subscribed users see confirmation screen.
- **File Upload**: Tap paperclip icon to upload PDFs, images, audio, or text files. Content is extracted (PDF text, image OCR, audio transcription), summarized by AI, and stored to memory/dashboard. Supports all file types.
- **Daily Brief**: End-of-day intelligence brief. Accessible via sun icon in chat header. Analyzes all conversations from today against full history. Shows: topics discussed, actionable items (with urgency), things to reconsider/drop (with fact-based reasoning), and opportunities spotted. Responds in user's language. Briefs are saved to `daily_briefs` table — browse past briefs via archive icon. Download any brief as a branded HTML report with iAI watermark and contact info (hello@get-iai.com).
- **Topic Dashboard**: Groups sessions by topic, shows ideas/decisions/assumptions per topic with visual timeline. Accessible via grid icon in chat header.
- **Semantic Memory**: Messages embedded with text-embedding-3-small (via direct OpenAI API, not Replit proxy). Semantically similar past thinking injected into AI context with dates, decisions, and user quotes for stronger cross-session connections.
- **Market Intelligence**: When a business/product/app idea is discussed, the AI automatically researches competitors, identifies market gaps, and suggests 2-5 niches worth pursuing — all fact-based from live web research. Displayed as a collapsible section in chat responses.
- **Web Research**: Each chat message triggers 1-3 parallel web searches (DuckDuckGo/Wikipedia) based on the topic. Results are fed to GPT as factual context so responses cite real data, statistics, and sources instead of relying solely on training data.
- **Adaptive Mode**: AI detects whether user needs sharpening (challenge assumptions, find contradictions) or brainstorming (generate real, specific, creative ideas). Switches automatically based on user's message intent.
- **Voice Input**: Tap mic to record (16kHz mono 32kbps), tap again to stop. Transcribed via Whisper.
- **iAI™ Branding**: Bold "iAI" with superscript TM, 3D emboss container. Logo in chat navigates to profile.

## Design

Dark theme: near-black background (#0A0A0F), soft purple accent (#C8B4FF), Inter font.
Chat uses inverted FlatList for native messaging feel.
Sessions stored in Supabase with RLS — users only see their own data.

## TestFlight / EAS Build Notes

Environment variables for the native build are embedded in `eas.json` under each build profile's `env` section:
- `EXPO_PUBLIC_SUPABASE_URL` — Supabase project URL
- `EXPO_PUBLIC_SUPABASE_ANON_KEY` — Supabase anon key (public, safe for client)
- `EXPO_PUBLIC_DOMAIN` — Backend server domain (production: `i-ai-clarity.replit.app`)

The submit section was removed from `eas.json` — submit credentials should be provided via `eas submit` CLI flags or EAS Secrets.

**Crash-proofing (Build 4+)**:
- `react-native-reanimated` REMOVED entirely — replaced all animations with plain `View` components (reanimated required New Arch and caused build failures)
- `newArchEnabled: true` in app.json (required by SDK 54)
- `_layout.tsx` uses synchronous `require()` with try/catch for `GestureHandlerRootView` and `KeyboardProvider` — if either native module fails, the app still renders
- `MinimalErrorBoundary` class component catches any render error and shows a dark fallback screen instead of crashing
- `supabase.ts` has double try/catch around client creation with placeholder fallback
- `auth-context.tsx` wraps every Supabase call (getSession, onAuthStateChange, signOut) in try/catch
- `locale-context.tsx` loads `expo-localization` via require() inside try/catch with "en" fallback

SDK 54 compatible native module versions:
- `expo-document-picker@~14.0.8` (NOT v55 — wrong SDK)
- `react-native-keyboard-controller@1.20.6` (NOT 1.18.5 — hooks crash with RN 0.81)

## Key Dependencies

- `@supabase/supabase-js` — Auth + database client
- `@expo-google-fonts/inter` — Inter font family
- `react-native-keyboard-controller` — Keyboard handling
- `expo-haptics` — Haptic feedback
- `expo-av` — Audio recording (deprecated but functional in SDK 54)
- `expo-file-system` — Read recorded audio as base64
- `expo-localization` — Device language/region detection
- `expo-secure-store` — Secure storage for user API key
- `expo-document-picker` — File picker for uploading documents, images, audio
- `react-native-purchases` — RevenueCat SDK for in-app purchases
- `react-native-purchases-ui` — RevenueCat paywall and customer center UI
- `pdf-parse` — Server-side PDF text extraction
- `openai` — OpenAI API client (via Replit AI Integrations)
