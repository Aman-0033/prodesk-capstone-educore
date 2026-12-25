# EduCore — Sprint 16 Phase 5: AI Injection & UX Polish Documentation

## 1. Executive Summary & Scope

**Project:** EduCore Enterprise Learning Management System (LMS)  
**Track:** Track A — Frontend Specialist  
**Sprint:** Sprint 16, Phase 5: AI Injection & UX Polish  
**Base Release Commit:** `f673889`  
**Active Working Branch:** `sprint-16-ai-polish`  
**Production URL:** https://prodesk-capstone-educore-flame.vercel.app  
**Repository:** https://github.com/Aman-0033/prodesk-capstone-educore  

### Objectives Achieved
1. **Phase 1 — Mobile Responsiveness (P0):**
   - Conducted a rigorous responsive audit across 7 target viewports (320px, 360px, 393px, 430px, 768px, 1024px, 1440px).
   - Engineered accessible mobile hamburger navigation into `MainHeader` and `InstructorHeader` featuring keyboard navigation, Escape-key dismiss, backdrop clicks, auto-close on link navigation, and role-aware navigation.
   - Converted the desktop-only `LearningWorkspace` sidebar into a responsive mobile drawer with backdrop overlay.
   - Bounded modal dialogs with `max-h-[calc(100dvh-2rem)]` and vertical scrolling to eliminate mobile viewport overflow.
   - Hardened global CSS (`overflow-x: clip`) and table/chart containers (`overflow-x: auto`) against horizontal page blowout.

2. **Phase 2 — AI Injection (P1):**
   - Implemented the **EduCore AI Practice Quiz Generator** inside the existing Learning Workspace.
   - Integrated the official Google Gen AI JavaScript SDK (`@google/genai` v3.6.1) executing strictly on the server.
   - Built a secure Next.js Server Action (`generatePracticeQuizAction`) enforcing authentication via Supabase SSR, course ownership or active enrollment verification, and public preview checks.
   - Enforced server-side educational content bounding (30 to 4,000 characters) extracted solely from authorized text fields (`course.title`, `lesson.section_title`, `lesson.title`, `lesson.description`).
   - Implemented a 30-second in-memory server cooldown per user to defend against API exhaustion.
   - Enforced structured JSON output (`responseMimeType: "application/json"`) validated with Zod (`quizResponseSchema`) ensuring exactly 5 multiple-choice questions, 4 options each, integer `correctAnswerIndex` (0–3), and non-empty explanations.
   - Retained quiz state in ephemeral React client memory only (zero database schema modifications, zero Supabase writes, zero progress mutations).

3. **Phase 3 — UX Polish (P2):**
   - Replaced browser alerts across all mutation flows with rich, branded toasts via `sonner`.
   - Added pulsing Tailwind loading skeletons for course catalog cards, learning workspace streams, and analytics KPIs.
   - Designed branded empty states with clear calls-to-action (CTAs) for catalog searches, learner dashboard enrollments, progress analytics, instructor course listings, and instructor analytics.

4. **Strict Code Freeze Adherence:**
   - 0 new macro-features or product modules.
   - 0 new database tables or columns.
   - 0 Supabase migrations or schema alterations.
   - 0 RLS policy changes.
   - 0 client-side AI secrets (`NEXT_PUBLIC_GEMINI_API_KEY` was never introduced).
   - 0 unapproved git commits, pushes, or production deployments.

---

## 2. Responsive UI Audit & Mobile Breakpoints

Every screen of EduCore was tested and hardened across the 7 mandatory device categories:

| Device Category | Viewport Width | Viewport Height | Primary Layout Adaptations | Status |
|---|---:|---:|---|:---:|
| **Small mobile** | 320px | 568px | Compact typography, stacked header actions, 1-col grids, responsive drawer sidebar, wrapped KPI cards | Verified |
| **Standard mobile** | 360px | 640px | 1-col catalog cards, full-width modal dialogs, wrapped breadcrumbs | Verified |
| **iPhone 14 Pro** | 393px | 852px | Hamburger menu active, thumb-accessible quiz option buttons, auto-scrolling modal | Verified |
| **Large mobile** | 430px | 932px | Filter bar stacking, clean button layouts | Verified |
| **Tablet** | 768px | 1024px | 2-col course grid, compact table layout with horizontal scroll containers | Verified |
| **Laptop** | 1024px | 768px | 3-col course grid, persistent desktop navigation, side-by-side curriculum sidebar | Verified |
| **Desktop** | 1440px | 900px | Max-width centered containers (`max-w-7xl`), multi-column analytics dashboards | Verified |

### Audited Screens & Verified Fixes
- **Public Screens (Homepage, `/courses`, `/courses/[slug]`, `/login`, `/register`):**
  - Search and filter controls stack gracefully into a clean mobile column on viewports `<768px`.
  - Course cards fit within container bounds without horizontal scrollbar trigger.
  - Auth forms maintain proper padding and accessible input touch targets (minimum 44px height).
- **Learner Screens (`/dashboard`, `/learn/[courseId]/[lessonId]`):**
  - Learning Workspace: Embedded curriculum sidebar transforms into an off-canvas responsive drawer on `<1024px` with a dimmed backdrop overlay (`z-40`) and close button (`X`).
  - Video Player: Video container retains fixed 16:9 aspect ratio (`aspect-video`) scaling fluidly without clipping.
  - Action Controls: "Practice Quiz" and "Mark as Complete / Incomplete" buttons flex-wrap naturally without text collision.
- **Instructor Studio (`/instructor`, `/instructor/courses`, `/instructor/courses/[id]/edit`, `/instructor/courses/[id]/curriculum`, `/instructor/analytics`):**
  - Course creation & edit forms: Single-column inputs on `<768px` with clean vertical spacing.
  - Course deletion modal: Constrained with `max-h-[calc(100dvh-2rem)] flex flex-col` and scrollable body to ensure the "Delete Course" and "Cancel" buttons remain accessible on 320px screens.
  - Analytics & Data Tables: Wrapped in `overflow-x-auto` to isolate horizontal scroll to table boundaries without expanding viewport width.
  - Recharts: Wrapped with `ResponsiveContainer` and adjusted label density to prevent clipping.

---

## 3. Accessible Mobile Hamburger Navigation

Both public/learner navigation (`MainHeader`) and studio navigation (`InstructorHeader`) now incorporate fully accessible mobile hamburger menus.

### Implementation Details:
- **Component Locations:**
  - `src/components/navigation/main-header.tsx`
  - `src/components/instructor/instructor-header.tsx`
- **ARIA & Accessibility Standards:**
  - Button element with explicit `aria-expanded={isMobileMenuOpen}` and `aria-controls="mobile-navigation-menu"`.
  - Accessible labels: `aria-label={isMobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}`.
  - `role="dialog"` and `aria-modal="true"` on the expanded drawer panel.
  - Keyboard listener captures `Escape` key and closes the drawer immediately.
  - Fixed backdrop overlay (`bg-black/50 backdrop-blur-xs`) closes the drawer on background click.
  - All navigation links include an `onClick={() => setIsMobileMenuOpen(false)}` handler to prevent stale open menus after route transitions.
  - Body horizontal scroll is locked at the layout level (`overflow-x: clip` in `globals.css`).
  - Role-aware links: Renders "Catalog", "Dashboard", and user email + "Sign out" for learners; "Studio Overview", "Courses", "Analytics", "New Course", and "Learner View" for instructors.

---

## 4. AI Practice Quiz Generator Architecture

### Component Hierarchy & Interaction Flow

