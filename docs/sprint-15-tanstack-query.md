# EduCore — Sprint 15, Stage 2: TanStack Query and Data Access Layer

This document details the architectural design, implementation, and security safeguards of EduCore's remote server-state management layer built with `@tanstack/react-query` v5, Supabase SSR, and Next.js 16 App Router.

---

## 1. Overview & Architectural Principles

EduCore strictly decouples server state from client UI state:
- **Server State (Remote persisted data):** Managed exclusively by **TanStack Query** (`@tanstack/react-query`). Handles caching, stale-while-revalidate background refreshes, optimistic updates, request deduplication, and targeted cache invalidations.
- **Client Identity State:** Mirrored in **Zustand** (`src/stores/auth-store.ts`) strictly for non-sensitive UI rendering (`SafeUser`). Zustand never stores credentials, tokens, or database records.
- **Authority:** The cookie-backed Supabase session and PostgreSQL Row Level Security (RLS) policies serve as the single source of truth and authorization boundary.

```
┌─────────────────────────────────────────────────────────────┐
│                     Next.js App Router                      │
│                                                             │
│  RootLayout (Server Component)                              │
│    └─ QueryProvider (Client Component State Lifecycle)      │
│         ├─ TanStack QueryClientProvider                     │
│         ├─ ReactQueryDevtools (dev only)                    │
│         └─ Supabase Auth State Change Listener              │
└─────────────────────────────────────────────────────────────┘
                               │
               ┌───────────────┴───────────────┐
               ▼                               ▼
┌───────────────────────────────┐ ┌───────────────────────────┐
│     React Query Hooks         │ │       Zustand Store       │
│  - useCurrentProfile          │ │  - SafeUser identity      │
│  - useCatalogCourses          │ │  - UI loading status      │
│  - useInstructorCourses       │ │  - (No tokens / No DB)    │
│  - useCourseLessons           │ └───────────────────────────┘
│  - useLearnerEnrollments      │
│  - useLearnerProgress         │
└───────────────────────────────┘
               │
               ▼
┌───────────────────────────────┐
│     Typed Service Layer       │
│  - profile.service.ts         │
│  - course.service.ts          │
│  - lesson.service.ts          │
│  - enrollment.service.ts      │
│  - progress.service.ts        │
└───────────────────────────────┘
               │
               ▼
┌───────────────────────────────┐
│    Supabase Browser Client    │
│   (PostgREST / RLS Governed)  │
└───────────────────────────────┘
```

---

## 2. QueryClient Configuration & Safe App Router Lifecycle

### Safe Instance Creation
Creating a single module-level `QueryClient` shared across requests in Next.js App Router causes cross-request data leaks on the server.
In EduCore:
- The `QueryClient` instance is instantiated inside `React.useState(() => createQueryClient())` within `src/components/providers/query-provider.tsx`.
- `RootLayout` in `src/app/layout.tsx` remains a **Server Component**.
- The `QueryClient` is created once per client tree mount.

### Sensible Default Options (`src/lib/query-client.ts`)
```typescript
{
  defaultOptions: {
    queries: {
      staleTime: 60 * 1000,         // 1 minute fresh window before refetch
      gcTime: 5 * 60 * 1000,         // 5 minutes garbage collection threshold
      refetchOnWindowFocus: false,   // Low disruption in enterprise LMS
      refetchOnReconnect: true,      // Resumes queries after network drop
      retry: (failureCount, error) => {
        if (failureCount >= 2) return false;
        const msg = error instanceof Error ? error.message.toLowerCase() : "";
        // Suppress automatic retries on auth or authorization violations
        if (
          msg.includes("401") ||
          msg.includes("403") ||
          msg.includes("unauthorized") ||
          msg.includes("forbidden") ||
          msg.includes("permission denied") ||
          msg.includes("jwt") ||
          msg.includes("row-level security") ||
          msg.includes("pgrst")
        ) {
          return false;
        }
        return true;
      },
    },
    mutations: {
      retry: false, // Prevent duplicate mutations
    },
  },
}
```

### React Query Devtools
`@tanstack/react-query-devtools` is conditionally mounted inside `QueryProvider` only when `process.env.NODE_ENV === "development"`. In production builds, the devtools bundle is excluded.

---

## 3. Authentication & Cache Isolation Safeguards

Private cached data must never leak across user sessions (e.g. logout, session expiration, or account switching).

### Automatic Auth Sync & Invalidation
In `QueryProvider` (`src/components/providers/query-provider.tsx`), an active listener subscribes to `supabase.auth.onAuthStateChange`:
1. **`SIGNED_OUT` Event:**
   - Immediately executes `queryClient.clear()`.
   - Purges all cached queries, cache entries, and garbage-collected data from memory.
