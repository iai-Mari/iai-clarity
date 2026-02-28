# iAI Clarity

An AI thinking companion with memory. The AI does NOT motivate or comfort — it sharpens thinking by summarizing, extracting decisions, identifying assumptions, and asking one powerful follow-up question per session.

## Architecture

- **Backend**: Node.js + Express (TypeScript), port 5000
- **Frontend**: React Native + Expo Router, port 8081
- **Database/Auth**: Supabase (Postgres + email/password auth + pgvector)
- **AI**: OpenAI GPT-5.2 via Replit AI Integrations (no own API key needed)
- **Speech-to-Text**: OpenAI gpt-4o-mini-transcribe via backend

## Project Structure

```
app/
  _layout.tsx        # Root layout: fonts, providers, auth
  index.tsx          # Login screen (Supabase email/password auth)
  chat.tsx           # Chat screen (main thinking interface + voice input)
  recap.tsx          # Session history with topic filtering

lib/
  supabase.ts        # Supabase client (anon key, AsyncStorage sessions)
  auth-context.tsx   # Auth context/provider
  api.ts             # API calls to backend (chat, recap, transcribe)
  query-client.ts    # React Query client + apiRequest helper

server/
  index.ts           # Express server setup (CORS, body parsing, logging)
  routes.ts          # /api/chat, /api/recap, /api/transcribe routes
  supabase.ts        # Supabase admin client + JWT verification
  replit_integrations/audio/  # Audio processing (format detection, ffmpeg, Whisper STT)

constants/
  colors.ts          # Dark theme color palette

supabase-schema.sql  # SQL to run in Supabase dashboard (sessions table)
```

## Setup

### 1. Supabase Database
Run `supabase-schema.sql` in your Supabase project's SQL Editor.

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

Frontend env vars (passed via Start Frontend workflow command):
- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_ANON_KEY`
- `EXPO_PUBLIC_DOMAIN` — Replit dev domain for API calls

## Workflows

- **Start Backend**: `npm run server:dev` — Express API server
- **Start Frontend**: Expo dev server with SUPABASE env vars injected inline

## API Routes

### POST /api/chat
- Auth: Bearer token (Supabase JWT)
- Body: `{ message: string }`
- Returns: `{ topic, summary, decisions[], assumptions[], next_question, response_text, connected_thoughts[] }`
- Generates embeddings for semantic memory after each message

### POST /api/transcribe
- Auth: Bearer token (Supabase JWT)
- Body: `{ audio: string }` (base64-encoded audio)
- Returns: `{ text: string }` (transcribed text)
- Auto-detects audio format (WAV, MP3, WebM, M4A, OGG), converts via ffmpeg

### GET /api/recap
- Auth: Bearer token (Supabase JWT)
- Query: `?topic=string` (optional filter)
- Returns: last 20 sessions ordered by date

## Features

- **Semantic Memory**: Messages are embedded with text-embedding-3-small. After 3+ sessions, semantically similar past thinking is injected into AI context. Connected thoughts shown in UI.
- **Voice Input**: Tap mic icon to record, tap again to stop. Audio is sent to backend, transcribed via Whisper, and fills the text input for review before sending.
- **iAI™ Branding**: Bold "iAI" with superscript TM inside a rounded-edge container with subtle 3D emboss effect.

## Design

Dark theme: near-black background (#0A0A0F), soft purple accent (#C8B4FF), Inter font.
Chat uses inverted FlatList for native messaging feel.
Sessions stored in Supabase with RLS — users only see their own data.

## Key Dependencies

- `@supabase/supabase-js` — Auth + database client
- `@expo-google-fonts/inter` — Inter font family
- `react-native-keyboard-controller` — Keyboard handling
- `react-native-reanimated` — Animations
- `expo-haptics` — Haptic feedback
- `expo-av` — Audio recording (deprecated but functional in SDK 54)
- `expo-file-system` — Read recorded audio as base64
- `openai` — OpenAI API client (via Replit AI Integrations)