```mermaid
sequenceDiagram
    autonumber
    actor Learner as Learner (Browser)
    participant UI as AiPracticeQuiz Component
    participant SA as Server Action (learn/actions.ts)
    participant Svc as Quiz Service (quiz.service.ts)
    participant DB as Supabase PostgreSQL
    participant AI as Gemini 2.5 Flash (@google/genai)

    Learner->>UI: Clicks "Generate Practice Quiz"
    UI->>UI: Sets status = 'generating', starts timer
    UI->>SA: generatePracticeQuizAction(courseId, lessonId)
    SA->>SA: getVerifiedUser() via Supabase SSR Cookies
    alt User Unauthenticated
        SA-->>UI: Error: Authentication required
    end
    SA->>Svc: generatePracticeQuizForLesson(userId, courseId, lessonId)
    Svc->>Svc: Validate UUIDs with Zod schema
    Svc->>DB: Fetch course & lesson text metadata
    Svc->>DB: Verify enrollment OR instructor ownership OR public preview
    alt Not Authorized
        Svc-->>UI: Error: Access denied / Enrollment required
    end
    Svc->>Svc: Bound educational text (30 - 4000 characters)
    Svc->>Svc: Check GEMINI_API_KEY & 30s in-memory user cooldown
    alt Cooldown Active
        Svc-->>UI: Error: Wait X seconds before retry
    end
    Svc->>Svc: Reserve cooldown timestamp (recordCooldown)
    Svc->>AI: ai.models.generateContent(model, prompt, systemInstruction, jsonMime)
    AI-->>Svc: Structured JSON text
    Svc->>Svc: parseAndValidateQuizResponse() via quizResponseSchema
    alt Validation Fails
        Svc-->>UI: Error: Malformed AI quiz response
    end
    Svc-->>UI: { success: true, data: { questions: [...] } }
    UI->>UI: Render 5 interactive question cards
    Learner->>UI: Selects answers & clicks "Submit Quiz"
    UI->>UI: calculateQuizScore(), displays score banner & explanations
```

### SDK Integration Details:
- **SDK:** Official `@google/genai` (v3.6.1).
- **Client Initialization:** `const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })`.
- **Target Model:** Configurable via `process.env.GEMINI_MODEL`, defaulting to `gemini-2.5-flash`.
- **Structured Output Schema (`QUIZ_RESPONSE_JSON_SCHEMA`):** Passed via `config.responseJsonSchema` alongside `responseMimeType: "application/json"`, enforcing a top-level `{ "questions": [...] }` object with `additionalProperties: false`, exactly 5 items (`minItems`/`maxItems: 5`), 4 option strings (`minItems`/`maxItems: 4`), integer `correctAnswerIndex` (`0–3`), and required `question` and `explanation` strings.
- **System Instruction:**
  ```text
  You are EduCore's educational quiz-generation assistant. Generate exactly five high-quality
  multiple-choice questions based exclusively on the supplied lesson content. Each question must
  have exactly four distinct non-empty answer options and exactly one correct answer. Provide a
  brief factual explanation. Do not introduce facts not supported by the supplied lesson material.
  Return only a single JSON object matching this exact structure:
  {"questions":[{"question":"string","options":["string","string","string","string"],"correctAnswerIndex":0,"explanation":"string"}]}.
  The "questions" array must contain exactly 5 items and "correctAnswerIndex" must be an integer
  from 0 to 3. Do not return a top-level array, Markdown, code fences, introductory text, or
  additional properties.
  ```

---

## 5. Server-Side Security, Privacy & Data Isolation

### Zero Client Leakage
- `GEMINI_API_KEY` is exclusively read on the server within `src/services/quiz.service.ts`.
- `NEXT_PUBLIC_GEMINI_API_KEY` was never defined, preventing inclusion in client-side webpack/Turbopack chunks.

### Content Privacy & Bounding
- **Allowed Context Fields:**
  - `course.title`
  - `lesson.section_title`
  - `lesson.title`
  - `lesson.description`
