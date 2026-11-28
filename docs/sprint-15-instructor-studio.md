# EduCore — Sprint 15, Stage 3A: Instructor Studio CRUD Implementation Report

> **Target Version:** Sprint 15 (Stage 3A — Instructor Studio CRUD Operations)  
> **Framework Stack:** Next.js 16 App Router, React 19, TypeScript, Supabase SSR, PostgreSQL 15+, TanStack Query v5, Zustand, React Hook Form, Zod, Tailwind CSS  
> **Status:** Production-Ready & Verified  

---

## 1. Executive Summary

Sprint 15 Stage 3A establishes the end-to-end **Instructor Studio** for EduCore LMS. Connecting the PostgreSQL 15+ database schema, Row Level Security (RLS) policies, and TanStack Query v5 data access layer developed in Stages 1 and 2, this stage delivers a fully functional authoring workspace where instructors can:

1. **Monitor Studio Metrics & Overview:** Real-time visibility into authored courses, draft vs. published counts, total duration hours, and profile role verification.
2. **List & Filter Courses:** Search by title, slug, or description, filter by category or publication status, with loading skeletons, error recovery, and empty states.
3. **Create Draft Courses:** Form-validated course scaffolding that adheres to database triggers requiring new courses to be initialized as drafts.
4. **Edit Course Metadata & Publication Status:** Pre-populated editing with dirty-state tracking, publication validation (requiring at least 1 lesson), and instant cache invalidation.
5. **Safely Delete Courses:** High-integrity deletion confirmation dialog that explicitly identifies the target course and details foreign key cascade consequences (lessons, enrollments, learner progress).
6. **Manage Curriculum & Lessons:** Complete lesson CRUD with section grouping, atomic position reordering, and publication integrity safeguards.
7. **Upload Course Covers:** Supabase Storage integration adhering to the `course-covers` public bucket RLS path structure (`{instructor_uid}/{course_id}/{filename}`), validating file types (`image/jpeg`, `image/png`, `image/webp`) and size (<= 5 MB).

---

## 2. Implemented Routes & Navigation

| Route | Type | Guard / Security | Purpose |
| :--- | :--- | :--- | :--- |
| `/instructor` | Dynamic (SSR) | `requireAuthUser("/login")` + Proxy Guard | Studio Overview dashboard displaying high-level course metrics, role advisory, and recent course activity. |
| `/instructor/courses` | Dynamic (SSR) | `requireAuthUser("/login")` + Proxy Guard | Dedicated course management view with search, category filtering, status filtering, and CRUD triggers. |
| `/instructor/courses/new` | Dynamic (SSR) | `requireAuthUser("/login")` + Proxy Guard | Reusable course creation form validating input via `createCourseSchema` and inserting drafts. |
| `/instructor/courses/[courseId]` | Dynamic (SSR) | `requireAuthUser("/login")` + Proxy Guard | Course detail workspace entry point. |
| `/instructor/courses/[courseId]/edit` | Dynamic (SSR) | `requireAuthUser("/login")` + Proxy Guard | Course editing interface with cover image uploading and publication toggling. |
| `/instructor/courses/[courseId]/curriculum` | Dynamic (SSR) | `requireAuthUser("/login")` + Proxy Guard | Curriculum manager for creating, editing, reordering, and deleting lessons by section. |

### Route Protection Hierarchy
1. **Next.js 16 Request Proxy (`proxy.ts` / `src/lib/supabase/middleware.ts`):** Intercepts requests matching `/instructor` and `/instructor/*`. Unauthenticated requests are redirected immediately to `/login?redirectTo=<target>`.
2. **Server Component Guards (`requireAuthUser`):** Executed in `src/app/(protected)/instructor/layout.tsx` and all page components using verified server sessions (`auth.getUser()`). Never trusts raw client cookies alone.
3. **Zustand Client Hydration (`<AuthSync initialUser={user} />`):** Hydrates safe display identity (`id`, `name`, `email`) in-memory for non-sensitive UI rendering.
4. **Database RLS Authorization:** Supabase PostgreSQL RLS policies remain the ultimate authority. Even if a client bypasses UI barriers, `_internal.owns_course()` and `_internal.is_instructor()` reject unauthorized mutations at the database level.

