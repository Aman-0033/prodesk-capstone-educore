# EduCore — AI Architecture Prompt Log

This file records the AI prompts used to support product planning and frontend architecture. AI-generated recommendations are treated as proposals: scope, framework constraints, security, and implementation feasibility must be reviewed before adoption.

## Prompt 01 — Product scope and MVP definition

**Purpose:** Translate the RFP into a focused LMS product scope without introducing scope creep.

```text
Act as a senior product manager for an enterprise learning-management platform.
We are planning EduCore, an LMS capstone with a five-week delivery window.
The required modules are a learner dashboard, course catalog, lesson/video-player
experience, instructor portal for course asset uploads, and persistent progress
tracking. The engineering track is Advanced Frontend, and the framework must be
Next.js. Define the target users, core user journeys, P0 MVP requirements,
P1 enhancements, and explicit P2 exclusions. Keep the scope achievable for one
individual contributor. For every proposed feature, explain its user value,
dependencies, and delivery risk. Do not generate implementation code.
```

**Decision recorded:** MVP focuses on learner and instructor journeys. Payments, live classes, AI tutor, social/community features, and multi-tenant administration are deferred.

## Prompt 02 — Frontend technology and architecture decision

**Purpose:** Select a modern frontend architecture compatible with the mandatory Next.js constraint and an approved BaaS pathway.

```text
Act as a staff frontend architect. Propose an implementation architecture for
EduCore using Next.js App Router and TypeScript. The project is Frontend-track:
use a Backend-as-a-Service for authentication, persistence, and uploads; do not
introduce a custom Express backend. Evaluate Tailwind CSS, shadcn/ui, Zustand,
TanStack Query, form validation, Supabase, testing, and deployment choices.
Separate remote/server state from client UI state. Explain Server Component vs
Client Component boundaries, data-access abstractions, security boundaries,
trade-offs, and risks. Prefer a minimal stack that one developer can maintain.
Do not generate code.
```

**Decision recorded:** Next.js App Router, TypeScript, Tailwind, shadcn/ui, Zustand for UI state, TanStack Query for remote state, React Hook Form + Zod, Supabase Auth/PostgreSQL/Storage, Vitest/Testing Library/Playwright, and Vercel.

## Prompt 03 — State tree and mock API contract

**Purpose:** Prepare the required Frontend-track architecture deliverable.

```text
Act as a senior frontend systems designer. For EduCore, design a global state
ownership map and mock API contract list. Roles are Learner and Instructor.
Features include catalog search/filtering, learner dashboard, lesson player,
lesson completion/resume, instructor course drafts, lesson ordering, and asset
uploads. Use Zustand only for cross-route client UI state and TanStack Query for
remote data. Identify data that must not be duplicated in Zustand. Provide a
clear tree, endpoint method/path/purpose list, representative request/response
shapes, loading/error states, and optimistic-update cautions. The app will later
connect to Supabase through an adapter; mock endpoints are for frontend planning
and prototyping. Do not generate implementation code.
```

**Decision recorded:** State tree and mock REST-style endpoints are documented in `README.md`. Full schemas and fixture examples will be expanded in `docs/architecture/mock-api-contracts.md` during Phase 3.

## Prompt 04 — Learning experience UX requirements

**Purpose:** Convert the required learning workflow into screen-level interaction requirements for Figma.

```text
Act as a principal product designer specializing in premium SaaS and learning
products. Define the information architecture and interaction requirements
for EduCore's learner dashboard, course catalog/detail, and lesson player.
Prioritize clarity, progress visibility, content discovery, and low-distraction
learning. Specify the desktop and mobile behaviors, key components, empty/loading/
error states, keyboard interactions, and accessibility considerations. The
product should feel premium and editorial, not like a generic admin dashboard.
Use motion only when it clarifies state or feedback. Do not produce visual mockups
or implementation code; produce a Figma-ready screen specification.
```

**Decision recorded:** Design direction is content-first and learning-first. Detailed visual tokens and layouts will be decided in Phase 2 after screen specifications are reviewed.

## Prompt 05 — Instructor studio and upload workflow

**Purpose:** Keep course authoring within a realistic frontend MVP.