- **Strictly Excluded Data:**
  - Supabase JWTs, service role keys, or session tokens.
  - Video storage paths and private signed media URLs.
  - Learner PII (names, email addresses, learner IDs).
  - Unrelated instructor metadata.
- **Length Bounds:**
  - Minimum text threshold: 30 characters. Lessons lacking substantial text notes reject generation gracefully ("Insufficient lesson content to generate a practice quiz").
  - Maximum text cap: 4,000 characters. Input text is trimmed prior to prompt interpolation to guarantee strict token bounding.

### Rate Limiting & Cooldown Protection
- Built an in-memory 30-second cooldown tracker:
  - Keyed by authenticated `user.id`.
  - Rejects rapid clicks with `Please wait X seconds before generating another practice quiz.`.
  - Timestamp is reserved immediately *before* the external Gemini API call (after auth, authorization, content sufficiency, and API key checks), ensuring both successful and failed/malformed attempts are throttled without consuming quota on unauthorized or trivially short lessons.

### Pure Ephemeral State
- Quizzes, user selections, and calculated scores exist strictly in client-side React component state (`ai-practice-quiz.tsx`).
- No database tables (`quizzes`, `quiz_submissions`) were created.
- Lesson completion status (`lesson_progress`) is NOT mutated automatically by taking a quiz.

---

## 6. Structured JSON Validation & Zod Schemas

Defined in `src/lib/validation/quiz.ts`:

```typescript
export const quizQuestionSchema = z
  .object({
    question: z.string().trim().min(1, "Question text cannot be empty"),
    options: z
      .array(z.string().trim().min(1, "Option text cannot be empty"))
      .length(4, "Each question must contain exactly 4 options")
      .refine(
        (opts) => {
          const normalized = opts.map((opt) => opt.trim().toLowerCase());
          return new Set(normalized).size === opts.length;
        },
        { message: "All options must be distinct" }
      ),
    correctAnswerIndex: z
      .number()
      .int("Answer index must be an integer")
      .min(0, "Answer index cannot be less than 0")
      .max(3, "Answer index cannot exceed 3"),
    explanation: z.string().trim().min(1, "Explanation text cannot be empty"),
  })
  .strict();

export const quizResponseSchema = z
  .object({
    questions: z
      .array(quizQuestionSchema)
      .length(5, "Quiz must contain exactly 5 questions"),
  })
  .strict();
```

