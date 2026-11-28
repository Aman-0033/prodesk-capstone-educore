# EduCore — Sprint 15, Stage 3B: Learner Experience Implementation

## 1. Executive Summary & Architecture Overview

Sprint 15 Stage 3B implements the enterprise Learner Experience for the EduCore Learning Management System. Building upon the foundational database schema, Row-Level Security (RLS) policies, and TanStack Query architecture established in earlier stages, Stage 3B delivers an end-to-end, functional, Supabase-backed learning workflow.

The implementation strictly avoids duplicating data-access logic by leveraging existing services (`course.service.ts`, `lesson.service.ts`, `enrollment.service.ts`, `progress.service.ts`, `storage.service.ts`) and React Query hooks (`use-courses.ts`, `use-lessons.ts`, `use-enrollments.ts`, `use-lesson-progress.ts`), with targeted enhancements for curriculum aggregation and secure signed media streaming.

```
                           +----------------------------------------------+
                           |           Public Course Catalog              |
                           |                (/courses)                    |
                           +----------------------+-----------------------+
                                                  |
                                                  v
                           +----------------------------------------------+
                           |             Course Detail Page               |
                           |              (/courses/[slug])               |
                           +----------------------+-----------------------+
                                                  |
                      +---------------------------+---------------------------+
                      |                                                       |
                      v                                                       v
        [Anonymous Visitor]                                       [Authenticated Learner]
        • View Curriculum                                         • Enroll in Course (Idempotent)
        • CTA: "Sign in to Enroll"                                • CTA: "Enroll" -> "Continue Learning"
        • Redirect to /login                                                  |
                                                                              v
                                                  +----------------------------------------------+
                                                  |              Learner Dashboard               |
                                                  |                 (/dashboard)                 |
                                                  +----------------------+-----------------------+
                                                                         |
                                                                         v
                                                  +----------------------------------------------+
                                                  |          Learning Workspace & Player         |
                                                  |        (/learn/[courseId]/[lessonId])        |
                                                  +----------------------------------------------+
```

---

## 2. Implemented Routes & Components

| Route | Access Control | Primary Component | Key Responsibilities |
|---|---|---|---|
| `/courses` | Public | `CourseCatalogView` | Responsive course discovery, search, category/level filtering, sort options, loading skeletons, error retry, empty states. |
| `/courses/[slug]` | Public | `CourseDetailView` | Full course overview, ordered curriculum display, instructor metadata, preview modal, enrollment call-to-action. |
| `/dashboard` | Protected (Learner / Any Authenticated) | `LearnerDashboard` | Metric cards (total courses, overall completion %, completed lessons), resume learning banner, enrolled course cards with progress bars. |
| `/learn/[courseId]` | Protected (Learner / Enrolled) | Server redirect | Resolves learner's `last_viewed_lesson_id` bookmark or redirects to the first lesson in the curriculum. |
| `/learn/[courseId]/[lessonId]` | Protected (Enrolled / Preview) | `LearningWorkspace` | Collapsible curriculum sidebar, HTML5 video player with signed URL streaming, position checkpointing, completion toggle, next/prev navigation. |

### Component Hierarchy & Reusable Structure

1. **`MainHeader` (`src/components/navigation/main-header.tsx`)**:
   - Universal navigation bar shared across Catalog, Course Details, Dashboard, and Instructor Studio.
   - Dynamically displays role badges (`Instructor`, `Learner`), user avatar, switch to Studio link (for instructors), Dashboard link, and sign-out handler with safe cache clearance.

2. **`CourseCatalogView` (`src/components/catalog/course-catalog-view.tsx`)**:
   - Fetches published courses via `useCatalogCourses(filters)`.
   - Client-side sorting (newest, alphabetical, duration) and faceted filtering (categories, difficulty levels).
   - Card displays cover image from public bucket, title, description, instructor name, duration badge, difficulty badge, and lesson count.

