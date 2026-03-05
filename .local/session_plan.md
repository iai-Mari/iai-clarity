# Objective
Build Business Plan Generation feature triggered from the Idea Board, with short intake form, deep AI-generated plan, branded PDF download, and save in-app. Also fix daily brief download to use PDF instead of HTML. Improve Idea Board to show more topic context.

# Tasks

### T001: Install expo-print for PDF generation
- **Blocked By**: []
- **Details**:
  - Install `expo-print` package for PDF generation on mobile/web
  - This converts HTML to PDF via `printToFileAsync`
  - Acceptance: Package installed successfully

### T002: Database schema for business plans
- **Blocked By**: []
- **Details**:
  - Create `supabase-schema-v5.sql` with `business_plans` table:
    - id (UUID), user_id (UUID ref auth.users), topic (TEXT), plan_data (JSONB), intake_answers (JSONB), created_at (TIMESTAMPTZ)
    - RLS: users can only read/insert their own plans
  - Add server-side table auto-creation in server/supabase.ts
  - Files: `supabase-schema-v5.sql`, `server/supabase.ts`
  - Acceptance: Table exists or gets auto-created on server start

### T003: Add translations for business plan feature
- **Blocked By**: []
- **Details**:
  - Add EN/PT/ES/DA translations for:
    - Business plan button, intake form labels, plan section titles, generating state, download button
    - Intake form questions: target market, target audience, budget, timeline, revenue model
  - Files: `lib/i18n.ts`
  - Acceptance: All 4 languages have complete business plan translations

### T004: Server endpoint for business plan generation + API functions
- **Blocked By**: [T002]
- **Details**:
  - `POST /api/business-plan/generate` — takes topic name + intake answers + language, pulls all user sessions on that topic, does fresh web research, calls GPT-4o-mini with detailed system prompt to generate structured business plan JSON
  - Plan structure: executive_summary, problem_solution, market_analysis, competitive_landscape, business_model_pricing, go_to_market, growth_strategy, financial_projections, timeline_milestones, risk_assessment
  - Save plan to `business_plans` table, return the plan
  - `GET /api/business-plans` — list user's saved plans
  - `GET /api/business-plans/:id` — get specific plan
  - Premium only (subscribed/own_key)
  - Add API functions in lib/api.ts for all business plan endpoints
  - Files: `server/routes.ts`, `lib/api.ts`
  - Acceptance: Endpoints work, plan is comprehensive and fact-based

### T005: Fix daily brief download to PDF
- **Blocked By**: [T001]
- **Details**:
  - Update `handleDownload` in `app/daily-brief.tsx` to use `expo-print` `printToFileAsync` to generate PDF from HTML
  - On mobile: generate PDF file, share via expo-sharing with mimeType "application/pdf"
  - On web: open print dialog via `expo-print` `printAsync`
  - Keep the branded HTML template but output as PDF
  - Files: `app/daily-brief.tsx`
  - Acceptance: Download produces a proper PDF file, not HTML

### T006: Business Plan screen (intake form + plan display + PDF download)
- **Blocked By**: [T001, T003, T004]
- **Details**:
  - Create `app/business-plan.tsx` with:
    - Intake form (single screen): target market/location, target audience, budget range, timeline, revenue model (5 fields)
    - Generation state with animated progress
    - Full plan display with all sections as styled cards
    - Download PDF button (branded iAI trademark template)
    - Navigation receives topic as URL param
  - Branded PDF template: iAI™ Clarity header, professional layout, section headers, tables for financials/competitive landscape, print-optimized CSS, footer with get-iai.com
  - Files: `app/business-plan.tsx`
  - Acceptance: Form submits, plan generates, displays beautifully, PDF downloads properly branded

### T007: Enhance Idea Board + add Business Plan trigger
- **Blocked By**: [T003, T004, T006]
- **Details**:
  - Update `app/dashboard.tsx`:
    - Show latest summary snippet on topic cards
    - Add "Generate Business Plan" button on expanded topic cards (only if 2+ sessions)
    - Show "View Plan" if plan already exists for topic
    - Button navigates to business-plan.tsx with topic param
  - Files: `app/dashboard.tsx`
  - Acceptance: Idea Board shows richer info, business plan button navigates correctly
