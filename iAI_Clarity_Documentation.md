# iAI Clarity - Complete Technical Documentation

## PART 1: HIGH-LEVEL OVERVIEW

### What is iAI Clarity?

iAI Clarity is a mobile AI thinking companion built for entrepreneurs, founders, and creative thinkers. Unlike typical AI chatbots that validate and comfort, iAI Clarity sharpens thinking. It challenges assumptions, extracts real decisions, surfaces contradictions, and asks one powerful follow-up question per response. Every conversation is stored with semantic memory, so the AI connects current thinking to past ideas across sessions - building a persistent thinking graph over time.

### Core Philosophy

The AI operates in two adaptive modes, detected automatically:
- **Sharpening Mode** (default): When the user is processing a decision or stuck, the AI challenges assumptions, surfaces contradictions, and asks hard questions
- **Brainstorming Mode**: When the user explicitly asks for ideas, the AI generates real, specific, actionable ideas - not frameworks or generic advice

### Key Differentiators

1. **Semantic Memory**: Every session is embedded as a vector. The AI retrieves relevant past thoughts and explicitly connects them: "Three weeks ago you said X about this market - that contradicts what you're saying now"
2. **Live Web Research**: Every message triggers 1-3 parallel web searches. The AI cites real data, statistics, and competitor names instead of hallucinating
3. **Market Intelligence**: When a business idea is discussed, the AI automatically surfaces real competitors, market gaps, niches, tools, and an MVP route - all fact-based from live research
4. **Daily Brief**: An end-of-day intelligence report that cross-references today's conversations against all historical context. Structured into: what you discussed, take action (with urgency), reconsider/drop, and opportunities spotted
5. **Business Plan Generator**: Triggered from the Idea Board when a topic has 2+ sessions. Generates a comprehensive, investor-ready business plan with branded PDF export
6. **Branded PDF Exports**: Both Daily Briefs and Business Plans export as professional PDFs with black cover pages, iAI Technologies branding, and proper typography

### Target Users

Entrepreneurs and business thinkers who need a thinking partner, not a yes-machine. The app supports four languages: English, Portuguese, Spanish, and Danish.

### Monetization Model (Three Tiers)

- **Free**: 10 messages/month. Core chat functionality
- **Subscribed** ($8.99/month): Unlimited messages, Business Plan generation, Daily Briefs
- **Own Key**: User provides their own OpenAI API key (stored locally on device, never on server). Unlimited access

---

## PART 2: DETAILED ARCHITECTURE

### Technology Stack

| Layer | Technology | Details |
|-------|-----------|---------|
| Frontend | React Native + Expo (SDK 54) | Expo Router for file-based navigation |
| Backend | Node.js + Express (TypeScript) | Port 5000, handles all AI orchestration |
| Database | Supabase (PostgreSQL + pgvector) | Auth, sessions, briefs, plans, user profiles |
| AI Model | GPT-4o-mini (all tiers) | Via OpenAI SDK / Replit AI Integrations |
| Embeddings | text-embedding-3-small | 1536-dimension vectors for semantic memory |
| Speech-to-Text | gpt-4o-mini-transcribe | Via OpenAI Whisper API |
| Web Search | DuckDuckGo HTML + API | Wikipedia as fallback |
| PDF Generation | expo-print | HTML-to-PDF conversion on device |

### Project Structure