```text
Act as a senior UX architect for creator tools. Specify a focused instructor
studio for EduCore. Instructors must be able to create/edit course metadata,
add and reorder lessons, upload a cover image and lesson media, save drafts,
preview the learner experience, and publish/unpublish only their own courses.
Define the simplest safe workflow, required validation, upload progress/failure/
retry states, responsive behavior, and permission boundaries. Exclude video
transcoding, complex media processing, and advanced content review workflows.
Do not generate code.
```

**Decision recorded:** Asset uploads use Supabase Storage with explicit file validation and storage policies. The MVP does not include transcoding or adaptive bitrate delivery.

## Prompt 06 — Quality, accessibility, and performance review

**Purpose:** Establish measurable quality checks before implementation.

```text
Act as a frontend QA and accessibility lead. Review EduCore's planned MVP and
produce a test checklist for responsive behavior, keyboard navigation, screen
reader semantics, visible focus, form validation, reduced motion, loading/empty/
error states, and learner progress persistence. Include critical end-to-end
scenarios for Learner and Instructor roles. Include performance checks for
Next.js pages, media loading, image optimization, and Core Web Vitals. Identify
risks that could cause a capstone demo failure. Do not generate application code.
```

**Decision recorded:** The PRD defines WCAG 2.2 AA practices, responsive viewport targets, Core Web Vitals targets, and critical acceptance criteria.

## Prompt Governance

For future AI-assisted work:

1. Provide the relevant PRD section and current file/component context.
2. Ask the AI to state assumptions and identify missing requirements before proposing a change.
3. Require small, reviewable changes rather than a full project rewrite.
4. Require TypeScript-safe, accessible, responsive output and explicit loading/error/empty states.
5. Reject any feature that silently expands P0 scope.
6. Review security-sensitive decisions manually; client-side role checks are not authorization.
7. Record significant architecture decisions and update this prompt log when the project direction changes.

---

**Prompt log version:** 1.1 — Phase 1 planning + Sprint 14 implementation planning


## Prompt 07 — Sprint 14 walking skeleton implementation

**Purpose:** Translate the Sprint 14 assignment into a tightly scoped implementation prompt for Antigravity, prioritizing authentication and protected routing over feature development or visual polish.

```text
Act as a Staff Frontend Engineer and security-minded Next.js architect.
Inspect the existing EduCore repository and read README.md and Prompts.md before
changing anything. This is the Advanced Frontend track. Implement only the Sprint
14 walking skeleton: Next.js App Router routes /login, /register, and /dashboard;
Supabase email/password authentication; cookie-backed SSR session handling;
request-level optimistic redirects; server-side verified dashboard protection;
and Zustand synchronization of a safe user display identity containing id, name,
and email. Use the correct request-interception convention for the installed
Next.js version (proxy.ts in Next.js 16, middleware.ts in earlier versions). Use
Supabase's current @supabase/ssr guidance, verify identities with getClaims() or
getUser(), never use getSession() alone for server authorization, never store
passwords or tokens in Zustand/localStorage, and handle email-confirmation-required
sign-up outcomes honestly. Keep UI styling intentionally simple and accessible;
do not implement the catalog, player, instructor studio, progress, payments, AI,
or decorative 3D/animation yet. Preserve working files, add an .env.example with
placeholders only, run lint/typecheck/build/tests, and report actual results and
all manual Supabase/Vercel setup steps.
```

**Decision recorded:** Sprint 14 is narrowed to authentication and routing because this is the explicit delivery gate in the second assignment. The full LMS feature set remains in the PRD but is sequenced after the walking skeleton. Canonical routes are `/login`, `/register`, and `/dashboard`. Supabase Auth cookies remain the session source of truth; Zustand mirrors only a safe user identity for UI hydration.

**Implementation prompt artifact:** `Sprint14-Antigravity-Prompt.md`.

## Prompt 08 — Supabase/Next.js security review

**Purpose:** Validate the current SSR integration and route protection against official framework/provider guidance before shipping.

```text
Review EduCore's Sprint 14 auth implementation against the currently installed
Next.js and Supabase package versions and their current official documentation.
Check cookie-based SSR session handling, proxy.ts versus middleware.ts naming,
refresh behavior, server-side claim verification, sign-up email-confirmation
behavior, cache headers/session isolation, logout cleanup, route redirects, and
Vercel environment configuration. Identify any use of unverified getSession()
for authorization, client-only route guards, localStorage token storage, exposed
service-role keys, or claims that are not checked near protected data. Report
findings by severity and fix only confirmed issues without unrelated refactoring.
```

