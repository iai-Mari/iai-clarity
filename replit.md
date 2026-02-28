# iAI Clarity

An AI thinking companion with memory. The AI does NOT motivate or comfort — it sharpens thinking by summarizing, extracting decisions, identifying assumptions, and asking one powerful follow-up question per session.

## Architecture

- **Backend**: Node.js + Express (TypeScript), port 5000
- **Frontend**: React Native + Expo Router, port 8081
- **Database/Auth**: Supabase (Postgres + email/password auth)
- **AI**: OpenAI GPT-5.2 via Replit AI Integrations (no own API key needed)

## Project Structure

```
app/
  _layout.tsx        # Root layout: fonts, providers, auth
  index.tsx          # Login screen (Supabase email/password auth)
  chat.tsx           # Chat screen (main thinking interface)
  recap.tsx          # Session history with topic filtering

lib/
  supabase.ts        # Supabase client (anon key, AsyncStorage sessions)
  auth-context.tsx   # Auth context/provider
  api.ts             # API calls to backend (chat, recap)
  query-client.ts    # React Query client + apiRequest helper

server/
  index.ts           # Express server setup (CORS, body parsing, logging)
  routes.ts          # /api/chat and /api/recap routes
  supabase.ts        # Supabase admin client + JWT verification

constants/
  colors.ts          # Dark theme color palette

supabase-schema.sql  # SQL to run in Supabase dashboard (sessions table)
```

## Setup

### 1. Supabase Database
Run `supabase-schema.sql` in your Supabase project's SQL Editor.

### 2. Environment Variables (already set in Replit Secrets)
- `SUPABASE_URL` — Supabase project URL
- `SUPABASE_SERVICE_ROLE_KEY` — Supabase service role key (backend only)
- `SUPABASE_ANON_KEY` — Supabase anon/public key
- `AI_INTEGRATIONS_OPENAI_API_KEY` / `AI_INTEGRATIONS_OPENAI_BASE_URL` — set by Replit AI Integration

Frontend env vars (EXPO_PUBLIC_ prefix):
- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_ANON_KEY`
- `EXPO_PUBLIC_DOMAIN` — Replit dev domain for API calls

## Workflows

- **Start Backend**: `npm run server:dev` — Express API server
- **Start Frontend**: `npm run expo:dev` — Expo dev server with HMR

## API Routes

### POST /api/chat
- Auth: Bearer token (Supabase JWT)
- Body: `{ message: string }`
- Returns: `{ topic, summary, decisions[], assumptions[], next_question, response_text }`

### GET /api/recap
- Auth: Bearer token (Supabase JWT)
- Query: `?topic=string` (optional filter)
- Returns: last 20 sessions ordered by date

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
- `openai` — OpenAI API client (via Replit AI Integrations)
