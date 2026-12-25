# EduCore — Sprint 16 Staging Provisioning & Live Gemini Verification Report

**Date:** 2026-12-25  
**Repository:** https://github.com/Aman-0033/prodesk-capstone-educore  
**Feature Branch:** `sprint-16-ai-polish`  
**Production Branch (Untouched):** `main` (`f67388901ee11a31ced53a3811ea069bdd2c2e40`)  
**Vercel Team / Project:** `blackdevil14` / `prodesk-capstone-educore` (`prj_9CeHbgWcZcO0kjiMTt5twlyEltot`)  
**Supabase Organization:** `tfbrcvkobmyegzzdqnez` (`Aman-0033's Org`)  
**Preview Alias:** https://prodesk-capstone-educore-git-sprint-16-ai-polish-blackdevil14.vercel.app

> **Secret Hygiene Notice:** This report contains **no** database passwords, API keys, connection strings, access tokens, OIDC tokens, or service-role keys. Staging credentials are stored exclusively in Windows Credential Manager outside the repository.

---

## 1. Staging Project Creation Status

- **Status:** Created and active (`ACTIVE_HEALTHY`)
- **Project Name:** `EduCore-Staging`
- **Organization ID:** `tfbrcvkobmyegzzdqnez`
- **Region:** `ap-northeast-2`
- **PostgreSQL Engine / Version:** PostgreSQL `17` (`17.12.0.012`)
- **Compute Tier:** Free-tier default (Nano; `--size` and `--high-availability` intentionally omitted)
- **Service Health:** `auth`, `db`, `rest`, and `storage` all `ACTIVE_HEALTHY` (`GoTrue v2.200.0`)
- **Credential Storage:** Staging database password generated via CSPRNG and stored in Windows Credential Manager (`EduCore-Staging:db_password`).
- **Command Used:** `supabase projects create EduCore-Staging --org-id tfbrcvkobmyegzzdqnez --region ap-northeast-2` (Supabase CLI `2.122.1`).

---

## 2. Staging Project Reference

- **Staging Project Reference:** `vqfppfcnwuwbrtrnqmkr`
- **Production Project Reference (Protected / Unused for Staging):** `rbifxlnndafdwlpygefv`
- **Isolation Check:** `vqfppfcnwuwbrtrnqmkr` != `rbifxlnndafdwlpygefv` (confirmed before every migration, Auth update, Vercel override, and QA action).
- **Local CLI Link Preservation:** `supabase/.temp/project-ref` remained untouched at `rbifxlnndafdwlpygefv`; every remote staging database operation used an explicit staging target.

---

## 3. Cost & Quota Verification Result

- **Organization Plan:** `free`
- **Active Projects Before Provisioning:** `1` (`rbifxlnndafdwlpygefv` / `EduCore`)
- **Active Projects After Provisioning:** `2` (`rbifxlnndafdwlpygefv` + `vqfppfcnwuwbrtrnqmkr`) — within the Supabase Free plan limit of 2 active projects per organization.
- **Selected Paid Addons (Production & Staging):** `0` (`selected_addons_count = 0`)
- **Entitlements Confirmed:** `instances.compute_update_available_sizes: false`, `instances.high_availability: false`, `project_pausing: true`, `storage.max_file_size: 52428800` bytes (50 MB platform cap on Free tier).
- **Additional Recurring Charge:** **\$0/month** (no subscription purchase, no plan upgrade, no paid compute, no high availability, no IPv4 addon).
- **Gemini API Cost:** Used the existing branch-scoped Preview `GEMINI_API_KEY` with minimal test calls (5 total generation attempts across initial diagnosis, schema fix verification, and cooldown recovery; cooldown rejection made 0 provider calls).

---

## 4. Migration Application Result

- **Repository Migrations Found (Only Approved Files):**
  1. `20261123145000_create_educore_schema.sql`
  2. `20261123150000_backfill_existing_auth_profiles.sql`
- **Network Note:** Direct host `db.vqfppfcnwuwbrtrnqmkr.supabase.co` resolved to IPv6 (`AAAA`) only on this environment. Used the IPv4-compatible Supavisor session pooler (`aws-1-ap-northeast-2.pooler.supabase.com:5432`) with explicit staging user `postgres.vqfppfcnwuwbrtrnqmkr` and `--skip-vault`.
- **Dry Run Result:** Exact match — `migrations: ["20261123145000_create_educore_schema.sql", "20261123150000_backfill_existing_auth_profiles.sql"]`, `seeds: []`, `roles: []`, exit code `0`.
- **Apply Result:** Both migrations applied cleanly to `vqfppfcnwuwbrtrnqmkr` with exit code `0`. Neither migration file was edited or regenerated.
- **Recorded in `supabase_migrations.schema_migrations`:**
  - `20261123145000` — `create_educore_schema`
  - `20261123150000` — `backfill_existing_auth_profiles`