2. **Account Transition (`SIGNED_IN` or `USER_UPDATED`):**
   - Detects if `nextUserId !== previousUserId`.
   - Executes `queryClient.clear()` to prevent user B from ever seeing data cached for user A.
3. **Manual Logout:**
   - Exported `clearQueryClientCache(queryClient)` allows explicit cache eviction at the point of sign-out.

---

## 4. Query Key Factory Architecture

Located in `src/lib/query-keys.ts`, all keys are constructed through a hierarchical, strongly typed factory.

```typescript
export const queryKeys = {
  profiles: {
    all: ["profiles"] as const,
    current: (userId: string) => [...queryKeys.profiles.all, "current", userId] as const,
    detail: (userId: string) => [...queryKeys.profiles.all, "detail", userId] as const,
  },

  courses: {
    all: ["courses"] as const,
    catalog: (filters?: CourseCatalogFilters) =>
      [...queryKeys.courses.all, "catalog", filters ?? {}] as const,
    detail: (slugOrId: string) => [...queryKeys.courses.all, "detail", slugOrId] as const,
    instructor: (instructorId: string) =>
      [...queryKeys.courses.all, "instructor", instructorId] as const,
  },

  lessons: {
    all: ["lessons"] as const,
    byCourse: (courseId: string) =>
      [...queryKeys.lessons.all, "course", courseId] as const,
    detail: (lessonId: string) =>
      [...queryKeys.lessons.all, "detail", lessonId] as const,
  },

  enrollments: {
    all: ["enrollments"] as const,
    learner: (learnerId: string) =>
      [...queryKeys.enrollments.all, "learner", learnerId] as const,
    detail: (learnerId: string, courseId: string) =>
      [...queryKeys.enrollments.all, "detail", learnerId, courseId] as const,
  },

  lessonProgress: {
    all: ["lesson_progress"] as const,
    learner: (learnerId: string) =>
      [...queryKeys.lessonProgress.all, "learner", learnerId] as const,
    byCourse: (learnerId: string, courseId: string) =>
      [...queryKeys.lessonProgress.all, "course", learnerId, courseId] as const,
    byLesson: (learnerId: string, lessonId: string) =>
      [...queryKeys.lessonProgress.all, "lesson", learnerId, lessonId] as const,
  },
} as const;
```

### Key Isolation Rules:
- **Public vs. Private:** `queryKeys.courses.catalog()` is strictly segregated from `queryKeys.courses.instructor(id)`. Draft courses never pollute catalog queries.
- **User Scoping:** All learner-specific keys (`enrollments.learner`, `lessonProgress.byCourse`, `lessonProgress.byLesson`) mandate the learner's UUID.
- **Targeted Invalidation:** Invalidation can address entire categories (`queryKeys.courses.all`), specific sub-trees (`queryKeys.lessons.byCourse(courseId)`), or individual records without resetting unaffected caches.

---

## 5. Service & Data Access Layer

Service modules in `src/services/` encapsulate database interaction:
- Type safety derived directly from `src/types/database.ts`.
- Pre-mutation validation using Zod schemas (`src/lib/validation/`).
- Meaningful error propagation with PostgREST error codes.
- Dependency injection pattern: functions accept an optional `client?: AppSupabaseClient`, defaulting to the browser client `createClient()`. This enables pure, zero-network unit testing with mock clients.

| Service Module | Supported Operations | RLS & Security Notes |
| :--- | :--- | :--- |
| `profile.service.ts` | `getCurrentUserProfile`, `getProfileById`, `updateCurrentProfile` | Self-role escalation blocked by DB trigger; direct deletion strictly prohibited by table grants. |
| `course.service.ts` | `getCatalogCourses`, `getCourseDetail`, `getInstructorCourses`, `createCourse`, `updateCourse`, `deleteCourse` | New courses must be created as `draft` (enforced by trigger). Publishing requires at least 1 lesson. Instructor ownership transfer blocked. |
| `lesson.service.ts` | `getLessonsByCourse`, `getLessonById`, `createLesson`, `updateLesson`, `deleteLesson`, `reorderLessons` | Lessons cannot be moved across courses (`course_id` mutation blocked). Deferrable position constraint allows reordering. Last-lesson deletion cascades course back to `draft`. |
| `enrollment.service.ts` | `getLearnerEnrollments`, `getEnrollmentDetail`, `enrollInCourse`, `updateEnrollmentLastViewed`, `cancelEnrollment` | Enrollment requires course status = `published`. Learners can only enroll as themselves. Identity keys (`learner_id`, `course_id`) are immutable. |
| `progress.service.ts` | `getLearnerProgress`, `getCourseLessonProgress`, `getLessonProgress`, `upsertLessonProgress` | Enforces learner enrollment in the parent course. Atomic upsert keyed by `(learner_id, lesson_id)`. |