---

## 3. UI Component Architecture

```
src/components/instructor/
├── instructor-header.tsx      # Studio navigation bar with active route pills, learner view toggle, and sign out
├── studio-overview.tsx        # Top metrics banner, role notice, stats cards, and embedded course list
├── course-list-view.tsx       # Course grid, search input, category & status dropdowns, empty & error states
├── course-card.tsx            # Course thumbnail, status badge, level, duration, timestamp, and action buttons
├── course-form.tsx            # Reusable React Hook Form for Create/Edit, Zod validation, dirty tracking
├── course-edit-view.tsx       # Loading & not-found boundary resolving course detail and lesson count
├── course-delete-dialog.tsx   # Modal confirmation with cascade warning, loading state, error alert
├── curriculum-editor.tsx      # Section-grouped lesson listing, move up/down reordering, sync, publication toggle
├── lesson-modal.tsx           # Modal for creating and editing lessons with duration and preview toggle
├── lesson-delete-dialog.tsx   # Modal for lesson deletion with course demotion trigger warnings
└── cover-uploader.tsx         # Storage integration for cover images with 5MB validation and preview
```

### Reusable UI Primitives (`src/components/ui/`)
- `Button` (`src/components/ui/button.tsx`): Supports `primary`, `secondary`, `outline`, `danger`, sizes `sm`/`md`/`lg`, loading spinner, and `asChild` composition.
- `Badge` (`src/components/ui/badge.tsx`): Semantic badges for `default`, `success`, `warning`, `danger`, and `secondary`.
- `Modal` (`src/components/ui/modal.tsx`): Accessible dialog window with backdrop blur, escape key listener, and body scroll lock.
- `Alert` (`src/components/ui/alert.tsx`): Notification container with icons for `info`, `success`, `warning`, and `error`.
- `Input` & `Textarea`: Form controls with error-state rings and dark mode compatibility.
- `Select`: Dropdown control with unified focus styling.

---

## 4. Forms and Validation Architecture

### Course Validation (`src/lib/validation/course.ts`)
- **`createCourseSchema`:**
  - `title`: String trimmed, 3 to 120 characters.
  - `slug`: Optional string, 3 to 140 characters, strictly lowercase alphanumeric and hyphens (`^[a-z0-9]+(?:-[a-z0-9]+)*$`).
  - `description`: Optional/nullable string, max 2000 characters.
  - `category`: String trimmed, 2 to 60 characters.
  - `level`: Enum `beginner` | `intermediate` | `advanced` (default: `beginner`).
  - `estimated_duration_minutes`: Coerced integer >= 0 (default: 0).
  - `status`: Literal `draft` (enforced on creation to match PostgreSQL trigger `validate_course_publication`).
- **`updateCourseSchema`:**
  - Validates partial updates on all editable fields.
  - Allows switching `status` between `draft` and `published`.

### Lesson Validation (`src/lib/validation/lesson.ts`)
- **`createLessonSchema`:**
  - `course_id`: Strict UUID format matching the parent course.
  - `title`: String trimmed, 2 to 150 characters.
  - `section_title`: String trimmed, 1 to 100 characters (default: `"Overview"`).
  - `position`: Integer >= 0.
  - `duration_seconds`: Coerced integer >= 0.
  - `preview_available`: Boolean (default: `false`).
  - `description`: Optional/nullable string, max 2000 characters.
- **`updateLessonSchema`:**
  - Validates partial updates on editable lesson fields.

### Form Behavior & UX Guarantees
- **Duplicate Submission Defense:** Submit buttons enter an explicit `isLoading` state and are disabled alongside all form fields during mutation execution.
- **Dirty-State Submission Suppression:** In edit mode, the save button is disabled when no fields have been modified (`!isDirty`), preventing redundant network calls.
- **Field-Level Validation Feedback:** Validation errors are displayed directly beneath affected inputs with accessible red highlighting.
- **Server/RLS Error Propagation:** PostgREST errors (e.g. permission violations or constraint errors) are caught and displayed in prominent alerts.