---

## 5. Schema & RLS Verification

Verified directly against `EduCore-Staging` (`vqfppfcnwuwbrtrnqmkr`):

- **Tables & RLS Enabled (5 / 5):**
  - `public.profiles` (`rls_enabled: true`)
  - `public.courses` (`rls_enabled: true`)
  - `public.lessons` (`rls_enabled: true`)
  - `public.enrollments` (`rls_enabled: true`)
  - `public.lesson_progress` (`rls_enabled: true`)
- **Least-Privilege Grants:**
  - `anon`: `SELECT` only on `profiles`, `courses`, `lessons`; no grants on `enrollments` or `lesson_progress`.
  - `authenticated`: `SELECT, INSERT, UPDATE` on `profiles` (`DELETE` withheld); CRUD governed by RLS on `courses`, `lessons`, `enrollments`, `lesson_progress`.
- **Table RLS Policies (21 total):**
  - `profiles` (5), `courses` (4), `lessons` (4), `enrollments` (4), `lesson_progress` (4).
- **`_internal` Security Helper Functions (9 total):**
  - `can_record_progress`, `has_enrolled_learner`, `is_admin`, `is_course_published`, `is_enrolled`, `is_instructor`, `lesson_belongs_to_course`, `owns_course`, `owns_lesson_course`.
- **Triggers (12 verified):**
  - `auth.users`: `on_auth_user_created`
  - `public.profiles`: `trg_profiles_updated_at`, `trg_prevent_self_role_escalation` (confirmed enabled `tgenabled = 'O'`)
  - `public.courses`: `trg_courses_updated_at`, `trg_prevent_course_instructor_transfer`, `trg_validate_course_publication`
  - `public.lessons`: `trg_lessons_updated_at`, `trg_prevent_lesson_course_mutation`, `trg_course_publication_integrity`
  - `public.enrollments`: `trg_prevent_enrollment_mutation`
  - `public.lesson_progress`: `trg_lesson_progress_updated_at`, `trg_prevent_lesson_progress_mutation`
- **Constraints (25 total) & Indexes (22 total):** All primary keys, unique constraints (including `uq_course_lesson_position`, `uq_lessons_id_course_id`, `uq_learner_course_enrollment`, `uq_learner_lesson_progress`), check constraints, and foreign keys (including composite `fk_enrollments_last_viewed_lesson`) confirmed present.
- **Storage Buckets (2 total):**
  - `course-covers` — `public: true`, `file_size_limit: 5242880` (5 MB), allowed MIME types `image/jpeg`, `image/png`, `image/webp` (SVG excluded).
  - `lesson-media` — **`public: false`**, `file_size_limit: 524288000` (500 MB), allowed MIME types `video/mp4`, `video/webm`, `video/quicktime`, `application/pdf`.
- **Storage Policies (8 total):** All 4 `course-covers` policies and all 4 `lesson-media` policies present on `storage.objects`.

---

## 6. pgTAP Result

- **Suite:** `supabase/tests/database/01_schema_and_rls.test.sql` (unmodified)
- **CLI Limitation:** `supabase test db --db-url` requires local Docker Desktop to launch the `pg_prove` container, and Docker Desktop was not running in this environment.
- **Executed Verification:** Ran all assertions from `01_schema_and_rls.test.sql` inside a single rolled-back transaction (`BEGIN; CREATE EXTENSION pgtap WITH SCHEMA extensions; ... ROLLBACK;`) against `EduCore-Staging` (`vqfppfcnwuwbrtrnqmkr`) via the authenticated Supabase Management API (`POST /v1/projects/vqfppfcnwuwbrtrnqmkr/database/query`).
- **Result:**
  - Plan: `1..90`
  - Passed: **`90 / 90`**
  - Failed: **`0`**
  - Total TAP lines recorded: `91` (plan + 90 assertions)
- **Post-Test Residue Check:** `pgtap_installed: null`, `auth_users_count: 0`, `profiles_count: 0`, `courses_count: 0` (completely rolled back).

---

## 7. Staging Auth Configuration & QA Fixtures (IDs Only)