---

## 6. Custom React Query Hooks

Located in `src/hooks/`:

### Authentication-Dependent Execution
Queries requiring an authenticated user specify `enabled: Boolean(userId)`. They will remain in `idle/pending` state until the identity is established, preventing unauthenticated 401/403 network calls.

### Hook Inventory:

```
src/hooks/
├── use-profile.ts
│   ├── useCurrentProfile(userId)
│   ├── useProfileById(userId)
│   └── useUpdateProfile()
├── use-courses.ts
│   ├── useCatalogCourses(filters)
│   ├── useCourseDetail(slugOrId)
│   ├── useInstructorCourses(instructorId)
│   ├── useCreateCourse()
│   ├── useUpdateCourse()
│   └── useDeleteCourse()
├── use-lessons.ts
│   ├── useCourseLessons(courseId)
│   ├── useLessonDetail(lessonId)
│   ├── useCreateLesson()
│   ├── useUpdateLesson()
│   ├── useDeleteLesson()
│   └── useReorderLessons()
├── use-enrollments.ts
│   ├── useLearnerEnrollments(learnerId)
│   ├── useEnrollmentDetail(learnerId, courseId)
│   ├── useEnrollCourse()
│   ├── useUpdateEnrollmentLastViewed()
│   └── useCancelEnrollment()
├── use-lesson-progress.ts
│   ├── useLearnerProgress(learnerId)
│   ├── useCourseLessonProgress(learnerId, courseId)
│   ├── useLessonProgress(learnerId, lessonId)
│   └── useUpsertLessonProgress()
└── index.ts (central exports)
```

---

## 7. How Future CRUD Screens Should Consume the Hooks

### Example 1: Learner Catalog & Course Enrollment
```tsx
"use client";

import { useCatalogCourses, useEnrollCourse } from "@/hooks";
import { useAuthStore } from "@/stores/auth-store";

export function CourseCatalog() {
  const user = useAuthStore((state) => state.user);
  const { data: courses, isLoading, error } = useCatalogCourses({ category: "Engineering" });
  const enrollMutation = useEnrollCourse();

  if (isLoading) return <div>Loading course catalog...</div>;
  if (error) return <div>Error: {error.message}</div>;

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
      {courses?.map((course) => (
        <div key={course.id} className="border p-4 rounded-lg">
          <h3>{course.title}</h3>
          <p>By {course.instructor.full_name}</p>
          <button
            onClick={() => enrollMutation.mutate(course.id)}
            disabled={!user || enrollMutation.isPending}
          >
            {enrollMutation.isPending ? "Enrolling..." : "Enroll"}
          </button>
        </div>
      ))}
    </div>
  );
}
```

### Example 2: Instructor Course Studio & Lesson Management
```tsx
"use client";

import { useCourseLessons, useCreateLesson } from "@/hooks";

export function CourseCurriculumEditor({ courseId }: { courseId: string }) {
  const { data: lessons, isLoading } = useCourseLessons(courseId);
  const createLessonMutation = useCreateLesson();

  const handleAddLesson = (title: string, position: number) => {
    createLessonMutation.mutate({
      course_id: courseId,
      title,
      section_title: "Module 1",
      position,
      duration_seconds: 300,
    });
  };

  return (
    <div>
      {/* Lesson listing and creation form */}
    </div>
  );
}
```

---

## 8. Verification Results

All suites executed and passed with 0 errors:
- **Unit & Security Tests:** `npm test` -> **34/34 passing (100%)**
  - `auth-store.test.mjs`: 3 tests passed
  - `mutation-invalidation.test.mjs`: 2 tests passed
  - `query-client.test.mjs`: 3 tests passed
  - `query-keys.test.mjs`: 5 tests passed
  - `security.test.mjs`: 2 tests passed (no forbidden tokens, service keys, or hardcoded secrets)
  - `services.test.mjs`: 14 tests passed (error handling, RLS constraints, input validation)
  - `validation.test.mjs`: 5 tests passed
- **Type Checking:** `npm run typecheck` (`tsc --noEmit`) -> **0 errors**
- **Linting:** `npm run lint` (`eslint`) -> **0 errors, 0 warnings**
- **E2E Integration:** `npm run test:e2e` (`playwright test`) -> **5/5 tests passed**
- **Production Build:** `npm run build` -> **Compiled and generated production static/dynamic routes successfully**