**Decision recorded:** Use the current Supabase SSR package guidance; the request interceptor is an early redirect/session-refresh layer, not the only access-control boundary. Use `getClaims()` for verified identity checks (or `getUser()` when an up-to-date user record is needed). Follow the installed Next.js version's file convention.

## Prompt 09 — Sprint 14 Walking Skeleton Delivery Decisions

**Purpose:** Document the final architecture, file conventions, security layers, and test results delivered for the Sprint 14 walking skeleton.

```text
Record the implementation decisions for Sprint 14: Next.js version 16.4.6, proxy.ts
convention, layered route protection with server-side claim verification, Zustand safe
identity hydration, cookie-backed Supabase SSR, and test verification suite.
```

**Decisions recorded:**
1. **Next.js Version & Proxy Convention:** Confirmed Next.js 16.4.6 installed. Adopted `src/proxy.ts` exporting `proxy` (Node.js runtime) for network-boundary session refreshing and optimistic route redirection.
2. **Canonical Routes:** Created App Router routes:
   - `src/app/(auth)/login/page.tsx` (`/login`)
   - `src/app/(auth)/register/page.tsx` (`/register`)
   - `src/app/(protected)/dashboard/page.tsx` (`/dashboard`)
   - `src/app/page.tsx` (`/` redirect)
3. **Layered Route Protection:**
   - Layer 1: `src/proxy.ts` executes early cookie session refresh and optimistic redirects.
   - Layer 2: `src/lib/auth/server-auth.ts` -> `requireAuthUser()` executes independent server-side identity verification via `auth.getClaims()` / `auth.getUser()`, calling Next.js `redirect('/login')` if unauthenticated.
   - Layer 3: Supabase Row Level Security (RLS) reserved for data sources in future sprints.
4. **Zustand Auth Store:**
   - In-memory UI mirror in `src/stores/auth-store.ts` storing strictly `{ id, name, email }` and `status`.
   - Hydrated cleanly via `<AuthSync initialUser={user} />` on client mount.
   - Absolutely no JWT tokens, passwords, refresh tokens, or localStorage persistence.
5. **Form Validation:** React Hook Form + Zod (`loginSchema`, `registerSchema`) with field-level errors and accessible HTML attributes.
6. **Verification & Testing:**
   - ESLint: 0 errors, 0 warnings.
   - TypeScript (`tsc --noEmit`): 0 errors.
   - Next.js Production Build: Success with static `/login`, `/register` and dynamic server-rendered `/dashboard`, `/`.
   - Node test runner (`npm test`): 10/10 unit & security tests passed.
   - Playwright E2E (`npm run test:e2e`): 5/5 route protection & form validation journeys passed.

---

## Prompt 10 — Sprint 15 Stage 1: Database Architecture, Supabase Schema & Security Foundation

**Purpose:** Prepare the complete relational database architecture, Row Level Security (RLS) enforcement, Supabase Storage buckets, and frontend data contracts for EduCore LMS.

```text
Act as a Principal Database Architect and Security Engineer.
Prepare the complete database and security foundation for Sprint 15 of EduCore LMS.
Stack: Next.js 16 (App Router), React 19, TypeScript, Supabase Auth/SSR, Zustand, Tailwind CSS, Zod, React Hook Form.
Design a 5-table relational PostgreSQL schema:
1. profiles (id UUID PK references auth.users, full_name, role 'learner'|'instructor' default 'learner', avatar_url, timestamps)
2. courses (id UUID PK, instructor_id FK, title, slug UK, description, category, level, cover_image_path, estimated_duration_minutes, status 'draft'|'published', timestamps)
3. lessons (id UUID PK, course_id FK, title, description, section_title, position, duration_seconds, media_path, preview_available, timestamps)
4. enrollments (id UUID PK, learner_id FK, course_id FK, enrolled_at, last_viewed_lesson_id FK, UNIQUE(learner_id, course_id))
5. lesson_progress (id UUID PK, learner_id FK, lesson_id FK, completed_at, last_position_seconds, updated_at, UNIQUE(learner_id, lesson_id))

Requirements:
- Enable RLS on all 5 tables with individual SELECT, INSERT, UPDATE, DELETE policies.
- Default every new user to 'learner'; block self-role escalation via database trigger.
- Stable lesson reordering with deferrable position constraint.
- Protect instructor deletion with ON DELETE RESTRICT to preserve enrolled learner content.
- Prepare two storage buckets: course-covers (public, 5MB) and lesson-media (private, 500MB) with storage.objects RLS policies.
- Create non-destructive SQL migration in supabase/migrations/ and documentation in docs/sprint-15-database-schema.md.
- Provide frontend data architecture recommendations (TanStack Query, feature folder structure, types) without duplicating DB records in Zustand.
- Strictly adhere to stop conditions: do not auto-apply migrations to live DB, do not print credentials, do not deploy or push to GitHub.
```