3. **`CourseDetailView` (`src/components/courses/course-detail-view.tsx`)**:
   - Fetches course and embedded ordered lessons via `useCourseDetail(slug)`.
   - Determines enrollment status using `useEnrollmentDetail(userId, course.id)`.
   - If not authenticated: displays "Sign in to Enroll" with `redirectTo=/courses/[slug]`.
   - If authenticated and not enrolled: triggers `useEnrollCourse` mutation with loading states.
   - If enrolled: displays "You are enrolled" alert and "Continue Learning" button linking to `/learn/[courseId]`.
   - Allows previewing marked lessons via a modal player without enrollment.

4. **`LearnerDashboard` (`src/components/dashboard/learner-dashboard.tsx`)**:
   - Fetches user enrollments via `useLearnerEnrollments(learnerId)`.
   - Fetches user progress via `useLearnerProgress(learnerId)`.
   - Computes aggregated metrics using functional `.map()` and `.reduce()` operations:
     - Total enrolled courses: `enrollments.length`
     - Total completed lessons: unique completed lessons across all enrolled courses
     - Total curriculum lessons: sum of all lessons across enrolled courses
     - Overall learner completion percentage
   - Renders a prominent "Resume Learning" banner pointing to the most recently updated or bookmarked course.

5. **`LearningWorkspace` (`src/components/learning/learning-workspace.tsx`)**:
   - Orchestrates course curriculum, active lesson details, enrollment verification, and progress tracking.
   - Enforces an authorization boundary: users must be enrolled, course instructors, or accessing a lesson marked `preview_available: true`.
   - Renders video player or downloadable resource links via authorized, short-lived signed URLs.
   - Curriculum sidebar groups lessons by `section_title` with status icons (completed, active, locked).
   - Sticky bottom navigation for `Previous Lesson` and `Next Lesson`.

---

## 3. Catalog Functionality & Public Queries

- **Published Courses Only**: Public catalog queries enforce `status: "published"`. Draft courses are never exposed to anonymous users or public catalog query responses.
- **Cache Isolation**: Catalog queries use the dedicated query key `queryKeys.courses.catalog(filters)`. This key is strictly isolated from private instructor keys (`queryKeys.courses.instructor(id)`), preventing cache contamination.
- **Search & Filtering**:
  - Search by keyword filters titles in real time.
  - Category and difficulty level dropdowns filter against permitted database fields (`level: 'beginner' | 'intermediate' | 'advanced'`).
  - Active filter chips can be dismissed individually or cleared with a single "Reset filters" button.
- **States**: Includes animated pulsing skeleton grids during initial query loading, clean empty states with filter reset action when no courses match, and an error card with a manual retry button.

---

## 4. Enrollment Workflow & Authorization

1. **Authentication Enforcement**:
   - Enrollment mutations derive the learner ID directly from the authenticated session:
     ```ts
     const { data: { user }, error: authError } = await supabase.auth.getUser();
     if (authError || !user) throw new Error("Authentication required to enroll");
     ```
   - Client callers cannot supply or spoof an arbitrary `learnerId`.
2. **Duplicate Prevention**:
   - The enrollment service queries existing enrollments for the pair `(learner_id, course_id)` prior to insertion.
   - Database unique constraint on `(learner_id, course_id)` serves as the definitive defense against race conditions.
   - `useEnrollCourse` mutation handles conflict codes gracefully, redirecting existing learners to the learning workspace.
3. **Redirection Handling**:
   - Unauthenticated visitors clicking "Sign in to Enroll" are redirected to `/login?redirectTo=/courses/[slug]`, preserving context after sign-in.
4. **Cache Invalidation on Enrollment**:
   - On successful enrollment, `useEnrollCourse` invalidates:
     - `queryKeys.enrollments.learner(learnerId)` (refreshes Dashboard)
     - `queryKeys.enrollments.detail(learnerId, courseId)` (refreshes Course Detail button)
     - `queryKeys.courses.detail(courseId)`
     - `queryKeys.lessons.byCourse(courseId)`

---

## 5. Learner Dashboard Aggregations

The Learner Dashboard computes real-time statistics across all enrolled courses using native array operations:

```ts
// Calculate completed lessons and total lessons across all enrollments
const completedLessonIdSet = new Set(
  progressRecords
    .filter((p) => Boolean(p.completed_at))
    .map((p) => p.lesson_id)
);

const { totalLessons, completedLessons } = enrollments.reduce(
  (acc, enrollment) => {
    const courseLessons = enrollment.course?.lessons || [];
    acc.totalLessons += courseLessons.length;
    acc.completedLessons += courseLessons.filter((l) => completedLessonIdSet.has(l.id)).length;
    return acc;
  },
  { totalLessons: 0, completedLessons: 0 }
);

const overallProgressPercentage =
  totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;
```

All queries driving the dashboard (`enrollments.learner(learnerId)` and `lessonProgress.learner(learnerId)`) require an authenticated user ID. Non-authenticated requests are redirected at the middleware/server layer.

---

## 6. Learning Workspace & Private Media Access

### Private Media Security Architecture

The `lesson-media` Supabase Storage bucket is configured as **private**. Public URLs cannot be generated for items in this bucket.

1. **Short-Lived Signed URLs**:
   - The workspace fetches media URLs through `getLessonMediaSignedUrl({ courseId, lessonId, mediaPath, expiresInSeconds: 3600 })`.
   - Storage service creates a temporary signed token valid for 60 minutes via `supabase.storage.from('lesson-media').createSignedUrl(...)`.
2. **Path Context Enforcement**:
   - To prevent directory traversal or ID spoofing, `getLessonMediaSignedUrl` strictly validates that the requested `mediaPath` matches the active security context:
     ```ts
     const expectedPrefix = `${courseId}/${lessonId}/`;
     if (!cleanPath.startsWith(expectedPrefix) && !cleanPath.startsWith(`${lessonId}/`)) {
       throw new Error("Access Denied: Requested media path does not match the active course and lesson context.");
     }
     ```
3. **Client Query Caching**:
   - Signed URLs are cached via TanStack Query with a `staleTime` of 50 minutes (`50 * 60 * 1000`), ensuring URLs are refreshed before their 60-minute expiration without creating redundant requests during playback.
4. **Access Control Verification**:
   - In `LearningWorkspace`, media requests are enabled **only** if `isAuthorized` evaluates to true:
     ```ts
     const isAuthorized = isInstructor || isEnrolled || isPreview;
     ```
   - Unauthorized learners navigating to private lesson URLs receive an "Enrollment Required" security boundary screen with an enrollment action.

---

## 7. Lesson Progress Tracking & Playback Resumption

1. **Completion Toggle**:
   - Enrolled learners can click "Mark as Complete" / "Mark as Incomplete".
   - Calls `upsertLessonProgress({ lessonId, completed: true/false, courseId })`.
   - Uses an upsert query targeting `(learner_id, lesson_id)` with `onConflict: "learner_id,lesson_id"`.
2. **Playback Position Tracking**:
   - HTML5 `<video>` element emits `timeupdate` and `pause` events.
   - Throttled checkpointing: saves playback position only when the user advances by at least 15 seconds (`Math.abs(rounded - lastSaved) >= 15`) or pauses the video.
   - Prevents database write flooding during playback.
3. **Playback Resumption**:
   - On video `loadedmetadata`, if `activeLessonProgress.last_position_seconds > 0`, playback automatically seeks to the saved checkpoint.
4. **Curriculum Bookmarking**:
   - Opening a lesson updates `enrollments.last_viewed_lesson_id` via `updateEnrollmentLastViewed`.
   - Navigating to `/learn/[courseId]` checks `enrollment.last_viewed_lesson_id` and seamlessly resumes where the learner left off.

---

## 8. Cache Consistency & Invalidation Matrix

| Mutation | Triggered By | Cache Keys Updated / Invalidated | UI Impact |
|---|---|---|---|
| `enrollInCourse` | Course Detail "Enroll" button | `enrollments.learner(learnerId)`<br>`enrollments.detail(learnerId, courseId)`<br>`courses.detail(courseId)` | Detail page updates to "You are enrolled"; Dashboard renders new course card immediately. |
| `upsertLessonProgress` | "Mark as Complete" button or video ended | Direct: `lessonProgress.byLesson(learnerId, lessonId)`<br>Invalidated: `lessonProgress.byCourse(learnerId, courseId)`<br>`lessonProgress.learner(learnerId)`<br>`enrollments.learner(learnerId)` | Button toggles immediately; curriculum checkmark appears; overall course % updates in header and dashboard. |
| `updateEnrollmentLastViewed` | Opening lesson in workspace | `enrollments.detail(learnerId, courseId)`<br>`enrollments.learner(learnerId)` | Dashboard "Resume Learning" button points to active lesson bookmark. |
| `signOut` | Header "Sign out" button | `queryClient.clear()`<br>`useAuthStore.getState().clearUser()` | Purges all cached private learner/instructor data from memory on logout. |