---

## 5. Storage Security & Course Cover Uploads

### Storage Architecture & Bucket Configuration
Cover images are persisted in the **`course-covers`** Supabase Storage bucket:
- **Visibility:** Public (`public: true`).
- **File Size Limit:** 5,242,880 bytes (5 MB).
- **Allowed MIME Types:** `image/jpeg`, `image/png`, `image/webp`. (SVG is strictly prohibited to prevent Stored XSS).

### Storage RLS Path Compliance
The PostgreSQL storage policy enforces:
```sql
bucket_id = 'course-covers'
AND auth.role() = 'authenticated'
AND (storage.foldername(name))[1] = auth.uid()::text
AND (storage.foldername(name))[2] ~ '^[0-9a-fA-F-]{36}$'
AND _internal.owns_course(((storage.foldername(name))[2])::uuid, auth.uid())
AND _internal.is_instructor(auth.uid())
```

### Storage Implementation in `src/services/storage.service.ts`
1. **Pre-flight Validation (`validateCourseCoverFile`):**
   - Checks file type against `ALLOWED_COVER_MIME_TYPES`.
   - Checks file size against `MAX_COVER_FILE_SIZE` (5 MB).
   - Fails immediately on client if invalid without contacting storage.
2. **Path Construction:**
   - Obtains authenticated user UID from `supabase.auth.getUser()`.
   - Constructs path: `${user.id}/${courseId}/${timestamp}-${sanitizedName}.${ext}`.
   - Strictly satisfies `(storage.foldername(name))[1] = auth.uid()` and `(storage.foldername(name))[2] = courseId`.
3. **Public URL Generation:**
   - Obtains public URL via `supabase.storage.from("course-covers").getPublicUrl(storagePath)`.
   - Returns `{ path, publicUrl }`.
   - Stored in `courses.cover_image_path`.
4. **Orphan Cleanup (`deleteCourseCover`):**
   - Deletes prior storage object when replacing or removing a cover image.

> [!NOTE]
> **Creation Lifecycle Dependency:** Because the storage policy mandates `_internal.owns_course(...)`, a course record must exist in PostgreSQL before storage objects can be uploaded under `{instructor_uid}/{course_id}/`. Course creation scaffolds the record first as `draft`, and cover images can then be uploaded and attached seamlessly in the course editor.

---

## 6. Query Invalidation & Cache Isolation Matrix

Following TanStack Query v5 best practices, mutations execute targeted invalidations using the strongly typed key factory in `src/lib/query-keys.ts`:

| Operation | Hook | Primary Invalidation | Secondary Invalidation | Cache Isolation Safeguard |
| :--- | :--- | :--- | :--- | :--- |
| **Create Course** | `useCreateCourse` | `courses.instructor(instructorId)` | None | Scoped strictly to creating instructor's UID. |
| **Update Course** | `useUpdateCourse` | `courses.detail(id)`, `courses.detail(slug)` | `courses.instructor(instructorId)` | Invalidates `courses.catalog()` only if updated status is `published`. |
| **Delete Course** | `useDeleteCourse` | `courses.instructor(instructorId)` | `courses.catalog()` | Ensures deleted course is immediately evicted from public catalog and instructor list. |
| **Create Lesson** | `useCreateLesson` | `lessons.byCourse(courseId)` | `courses.detail(courseId)` | Curriculum list and course lesson counts refreshed. |
| **Update Lesson** | `useUpdateLesson` | `lessons.detail(lessonId)` | `lessons.byCourse(courseId)`, `courses.detail(courseId)` | Detail, list, and parent course caches refreshed. |
| **Delete Lesson** | `useDeleteLesson` | `lessons.byCourse(courseId)` | `lessons.detail(lessonId)`, `courses.detail(courseId)` | Evicts lesson and refreshes parent course. |
| **Reorder Lessons** | `useReorderLessons` | `lessons.byCourse(courseId)` | `courses.detail(courseId)` | Synchronizes positions across cache entries. |
| **Logout / Account Switch** | `onAuthStateChange` | `queryClient.clear()` | Memory purge | All cached queries cleared to prevent cross-account data leaks. |