**Decisions recorded:**
1. **Database Schema:** 5 primary tables specified with strict typing, check constraints, foreign keys, and indexes. Deletion of instructor courses uses `ON DELETE RESTRICT` to protect learner records; lessons and enrollments cascade cleanly with course deletion.
2. **Lesson Reordering:** Implemented `CONSTRAINT uq_course_lesson_position UNIQUE (course_id, position) DEFERRABLE INITIALLY DEFERRED` to enable atomic multi-lesson position swaps.
3. **Role Security:** Automated user profile creation with `handle_new_user()` trigger defaulting to `role = 'learner'`. Enforced `prevent_self_role_escalation()` trigger raising database exceptions if an authenticated user attempts to update their own role.
4. **Row Level Security (RLS):** Enabled on all 5 tables with granular policies. Published courses are public; drafts are private to author. Lessons accessible only by instructor, previewers, or enrolled learners. Learners can only enroll as themselves in published courses and can only modify their own progress.
5. **Supabase Storage:** Configured `course-covers` (public read, instructor write) and `lesson-media` (private read for instructor/enrolled/preview, instructor write) with storage RLS policies.
6. **Frontend Data Architecture:** Defined TypeScript schema in `src/types/database.ts`. Identified `@tanstack/react-query` as the server-state management library for Stage 2, preserving Zustand purely for client UI state. Outlined feature-oriented architecture (`src/features/{catalog,courses,learning,progress,instructor-studio}`).
7. **Execution Artifacts:** Migration saved to `supabase/migrations/20261123145000_create_educore_schema.sql`, documentation in `docs/sprint-15-database-schema.md`, and pgTAP test suite in `supabase/tests/database/01_schema_and_rls.test.sql`. Live migration deferred pending team approval.

---

## Prompt 11 — Sprint 15 Stage 1.7: Existing User Profile Backfill Migration

**Purpose:** Implement an additive, follow-up migration that provisions missing profile records for Supabase Auth users who registered prior to the creation of the profiles table, while preserving the verified original schema migration untouched.

```text
# EduCore Sprint 15 — Stage 1.7
# Existing User Profile Backfill Migration

We have decided to preserve the existing verified migration and implement profile backfill through a separate follow-up migration.

Project:
EduCore LMS

Supabase project:
rbifxlnndafdwlpygefv

Existing migration:
20261123145000_create_educore_schema.sql

Create a new additive migration:
npx supabase migration new backfill_existing_auth_profiles
Verify timestamp is later than 20261123145000.

Implement profile backfill with:
- Missing profiles created for all pre-existing auth users.
- Role always defaults to learner; untrusted metadata never grants instructor privileges.
- Existing profile records never overwritten (ON CONFLICT (id) DO NOTHING).
- Migration safe and idempotent.
- Automatic signup trigger preserved.
- Local testing with disposable fixtures simulating pre-existing orphaned auth users.
- pgTAP tests covering backfill and idempotency.
- Validation suite and remote dry-run.
```

**Decisions recorded:**
1. **Additive Follow-up Migration:** Preserved `20261123145000_create_educore_schema.sql` completely unchanged. Created `supabase/migrations/20261123150000_backfill_existing_auth_profiles.sql` with timestamp strictly later than the original.
2. **Defensive SQL Logic:**
   - Populates `public.profiles` (`id`, `full_name`, `role`, `avatar_url`) from `auth.users`.
   - Hardcodes `role = 'learner'` to prevent privilege escalation from untrusted client metadata.
   - Trims whitespace (`pg_catalog.btrim`) and resolves `full_name` cascade: `full_name` -> `name` -> email username prefix -> default `'Learner'`.
   - Trims and converts whitespace-only avatar URLs to `NULL`.
   - `ON CONFLICT (id) DO NOTHING` prevents overwriting pre-existing profiles and ensures repeatable idempotency.