---

## 9. Security Boundaries

1. **Storage Authorization**:
   - `lesson-media` bucket remains strictly private.
   - Storage service verifies path prefixes match active course and lesson IDs before requesting signed tokens.
2. **PostgreSQL Row Level Security (RLS)**:
   - `enrollments`: Learners can insert and view their own enrollments only (`learner_id = auth.uid()`).
   - `lesson_progress`: Learners can insert, update, and view their own progress only (`learner_id = auth.uid()`).
   - `courses`: Non-instructors can only view published courses (`status = 'published'`).
   - `lessons`: Non-instructors can view lessons if the course is published AND the lesson is marked preview OR the learner is enrolled.
3. **Client-Side Ownership Derivation**:
   - All mutations retrieve `auth.uid()` from the verified Supabase session token. Arbitrary learner IDs passed in payload parameters are rejected.
4. **Middleware Route Protection**:
   - `/learn` and `/learn/:path*` are registered in `isProtectedRoute`, redirecting unauthenticated traffic to `/login?redirectTo=...`.

---

## 10. Verification & Test Results

### Automated Test Matrix

| Test Suite | File | Tests Run | Result | Duration |
|---|---|---|---|---|
| Unit Test Suite | `tests/unit/*.test.mjs` (7 files) | 64 tests | **64 PASSED** (100%) | 2.47s |
| Auth E2E Suite | `tests/e2e/auth.spec.ts` | 5 tests | **5 PASSED** (100%) | ~5s |
| Instructor Studio E2E | `tests/e2e/instructor-studio.spec.ts` | 12 tests | **12 PASSED** (100%) | ~25s |
| Learner Experience E2E | `tests/e2e/learner-experience.spec.ts` | 7 tests | **7 PASSED** (100%) | ~8s |
| Full E2E Pipeline | `playwright test` (all 3 specs) | 24 tests | **24 PASSED** (100%) | 21.6s |
| TypeScript Compiler | `tsc --noEmit` | Project root | **0 errors** | 8.3s |
| ESLint Linter | `eslint` | Project root | **0 errors, 0 warnings** | 3.1s |
| Next.js Production Build | `next build` | All 15 routes | **Build Successful** | 3.7s |

### Real vs. Mocked Integration Testing Disclosure

> [!NOTE] Testing Environment Disclosure
> - **Playwright E2E Tests**: Executed against a live, compiled Next.js 16 production server (`next build` + `next start -p 3005`) with deterministic route interception fixtures for Supabase Auth, PostgREST endpoints, and Storage APIs.
> - **Local PostgreSQL / Docker Integration Tests**: The machine does not have an active Docker engine daemon running (`//./pipe/dockerDesktopLinuxEngine` not found). As established in Stage 3A, the pgTAP migration test suite (`01_schema_and_rls.test.sql`) remains verified against the SQL definitions and schema documentation, but was not executed against a local containerized Postgres instance.
> - **Data Isolation**: No demo data or test fixtures were inserted into remote production databases.

---

## 11. Known Limitations & Future Enhancements

1. **Payment / Monetization**:
   - Courses are currently free to enroll for any authenticated user. Stripe integration, paid enrollments, and checkout workflows are deferred to future sprints.
2. **Offline Video Playback**:
   - Video streaming depends on active internet connectivity and temporary signed URLs. Offline DRM or cached media downloads are out of scope.
3. **Advanced Analytics & Heatmaps**:
   - Playback tracking records checkpoint timestamps and position seconds; granular second-by-second watch heatmaps and learner drop-off analytics are planned for Stage 4.