### Staging Authentication Configuration (`vqfppfcnwuwbrtrnqmkr` only)
- **Site URL:** `https://prodesk-capstone-educore-git-sprint-16-ai-polish-blackdevil14.vercel.app`
- **Redirect Allow-List (`uri_allow_list`):**
  - `https://prodesk-capstone-educore-git-sprint-16-ai-polish-blackdevil14.vercel.app`
  - `https://prodesk-capstone-educore-git-sprint-16-ai-polish-blackdevil14.vercel.app/**`
- **`mailer_autoconfirm`:** `false` (preserved default)
- **`disable_signup`:** `false` (preserved default)

### Preserved Staging QA Fixtures
- **QA Instructor User ID:** `a54684d1-69e5-436b-acae-1694656e5390`
  - Email: `staging-instructor-d2bf6fdc@educore.test`
  - Created server-side via `@supabase/supabase-js` Auth Admin API (`email_confirm: true`). Passed untrusted `user_metadata.role = "instructor"` to verify the signup trigger: confirmed `public.profiles.role` defaulted to `learner` before promotion.
  - Promoted solely this user ID to `instructor` via trusted admin DB session with `trg_prevent_self_role_escalation` remaining enabled (`tgenabled = 'O'`).
  - Credentials stored securely in Windows Credential Manager (`EduCore-Staging:qa_instructor`).
- **Draft Course ID:** `3eca7cdc-014e-4c7c-829d-f9b5830dae38` (created via Instructor Studio UI)
  - Title: `EduCore Staging QA — React Fundamentals`
  - Slug: `educore-staging-qa-react-fundamentals-6jj94`
  - Category: `Frontend Development` (exact option available in `course-form.tsx`, corresponding to requested `Frontend`)
  - Level: `beginner`
  - Status: `draft`
- **Lesson ID:** `fc49859b-9836-49df-8e58-a1bbaad39205` (created via Curriculum Manager UI `LessonModal`)
  - Title: `Understanding React State and Props`
  - Section: `React Fundamentals`
  - `preview_available`: `false`
  - Description length: `440` characters (within 30–4,000 char bound)
- **Temporary Unauthorized Learner (Cleaned Up After Test D):**
  - User ID `4cbb688d-bbd6-46d3-8733-bafc0e890fc2` was used exclusively for Test D cross-user authorization verification, then deleted from staging Auth (cascading its profile) and removed from Windows Credential Manager.

---

## 8. Vercel Preview Environment Configuration

Verified with `vercel env ls --project prodesk-capstone-educore --scope blackdevil14` (Vercel CLI `66.2.0`):

| Variable | Type | Environments (Git Branch) | Action |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `Config` | `Preview (sprint-16-ai-polish)` | **Added** staging URL override |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `Config` | `Preview (sprint-16-ai-polish)` | **Added** staging publishable key override |
| `GEMINI_API_KEY` | `Secret` | `Preview (sprint-16-ai-polish)` | **Preserved** untouched |
| `NEXT_PUBLIC_SUPABASE_URL` | `Secret` | `Production, Preview` | **Preserved** untouched |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `Secret` | `Production, Preview` | **Preserved** untouched |

- Staging `sb_secret_` / service-role key was **never** added to Vercel.
- `GEMINI_API_KEY` was **never** added to Production.

---

## 9. Preview Deployment URLs & Commits

### Initial Staging Verification Redeploy (Pre-Fix)
- **Deployment ID:** `dpl_DRjHrQaXWqn4cUXNFcwWEVWZR3sA`
- **URL:** `https://prodesk-capstone-educore-8a3bvaasa-blackdevil14.vercel.app`
- **Target / Branch / Commit:** `preview` / `sprint-16-ai-polish` / `3bb892be2e7e25981b7b43c7a127032c8fe1983a`
- **Status:** `READY` (`redeploy` of `dpl_3yTATPPdEn86Mh523o8ikb1FELuW`)
- **Finding:** Uncovered a real structured-output defect during live Gemini testing — see Section 10.

### Authorized Minimal Fix & Final Live Preview Deployment
- **Commit (pushed to `sprint-16-ai-polish` only, with explicit user authorization):** `ac5cba32ccd5af724ad1cae96a331b38a29d8a28` (`fix(educore): enforce structured responseJsonSchema for Gemini quiz output`)
- **Files Changed:** `src/services/quiz.service.ts` (added `QUIZ_RESPONSE_JSON_SCHEMA` via `responseJsonSchema` + explicit JSON object shape in `systemInstruction` and prompt), `tests/unit/quiz.test.mjs` (added unit test asserting schema config).
- **Local Verification:** `npm test` (`105 / 105` passed), `npm run typecheck` (`0` errors), `npm run lint` (`0` errors, `0` warnings).
- **Deployment ID:** `dpl_3ycE4JT638EUc3PvLgEpBEGvzSYz`
- **Deployment URL:** `https://prodesk-capstone-educore-bxojdwe99-blackdevil14.vercel.app`
- **Branch Alias:** `https://prodesk-capstone-educore-git-sprint-16-ai-polish-blackdevil14.vercel.app`
- **Target / Branch / Commit:** `preview` / `sprint-16-ai-polish` / `ac5cba32ccd5af724ad1cae96a331b38a29d8a28`
- **Status:** `READY`