3. **Local Testing & Verification:**
   - Applied `20261123150000_backfill_existing_auth_profiles.sql` to local database via `npx supabase migration up --local`.
   - Tested against disposable local test fixtures simulating orphaned auth users created prior to the profiles table.
   - Verified that orphaned users receive profiles, names and avatar URLs are sanitized, role is strictly `'learner'`, existing profiles remain untouched, and repeated execution produces no duplicate profiles.
4. **pgTAP Test Suite Expansion:** Added Scenario J (11 assertions) to `supabase/tests/database/01_schema_and_rls.test.sql`. All 79 original security assertions remain intact; full suite now executes 90 planned assertions (100% passing).
5. **Documentation & Validation:** Updated `docs/sprint-15-database-schema.md` and `Prompts.md`. Verified full test suite (`npm test`, `npm run typecheck`, `npm run lint`, `npm run test:e2e`, `npx supabase test db`, and remote dry-run `npx supabase db push --dry-run --remote`).

---

## Prompt 12 — Sprint 15 Stage 2: TanStack Query and Data Access Layer

**Purpose:** Implement TanStack Query as EduCore's remote server-state management layer and establish a clean, reusable, type-safe data access architecture.

```text
Act as a Principal Frontend Systems Architect.
Implement TanStack Query as EduCore's remote server-state management layer.
Stack: Next.js 16 App Router, React 19, TypeScript, Supabase Auth/PostgreSQL, @supabase/ssr, Zustand, Tailwind CSS, Zod.
Core Requirements:
1. Install @tanstack/react-query and @tanstack/react-query-devtools.
2. Configure QueryClient safely inside component state in a dedicated QueryProvider client component. Keep RootLayout as a Server Component. Avoid global QueryClient on server.
3. Configure sensible defaults (staleTime 1m, gcTime 5m, disabled window focus refetch, suppressed retries on auth/401/403/RLS errors).
4. Implement strict cache isolation: wipe cached queries on sign-out and account transition via supabase.auth.onAuthStateChange.
5. Create centralized query key factory covering profiles, courses, lessons, enrollments, and lesson_progress. Include user IDs in private keys; separate public catalog from private instructor/learner queries.
6. Build typed service modules with Zod input validation and explicit column selection. Respect DB schema constraints and defensive triggers (no client-side profile deletion, courses created as draft, immutable foreign keys).
7. Create reusable React Query hooks (useQuery and useMutation) with auth gating (enabled flag) and targeted invalidations.
8. Validate with unit tests, TypeScript typecheck, ESLint, Playwright E2E, and production build.
```

**Decisions recorded:**
1. **QueryClient & Provider Lifecycle:** Implemented `src/components/providers/query-provider.tsx` with component state initialization (`React.useState(() => createQueryClient())`). Keeps `src/app/layout.tsx` as a pure Server Component. Devtools conditionally mounted for development mode.
2. **Auth & Cache Isolation:** Subscribed to Supabase auth events in `QueryProvider`. Automatic `queryClient.clear()` on `SIGNED_OUT`, user switch, or manual sign-out, eliminating cross-session cache leaks.
3. **Query Key Architecture:** Centralized in `src/lib/query-keys.ts` following TkDodo factory pattern. User-scoped for private data; segregated catalog queries from instructor drafts.
4. **Data Access Services:** Created `src/services/` (`profile.service.ts`, `course.service.ts`, `lesson.service.ts`, `enrollment.service.ts`, `progress.service.ts`) using derived schema types and Zod schemas (`src/lib/validation/`). Dependency-injected client parameter enables 100% mocked testing.
5. **Reusable Hooks:** Created `src/hooks/` (`use-profile.ts`, `use-courses.ts`, `use-lessons.ts`, `use-enrollments.ts`, `use-lesson-progress.ts`) with auth gating (`enabled: Boolean(userId)`) and selective invalidation.
6. **Verification & Testing:**
   - Unit test suite expanded from 10 to 34 tests (34/34 passing, 100%).
   - TypeScript (`tsc --noEmit`): 0 errors.
   - ESLint: 0 errors, 0 warnings.
   - Playwright E2E: 5/5 route protection and form verification tests passing.
   - Next.js Production Build: Successfully compiled and generated production bundles.

---

## Prompt 13 — Sprint 16 Phase 5: AI Injection & UX Polish (Track A — Frontend Specialist)

