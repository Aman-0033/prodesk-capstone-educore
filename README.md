# EduCore — Enterprise Learning Management Platform

> **Tagline:** Learn with direction. Teach with impact.  
> **Engineering Track:** Advanced Frontend Specialist  
> **Repository:** `prodesk-capstone-educore`  
> **Release Status:** Sprint 15 Capstone Completed (Stages 1 – 5 Verified)  

---

## 1. Product Overview

EduCore is a production-grade, role-aware Learning Management System (LMS) built with Next.js 16 (App Router), React 19, TypeScript, and Supabase. Designed for self-paced professional education, EduCore provides an intuitive learning journey for students and a comprehensive authoring and reporting workspace for instructors.

### Core Capabilities
- **Role-Aware Security:** Cookie-backed server session management with strict boundaries between Learners and Instructors.
- **Discoverable Course Catalog:** Fast, indexed public catalog with real-time keyword search, category and difficulty level filters, duration sorting, and draft isolation.
- **Instructor Studio:** Full-featured course authoring environment with metadata creation wizards, curriculum editors, lesson reordering, cover uploads, publication lifecycle controls, and cascading course deletion.
- **Focused Learner Experience:** Personalized dashboard with active course resume actions, an immersive learning workspace with curriculum drawers, video resume playback, throttled progress tracking, and secure signed media streaming.
- **Analytics & Reporting Engine:** Real-time performance dashboards powered by Recharts, offering enrollment trends, course performance tables, learner progress brackets, and mathematically distinct KPI metrics.

---

## 2. Implemented Features

### Authentication & Access Control
- **Email & Password Authentication:** Accessible registration and login workflows validated with Zod and React Hook Form.
- **Cookie-Backed SSR Sessions:** Managed via `@supabase/ssr` with request-interception proxy session refreshing.
- **Layered Route Guards:** Server-side verified authentication (`requireAuthUser`) and instructor role guards (`requireInstructorUser`) that redirect unauthorized users before page rendering.
- **In-Memory UI State:** Safe user identity mirror in Zustand (`id`, `name`, `email`), keeping tokens, passwords, and sensitive session data completely out of client storage.
- **Strict Cache Isolation:** Automatic `queryClient.clear()` execution on logout, user account transitions, and token refreshes.

### Course Catalog & Course Details
- **Public Catalog (`/courses`):** Exclusively queries published courses (`status = 'published'`). Drafts are isolated and protected by database Row Level Security.
- **Search & Filtering:** Real-time keyword search on course titles, category filtering, difficulty level selection (`beginner`, `intermediate`, `advanced`), and duration sorting.
- **Course Detail View (`/courses/[slug]`):** Displays course metadata, instructor profile, lesson counts, estimated duration, and structured curriculum outlines with preview badges.

### Instructor Studio
- **Course Management (`/instructor/courses`):** Lists all courses authored by the authenticated instructor with publication status badges.
- **Creation Wizard (`/instructor/courses/new`):** Validated creation form initializing courses in `draft` status with auto-generated slugs.
- **Curriculum & Lesson Editor:** Modal-driven lesson authoring supporting sections, position ordering, video/document media references, and preview access flags.
- **Stable Lesson Reordering:** Reorders curriculum lessons via batch position updates supported by PostgreSQL deferrable unique constraint `uq_course_lesson_position`.
- **Course Cover Uploads:** Validates file size (max 5 MB) and MIME types (JPEG, PNG, WebP). Stores covers in `course-covers` bucket with database-first replacement and deletion logic.
- **Publication Lifecycle Controls:** Database triggers block publishing courses with 0 lessons, prevent modifications to course ownership, and automatically demote published courses to draft upon deletion of their final lesson.
- **Cascading Course Deletion:** `CourseDeleteDialog` clearly communicates the cascading deletion of curriculum lessons, learner enrollments, and progress records.

### Learner Experience & Workspace
- **One-Click Enrollment:** Server-validated enrollment deriving learner identity from the authenticated session. Database constraint `uq_learner_course_enrollment` blocks duplicate enrollments.
- **Learner Dashboard (`/dashboard`):** Prioritizes active enrollments with a prominent **Continue learning** action pointing to the learner's last-viewed lesson bookmark.
- **Learning Workspace (`/learn/[courseId]/[lessonId]`):** Immersive player view with collapsible curriculum drawer, previous/next lesson navigation, and completion status toggles.
- **Private Media Streaming:** Private Supabase Storage bucket (`lesson-media`) delivers short-lived (60 min) signed URLs with strict path traversal checks. Automatic 50-minute refresh intervals and video error recovery ensure uninterrupted prolonged playback.
- **Progress Tracking & Resume Playback:** Video playback position saved every 15s (`last_position_seconds >= 0`). Automatically resumes playback from the last checkpoint upon reload.