---

## 10. Real Gemini Model Used & Blocker Resolved

- **Model:** `gemini-2.5-flash` (default in `src/services/quiz.service.ts`, verified in `vercel logs`)
- **SDK:** `@google/genai` `v3.6.1`
- **Diagnostics Observed on Pre-Fix Deployment (`dpl_DRjHrQaXWqn4cUXNFcwWEVWZR3sA`):**
  1. `07:09:26Z`: Transient Google provider **`503 UNAVAILABLE`** ("high demand") — sanitized cleanly to `"The AI quiz service is temporarily unavailable. Please try again shortly."` with zero secret leakage.
  2. `07:11:53Z`: Provider responded in `4.8s`, but failed Zod validation with:
     `Quiz schema validation failed: Invalid input: expected object, received array`
     Root cause: `generateContent` passed `responseMimeType: "application/json"` without `responseJsonSchema` or explicit object shape instructions, allowing `gemini-2.5-flash` to emit a bare top-level JSON array.
- **Resolution:** Added `QUIZ_RESPONSE_JSON_SCHEMA` to `config.responseJsonSchema` alongside explicit `{"questions":[...]}` schema instructions in commit `ac5cba32ccd5af724ad1cae96a331b38a29d8a28`.

---

## 11. Five-Question Validation Result (Live Gemini on `dpl_3ycE4JT638EUc3PvLgEpBEGvzSYz`)

- **Authenticated Workspace Path:** `/learn/3eca7cdc-014e-4c7c-829d-f9b5830dae38/fc49859b-9836-49df-8e58-a1bbaad39205`
- **Server Action Reached:** Yes (`POST` with `next-action` header; HTTP `200`, `1,406` bytes, `5,521 ms` end-to-end)
- **Payload Verification:** Sent only `[courseId, lessonId]` — no browser-supplied lesson text
- **Zod Schema Validation (`quizResponseSchema.safeParse`):** **PASS** (`0` issues)
- **Question Count:** **5**
- **Options Per Question:** `[4, 4, 4, 4, 4]`
- **Unique Options (Case-Insensitive):** **PASS**
- **Valid `correctAnswerIndex` Values (`0–3` integers):** `[1, 2, 1, 1, 1]` (**PASS**)
- **Non-Empty Factual Explanations:** **PASS** (`5 / 5`)
- **Sample Generated Question 1:** `"What term is used in React to organize user interfaces?"` (`["Functions", "Components", "Modules", "Elements"]`) — grounded strictly in the supplied lesson material.

---

## 12. Quiz Scoring & Retry Result

- **3 Correct + 2 Incorrect Submission:** Rendered `Score: 3 of 5 (60%)` — matched `calculateQuizScore` exactly.
- **Explanations Displayed:** `5 / 5` `Explanation:` blocks rendered post-submission.
- **Retry Answers (`retry-quiz-button`):** Cleared selections and disabled `Submit Quiz` button (`true`).
- **5 Correct Re-Submission:** Rendered `Score: 5 of 5 (100%)` with mastery message.
- **Visual Check:** Verified local scratch screenshot `live_quiz_scored_3of5.png` (outside repository; not committed) — high contrast on dark workspace surface, clear green/red correctness badges, zero console errors, zero page errors.

---

## 13. Cooldown & Recovery Result

- **Immediate Repeat Request (`Generate New Quiz`, 6.6 s after initial generation):**
  - **Rejected:** Yes (`153` bytes, HTTP `200` Server Action error payload).
  - **Message Shown:** `"Please wait 22 seconds before generating another practice quiz."`
  - **Provider Call Avoided:** Confirmed no second Gemini invocation occurred inside the cooldown window.
- **Prior Failure Cooldown Check (from pre-fix `503` run):** Also confirmed a follow-up request 22 s after a failed provider attempt returned `"Please wait 8 seconds before generating another practice quiz."`.
- **Cooldown Recovery (after waiting 26 s to pass 30 s mark):**
  - **Succeeded:** Yes (`6,010 ms`, `1,700` bytes).
  - **Zod Schema Validation (`quizResponseSchema.safeParse`):** **PASS**.