```
app/
  _layout.tsx          # Root layout: ErrorBoundary, providers (Query, Locale, Auth, Gesture, Keyboard)
  index.tsx            # Entry: checks onboarding -> login/signup -> redirects to /chat
  onboarding.tsx       # 3-slide intro carousel (first launch only)
  chat.tsx             # Main AI chat interface + voice input + file upload + market intelligence cards
  dashboard.tsx        # Idea Board: topics grouped with ideas/decisions/assumptions + business plan trigger
  daily-brief.tsx      # Daily intelligence brief with history + branded PDF download
  business-plan.tsx    # Intake form -> AI plan generation -> branded PDF download
  recap.tsx            # Session history with topic filtering
  profile.tsx          # Settings: name, language, tier, API key, sign out
  paywall.tsx          # Upgrade screen with three payment options

lib/
  supabase.ts          # Supabase client init (AsyncStorage persistence)
  auth-context.tsx     # AuthProvider: session state, login/logout, error handling
  locale-context.tsx   # LocaleProvider: language detection, i18n, regional pricing
  i18n.ts              # All translations (EN/PT/ES/DA) - 150+ keys
  api.ts               # API client: all backend calls, auth headers, user API key handling
  query-client.ts      # React Query client + apiRequest helper + getApiUrl()

server/
  index.ts             # Express setup: CORS, body parsing (25MB), static serving, logging
  routes.ts            # All API endpoints, AI system prompts, web research, plan generation
  supabase.ts          # Supabase admin client, JWT verification, table auto-creation
  replit_integrations/audio/  # Audio processing: format detection, ffmpeg, Whisper STT

constants/
  colors.ts            # Dark theme palette (#0A0A0F base, #C8B4FF accent, Inter font)

supabase-schema.sql      # sessions table (id, user_id, topic, summary, user_message, ai_response, etc.)
supabase-schema-v2.sql   # users table (tier, language, name), monthly message count trigger
supabase-schema-v3.sql   # daily_briefs table (brief history storage)
supabase-schema-v5.sql   # business_plans table (plan_data JSONB, intake_answers JSONB)
```

### Data Flow: Chat Message (End-to-End)

```
User sends message
       |
       v
[1] Auth: Verify Supabase JWT -> get userId
       |
       v
[2] Profile: Fetch user tier, language, name from users table
       |
       v
[3] Tier Check: Free tier -> check monthly count (402 if >= 10)
       |
       v
[4] Context Gathering (PARALLEL):
    |-- [4a] Recent History: Last 10 messages of current conversation
    |-- [4b] Session Summaries: Last 5 topic summaries for user context
    |-- [4c] Semantic Memory: Embed current query -> vector search (cosine similarity > 0.7)
    |         -> Returns relevant past sessions with dates, decisions, user quotes
    |-- [4d] Web Research: GPT generates 1-3 search queries -> DuckDuckGo/Wikipedia
    |         -> Scrapes results, deduplicates, returns factual context
       |
       v
[5] AI Generation: GPT-4o-mini with structured system prompt
    - System prompt defines Sharpening/Brainstorming modes
    - Injected context: web research, semantic memory, conversation history, recent topics
    - Required JSON output: topic, summary, decisions[], assumptions[],
      next_question, response_text, connected_thoughts[], market_research?, mvp_blueprint?
       |
       v
[6] Persistence:
    |-- Save session to sessions table (topic, summary, user_message, ai_response, etc.)
    |-- Generate embedding (text-embedding-3-small) -> save to sessions.embedding column
       |
       v
[7] Return structured JSON to client
```

### Database Schema (Supabase PostgreSQL + pgvector)

**sessions** - Core conversation storage
- `id` (UUID, PK), `user_id` (UUID, FK -> auth.users), `topic` (TEXT)
- `summary` (TEXT), `user_message` (TEXT), `ai_response` (TEXT)
- `ideas` (TEXT[]), `decisions` (TEXT[]), `assumptions` (TEXT[])
- `next_question` (TEXT), `connected_thoughts` (JSONB)
- `market_research` (JSONB) - competitors, gaps, niches, tools, mvp_route
- `embedding` (vector(1536)) - for semantic memory search
- `created_at` (TIMESTAMPTZ)
- RLS: Users can only read/insert their own sessions

**users** - User profile and tier management
- `id` (UUID, PK, FK -> auth.users), `tier` (TEXT: free/subscribed/own_key)
- `language` (TEXT: en/pt/es/da), `name` (TEXT)
- `messages_this_month` (INTEGER) - auto-incremented via trigger, resets monthly
- RLS: Users can only read/update their own profile

**daily_briefs** - Daily intelligence brief history
- `id` (UUID, PK), `user_id` (UUID), `date` (DATE)
- `brief_data` (JSONB) - topics_discussed, take_action, reconsider, opportunities, one_liner
- `session_count` (INTEGER), `created_at` (TIMESTAMPTZ)
- RLS: Users can only read their own briefs