### Analytics & Reporting Engine
- **Instructor Analytics Dashboard (`/instructor/analytics`):** Real-time KPIs distinguishing:
  - **Total Courses & Published Courses:** Total authored vs live courses.
  - **Total Curriculum Lessons:** Unique curriculum units across authored courses.
  - **Course Enrollments:** Total course-learner registrations.
  - **Unique Enrolled Learners:** Distinct learner accounts enrolled across courses.
  - **Completed Learner-Lesson Records:** Milestone progress records marked complete.
  - **Arithmetic Mean Course Completion Rate:** Average completion rate across enrolled published courses ($\frac{1}{N} \sum \text{Rate}_i$).
  - **Weighted Overall Completion Rate:** Platform completion capacity ratio ($\frac{\sum \text{Done}}{\sum \text{Capacity}} \times 100$).
- **Interactive Visualizations (Recharts):** Enrollment velocity AreaChart with 7d, 30d, 90d, and all-time date filters; comparative course performance BarChart; publication status Donut chart; and learner progress distribution brackets.
- **Learner Progress Analytics (`/dashboard`):** Individual course completion comparisons, completion velocity over time, and a recent activity log.
- **Accessible Audit Data Table:** Comprehensive HTML `<table>` rendering all performance data for screen-reader and keyboard accessibility.

---

## 3. Technology Stack

| Layer | Technology | Version | Purpose |
|---|---|---|---|
| **Framework** | Next.js App Router | 16.4.6 | Server/Client Component composition, proxy interception, and Turbopack builds |
| **Language** | TypeScript | 5.x (Strict) | End-to-end type safety, database schemas, and shared validation types |
| **UI Styling** | Tailwind CSS | 4.x | Utility-first styling with dark mode and responsive design tokens |
| **Component Primitives** | Custom Accessible UI | — | Semantic HTML, accessible modals, alerts, badges, and buttons |
| **Icons** | Lucide React | 1.x | Clean, consistent interface iconography |
| **Remote State** | TanStack Query | 5.90.x | Server-state caching, automatic garbage collection, and targeted invalidation |
| **Client UI State** | Zustand | 5.x | Minimal, in-memory safe identity synchronization and UI state |
| **Form Validation** | React Hook Form + Zod | 3.x | Schema-based validation with accessible field error feedback |
| **Data & Auth Layer** | Supabase (@supabase/ssr) | 0.8.x | PostgreSQL persistence, SSR cookie session management, and Storage buckets |
| **Data Visualizations** | Recharts | 3.11.x | Responsive, accessible time-series, bar, and donut charts |
| **Testing** | Node Test Runner + Playwright | 1.57.x | Unit tests, security checks, and browser E2E integration workflows |
| **Deployment Target** | Vercel | — | Serverless edge hosting and continuous delivery |

---

## 4. Architecture & State Management

```
┌────────────────────────────────────────────────────────────────────────┐
│                          Next.js App Router                            │
│                                                                        │
│   src/proxy.ts (Early Request Proxy & Session Refresh)                 │
│        │                                                               │
│   Server Components & Layouts (requireAuthUser / requireInstructorUser) │
│        │                                                               │
│   Client Components                                                    │
│   ├── QueryProvider (TanStack Query Cache + onAuthStateChange Clear)   │
│   ├── AuthSync (Zustand In-Memory Safe Identity Mirror)                │
│   └── Feature Views (Catalog, Studio, Workspace, Analytics)           │
└───────┬────────────────────────────────────────────────────────────────┘
        │
        ▼
┌────────────────────────────────────────────────────────────────────────┐
│                        Data & Storage Services                         │
│                                                                        │
│   src/services/ (course, lesson, enrollment, progress, analytics)      │
│   ├── Zod Schema Input Validation                                      │
│   ├── Centralized Query Key Factory (src/lib/query-keys.ts)            │
│   └── Supabase SSR Client (public credentials only)                    │
└───────┬────────────────────────────────────────────────────────────────┘
        │
        ▼
┌────────────────────────────────────────────────────────────────────────┐
│                   Supabase BaaS (PostgreSQL & Storage)                 │
│                                                                        │
│   Relational Schema (profiles, courses, lessons, enrollments, progress) │
│   Row Level Security Policies (Per-table SELECT, INSERT, UPDATE, DELETE)│
│   Database Triggers (Role escalation defense, publication rules)       │
│   Storage Buckets (course-covers [public], lesson-media [private])     │
└────────────────────────────────────────────────────────────────────────┘
```