### Parsing Pipeline:
1. Strips any accidental markdown code fences (` ```json `).
2. Parses text via `JSON.parse()`.
3. Validates structure against `quizResponseSchema.safeParse()`.
4. Returns strongly-typed `QuizResponse` or an actionable error message.

---

## 7. UX Polish: Notifications, Skeletons & Empty States

### Sonner Toast Integration
- Installed `sonner` v2.0.8.
- Added `<Toaster position="top-right" richColors closeButton />` inside `src/components/providers/query-provider.tsx`.
- Replaced browser alerts across mutations:
  - **Course Management:** Course creation ("Course created successfully"), course update ("Course updated successfully"), course deletion ("Course deleted successfully").
  - **Curriculum Management:** Lesson creation ("Lesson created successfully"), lesson update ("Lesson updated successfully"), lesson deletion ("Lesson deleted successfully").
  - **Cover Uploads:** Cover image upload success and file validation errors.
  - **Enrollments:** Enrollment confirmation ("Successfully enrolled in course!").
  - **Progress Tracking:** Lesson marked complete ("Lesson marked as complete!"), lesson marked incomplete ("Lesson marked as incomplete.").
  - **AI Quiz Generation:** Quiz generation error notifications and rate limit warnings.

### Loading Skeletons
- Standardized animated pulse skeletons (`animate-pulse bg-gray-200 dark:bg-gray-800`):
  - **Course Catalog:** 6-card grid skeleton with thumbnail, badge, title, and metadata placeholders.
  - **Learning Workspace:** Video player loading skeleton while signed URLs are being resolved.
  - **Analytics:** Summary KPI card skeletons and performance table row skeletons.

### Branded Empty States
- Standardized empty state containers featuring rounded dashed borders, colored badge icons, descriptive headings, secondary explanation paragraphs, and actionable buttons:
  - **Course Catalog Search:** "No published courses found" / "No courses match your search. Try adjusting your filters." + "Reset Filters" CTA.
  - **Learner Dashboard:** "No courses enrolled yet" + "Browse Catalog" CTA.
  - **Learner Progress Analytics:** "No enrolled courses to analyze" + "Browse Catalog" CTA.
  - **Instructor Studio Course List:** "No courses created yet" + "Create Course" CTA.
  - **Instructor Analytics Dashboard:** "No analytics data available" + "Create Course" CTA.

---

## 8. Verification & Testing Summary

### 1. Unit Test Suite (`node --import ./tests/loader.mjs --test tests/unit/*.test.mjs`)
- **Total Passing Tests:** 105 / 105 tests across 13 test suites (100% pass rate).
- **Quiz Specific Suite (`tests/unit/quiz.test.mjs`):** 25 comprehensive tests covering:
  - Strict Zod schemas (`quizQuestionSchema`, `quizResponseSchema`, `generateQuizInputSchema`) rejecting wrong counts, duplicate/case-insensitive options, empty fields, out-of-bounds/non-integer indices, and unexpected keys.
  - Structured Gemini `responseJsonSchema` (`QUIZ_RESPONSE_JSON_SCHEMA`) and explicit object-shape instruction assertions.
  - Markdown code-fence stripping and malformed/incomplete JSON rejection.
  - 30s per-user cooldown reservation before Gemini requests (including failed and malformed provider responses) while avoiding cooldown consumption on unauthenticated, unauthorized, or insufficient-content calls.
  - `calculateQuizScore` math, missing API key handling, error message sanitization, and diagnostic redaction (`sanitizeDiagnosticMessage`).
  - `server-only` boundary enforcement, absence of `NEXT_PUBLIC_` Gemini keys, and ephemeral non-persistent quiz state.

### 2. End-to-End Suite (`npx playwright test`)
- **Total Passing Tests:** 47 / 47 tests across 5 test suites (100% pass rate):
  - `tests/e2e/responsive-and-ai.spec.ts`: 17 passed (hamburger menu, 7 viewports audit including 1024px transition, empty states, interactive practice quiz flow).
  - `tests/e2e/learner-experience.spec.ts`: 7 passed (catalog search, detail view, enrollment, workspace progress, security boundaries).
  - `tests/e2e/instructor-studio.spec.ts`: 12 passed (course CRUD, curriculum CRUD, reordering, delete cascades, RLS handling).
  - `tests/e2e/analytics.spec.ts`: 6 passed (KPI cards, date range filtering, empty state CTAs, learner analytics).
  - `tests/e2e/auth.spec.ts`: 5 passed (route protection, login/register forms, validation errors).

### 3. Visual Screenshot & Overflow Audit (Playwright)
- Verified **45 / 45** route × viewport checks (`/login`, `/register`, `/courses`, `/courses/[slug]`, `/dashboard`, `/learn/[courseId]/[lessonId]`, `/instructor`, `/instructor/analytics`, `/instructor/courses/new` at 320px, 393px iPhone 14 Pro, 768px, 1024px, 1440px): **0 horizontal overflows**.

### 4. Static Analysis & Build Verification
- **TypeScript:** `npm run typecheck` (`tsc --noEmit`) -> **0 errors**.
- **ESLint:** `npm run lint` (`eslint`) -> **0 errors, 0 warnings**.
- **Turbopack Build:** `npm run build` -> **compiled cleanly**, all App Router routes generated.

---

## 9. Environment Variables & Setup Instructions

Update `.env.local` with the following variables:

```bash
# ==============================================================================
# Supabase Configuration (Existing)
# ==============================================================================
NEXT_PUBLIC_SUPABASE_URL=https://<your-project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_<your-key>

# ==============================================================================
# Google Gemini AI Configuration (Sprint 16 — Server-Side Only)
# ==============================================================================
# Server-side Gemini API key obtained from Google AI Studio (https://aistudio.google.com/)
# NEVER prefix with NEXT_PUBLIC_. Keep strictly confidential.
GEMINI_API_KEY=AIzaSy...

# Optional Gemini model name override (defaults to gemini-2.5-flash)
GEMINI_MODEL=gemini-2.5-flash
```

---

## 10. Known Limitations, Release Checklist & Recommended Future Work

### Production Release Checklist (Pending PR Review & Approval)
- [ ] **Merge PR (`sprint-16-ai-polish` → `main`):** `main` and the live Vercel production deployment (`dpl_5uPZ2n2ARtPpdGwHEs8RZGRK4oSf`) are still on Sprint 15 commit `f67388901ee11a31ced53a3811ea069bdd2c2e40`; review and merge the Sprint 16 PR to release.
- [ ] **Configure `GEMINI_API_KEY` on Vercel Production:** Currently `GEMINI_API_KEY` is configured only for `Preview (sprint-16-ai-polish)`. Add it to Vercel **Production** (server-side only, never `NEXT_PUBLIC_`).
- [x] **Isolated Staging Provisioning & Live Gemini Verification:** Completed against `EduCore-Staging` (`vqfppfcnwuwbrtrnqmkr`) and Vercel Preview (`ac5cba32ccd5af724ad1cae96a331b38a29d8a28`); see [`docs/sprint-16-staging-and-live-gemini-report.md`](sprint-16-staging-and-live-gemini-report.md).
- [ ] **Post-Merge Production Smoke Test:** Confirm Sprint 16 routes, mobile responsiveness, and live AI quiz generation on Production after merge and Production key setup.

### Known Limitations & Recommended Future Work
1. **In-Memory Rate Limiter:** The current 30-second cooldown is tracked in-memory per Node.js serverless instance. In multi-region or horizontally scaled serverless environments, users may hit distinct instances. *Recommended Future Work:* Back cooldown tracking with Upstash Redis or Supabase Edge Config.
2. **Audio/Video Transcription:** The quiz generator relies strictly on textual lesson descriptions and titles. Lessons with empty descriptions cannot generate rich quizzes. *Recommended Future Work:* Implement asynchronous server-side transcription of private video assets via Gemini Multimodal API when explicitly requested.
3. **Quiz History:** Quizzes are intentionally ephemeral to adhere to the Sprint 16 code freeze. *Recommended Future Work:* In a subsequent sprint with approved database migrations, introduce a `quiz_attempts` table to persist learner mastery trends over time.

---

## 11. Final Sprint 16 QA & Visual Polish Pass

Subsequent audit and visual screenshot inspection (320px, 393px iPhone 14 Pro, 768px, 1024px, 1440px) identified and resolved:
- **Bookmark Effect Loop (`learning-workspace.tsx`):** Replaced unstable `updateBookmarkMutation` dependency in `useEffect` with stable `mutate` guarded by a per-`(enrollmentId, lessonId)` ref to prevent repeated `PATCH /enrollments` calls.
- **Dark-Surface Button Contrast (`learning-workspace.tsx`, `ai-practice-quiz.tsx`):** Applied explicit light-on-dark colors to `variant="outline"` buttons inside the always-dark learning workspace so `"Mark as Incomplete"` and navigation/retry buttons remain readable under light OS themes.
- **Analytics KPI & Tooltip Fixes (`instructor-analytics-dashboard.tsx`):** Fixed literal `{analytics.overallCompletionRate}%` interpolation in tooltip `title`, balanced the KPI grid (`grid-cols-2 sm:grid-cols-4`), and switched mobile date filters to a balanced 2×2 grid.
- **Header & Mobile Drawer Accessibility (`main-header.tsx`, `instructor-header.tsx`, `learning-workspace.tsx`, `modal.tsx`):** Added Escape focus return, auto-close on pathname change without effect state updates, `aria-label` / `aria-labelledby` / `aria-expanded` / `aria-controls`, removed redundant mobile sub-nav bar in `InstructorHeader`, shifted instructor desktop nav breakpoint to `lg:` and email badge to `xl:` so 1024px never wraps or clips `Sign out`, and added sign-out error toasts.
- **Mobile Padding, Wrapping & UX Copy (`auth/layout.tsx`, `studio-overview.tsx`, `course-catalog-view.tsx`, `course-detail-view.tsx`, `learner-dashboard.tsx`, `learner-progress-analytics.tsx`, `cover-uploader.tsx`, `course-card.tsx`, `course-form.tsx`, `course-delete-dialog.tsx`, `lesson-delete-dialog.tsx`, `lesson-modal.tsx`, `use-lessons.ts`, `use-enrollments.ts`):** Added `px-4` mobile padding on auth pages, updated stale Sprint 14/15 labels, added `flex-wrap` on narrow action bars, singular/plural course count text, layout-preserving quiz skeleton loaders, `"Unanswered"` quiz badge distinction, and toast notifications for lesson reordering, cover validation errors, and unenrollment.

---

## 12. Hosted Staging Provisioning & Live Gemini Verification

Full evidence and fixture identifiers are recorded in [`docs/sprint-16-staging-and-live-gemini-report.md`](sprint-16-staging-and-live-gemini-report.md).

- **Isolated Staging Environment (`vqfppfcnwuwbrtrnqmkr`):** Provisioned `EduCore-Staging` on the Supabase Free plan (`ap-northeast-2`, PostgreSQL `17.12.0.012`, \$0/mo, 0 paid addons). Applied both approved Sprint 15 migrations verbatim and executed all 90 assertions from `supabase/tests/database/01_schema_and_rls.test.sql` inside a rolled-back transaction (**90/90 passed**, zero residue).
- **Vercel Preview Override & Isolation:** Scoped `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (`Config`) to `Preview (sprint-16-ai-polish)`, preserving shared `Production, Preview` entries and keeping `GEMINI_API_KEY` Preview-only. Production (`rbifxlnndafdwlpygefv` / `f67388901ee11a31ced53a3811ea069bdd2c2e40`) remained completely untouched.
- **Defect Caught & Fixed Live (`ac5cba32ccd5af724ad1cae96a331b38a29d8a28`):** On the first Preview redeploy (`dpl_DRjHrQaXWqn4cUXNFcwWEVWZR3sA`), real `gemini-2.5-flash` hit a transient `503 UNAVAILABLE` (cleanly sanitized and cooldown-throttled), then returned a bare JSON array (`expected object, received array`). Added `QUIZ_RESPONSE_JSON_SCHEMA` (`responseJsonSchema`) and explicit `{ "questions": [...] }` instructions in `src/services/quiz.service.ts` plus unit coverage in `tests/unit/quiz.test.mjs`.
- **Live Verification Results (`dpl_3ycE4JT638EUc3PvLgEpBEGvzSYz`, `READY`):** Real `gemini-2.5-flash` generated 5 schema-valid questions (4 unique options each, valid `0–3` indices, 5 non-empty explanations), passed scoring (`3/5 = 60%`, `5/5 = 100%`) and retry reset, enforced 30s cooldown (`"Please wait 22 seconds..."`, zero second provider call) and post-expiry recovery, blocked unauthenticated (`307` redirect to `/login`), unauthorized learner, ID-mismatch, and object-injection requests, produced zero DB writes (`enrollments: 0`, `lesson_progress: 0`), and leaked zero secrets across 24 JS chunks, 5 HTML pages, cookies, and browser storage.