**business_plans** - Generated business plans
- `id` (UUID, PK), `user_id` (UUID), `topic` (TEXT)
- `plan_data` (JSONB) - executive_summary, problem_solution, market_analysis, competitive_landscape, business_model, go_to_market, growth_strategy, financial_projections, timeline_milestones, risk_assessment, next_steps
- `intake_answers` (JSONB) - target_market, target_audience, budget, timeline, revenue_model
- `created_at` (TIMESTAMPTZ)
- RLS: Users can only read/insert their own plans

**Semantic Memory (pgvector)**
```sql
CREATE EXTENSION IF NOT EXISTS vector;
-- sessions.embedding column stores 1536-dim vectors
-- match_sessions RPC performs cosine similarity search with threshold 0.7
```

### API Endpoints

| Method | Endpoint | Auth | Purpose |
|--------|----------|------|---------|
| POST | /api/chat | JWT | Main AI conversation with memory + web research |
| POST | /api/transcribe | JWT | Audio-to-text (Whisper) |
| POST | /api/upload | JWT | File processing: PDF, images (OCR), audio, text |
| GET | /api/recap | JWT | Session history with optional topic filter |
| GET | /api/dashboard/topics | JWT | Grouped topics with ideas/decisions/assumptions |
| GET | /api/daily-brief | JWT | Generate or retrieve today's brief |
| GET | /api/daily-briefs/history | JWT | Last 30 briefs |
| GET | /api/daily-briefs/:id | JWT | Specific past brief |
| GET | /api/daily-briefs/:id/download | JWT | Branded HTML download |
| POST | /api/business-plan/generate | JWT | Generate business plan (premium, 2+ sessions required) |
| GET | /api/business-plans | JWT | List user's saved plans |
| GET | /api/business-plans/:id | JWT | Specific plan with full data |
| GET | /api/me | JWT | User profile, tier, message count |
| PATCH | /api/me/language | JWT | Update preferred language |
| PATCH | /api/me/tier | JWT | Update tier |
| PATCH | /api/me/profile | JWT | Update name |

### AI System Prompt Architecture

The system prompt is structured in layers:

1. **Core Identity**: "You are a thinking partner that sharpens, not soothes"
2. **Adaptive Mode Detection**: Sharpening vs Brainstorming, auto-detected from message intent
3. **Market Intelligence Rules**: When a business idea is detected + web research context exists, populate competitors, gaps, niches, tools, MVP route - using only real companies from research
4. **Connected Thoughts**: When semantic memory finds relevant past sessions, the AI must name the connection explicitly
5. **Output Format**: Strict JSON with defined fields - no markdown, no formatting, plain text only
6. **Language Instruction**: Respond in user's preferred language

### Crash-Proofing Architecture (Build 4+)

Critical for App Store stability:
- `react-native-reanimated` REMOVED entirely (caused New Arch build failures)
- `newArchEnabled: true` in app.json (required by SDK 54)
- `_layout.tsx` uses synchronous `require()` with try/catch for native modules
- `MinimalErrorBoundary` class component catches render errors -> dark fallback screen
- `supabase.ts` has double try/catch around client creation with placeholder fallback
- `auth-context.tsx` wraps every Supabase call in try/catch
- `locale-context.tsx` loads expo-localization inside try/catch with "en" fallback

### PDF Branding System

Both Business Plans and Daily Briefs use a consistent branded PDF template:
- **Cover page**: Black background, iAI(TM) + CLARITY logo, purple gradient accent line, title, date, "Confidential - Prepared by iAI Technologies"
- **Content pages**: White background, iAI(TM) Clarity header with date, clean typography (Inter font), grey sub-blocks with purple accent bars for key data
- **Business Plan TOC**: Numbered table of contents after cover page
- **Page breaks**: `page-break-after: avoid` on h2 headers (keeps headers with content), `page-break-inside: avoid` on sub-blocks (keeps cards intact)
- **Business Plan Disclaimer page**: Full-page disclaimer before footer covering AI-generated content notice, market data/financial projections caveat, no-professional-advice statement, confidentiality notice, and generation date
- **Daily Brief Disclaimer**: Inline disclaimer section at bottom of content page covering AI-generated insights notice and generation date
- **Footer page**: iAI(TM) Clarity, "Your thinking, sharpened.", hello@get-iai.com, get-iai.com, copyright

---

## PART 3: LESSONS LEARNED

### UI Design Lessons