---

## 7. Security & Database RLS Considerations

1. **Instructor Role Guard:**
   - PostgreSQL RLS enforces `_internal.is_instructor(auth.uid())` on course inserts, updates, and deletes.
   - The Studio Overview UI detects user role via `useCurrentProfile()` and surfaces an advisory banner if an authenticated user with `role = 'learner'` visits the studio.
2. **Ownership Transfer Defense:**
   - Trigger `prevent_course_instructor_transfer` prevents modifying `instructor_id` directly unless validated by `_internal.is_admin()`. The form never renders or transmits `instructor_id`.
3. **Publication Lifecycle Integrity:**
   - Trigger `validate_course_publication` blocks creating a course directly as `published`.
   - Trigger `validate_course_publication` blocks updating a course to `published` if it has 0 lessons.
   - Statement trigger `maintain_course_publication_integrity` automatically demotes a published course back to `draft` if all its lessons are deleted.
4. **Lesson Course Association Immutability:**
   - Trigger `prevent_lesson_course_mutation` prevents moving lessons to other courses on update.
5. **Private Media Isolation:**
   - The private bucket `lesson-media` is never made public.
   - Visitors cannot access lesson media without enrollment unless `preview_available = true` on a published course.

---

## 8. Verification & Test Results

### 1. Unit & Integration Test Suite (`npm test`)
Executed via Node.js native test runner with custom TS module loader:
```
✔ useAuthStore initializes in loading state with null user
✔ useAuthStore.setUser sets safe user and updates status to authenticated
✔ useAuthStore.clearUser resets state on logout
✔ Instructor Cache: course creation invalidates instructor courses query
✔ Instructor Cache: course publication invalidates both detail, instructor list, and public catalog
✔ Instructor Cache: lesson mutations invalidate course lessons and course detail
✔ Instructor service: createCourse rejects unauthenticated callers
✔ Instructor service: createCourse auto-generates slug and binds instructor_id
✔ Instructor service: updateCourse validates ID and updates course
✔ Instructor service: deleteCourse deletes target course by ID
✔ Instructor service: createLesson, updateLesson, and deleteLesson operate on curriculum
✔ Instructor service: reorderLessons batches updates per lesson
✔ Instructor storage: uploadCourseCover strictly builds RLS-compliant storage path
✔ Instructor storage: deleteCourseCover removes file from course-covers bucket
✔ Instructor validation: createCourseSchema validates valid draft course input
✔ Instructor validation: createCourseSchema rejects invalid titles and non-draft status
✔ Instructor validation: createCourseSchema validates slug format strictly
✔ Instructor validation: updateCourseSchema validates partial updates and status change
✔ Instructor validation: createLessonSchema requires valid course UUID and title
✔ Instructor validation: updateLessonSchema validates partial updates
✔ Instructor validation: validateCourseCoverFile validates file formats and size
✔ Mutation Invalidation: targeted invalidation only refetches affected queries
✔ Mutation Invalidation: enrollment invalidation isolates learner caches
✔ QueryClient: configuration defaults adhere to architectural specifications
✔ QueryClient: retry logic suppresses retries on auth or permission errors
✔ QueryClient: cache isolation on logout clears user data
✔ Query Keys: profile keys are structured and user-scoped
✔ Query Keys: course catalog queries are separated from private instructor queries
✔ Query Keys: lesson keys support course listing and detail lookup
✔ Query Keys: enrollment keys are strictly scoped to learner ID
✔ Query Keys: lesson progress keys isolate learner data
✔ Security check: No service-role key or JWT secrets in source code
✔ Security check: .env.example contains only placeholders
✔ Profile service: handles missing auth session gracefully
✔ Profile service: throws meaningful error when Supabase query fails
✔ Profile service: getProfileById fetches profile and requires userId
✔ Profile service: update validates input before executing
✔ Course service: catalog returns empty array when no courses exist
✔ Course service: getCourseDetail resolves detail with sorted lessons
✔ Course service: getInstructorCourses fetches courses for given instructor
✔ Course service: creates course with 'draft' status
✔ Lesson service: getLessonsByCourse returns ordered lessons
✔ Lesson service: validates lesson input and rejects invalid course UUID
✔ Enrollment service: handles empty enrollment list cleanly
✔ Enrollment service: enrollInCourse attaches authenticated user ID
✔ Progress service: getLearnerProgress fetches learner progress records
✔ Progress service: validates lessonId and requires authentication
✔ loginSchema validates correct credentials
✔ loginSchema rejects invalid email and short password
✔ registerSchema validates matching passwords and full name
✔ registerSchema rejects mismatched confirm password
✔ registerSchema rejects short full name

ℹ tests 52 | pass 52 | fail 0 (100% Passing)
```