**Purpose:** Deliver mobile responsiveness (P0), server-secure EduCore AI Practice Quiz Generator via `@google/genai` (P1), and UX polish with `sonner` toasts, skeletons, and branded empty states (P2).

```text
Act as a Principal Frontend Engineer specializing in Next.js, React, TypeScript, responsive design, and secure AI integrations.
Project: EduCore Enterprise LMS.
Current production release commit: f673889.
Work branch: sprint-16-ai-polish.
Strict code freeze in effect:
- No new macro-features or product modules.
- No new database tables, migrations, or production RLS changes.
- No client-side Gemini API keys (NEXT_PUBLIC_GEMINI_API_KEY is strictly forbidden).
- No automated commits, pushes, or deployments without explicit user approval.

Core Deliverables:
1. Phase 1 — Mobile Responsiveness (P0):
   - Comprehensive audit across 320px, 360px, 393px, 430px, 768px, 1024px, 1440px.
   - Accessible mobile hamburger navigation in MainHeader and InstructorHeader (aria-expanded, aria-controls, Escape key, role-aware, body scroll clip).
   - Responsive curriculum drawer in LearningWorkspace with backdrop overlay.
   - Modal dialog max-height clamp and overflow-y scroll for mobile viewports.
   - Overflow-x isolation on data tables, KPI grids, and charts.
2. Phase 2 — AI Injection (P1):
   - EduCore AI Practice Quiz Generator in Learning Workspace.
   - Official Google Gen AI SDK (@google/genai) executing exclusively on the server.
   - Next.js Server Action with Zod input validation, authenticated session checks, enrollment/ownership authorization.
   - Content resolution from database only; text bounded to 4000 characters; system instruction enforcing strict factual adherence.
   - 30-second in-memory cooldown per user.
   - Structured JSON generation (exactly 5 multiple choice questions, 4 options, correctAnswerIndex 0..3, explanation) validated via Zod before client return.
   - Ephemeral client-only memory state (no database tables or progress mutations).
3. Phase 3 — UX Polish (P2):
   - Sonner toasts across all mutation flows (course/lesson CRUD, cover uploader, enrollments, progress, quiz).
   - Tailwind pulse loading skeletons for async states.
   - Branded empty states across course catalog, dashboards, and analytics.
4. Testing & Verification:
   - Comprehensive unit tests (13 tests in quiz.test.mjs covering schemas, parsing, cooldown, scoring, security bounds).
   - Playwright E2E tests covering hamburger menu, viewports, empty states, and practice quiz flow.
   - Full suite passing: tsc --noEmit, eslint, node --test, next build, playwright test.
```

**Decisions recorded:**
1. **Mobile Navigation & Viewport Hardening:**
   - Upgraded `MainHeader` and `InstructorHeader` with mobile hamburger toggles, keyboard accessibility (Escape key dismiss), proper ARIA semantics (`aria-expanded`, `aria-controls`), and backdrop dismiss.
   - In `LearningWorkspace`, replaced fixed desktop sidebar with a responsive mobile drawer (overlay backdrop, close button, active lesson auto-dismiss) while preserving the persistent desktop view at `lg:` breakpoints.
   - Updated `src/components/ui/modal.tsx` with dynamic viewport bounding (`max-h-[calc(100dvh-2rem)] flex flex-col`) and scrollable content containers (`overflow-y-auto`) to guarantee zero overflow on 320px/360px devices.
   - Hardened `globals.css` with `overflow-x: clip` to eradicate inadvertent horizontal page scrolling.
2. **AI Practice Quiz Architecture:**
   - Created server-side AI service `src/services/quiz.service.ts` leveraging the official `@google/genai` SDK with `GEMINI_API_KEY`. API key is never exposed to browser bundles or client components.
   - Created `src/app/(protected)/learn/actions.ts` Server Action verifying authenticated user identity via Supabase server client before resolving course ownership or active enrollment.
   - Lesson educational context is queried directly from Supabase textual fields (`course.title`, `lesson.section_title`, `lesson.title`, `lesson.description`), rejecting non-textual or private storage paths.
   - Implemented strict text bounding (rejecting <30 chars, capping at 4,000 characters) to prevent token exhaustion.
   - Implemented a 30-second in-memory server cooldown per user to prevent rapid repeated generation.
   - Enforced structured JSON output with `responseMimeType: "application/json"` and validated responses through `quizResponseSchema` (Zod) verifying exactly 5 questions and 4 options per question.
   - Kept quiz answers and score calculations in ephemeral React state (`src/components/learning/ai-practice-quiz.tsx`), preserving database freeze constraints.