1. **Em dashes break PDF rendering on iOS**: The `expo-print` PDF engine on iOS chokes on em dashes (Unicode U+2014) and en dashes (U+2013). They must be replaced with regular hyphens (-) everywhere - in translations, system prompts, AI instructions, and UI text. This affected both the Daily Brief and Business Plan PDFs.

2. **`page-break-inside: avoid` on large containers causes massive white gaps**: When applied to a chapter/section wrapper that might exceed half a page, the PDF engine pushes the entire block to the next page, leaving a huge gap. Fix: only use `page-break-after: avoid` on headings (keeps h2 with its first content block) and `page-break-inside: avoid` on small individual blocks.

3. **`numberOfLines` truncation in expandable lists is hostile UX**: Bullet points in the Idea Board had `numberOfLines={2}` which cut off ideas mid-sentence. Users couldn't read their own thoughts. In expandable/detail views, always show full text.

4. **Web platform needs explicit insets**: React Native safe area insets don't work on web. You must add a manual 67px top padding and 34px bottom padding for web-only using `Platform.OS === 'web'` checks.

5. **Never use `expo-av` for new projects (deprecated SDK 54)**: While it still works, it generates deprecation warnings. Use `expo-audio` and `expo-video` instead for new builds.

6. **Keyboard dismissal in forms**: ScrollView forms need `TouchableWithoutFeedback` wrapper with `Keyboard.dismiss()`, `keyboardDismissMode="interactive"`, and `returnKeyType` on each field. Without this, the keyboard gets stuck after form submission.

7. **Font loading must handle errors**: `useFonts` can fail silently. Always check both `fontsLoaded` and `fontError` before hiding the splash screen, or the app shows a white screen forever.

8. **Consistent button states**: Every action button (like "Generate Business Plan") should have three visual states: active, disabled with reason ("1/2 sessions"), and completed ("View Plan"). Users need to understand why an action isn't available.

### AI Outcome / Hallucination Lessons

1. **Web research is essential for factual accuracy**: Without live web search context, GPT-4o-mini will invent competitor names, statistics, and market data. The dual-layer approach (DuckDuckGo HTML scraping + API + Wikipedia fallback) ensures the AI has real data to cite.

2. **System prompt must explicitly forbid markdown**: Mobile apps render plain text, not markdown. Without the instruction "NEVER use markdown formatting (no **, no ##, no *, no bullet points with -)", the AI will output markdown that appears as raw syntax in the UI.

3. **Structured JSON output prevents drift**: Requiring strict JSON output format (`topic`, `summary`, `decisions[]`, etc.) forces the AI to organize its thinking. Free-form text responses tend to ramble and lose actionable structure.

4. **Semantic memory threshold matters**: A cosine similarity threshold of 0.7 for vector search balances relevance with noise. Lower thresholds surface too many tangential past sessions; higher thresholds miss useful connections.

5. **Explicitly instruct the AI to reference research**: Even when web research context is provided, the AI may ignore it unless the prompt says "USE IT. Reference specific data, statistics, company names from the research. If it contradicts the user's assumption, say so."

6. **Market research requires real-company-only rule**: The prompt must state "Use ONLY real companies from the research context - never invent company names." Without this, GPT will confidently name fictional competitors.

7. **AI language must be controlled server-side**: Don't rely on the AI to detect language from the user's message. Pass the user's explicit language preference from the profile and include it in the system prompt.

8. **Business plan minimum session requirement**: Generating a business plan from a single session produces thin, generic results. Requiring 2+ sessions ensures the AI has enough context to produce a substantive, specific plan.

### App Store Build Lessons

1. **`react-native-reanimated` is a build killer**: On SDK 54 with New Architecture enabled, reanimated causes native build failures. Removing it entirely and replacing animations with plain View components was the only reliable fix.

2. **`newArchEnabled: true` is mandatory for SDK 54**: Without it, the build fails. But enabling it breaks some native modules, so every dependency must be tested.

3. **Pin native module versions precisely**:
   - `expo-document-picker@~14.0.8` (NOT v55 - wrong SDK)
   - `react-native-keyboard-controller@1.20.6` (NOT 1.18.5 - hooks crash with RN 0.81)
   - `react-native-maps@1.18.0` exact (only version compatible with Expo Go)
   
4. **Never change bundle identifiers after initial setup**: This breaks provisioning profiles and App Store Connect associations.

