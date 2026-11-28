# EduCore — Sprint 15, Stage 3B: Learner Experience Security and Functional Audit

**Audit Date:** November 28, 2026  
**Auditor:** DeepMind Agentic Assistant (Technical Security & Functional Audit)  
**Scope:** Stage 3B Learner Experience (Course Catalog, Course Details, Enrollment Workflow, Learner Dashboard, Learning Workspace, Private Media Streaming, Progress Tracking, Route Protection, and TanStack Query Cache Security).  
**Status:** Verification Complete & Hardened.

---

## Executive Summary

An exhaustive security, database-integrity, and functional audit of the EduCore Learner Experience was conducted. The audit inspected the application source code, PostgreSQL database migrations ([20261123145000_create_educore_schema.sql](file:///D:/My%20Company%20work/Sprint%2015%20(%20Educore)/supabase/migrations/20261123145000_create_educore_schema.sql)), Row-Level Security (RLS) policies, Supabase Storage access rules, TanStack Query cache key architectures, Next.js 16 Request Proxy route guards, and test suites.

### Key Audit Outcomes
1. **Catalog & Draft Isolation Verified:** Confirmed that public catalog queries strictly enforce `status = 'published'`, and database RLS ensures draft courses are never queryable by anonymous visitors or non-owning learners.
2. **Strict Enrollment Security Verified:** Confirmed that learner identity is derived exclusively on the server from `supabase.auth.getUser()`, client-provided learner IDs are never trusted, duplicate enrollments are blocked by the database unique constraint `uq_learner_course_enrollment`, and enrollment requires published course status.
3. **Private Media Streaming Security Hardened:** Verified that the `lesson-media` bucket is private (`public: false`), short-lived signed URLs are generated via Supabase Storage, and storage RLS restricts access to instructors, enrolled learners, or valid preview lessons. Identified and fixed a directory traversal risk in `getLessonMediaSignedUrl` by adding strict path traversal validation (`..` and `\` rejection) and enforcing the `{courseId}/{lessonId}/` prefix.
4. **Learning Workspace & Route Protection Verified:** Confirmed Next.js 16 Request Proxy ([proxy.ts](file:///D:/My%20Company%20work/Sprint%2015%20(%20Educore)/src/proxy.ts)) and server-side route guards ([requireAuthUser](file:///D:/My%20Company%20work/Sprint%2015%20(%20Educore)/src/lib/auth/server-auth.ts)) block anonymous visitors from `/learn/*`, while client and database checks prevent unauthorized learners from viewing private lessons.
5. **Progress Tracking Integrity Verified:** Confirmed playback position checkpointing is throttled to 15s intervals, validated against negative numbers (`Math.max(0, ...)` and database `CHECK (last_position_seconds >= 0)`), and does not reset `completed_at`. Verified that `last_viewed_lesson_id` is constrained by a composite foreign key preventing cross-course lesson references.
6. **Query Cache Isolation Verified:** Confirmed private learner data is strictly keyed by `learnerId` / `userId`, and logout executes `queryClient.clear()` to prevent data leakage between user sessions.
7. **Storage Deletion Regression Documented:** Analyzed the course deletion order (cover image deletion before course row deletion) and documented the failure scenario where storage deletion succeeds but database deletion fails, providing an architectural recommendation for safe cleanup.
8. **Test Suite Verification:**
   - **Typecheck:** 0 errors (`tsc --noEmit`)
   - **ESLint:** 0 errors, 0 warnings (`eslint`)
   - **Unit Tests:** 65/65 passed (`node --test`)
   - **Mocked Playwright E2E Tests:** 24/24 passed (`playwright test`)
   - **Production Build:** `next build` compiled cleanly with Turbopack in 2.2s.

---

## 1. Course Catalog and Detail Findings

### Public Catalog Queries & Draft Isolation
- **Query Filter Enforcement:** In [course.service.ts](file:///D:/My%20Company%20work/Sprint%2015%20(%20Educore)/src/services/course.service.ts), `getCatalogCourses` appends `.eq("status", "published")` to the base Supabase query.
- **Database Row-Level Security Defense:** Even if a client bypasses the frontend service and queries the PostgREST API directly, the `public.courses` RLS policy enforces:
  ```sql
  CREATE POLICY "Published courses viewable by all, drafts by owner or enrolled"
    ON public.courses FOR SELECT
    USING (
      status = 'published'
      OR (auth.uid() IS NOT NULL AND auth.uid() = instructor_id)
      OR (auth.uid() IS NOT NULL AND _internal.is_enrolled(id, auth.uid()))
    );
  ```
  For anonymous users (`auth.uid() IS NULL`) or un-enrolled learners who do not own the course, the expression evaluates to `true` **only** when `status = 'published'`. Instructor drafts cannot be leaked.
- **Supported Schema Fields:** All catalog filtering, searching, and sorting operations map directly to indexed PostgreSQL columns:
  - `title`: Real-time keyword matching via `.ilike("title", "%...%")`.
  - `category`: Category filtering via `.eq("category", filters.category)`.
  - `level`: Difficulty level filtering via `.eq("level", filters.level)` (`'beginner' | 'intermediate' | 'advanced'`).
  - `created_at`: Chronological ordering via `.order("created_at", { ascending: false })`.
  - `estimated_duration_minutes`: Client-side sorting by course length.

### Course Detail View & Curriculum Ordering
- **Information Permitted by RLS:** `getCourseDetail` queries `courses` joined with `profiles(id, full_name, avatar_url)` and `lessons(...)`.
  - The instructor profile relation selects only public metadata (`id, full_name, avatar_url`), adhering to the `public.profiles` policy (`role = 'instructor'`). Sensitive instructor information (email, phone, internal timestamps) is never queried or returned.
- **Curriculum Order Guarantee:**
  - In `getCourseDetail`: Lessons are sorted ascending by `position` (`lessons.sort((a, b) => a.position - b.position)`).
  - In `CourseDetailView` and `LearningWorkspace`: Lessons are grouped by `section_title` and sorted ascending by `position`.
- **Preview Lesson Identification:**
  - Preview lessons are flagged via `lessons.preview_available: boolean`.
  - In `CourseDetailView`, preview lessons display a green "Preview" badge and allow visitors to view lesson overview notes in a modal dialog.
- **Inaccessible / Draft Course Protection:**
  - If a user manipulates URL parameters to target a non-existent or draft course (e.g., `/courses/unpublished-secret-draft`), Supabase returns `null` due to RLS.
  - `CourseDetailView` intercepts the missing record and renders the "Course Not Available" boundary card, offering a safe return link to `/courses`.
- **Catalog Cache Isolation:** Public catalog queries are cached under `queryKeys.courses.catalog(filters)`. This key is strictly isolated from private instructor keys (`queryKeys.courses.instructor(id)`), ensuring that public catalog cached responses never contain draft courses.

---

## 2. Enrollment Security

### Authentication and Identity Verification
- **Authenticated Session Requirement:** In [enrollment.service.ts](file:///D:/My%20Company%20work/Sprint%2015%20(%20Educore)/src/services/enrollment.service.ts), `enrollInCourse` derives the learner ID directly from the server-validated session:
  ```ts
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    throw new Error("Authentication required to enroll in a course");
  }
  ```
- **Trust Boundary & Anti-Spoofing:** The client caller cannot supply an arbitrary `learnerId`. The database RLS policy strictly guarantees that a user cannot enroll another user account:
  ```sql
  CREATE POLICY "Learners can enroll in published courses as themselves"
    ON public.enrollments FOR INSERT
    WITH CHECK (
      auth.uid() IS NOT NULL
      AND learner_id = auth.uid()
      AND _internal.is_course_published(course_id)
    );
  ```
- **Published Status Enforcement:** `_internal.is_course_published(course_id)` in the RLS `WITH CHECK` clause blocks learners from enrolling in draft courses even if they obtain the UUID.
- **Duplicate Prevention:**
  - The database table `public.enrollments` enforces a unique constraint:
    ```sql
    CONSTRAINT uq_learner_course_enrollment UNIQUE (learner_id, course_id)
    ```
  - Any race-condition duplicate enrollment attempt triggers a PostgreSQL error code `23505` (unique violation).
  - `useEnrollCourse` catches conflict errors and handles them cleanly without crashing.
- **Persistence Across Refresh:**
  - Enrollments are persisted in the PostgreSQL `enrollments` table.
  - Upon full browser reload, `useEnrollmentDetail(learnerId, courseId)` queries the database and immediately restores the enrolled state.
- **Consistent UI Updates:**
  - On enrollment success, `useEnrollCourse` invalidates `queryKeys.enrollments.learner(learnerId)`, `queryKeys.enrollments.detail(learnerId, courseId)`, and `queryKeys.courses.detail(courseId)`.
  - The Course Detail CTA transitions immediately from "Enroll in Course" to "Continue Learning", and the Learner Dashboard reflects the new enrollment.
- **Deferred Payments:** No Stripe or payment logic is present. Open enrollment operates smoothly without billing overhead.

---

## 3. Private Lesson Media and Preview Access

### Storage Bucket & Access Control Matrix
The `lesson-media` Supabase Storage bucket is marked **private** (`public: false`, 500 MB file size limit, video/pdf MIME types allowed). Permanent public URLs cannot be generated for this bucket.

All media streaming is mediated via temporary signed URLs generated by `getLessonMediaSignedUrl` in [storage.service.ts](file:///D:/My%20Company%20work/Sprint%2015%20(%20Educore)/src/services/storage.service.ts).

#### Authorization Matrix for Generating Signed URLs
The PostgreSQL storage policy `Authorized users can read lesson media` on `storage.objects` governs who can read media:

| Role / User Category | Access Granted? | Authorizing Condition |
| :--- | :---: | :--- |
| **Course Instructor** | **YES** | `auth.role() = 'authenticated'` AND `_internal.owns_course(course_id, auth.uid())` |
| **Enrolled Learner** | **YES** | `auth.role() = 'authenticated'` AND `_internal.is_course_published(course_id)` AND `_internal.is_enrolled(course_id, auth.uid())` |
| **Authenticated Non-Enrolled Learner** | **CONDITIONAL** | Only if the lesson is configured with `preview_available = true` within a published course. Non-preview lessons are blocked by RLS. |
| **Anonymous Visitor** | **BLOCKED IN UI / RESTRICTED** | Database RLS clause 3 allows SELECT on preview lessons in published courses. However, anonymous visitors are blocked from `/learn/*` at the Next.js Request Proxy and Server Component layers, and `CourseDetailView` renders only metadata notes without calling `getLessonMediaSignedUrl`. |

### Security Defenses Verified
1. **Cross-Course & Cross-Lesson Tampering:**
   - Storage path structure: `{course_id}/{lesson_id}/{filename}`.
   - `getLessonMediaSignedUrl` enforces that the requested path strictly begins with `${courseId}/${lessonId}/`.
   - In PostgreSQL, the storage RLS policy verifies:
     ```sql
     AND EXISTS (
       SELECT 1 FROM public.lessons l
       WHERE l.id = ((storage.foldername(name))[2])::uuid
         AND l.course_id = ((storage.foldername(name))[1])::uuid
     )
     ```
   - Attempting to pass a lesson belonging to Course B with Course A context is rejected by both the service validation and database RLS.
2. **Path Traversal Hardening Applied:**
   - **Vulnerability Identified:** The initial implementation checked `cleanPath.startsWith(expectedPrefix)` but did not explicitly reject directory traversal sequences (`..`) or backslashes (`\`). A path like `${courseId}/${lessonId}/../../other/video.mp4` would pass the prefix check. Furthermore, a fallback `cleanPath.startsWith(`${lessonId}/`)` permitted paths omitting `courseId`.
   - **Fix Applied:** Hardened `getLessonMediaSignedUrl` in [storage.service.ts](file:///D:/My%20Company%20work/Sprint%2015%20(%20Educore)/src/services/storage.service.ts):
     ```ts
     // Prevent path traversal sequences and backslash directory escaping
     if (cleanPath.includes("..") || cleanPath.includes("\\")) {
       throw new Error("Access Denied: Path traversal sequences are strictly prohibited.");
     }

     // Security check: cleanPath must strictly start with "{courseId}/{lessonId}/"
     const expectedPrefix = `${courseId}/${lessonId}/`;
     if (!cleanPath.startsWith(expectedPrefix)) {
       throw new Error("Access Denied: Requested media path does not match the active course and lesson security context.");
     }
     ```
   - Added unit test verification in [learner-experience.test.mjs](file:///D:/My%20Company%20work/Sprint%2015%20(%20Educore)/tests/unit/learner-experience.test.mjs).
3. **No Unprotected Logging or Persistent Storage:**
   - Signed URLs are stored exclusively in React Query's in-memory cache.
   - Signed URLs are never written to `localStorage`, `sessionStorage`, or server/client log files.
   - Query client garbage collects unmounted media queries after `gcTime: 5 * 60 * 1000` (5 minutes).

### Signed URL Lifetime Evaluation
- **Current Lifetime:** 60 minutes (`expiresInSeconds: 3600`).
- **Cache Strategy:** In `LearningWorkspace`, TanStack Query caches the signed URL with `staleTime: 50 * 60 * 1000` (50 minutes).
- **Evaluation:**
  - For continuous video streaming of full-length engineering lectures (which frequently run 20–45 minutes), 60 minutes prevents playback failures caused by mid-stream segment expiration.
  - Because the cache stale time is 50 minutes, the query client guarantees that any new seek or reload after 50 minutes transparently re-fetches a fresh signed URL at least 10 minutes prior to token invalidation.
- **Recommendation:** 60 minutes is fully justified for full-length video media provided the token remains in ephemeral memory. For ultra-sensitive proprietary assets, lifetime can be tuned down to 15–30 minutes (900–1800s) with a corresponding `staleTime` of 10–20 minutes.

---

## 4. Learning Workspace Authorization

### Route Surface and Access Controls
- `/learn/[courseId]` (Course Resume / Entry Redirect)
- `/learn/[courseId]/[lessonId]` (Interactive Workspace)

### Verification Details
1. **Server-Side Authentication:**
   - Both `/learn/[courseId]` and `/learn/[courseId]/[lessonId]` invoke `requireAuthUser("/login")` in their Server Component definition.
   - Next.js Request Proxy ([proxy.ts](file:///D:/My%20Company%20work/Sprint%2015%20(%20Educore)/src/proxy.ts)) detects `/learn` paths and issues early 307 redirects to `/login?redirectTo=...` for unauthenticated requests.
2. **Enrollment & Ownership Verification:**
   - In `LearningWorkspace`, authorization is verified through:
     ```ts
     const isInstructor = activeUser?.id && course?.instructor_id === activeUser.id;
     const isEnrolled = Boolean(enrollment);
     const isPreview = Boolean(lesson?.preview_available && course?.status === "published");
     const isAuthorized = isInstructor || isEnrolled || isPreview;
     ```
   - If `!isAuthorized`, the component renders the **"Enrollment Required"** security boundary.
   - Authentication alone is never treated as proof of enrollment.
3. **Course Boundary Enforcement on Navigation:**
   - In `LearningWorkspace`, `previousLesson` and `nextLesson` are derived by indexing into the current course's ordered lesson list:
     ```ts
     const currentIndex = lessons.findIndex((l) => l.id === lessonId);
     const previousLesson = currentIndex > 0 ? lessons[currentIndex - 1] : null;
     const nextLesson = currentIndex >= 0 && currentIndex < lessons.length - 1 ? lessons[currentIndex + 1] : null;
     ```
   - At the beginning of a course, the "Previous" button is hidden.
   - At the end of a course, the "Next" button is replaced by a "Final Lesson of Course" completion indicator.
   - Navigation links are strictly confined to `/learn/${courseId}/${targetLessonId}`, preventing cross-course bleeding.
4. **Curriculum Bookmarking:**
   - When an enrolled learner opens a lesson, `updateEnrollmentLastViewed` automatically updates `enrollments.last_viewed_lesson_id`.
   - Visiting `/learn/[courseId]` checks `enrollment.last_viewed_lesson_id` and seamlessly redirects to that lesson. If no bookmark exists, it falls back to the first lesson of the course.

---

## 5. Progress Tracking and Resume Learning

### Security & Integrity Controls
- **User Identity from Server Session:** In [progress.service.ts](file:///D:/My%20Company%20work/Sprint%2015%20(%20Educore)/src/services/progress.service.ts), `upsertLessonProgress` retrieves user identity from `supabase.auth.getUser()`, binding `learner_id: user.id`.
- **Learner Progress Mutation Trigger:** The PostgreSQL trigger `trg_prevent_lesson_progress_mutation` guarantees immutable ownership:
  ```sql
  CREATE OR REPLACE FUNCTION public.prevent_lesson_progress_mutation()
  RETURNS TRIGGER AS $$
  BEGIN
    IF OLD.learner_id IS DISTINCT FROM NEW.learner_id THEN
      RAISE EXCEPTION 'Cannot transfer lesson progress to another learner.';
    END IF;
    IF OLD.lesson_id IS DISTINCT FROM NEW.lesson_id THEN
      RAISE EXCEPTION 'Cannot modify lesson_id on an existing progress record.';
    END IF;
    RETURN NEW;
  END;
  $$;
  ```
- **Enrollment Verification in RLS:** The RLS policy for `lesson_progress` checks `_internal.can_record_progress(lesson_id, auth.uid())`, which ensures that the learner is actively enrolled in the course containing that lesson before progress can be inserted or updated.
- **Completion State Preservation during Position Updates:**
  - When saving video playback position (`savePlaybackPosition`), `completed` is left `undefined`.
  - In `upsertLessonProgress`:
    ```ts
    const completedAt =
      input.completed === true
        ? new Date().toISOString()
        : input.completed === false
        ? null
        : undefined;

    if (completedAt !== undefined) {
      payload.completed_at = completedAt;
    }
    ```
  - Because `completed_at` is omitted from the upsert payload during position checkpointing, PostgREST preserves the existing `completed_at` value. Playback updates never accidentally reset lesson completion.
- **Non-Negative Playback Position:**
  - Validated in TypeScript via `Math.max(0, Math.floor(input.lastPositionSeconds))`.
  - Enforced in PostgreSQL schema via `CHECK (last_position_seconds >= 0)`.
- **Throttled Checkpointing:** Video time updates are throttled so that a database mutation is dispatched only when the learner advances by at least 15 seconds (`Math.abs(rounded - lastSaved) >= 15`) or pauses the video (`handlePause`), preventing database write flooding.
- **Playback Resumption:** On video `loadedmetadata`, if `activeLessonProgress.last_position_seconds > 0`, the player restores `videoRef.current.currentTime = resumeSecs`.
- **Composite Foreign Key on Bookmark:**
  - `public.enrollments` enforces:
    ```sql
    CONSTRAINT fk_enrollments_last_viewed_lesson
      FOREIGN KEY (last_viewed_lesson_id, course_id)
      REFERENCES public.lessons(id, course_id)
      ON DELETE SET NULL (last_viewed_lesson_id)
    ```
  - It is physically impossible at the database schema level for `last_viewed_lesson_id` to reference a lesson belonging to a different course.
- **Division-by-Zero Guards:** In both `LearnerDashboard` and `LearningWorkspace`, percentage calculations explicitly guard against empty courses:
  ```ts
  const progressPercentage = totalLessons > 0 ? Math.round((completedCount / totalLessons) * 100) : 0;
  ```

---

## 6. TanStack Query Cache Security

### Cache Scope Matrix
The centralized query key factory ([query-keys.ts](file:///D:/My%20Company%20work/Sprint%2015%20(%20Educore)/src/lib/query-keys.ts)) ensures absolute separation between public and private queries:

| Query Type | Query Key Structure | Cache Scope |
| :--- | :--- | :--- |
| Public Catalog | `['courses', 'catalog', filters]` | Public / Shared |
| Course Detail | `['courses', 'detail', slugOrId]` | Public / Metadata |
| Lesson Detail | `['lessons', 'detail', lessonId, userId]` | Scoped to User |
| Learner Enrollments | `['enrollments', 'learner', learnerId]` | Scoped to Learner |
| Enrollment Status | `['enrollments', 'detail', learnerId, courseId]` | Scoped to Learner |
| Learner Progress List | `['lesson_progress', 'learner', learnerId]` | Scoped to Learner |
| Course Progress | `['lesson_progress', 'course', learnerId, courseId]` | Scoped to Learner |
| Lesson Progress | `['lesson_progress', 'lesson', learnerId, lessonId]` | Scoped to Learner |
| Media Signed URL | `['lesson-media-signed-url', courseId, lessonId, path]` | Ephemeral (staleTime 50m) |

### Cache Clearance on Logout & Account Switching
In [main-header.tsx](file:///D:/My%20Company%20work/Sprint 15 ( Educore)/src/components/navigation/main-header.tsx), signing out executes:
```ts
await supabase.auth.signOut();
clearUser(); // Clears Zustand auth store
queryClient.clear(); // Wipes all cached queries and data
router.push("/login");
router.refresh();
```
`queryClient.clear()` purges all in-memory query entries, ensuring that a subsequent user on the same browser cannot inspect or view previously loaded enrollments, progress, or signed media URLs.

---

## 7. Next.js Route Protection

### Request Proxy Architecture (Next.js 16)
Next.js 16 replaces traditional edge middleware with the Node.js Request Interception Proxy ([proxy.ts](file:///D:/My%20Company%20work/Sprint%2015%20(%20Educore)/src/proxy.ts)), executing `updateSession(request)` from [middleware.ts](file:///D:/My%20Company%20work/Sprint%2015%20(%20Educore)/src/lib/supabase/middleware.ts):

1. **Proxy Layer:**
   - Detects all protected routes: `/dashboard`, `/instructor/*`, and `/learn/*`.
   - Inspects `@supabase/ssr` cookies via `supabase.auth.getUser()`.
   - If unauthenticated: immediately redirects to `/login?redirectTo=${pathname}`.
   - If authenticated user accesses `/login` or `/register`: redirects to `/dashboard`.
   - Root `/` redirects authenticated users to `/dashboard` and visitors to `/login`.
2. **Server Component Layer (Defense-in-Depth):**
   - `/dashboard/page.tsx`: invokes `requireAuthUser("/login")`.
   - `/instructor/layout.tsx`: invokes `requireInstructorUser("/login", "/dashboard")`, verifying both active session and verified `role = 'instructor'` in `public.profiles`. Learners navigating to `/instructor` are redirected server-side to `/dashboard`.
   - `/learn/[courseId]/page.tsx`: invokes `requireAuthUser("/login")`.
   - `/learn/[courseId]/[lessonId]/page.tsx`: invokes `requireAuthUser("/login")`.
3. **Database RLS Layer (Definitive Authority):**
   - Even if client code or proxy layers are bypassed, PostgreSQL RLS blocks unauthorized queries at the database boundary.

---

## 8. Actual Database Integration Tests vs. Mocked Tests

### Environment Assessment: Docker and Local Supabase
- **Local Host Docker Status:** Execution of `docker info` reported:
  ```
  failed to connect to the docker API at npipe:////./pipe/dockerDesktopLinuxEngine: The system cannot find the file specified.
  ```
  Docker Desktop was not active on the Windows host, preventing local Supabase microservices (PostgreSQL, PostgREST, Supabase Auth, Storage) from starting locally.
- **Production Guardrail Strictly Observed:** In accordance with prompt instructions (*"Do not insert, update, or delete production test records. Do not write test data to the production project"*), production databases were never targeted for test data insertion.
- **Test Integrity Classification:**
  - **Mocked Browser E2E Tests (Playwright):** 24 tests executed via Playwright using an intercepted Supabase network mock harness simulating REST endpoints, JWT authentication cookies, and RLS behavior.
  - **Unit Tests (Node.js Test Runner):** 65 isolated unit tests exercising services, cache invalidation, schemas, and query key factories.
  - **Static SQL and RLS Review:** Full static verification of the 1,068-line SQL migration ([20261123145000_create_educore_schema.sql](file:///D:/My%20Company%20work/Sprint%2015%20(%20Educore)/supabase/migrations/20261123145000_create_educore_schema.sql)).

### Database Verification Matrix (Static SQL Audit vs. Live DB Verification)

| Feature / Security Requirement | Mechanism Audited in SQL | Static SQL Audit Result | Live Integration Test Status |
| :--- | :--- | :---: | :---: |
| **Published Course Visibility** | `courses` SELECT RLS (`status = 'published'`) | **VERIFIED** | Mocked in E2E; Live unverified due to Docker offline |
| **Draft Course Isolation** | `courses` SELECT RLS (`auth.uid() = instructor_id`) | **VERIFIED** | Mocked in E2E; Live unverified due to Docker offline |
| **Enrollment Creation** | `enrollments` INSERT RLS (`auth.uid() = learner_id`) | **VERIFIED** | Mocked in E2E; Live unverified due to Docker offline |
| **Duplicate Enrollment Prevention** | `uq_learner_course_enrollment` UNIQUE constraint | **VERIFIED** | Mocked in E2E; Live unverified due to Docker offline |
| **Enrollment Ownership Protection** | `trg_prevent_enrollment_mutation` trigger | **VERIFIED** | Mocked in E2E; Live unverified due to Docker offline |
| **Lesson Access Authorization** | `lessons` SELECT RLS (`_internal.is_enrolled`) | **VERIFIED** | Mocked in E2E; Live unverified due to Docker offline |
| **Preview Lesson Access** | `lessons` SELECT RLS (`preview_available = true`) | **VERIFIED** | Mocked in E2E; Live unverified due to Docker offline |
| **Private Media Authorization** | `storage.objects` SELECT RLS for `lesson-media` | **VERIFIED** | Mocked in E2E; Live unverified due to Docker offline |
| **Cross-Course Media Isolation** | `_internal.owns_course` and `storage.foldername` | **VERIFIED** | Mocked in E2E; Live unverified due to Docker offline |
| **Progress Insertion & Update** | `_internal.can_record_progress` in RLS | **VERIFIED** | Mocked in E2E; Live unverified due to Docker offline |
| **Immutable Progress Identity** | `trg_prevent_lesson_progress_mutation` trigger | **VERIFIED** | Mocked in E2E; Live unverified due to Docker offline |
| **Cross-Course Bookmark Defense** | `fk_enrollments_last_viewed_lesson` composite FK | **VERIFIED** | Mocked in E2E; Live unverified due to Docker offline |

---

## 9. Course Deletion Cleanup Regression Analysis

### Investigation of Stage 3A Cleanup Order
In Stage 3A, `deleteCourse` in [course.service.ts](file:///D:/My%20Company%20work/Sprint%2015%20(%20Educore)/src/services/course.service.ts) was updated to delete the cover image from storage *before* executing the database course row deletion:

```ts
// Clean up cover image if present before deleting course record (while instructor still owns course)
try {
  const { data: course } = await supabase
    .from("courses")
    .select("cover_image_path")
    .eq("id", courseId)
    .maybeSingle();

  if (course?.cover_image_path) {
    await deleteCourseCover({ path: course.cover_image_path, client: supabase });
  }
} catch {
  // Non-blocking cleanup
}

const { error } = await supabase.from("courses").delete().eq("id", courseId);
```

### The Inherent Two-Phase Failure Mode
- **Why Storage was Deleted First:** The Storage RLS policy `Instructors can delete own course covers` on `storage.objects` requires `_internal.owns_course(((storage.foldername(name))[2])::uuid, auth.uid())` to return `true`. If the course row is deleted from `public.courses` first, `owns_course` returns `false`, causing subsequent storage deletion by the instructor to fail with an RLS violation.
- **The Failure Scenario:** If `deleteCourseCover` succeeds (deleting the physical asset from storage), but the database query `supabase.from("courses").delete().eq("id", courseId)` subsequently fails (due to network disruption, database locks, or trigger exception):
  1. The course row remains active in `public.courses`.
  2. The cover image in `storage.objects` is permanently erased.
  3. The course now has a dangling `cover_image_path`, causing broken image display in the public catalog and learner dashboards.

### Recommended Safe Cleanup Architecture (No Production Changes Made)
To achieve zero-data-loss atomicity without running into Storage RLS restrictions:

1. **Option A: Asynchronous Garbage Collection Table (Recommended):**
   - Create a lightweight table `public.orphaned_storage_cleanup (id uuid, bucket text, path text, created_at timestamptz)`.
   - When a course is deleted, a PostgreSQL `AFTER DELETE` trigger on `public.courses` inserts `(bucket: 'course-covers', path: OLD.cover_image_path)` into `orphaned_storage_cleanup`.
   - A scheduled Supabase Edge Function or cron job running with `service_role` credentials (which bypasses Storage RLS) reads this queue and deletes the storage objects.
   - If the database course deletion fails or aborts, the transaction rolls back, and no deletion from storage is ever requested.
2. **Option B: Soft-Deletion Lifecycle:**
   - Instead of immediately hard-deleting the course, set `courses.status = 'archived'` or `deleted_at = now()`.
   - The instructor still legally "owns" the course row, allowing client or backend deletion of storage assets with full rollback safety before hard deletion.

---

## 10. Quality Checks & Verification Summary

The complete codebase was evaluated through all required technical checks:

```
$ npm run typecheck
> tsc --noEmit
Result: 0 errors.

$ npm run lint
> eslint
Result: 0 errors, 0 warnings.

$ npm test
> node --import ./tests/loader.mjs --test tests/unit/*.test.mjs
Result: 65 passed, 0 failed, 0 skipped (duration: ~2.9s)

$ npm run test:e2e
> playwright test
Result: 24 passed across 3 workers (duration: ~24.9s)
  - auth.spec.ts: 5/5 passed
  - instructor-studio.spec.ts: 12/12 passed
  - learner-experience.spec.ts: 7/7 passed

$ npm run build
> next build
▲ Next.js 16.4.6 (Turbopack)
✓ Compiled successfully in 2.2s
✓ Finished TypeScript in 5.1s
✓ Generating static pages (5/5) in 716ms
Result: Clean production compilation for all 15 routes.
```

---

## 11. Issues Found and Fixes Applied

1. **Path Traversal Vulnerability in `getLessonMediaSignedUrl`:**
   - *Issue:* Path checking previously used `cleanPath.startsWith(expectedPrefix) && !cleanPath.startsWith(`${lessonId}/`)`. It did not reject dot-dot traversal sequences (`..`) or backslashes (`\`), allowing potentially crafted paths like `${courseId}/${lessonId}/../../other/file.mp4`. It also allowed paths omitting `courseId`.
   - *Fix:* Added strict validation rejecting any `..` or `\` sequences, and enforced that `cleanPath` must strictly start with `${courseId}/${lessonId}/`.
   - *Tests Added:* Added automated unit test `Storage: getLessonMediaSignedUrl strictly rejects path traversal attempts with dot-dot or backslashes` in [learner-experience.test.mjs](file:///D:/My%20Company%20work/Sprint%2015%20(%20Educore)/tests/unit/learner-experience.test.mjs).

---

## 12. Outstanding Risks & Considerations Before Stage 4 (Analytics)

1. **Local Supabase Environment Dependent on Docker:**
   - Because Docker Desktop was offline on the Windows host, live PostgreSQL integration tests could not run against a real local Supabase container. While RLS policies and SQL constraints were thoroughly audited and verified via static analysis, live integration tests should be run when Docker is restored.
2. **Video Streaming Concurrency & CDN Caching:**
   - Signed URLs generated from Supabase Storage are point-to-point tokens. For high-concurrency enterprise video streaming in future stages, an origin CDN or HLS/DASH video transcoding pipeline (e.g., Mux or AWS CloudFront with signed cookies) should be considered to reduce direct storage bucket egress.
3. **Course Deletion Storage Cleanup Two-Phase Atomicity:**
   - The current client-orchestrated cover image deletion creates a minor risk of losing the image if the subsequent database delete fails. Implementing the recommended asynchronous cleanup table in a future sprint will guarantee full database-storage consistency.