3. **Toast Notifications & Feedback:**
   - Integrated `sonner` via `Toaster` provider in `QueryProvider`.
   - Replaced all mutation callbacks in `use-courses.ts`, `use-lessons.ts`, `use-enrollments.ts`, `learning-workspace.tsx`, and `cover-uploader.tsx` with branded rich toasts.
4. **Test Suite & Verification:**
   - Unit tests (`tests/unit/quiz.test.mjs`): 24/24 passing (104/104 total project unit tests passing).
   - Playwright E2E tests: 47/47 passing across all 5 suites (hamburger interactions, 320px–1440px viewports, empty states, analytics, CRUD, and practice quiz flow).
   - Typecheck (`tsc --noEmit`): 0 errors. Lint (`eslint`): 0 errors, 0 warnings. Turbopack Build: successful.

---

## Prompt 14 — Sprint 16 Final QA, Visual Inspection & Bug-Fix Audit

**Purpose:** Audit Sprint 16 against every Track A requirement, catch subtle runtime/visual/accessibility bugs across real mobile and laptop screenshots, and prepare the branch for release.

```text
Audit the entire EduCore Sprint 16 implementation on branch sprint-16-ai-polish
against Track A requirements under the strict code freeze:
1. Verify mobile responsiveness across 320px, 393px (iPhone 14 Pro), 768px, 1024px, and 1440px
   with Playwright overflow checks and screenshot inspection.
2. Verify server-side AI quiz security, strict Zod validation, cooldown reservation,
   error sanitization, and client/server boundaries.
3. Check toast coverage, loading states/skeletons, and branded empty states.
4. Fix any confirmed runtime, contrast, wrapping, or accessibility defects without
   introducing new routes, macro-features, or database changes.
5. Verify typecheck, lint, unit tests, production build, and Playwright E2E,
   and report exact git/Vercel release prerequisites.
```

**Decisions & Fixes Recorded:**
1. **Runtime Fix (`learning-workspace.tsx`):** Fixed infinite bookmark `PATCH` loop caused by unstable `updateBookmarkMutation` object in `useEffect` dependencies by using stable `mutate` guarded by a per-`(enrollmentId, lessonId)` ref.
2. **Dark-Surface Contrast Fix (`learning-workspace.tsx`, `ai-practice-quiz.tsx`):** Fixed invisible dark-text-on-dark-background `outline` buttons (e.g., `"Mark as Incomplete"`) under light OS color schemes.
3. **Visual & Layout Polish (`instructor-analytics-dashboard.tsx`, `instructor-header.tsx`, `auth/layout.tsx`, `course-catalog-view.tsx`, dialogs/forms):** Fixed literal JSX string in analytics tooltip `title`, improved KPI grid (`grid-cols-2 sm:grid-cols-4`), balanced mobile date-filter pills (2×2), shifted instructor desktop nav to `lg:` and email badge to `xl:` with `whitespace-nowrap shrink-0` to eliminate 1024px wrapping/clipping, removed duplicate mobile sub-nav strip, added `px-4` mobile padding on auth pages, replaced stale Sprint 14/15 copy, added layout-preserving quiz skeleton loaders and `"Unanswered"` badge state, and ensured action bars wrap cleanly at 320px.
4. **Accessibility & Toast Coverage (`main-header.tsx`, `instructor-header.tsx`, `learning-workspace.tsx`, `modal.tsx`, `use-lessons.ts`, `use-enrollments.ts`, `cover-uploader.tsx`):** Added Escape focus restoration, pathname-based drawer auto-close, `aria-labelledby`/`aria-expanded`/`aria-controls`/`role="dialog"`, and toast feedback for lesson reorder, unenrollment, cover validation errors, and sign-out failures.
5. **Release Blockers Flagged:** Confirmed `main` and Vercel production are still on Sprint 15 (`f673889`), and `GEMINI_API_KEY` is currently configured only in Vercel `Preview (sprint-16-ai-polish)` — merging to `main` and adding `GEMINI_API_KEY` to Vercel Production remain approval-gated release steps.

---