### State Boundary Separation
1. **Remote Server State:** Managed exclusively by **TanStack Query**. Cached queries are organized through `queryKeys` and automatically isolated by user ID.
2. **Client UI State:** Managed by **Zustand** (`src/stores/auth-store.ts`). Restricted to safe user display metadata (`id`, `name`, `email`). Passwords, JWTs, and database records are never stored in client state.
3. **Database Single Source of Truth:** Mutations update PostgreSQL records first before executing secondary operations (such as storage asset cleanup).

---

## 5. Installation and Environment Setup

### Prerequisites
- Node.js 20.x or later
- npm 10.x or later

### Installation Steps

1. **Clone the repository:**
   ```bash
   git clone https://github.com/YOUR_GITHUB_USERNAME/prodesk-capstone-educore.git
   cd prodesk-capstone-educore
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Configure Environment Variables:**
   Copy the example environment file:
   ```bash
   cp .env.example .env.local
   ```
   Edit `.env.local` with your Supabase project credentials:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-supabase-publishable-or-anon-key
   ```
   > **Security Note:** Never commit `.env.local` or real API keys to version control. The repository `.gitignore` automatically excludes all local environment files.

---

## 6. Development and Verification Commands

| Command | Description |
|---|---|
| `npm run dev` | Starts Next.js development server with Turbopack at `http://localhost:3000` |
| `npm run build` | Compiles an optimized Next.js production build with Turbopack |
| `npm run start` | Starts the Next.js production server |
| `npm run typecheck` | Executes strict TypeScript compilation verification (`tsc --noEmit`) |
| `npm run lint` | Runs ESLint across the codebase |
| `npm test` | Executes the 80-assertion unit, service, cache, and security test suite |
| `npm run test:e2e` | Executes the 30-workflow Playwright browser E2E test suite |

---

## 7. Database Migrations and Schema

The database architecture is defined in `supabase/migrations/`:
- `20261123145000_create_educore_schema.sql`: Primary relational schema, foreign key cascade rules, deferrable position constraints, Row Level Security policies, storage bucket policies, and defensive validation triggers.
- `20261123150000_backfill_existing_auth_profiles.sql`: Safe, idempotent backfill migration provisioning missing profile records for legacy auth users.
- `supabase/tests/database/01_schema_and_rls.test.sql`: 90-assertion pgTAP test suite validating schema constraints, RLS policies, and storage access rules.

---

## 8. Automated Test and Verification Summary

All verification gates have executed with 100% pass rates:

```text
✓ TypeScript Typecheck: 0 errors
✓ ESLint Analysis: 0 errors, 0 warnings
✓ Unit & Security Tests: 80 passed (0 failed)
✓ Playwright Browser E2E Tests: 30 passed (0 failed)
✓ Next.js Production Build: Compiled in 5.4s (Turbopack)
```

> **Testing Disclosure:** End-to-end tests in `tests/e2e` utilize browser-level route mocking and isolated test cookies to verify user journeys without mutating live databases. Local database integration tests (`npx supabase test db`) require an active local Docker Desktop daemon.

---

## 9. Vercel Deployment Readiness

EduCore is configured for seamless Vercel deployment:
- No build-time database secrets or private credentials are required.
- App Router static and dynamic routes compile cleanly with Next.js 16.4.6.
- Application logic has zero dependencies on local Docker or host-specific daemons.
- Required Vercel environment variables: `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.

---

## 10. Documentation Index

- [`Prompts.md`](Prompts.md) — Comprehensive AI architecture prompt log and implementation decisions.
- [`docs/sprint-15-database-schema.md`](docs/sprint-15-database-schema.md) — Stage 1 database schema, RLS policies, and migration specifications.
- [`docs/sprint-15-tanstack-query.md`](docs/sprint-15-tanstack-query.md) — Stage 2 server-state architecture and data access layer guide.
- [`docs/sprint-15-instructor-studio.md`](docs/sprint-15-instructor-studio.md) — Stage 3A Instructor Studio implementation guide.
- [`docs/sprint-15-instructor-studio-audit.md`](docs/sprint-15-instructor-studio-audit.md) — Stage 3A Instructor Studio verification audit.
- [`docs/sprint-15-learner-experience.md`](docs/sprint-15-learner-experience.md) — Stage 3B Learner Experience implementation guide.
- [`docs/sprint-15-learner-experience-audit.md`](docs/sprint-15-learner-experience-audit.md) — Stage 3B Learner Experience security audit.
- [`docs/sprint-15-analytics-reporting.md`](docs/sprint-15-analytics-reporting.md) — Stage 4 Analytics and reporting architecture guide.
- [`docs/sprint-15-final-acceptance-report.md`](docs/sprint-15-final-acceptance-report.md) — Stage 5 Final Capstone Acceptance and Release Readiness Audit Report.

---

**License:** MIT  
**Authors:** EduCore Engineering Team — Advanced Frontend Specialist Track