5. **`eas.json` env vars embed build-time configuration**: `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, and `EXPO_PUBLIC_DOMAIN` must be set in `eas.json` under each build profile's `env` section - they're baked into the binary at build time.

6. **Server changes vs app changes**: Server-side changes (routes.ts, etc.) only require publishing the Replit deployment. App-side changes (anything in app/ or lib/) require a new TestFlight/EAS build and resubmission.

7. **Error boundaries are non-negotiable**: Without `MinimalErrorBoundary`, any unhandled render error crashes the app completely. The boundary catches errors and shows a recoverable dark fallback screen with a retry button.

8. **Try/catch everything at initialization**: Supabase client creation, font loading, native module imports, and auth state changes must all be wrapped in try/catch. Any throw during app startup = white screen of death.

9. **`expo-secure-store` needs Platform.OS guard**: It crashes on web. Always wrap with `Platform.OS !== 'web'` checks.

---

## PART 4: WHAT'S MISSING FOR SUCCESSFUL APP STORE RELEASE

### Critical (Must Have)

1. **Apple In-App Purchase (IAP) via RevenueCat**
   - Product ID planned: `com.getiai.clarity.monthly` at $8.99/month
   - RevenueCat SDK works in Expo Go (Preview API Mode)
   - Must replace the current manual payment flow (MobilePay/Pix/Zelle) with native IAP
   - Apple requires all digital content purchases to go through IAP (30% cut)
   - Without this, Apple will reject the app

2. **Privacy Policy & Terms of Service**
   - Required by Apple and Google for App Store submission
   - Must be hosted on a public URL (e.g., get-iai.com/privacy, get-iai.com/terms)
   - Must cover: data collection, AI usage, voice recording, third-party services (OpenAI, Supabase)
   - Must be linked from the app settings/profile screen

3. **App Store Screenshots & Metadata**
   - 6.7" and 5.5" screenshots for iPhone
   - App description, keywords, categories (Productivity or Business)
   - Age rating (likely 4+ since no objectionable content)
   - Support URL and marketing URL

4. **App Review Compliance**
   - Demo account credentials for Apple reviewer
   - Clear explanation of AI features in review notes
   - Account deletion capability (Apple requirement since 2022)
   - If using "Own API Key" tier, Apple may flag it - may need careful review note explanation

### Important (Should Have Before Launch)

5. **Push Notifications**
   - Daily Brief reminder ("Your daily brief is ready")
   - Re-engagement notifications for inactive users
   - Requires APNS certificate setup

6. **Account Deletion Flow**
   - Apple requires users to be able to delete their account from within the app
   - Must delete all associated data: sessions, briefs, plans, user profile
   - Currently not implemented in the profile screen

7. **Onboarding Refinement**
   - Current 3-slide onboarding is functional but basic
   - Consider adding a quick demo conversation to show the AI's sharpening behavior

8. **Rate Limiting & Abuse Prevention**
   - Server currently has no rate limiting beyond the 10 msg/month free tier cap
   - Production needs per-minute rate limits to prevent abuse
   - Consider adding request throttling middleware

9. **Error Reporting / Analytics**
   - No crash reporting (Sentry, Bugsnag) currently integrated
   - No usage analytics (Mixpanel, Amplitude, PostHog)
   - Critical for understanding user behavior and catching production crashes

10. **Offline Handling**
    - Currently no offline mode or queue
    - Consider caching recent sessions for offline viewing
    - Show clear "No connection" states instead of generic errors

### Nice to Have (Post-Launch)

11. **Share Sessions/Plans**: Share a specific session or business plan with someone via link
12. **Export All Data**: GDPR compliance - let users export all their data
13. **Widgets**: iOS home screen widget showing today's brief summary or message count
14. **Apple Watch**: Quick voice input from the wrist
15. **Dark/Light Theme Toggle**: Currently dark-only; some users prefer light mode
16. **Collaboration**: Share a topic/thread with a co-founder or advisor

### Production Infrastructure

17. **CDN / Edge Caching**: Static assets should be served via CDN
18. **Database Backups**: Ensure Supabase has automatic daily backups enabled
19. **Monitoring**: Server uptime monitoring (UptimeRobot, Better Uptime)
20. **Staging Environment**: Separate staging deployment for testing before production pushes