## Prompt 15 — Sprint 16 Staging Provisioning, Live Gemini Verification & PR Preparation

**Purpose:** Provision an isolated free-tier Supabase staging project, connect Vercel Preview (`sprint-16-ai-polish`) to staging without touching Production, run live Gemini (`gemini-2.5-flash`) end-to-end verification, fix any verified live blocker minimally, synchronize documentation, and open the Sprint 16 Pull Request targeting `main`.

```text
Provision hosted EduCore-Staging Supabase project (free tier only, $0/mo, no paid addons)
in ap-northeast-2 under org tfbrcvkobmyegzzdqnez. Apply the two approved Sprint 15
migrations verbatim, verify RLS/triggers/buckets/grants and execute the 90-assertion
pgTAP suite safely against staging. Configure branch-specific Vercel Preview overrides
for sprint-16-ai-polish while keeping Production (rbifxlnndafdwlpygefv / main f673889)
completely untouched. Run live Gemini 2.5 Flash quiz generation, scoring, retry, cooldown,
recovery, authorization, and client credential security verification via Playwright.
Document results in docs/sprint-16-staging-and-live-gemini-report.md, synchronize
docs/sprint-16-ai-polish.md, README.md, Prompts.md, and package.json metadata,
re-run the full local verification suite, and open the PR from sprint-16-ai-polish
into main without merging.
```

**Decisions & Outcomes Recorded:**
1. **Isolated Staging (`vqfppfcnwuwbrtrnqmkr`):** Provisioned `EduCore-Staging` on the Supabase Free plan (2/2 active projects, 0 paid addons, PostgreSQL `17.12.0.012`), applied `20261123145000_create_educore_schema.sql` and `20261123150000_backfill_existing_auth_profiles.sql` via the IPv4 session pooler (`aws-1-ap-northeast-2.pooler.supabase.com:5432`), verified all 5 RLS-enabled tables, 21 policies, 9 `_internal` helpers, 12 triggers, 2 storage buckets (`lesson-media` private), and 8 storage policies, and ran all 90 assertions from `01_schema_and_rls.test.sql` inside a rolled-back transaction (**90/90 passed**, zero residue).
2. **Vercel Preview Overrides & QA Fixtures:** Added `Config` overrides for `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` scoped strictly to `Preview (sprint-16-ai-polish)`. Stored staging DB and QA instructor credentials exclusively in Windows Credential Manager. Created staging instructor `a54684d1-69e5-436b-acae-1694656e5390`, draft course `3eca7cdc-014e-4c7c-829d-f9b5830dae38`, and lesson `fc49859b-9836-49df-8e58-a1bbaad39205` via the actual UI; deleted the temporary unauthorized learner account after Test D.
3. **Minimal Live Blocker Fix (`ac5cba32ccd5af724ad1cae96a331b38a29d8a28`):** Live testing on `dpl_DRjHrQaXWqn4cUXNFcwWEVWZR3sA` caught a transient Google `503 UNAVAILABLE` (sanitized & cooldown-throttled) followed by `Invalid input: expected object, received array` because `generateContent` lacked `responseJsonSchema`. Added `QUIZ_RESPONSE_JSON_SCHEMA` and explicit `{ "questions": [...] }` instructions to `src/services/quiz.service.ts` plus unit coverage in `tests/unit/quiz.test.mjs`.
4. **Live Gemini Verification (`dpl_3ycE4JT638EUc3PvLgEpBEGvzSYz`, `READY`):** Verified real `gemini-2.5-flash` 5-question generation passing `quizResponseSchema` (`5.52s`), `3/5 (60%)` and `5/5 (100%)` scoring, retry reset, 30s cooldown rejection (`"Please wait 22 seconds..."`) and recovery (`6.01s`), authorization rejections (`307` unauth redirect, unauthorized learner, ID mismatch, object injection), zero unexpected DB writes, and zero secret/SDK leaks across 24 JS chunks, 5 HTML pages, cookies, and browser storage.
5. **Documentation & PR Preparation:** Added `docs/sprint-16-staging-and-live-gemini-report.md`, synchronized `docs/sprint-16-ai-polish.md`, `README.md`, `Prompts.md`, and `package.json` description metadata, and prepared the PR targeting `main` (stop before merging; Production remains on Sprint 15 commit `f67388901ee11a31ced53a3811ea069bdd2c2e40`).