### 2. Type Checking (`npm run typecheck`)
```
> educore@0.1.0 typecheck
> tsc --noEmit
Exit code: 0 (0 errors)
```

### 3. Linting (`npm run lint`)
```
> educore@0.1.0 lint
> eslint
Exit code: 0 (0 errors, 0 warnings)
```

### 4. End-to-End Test Suite (`npm run test:e2e`)
Executed with Playwright against Next.js production server:
```
Running 10 tests using 6 workers

ok 1 [chromium] › tests/e2e/auth.spec.ts:19:3 › Behavior 9a: Login form displays validation errors
ok 2 [chromium] › tests/e2e/auth.spec.ts:4:3 › Behavior 1: Anonymous visitor opening /dashboard is redirected
ok 3 [chromium] › tests/e2e/auth.spec.ts:12:3 › Behavior 2: Anonymous visitor opening root / is redirected
ok 4 [chromium] › tests/e2e/auth.spec.ts:42:3 › Behavior 9b: Register form validates matching passwords
ok 5 [chromium] › tests/e2e/auth.spec.ts:58:3 › Navigation: Links between /login and /register work
ok 6 [chromium] › tests/e2e/instructor-studio.spec.ts:4:3 › Behavior 1: Anonymous visitor to /instructor is redirected
ok 7 [chromium] › tests/e2e/instructor-studio.spec.ts:20:3 › Behavior 3: Anonymous visitor to /instructor/courses/new is redirected
ok 8 [chromium] › tests/e2e/instructor-studio.spec.ts:12:3 › Behavior 2: Anonymous visitor to /instructor/courses is redirected
ok 9 [chromium] › tests/e2e/instructor-studio.spec.ts:28:3 › Behavior 4: Anonymous visitor to curriculum is protected
ok 10 [chromium] › tests/e2e/instructor-studio.spec.ts:36:3 › Behavior 5: Anonymous visitor to edit is protected

10 passed (8.9s)
```

### 5. Production Build (`npm run build`)
```
▲ Next.js 16.4.6 (Turbopack)
✓ Compiled successfully in 4.5s
✓ Finished TypeScript in 6.7s
✓ Generating static pages using 11 workers (5/5) in 443ms

Route (app)
┌ ƒ /
├ ○ /_not-found
├ ƒ /dashboard
├ ƒ /instructor
├ ƒ /instructor/courses
├ ƒ /instructor/courses/[courseId]
├ ƒ /instructor/courses/[courseId]/curriculum
├ ƒ /instructor/courses/[courseId]/edit
├ ƒ /instructor/courses/new
├ ○ /login
└ ○ /register

ƒ Proxy (Middleware)
○ (Static)   prerendered as static content
ƒ (Dynamic)  server-rendered on demand
Exit code: 0
```

---

## 9. Incomplete Functionality & Future Roadmap

All requirements for Sprint 15 Stage 3A (Instructor Studio CRUD Operations) have been implemented and validated against production constraints.

The following areas are intentionally deferred to future sprint stages as scheduled in the EduCore roadmap:
1. **Video/Media Transcoding & Resumable Large Uploads:** Direct upload of large video lessons into `lesson-media` via Tus/multipart chunking is scheduled for Sprint 16.
2. **Learner Engagement Analytics & Financial Reporting:** Charts, revenue metrics, and learner retention graphs are scheduled for Sprint 17.
3. **Stripe & Commercial Checkout:** Paid enrollment transaction flows are scheduled for Sprint 18.