---

## 14. Authorization Tests

Executed via Playwright against `https://prodesk-capstone-educore-git-sprint-16-ai-polish-blackdevil14.vercel.app` using origin-scoped Vercel Protection header (which only bypasses Vercel SSO, never application auth):

| Scenario | Result | Observed Outcome |
|---|---|---|
| Unauthenticated page visit to `/learn/{courseId}/{lessonId}` | **PASS** | Redirected to `/login` |
| Unauthenticated direct Server Action POST (`maxRedirects: 0`) | **PASS** | HTTP `307` redirect to `/login?redirectTo=%2Flearn%2F...` |
| Unauthorized staging learner workspace visit | **PASS** | Blocked (`Lesson Not Found` / quiz panel hidden) |
| Unauthorized staging learner direct Server Action POST | **PASS** | Rejected: `"Course not found or access denied."` |
| Authenticated instructor with mismatched `courseId` | **PASS** | Rejected: `"Course not found or access denied."` |
| Authenticated instructor with mismatched `lessonId` | **PASS** | Rejected: `"Lesson not found in the specified course."` |
| Browser-supplied content injection (object instead of UUID) | **PASS** | Rejected: `"Invalid course or lesson identifier."` |

---

## 15. Credential Security & Zero-Write Verification

- **Scanned Assets:** `24` JavaScript chunks, `5` HTML responses, Server Action responses, cookies (`sb-vqfppfcnwuwbrtrnqmkr-auth-token`), `localStorage`, and `sessionStorage`.
- **Supabase Host Check:** Only `vqfppfcnwuwbrtrnqmkr.supabase.co` observed; zero occurrences of production ref `rbifxlnndafdwlpygefv`.
- **Secret / SDK Findings (`0`):**
  - No `AIza...` Gemini API key
  - No `GEMINI_API_KEY` env reference
  - No `GoogleGenAI` / `@google/genai` client bundle imports
  - No `sb_secret_` or `SUPABASE_SERVICE_ROLE_KEY`
  - No `/storage/v1/object/sign/` signed Storage URLs sent to Gemini
- **Console / Page Errors:** `0` / `0`.
- **Zero Database Writes From Quiz Generation/Scoring:** Confirmed `public` schema contains only the 5 approved tables, with `enrollments: 0` and `lesson_progress: 0` after all live quiz tests.

---

## 16. Production Isolation Confirmation

- **Production Supabase (`rbifxlnndafdwlpygefv`):** Zero schema changes, zero migrations applied, zero RLS/Storage policy edits, zero Auth config changes, zero test users or fixtures inserted.
- **Production Vercel (`dpl_5uPZ2n2ARtPpdGwHEs8RZGRK4oSf`):** Unchanged (`READY`, `target: "production"`, branch `main`, commit `f67388901ee11a31ced53a3811ea069bdd2c2e40`).
- **Production Env Vars:** Untouched; `GEMINI_API_KEY` remains Preview-only (`sprint-16-ai-polish`).
- **Git Branch Isolation:** All changes remain strictly on `sprint-16-ai-polish`; nothing merged to `main` and no Production deployment triggered.

---

## 17. Remaining Limitations

1. **In-Memory Cooldown Limiter:** Cooldown tracking is per serverless Node.js instance; under horizontal scaling across multiple instances, requests routed to distinct instances will not share cooldown state. (Production-grade distributed rate limiting would require Upstash Redis or equivalent.)
2. **Free-Tier Project Auto-Pause:** `EduCore-Staging` is on the Supabase Free plan and will auto-pause after 7 days of inactivity (manually resumable from the dashboard with no data loss).
3. **Free-Tier Storage Upload Cap:** While `lesson-media` configures `file_size_limit: 524288000` (500 MB) in SQL matching the approved migration, the Free organization enforces a platform cap of 50 MB per uploaded file (`storage.max_file_size`).
4. **Local Docker Unavailable for `supabase test db`:** `supabase test db --db-url` could not run `pg_prove` locally without Docker Desktop running; equivalent verification ran all 90 assertions verbatim inside a rolled-back transaction via the Supabase Management API.
5. **Vercel Deployment Protection Enabled on Preview:** Preview URLs remain protected by Vercel SSO (not disabled). Automated access uses `vercel curl` or an origin-scoped `x-vercel-trusted-oidc-idp-token` header.
6. **Production Release Pending Approval:** `main` remains on Sprint 15 commit `f67388901ee11a31ced53a3811ea069bdd2c2e40` without `GEMINI_API_KEY` or Sprint 16 code (`ac5cba3`).
