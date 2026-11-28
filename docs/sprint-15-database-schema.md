# EduCore LMS — Sprint 15 Database Architecture & Security Foundation

> **Engineering Track:** Advanced Frontend Specialist  
> **Document Status:** Architectural Specification & Hardened Migration Blueprint  
> **Target Version:** Sprint 15 (Stage 1.7 — Existing User Profile Backfill Migration)  
> **Database Engine:** PostgreSQL 15+ (Supabase)  
> **Storage Provider:** Supabase Storage (S3-compatible)  
> **Related Sprint 14 Documentation:** [sprint-14-auth.md](file:///d:/My%20Company%20work/Sprint%2015%20(%20Educore)/docs/sprint-14-auth.md)

---

## 1. Executive Summary

Sprint 15 establishes the production-grade persistence and security backbone for EduCore LMS. Moving beyond the Sprint 14 authentication walking skeleton, this architecture provides a relational data model with strict Row Level Security (RLS), automated profile provisioning, role escalation protection, defensive integrity triggers, and storage buckets for public marketing assets and private lesson media.

Following the Stage 1.2 Final Engineering Corrections and Stage 1.7 Existing User Profile Backfill rounds, critical vulnerabilities and architectural edge-cases have been definitively addressed:
1. **Security Definer Role Validation:** Removed invalid schema qualification on `current_user` and eliminated the dangerous assumption that `CURRENT_USER` represents the caller inside `SECURITY DEFINER` functions. Implemented `_internal.is_admin()` evaluating verified `service_role` JWT claims and database superuser session context.
2. **Standard SQL Syntax:** Replaced invalid schema-qualified `pg_catalog.coalesce` calls in `handle_new_user()` with standard SQL `COALESCE(...)`.
3. **Composite Foreign Key Deletion Integrity:** Implemented PostgreSQL 15+ column-list action `ON DELETE SET NULL (last_viewed_lesson_id)` on the composite foreign key `(last_viewed_lesson_id, course_id) REFERENCES lessons(id, course_id)`. Deleting a referenced lesson clears only `last_viewed_lesson_id` while preserving `course_id` (which remains `NOT NULL`).
4. **Circular RLS Elimination:** Removed recursive cross-table queries across `profiles`, `courses`, `lessons`, `enrollments`, and `lesson_progress`. Encapsulated cross-table permission checks inside `STABLE SECURITY DEFINER` helper functions housed in a private `_internal` schema with empty search paths (`SET search_path = ''`).
5. **Least-Privilege SQL Grants:** Enforced defense-in-depth table-level `GRANT` and `REVOKE` statements. Anonymous visitors are restricted strictly to `SELECT` on public resources (`profiles`, `courses`, `lessons`); client roles are denied `DELETE` on `profiles`.
6. **Course Publication Integrity:** Implemented `maintain_course_publication_integrity()` statement trigger that transactionally demotes a published course to `draft` if all its lessons are deleted, guaranteeing that no published course can exist without curriculum content.
7. **Existing User Profile Backfill (Additive Migration):** Implemented separate follow-up migration `20261123150000_backfill_existing_auth_profiles.sql` to backfill missing profiles for auth users who registered prior to the creation of `public.profiles`. Hardcodes `role = 'learner'`, defends against privilege escalation from untrusted user metadata, trims whitespace, applies cascade fallbacks (`full_name` -> `name` -> email username -> `'Learner'`), sanitizes empty avatars to `NULL`, and uses `ON CONFLICT (id) DO NOTHING` to preserve existing profiles and ensure repeatable idempotency.

---

## 2. Entity-Relationship Model

```mermaid
erDiagram
    PROFILES ||--o{ COURSES : "authors (instructor_id)"
    PROFILES ||--o{ ENROLLMENTS : "registers (learner_id)"
    PROFILES ||--o{ LESSON_PROGRESS : "records (learner_id)"
    COURSES ||--o{ LESSONS : "contains (course_id)"
    COURSES ||--o{ ENROLLMENTS : "receives (course_id)"
    LESSONS ||--o{ LESSON_PROGRESS : "tracks (lesson_id)"
    LESSONS ||--o| ENROLLMENTS : "(last_viewed_lesson_id, course_id)"

    PROFILES {
        uuid id PK "references auth.users"
        text full_name
        text role "learner | instructor"
        text avatar_url
        timestamptz created_at
        timestamptz updated_at
    }

    COURSES {
        uuid id PK
        uuid instructor_id FK "references profiles(id)"
        text title
        text slug UK
        text description
        text category
        text level "beginner | intermediate | advanced"
        text cover_image_path
        integer estimated_duration_minutes
        text status "draft | published"
        timestamptz created_at
        timestamptz updated_at
    }

    LESSONS {
        uuid id PK
        uuid course_id FK "references courses(id)"
        text title
        text description
        text section_title
        integer position
        integer duration_seconds
        text media_path
        boolean preview_available
        timestamptz created_at
        timestamptz updated_at
    }

    ENROLLMENTS {
        uuid id PK
        uuid learner_id FK "references profiles(id)"
        uuid course_id FK "references courses(id)"
        timestamptz enrolled_at
        uuid last_viewed_lesson_id FK "(last_viewed_lesson_id, course_id) references lessons(id, course_id)"
    }

    LESSON_PROGRESS {
        uuid id PK
        uuid learner_id FK "references profiles(id)"
        uuid lesson_id FK "references lessons(id)"
        timestamptz completed_at
        integer last_position_seconds
        timestamptz updated_at
    }
```

---

## 3. Relational Database Schema & Field Descriptions

### 3.1 `_internal` Schema & Security Helper Functions
Private schema excluded from PostgREST exposure. Houses `SECURITY DEFINER` helpers executed with search_path safety (`SET search_path = ''`).

| Function | Return Type | Role / Purpose |
|---|---|---|
| `_internal.is_admin()` | `boolean` | Verifies authenticated caller context is `service_role` or a superuser session (`postgres`, `supabase_admin`). Prevents unauthorized role and course ownership transfers. |
| `_internal.is_instructor(p_user_id)` | `boolean` | Validates whether `p_user_id` has the `instructor` role without triggering RLS recursion on `public.profiles`. |
| `_internal.owns_course(p_course_id, p_user_id)` | `boolean` | Validates course ownership without re-evaluating RLS on `public.courses`. |
| `_internal.is_course_published(p_course_id)` | `boolean` | Checks if a course is published without recursive RLS checks. |
| `_internal.is_enrolled(p_course_id, p_user_id)` | `boolean` | Checks active enrollment without triggering RLS on `public.enrollments`. |
| `_internal.has_enrolled_learner(p_instructor_id, p_learner_id)` | `boolean` | Checks whether an instructor has a learner enrolled in any of their courses (for profile privacy scoping). |
| `_internal.owns_lesson_course(p_lesson_id, p_user_id)` | `boolean` | Confirms if a lesson belongs to a course owned by the instructor. |
| `_internal.lesson_belongs_to_course(p_lesson_id, p_course_id)` | `boolean` | Verifies lesson course association. |
| `_internal.can_record_progress(p_lesson_id, p_user_id)` | `boolean` | Confirms whether a learner is enrolled in the parent course of a lesson. |

---

### 3.2 `public.profiles`
Extends Supabase's `auth.users` with LMS application identity. Created automatically upon user registration via the `handle_new_user()` trigger.

| Field | Type | Constraints / Defaults | Description |
|---|---|---|---|
| `id` | `UUID` | `PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE` | Matches the authenticated user's `auth.uid()`. |
| `full_name` | `TEXT` | `NOT NULL` | Learner/instructor display name. |
| `role` | `TEXT` | `NOT NULL DEFAULT 'learner' CHECK (role IN ('learner', 'instructor'))` | User role boundary. |
| `avatar_url` | `TEXT` | `NULL` | Public avatar image URL or storage path. |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT timezone('utc'::text, now())` | Record creation timestamp. |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT timezone('utc'::text, now())` | Timestamp updated via `handle_updated_at()`. |

> [!IMPORTANT]
> **Role Escalation Protection:** Trigger `prevent_self_role_escalation` calls `_internal.is_admin()`. Regular authenticated users (learners or instructors) cannot alter their own or others' roles.
> **Orphan Defense:** Direct client `DELETE` on `public.profiles` is revoked. Profile deletion occurs exclusively via cascading deletion from `auth.users`.

---

### 3.3 `public.courses`
Represents courses authored by instructors.

| Field | Type | Constraints / Defaults | Description |
|---|---|---|---|
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Unique course identifier. |
| `instructor_id` | `UUID` | `NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT` | Profile ID of the course creator. |
| `title` | `TEXT` | `NOT NULL` | Course title. |
| `slug` | `TEXT` | `NOT NULL UNIQUE` | SEO and route-friendly identifier (e.g. `advanced-nextjs-architecture`). |
| `description` | `TEXT` | `NULL` | Markdown or rich summary of the course. |
| `category` | `TEXT` | `NOT NULL` | Primary subject (e.g. `Frontend`, `DevOps`). |
| `level` | `TEXT` | `NOT NULL DEFAULT 'beginner' CHECK (level IN ('beginner', 'intermediate', 'advanced'))` | Difficulty level. |
| `cover_image_path` | `TEXT` | `NULL` | Storage path in bucket `course-covers`. |
| `estimated_duration_minutes` | `INTEGER` | `NOT NULL DEFAULT 0 CHECK (estimated_duration_minutes >= 0)` | Total expected course duration. |
| `status` | `TEXT` | `NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published'))` | Drafts are visible only to the owning instructor; published courses are public. |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT timezone('utc'::text, now())` | Timestamp created. |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT timezone('utc'::text, now())` | Timestamp updated. |

> [!NOTE]
> **Publication Lifecycle:** Trigger `validate_course_publication` blocks inserting a course directly as `published` and blocks updating `status` to `published` if the course has 0 lessons.
> **Ownership Immutability:** Trigger `prevent_course_instructor_transfer` prevents modifying `instructor_id` directly unless validated by `_internal.is_admin()`.

---

### 3.4 `public.lessons`
Individual curriculum lessons under a course.

| Field | Type | Constraints / Defaults | Description |
|---|---|---|---|
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Unique lesson identifier. |
| `course_id` | `UUID` | `NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE` | Parent course reference. |
| `title` | `TEXT` | `NOT NULL` | Lesson title. |
| `description` | `TEXT` | `NULL` | Detailed lesson notes / instructions. |
| `section_title` | `TEXT` | `NOT NULL DEFAULT 'Overview'` | Section module header grouping lessons. |
| `position` | `INTEGER` | `NOT NULL CHECK (position >= 0)` | 0-based sequence order within the course. |
| `duration_seconds` | `INTEGER` | `NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0)` | Duration of video or study time. |
| `media_path` | `TEXT` | `NULL` | Path to video or document in bucket `lesson-media`. |
| `preview_available` | `BOOLEAN` | `NOT NULL DEFAULT false` | If true, non-enrolled visitors can watch this lesson. |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT timezone('utc'::text, now())` | Timestamp created. |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT timezone('utc'::text, now())` | Timestamp updated. |

**Constraints & Triggers:**
- `CONSTRAINT uq_course_lesson_position UNIQUE (course_id, position) DEFERRABLE INITIALLY DEFERRED;` (Supports atomic transaction reordering).
- `CONSTRAINT uq_lessons_id_course_id UNIQUE (id, course_id);` (Enables composite foreign key verification on enrollments).
- Trigger `prevent_lesson_course_mutation` prevents moving lessons to other courses on update.
- Trigger `maintain_course_publication_integrity` automatically demotes parent course to `draft` if all lessons are deleted.

---

### 3.5 `public.enrollments`
Tracks learner course registrations.

| Field | Type | Constraints / Defaults | Description |
|---|---|---|---|
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Unique enrollment record. |
| `learner_id` | `UUID` | `NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE` | Profile of enrolled learner. |
| `course_id` | `UUID` | `NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE` | Course being enrolled into. |
| `enrolled_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT timezone('utc'::text, now())` | Enrollment timestamp. |
| `last_viewed_lesson_id` | `UUID` | `NULL` | Bookmarked lesson to resume study. |

**Constraints:**
- `CONSTRAINT uq_learner_course_enrollment UNIQUE (learner_id, course_id);` (Prevents duplicate enrollments).
- `CONSTRAINT fk_enrollments_last_viewed_lesson FOREIGN KEY (last_viewed_lesson_id, course_id) REFERENCES public.lessons(id, course_id) ON DELETE SET NULL (last_viewed_lesson_id);` (PostgreSQL 15+ column-list action ensures deleting the referenced lesson clears `last_viewed_lesson_id` while leaving `course_id` intact and non-null).
- Trigger `prevent_enrollment_mutation` ensures `learner_id` and `course_id` are strictly immutable on update.

---

### 3.6 `public.lesson_progress`
Tracks per-lesson progress and completion state.

| Field | Type | Constraints / Defaults | Description |
|---|---|---|---|
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Unique progress record. |
| `learner_id` | `UUID` | `NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE` | Enrolled learner. |
| `lesson_id` | `UUID` | `NOT NULL REFERENCES public.lessons(id) ON DELETE CASCADE` | Lesson completed or viewed. |
| `completed_at` | `TIMESTAMPTZ` | `NULL` | Timestamp when marked complete (`NULL` if in progress). |
| `last_position_seconds` | `INTEGER` | `NOT NULL DEFAULT 0 CHECK (last_position_seconds >= 0)` | Resume playback timestamp in seconds. |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT timezone('utc'::text, now())` | Last activity timestamp. |

**Constraints:**
- `CONSTRAINT uq_learner_lesson_progress UNIQUE (learner_id, lesson_id);` (Guarantees one progress record per learner per lesson).
- Trigger `prevent_lesson_progress_mutation` ensures `learner_id` and `lesson_id` cannot be modified on update.

### 3.7 Follow-up Additive Migration: `20261123150000_backfill_existing_auth_profiles.sql`
Creates profile records for Supabase Auth users who registered before the original profiles table existed, preserving the original verified schema migration (`20261123145000_create_educore_schema.sql`) untouched.

```sql
INSERT INTO public.profiles (
    id,
    full_name,
    role,
    avatar_url
)
SELECT
    u.id,
    COALESCE(
        NULLIF(pg_catalog.btrim(u.raw_user_meta_data->>'full_name'), ''),
        NULLIF(pg_catalog.btrim(u.raw_user_meta_data->>'name'), ''),
        NULLIF(pg_catalog.split_part(COALESCE(u.email, ''), '@', 1), ''),
        'Learner'
    ),
    'learner',
    NULLIF(pg_catalog.btrim(u.raw_user_meta_data->>'avatar_url'), '')
FROM auth.users AS u
ON CONFLICT (id) DO NOTHING;
```

**Security & Integrity Guarantees:**
- **Role Elevation Defense:** Hardcoded `'learner'` role ensures untrusted client metadata (`role: 'instructor'` or `role: 'admin'`) can never grant instructor privileges during backfill.
- **Idempotency & Record Preservation:** `ON CONFLICT (id) DO NOTHING` guarantees existing profiles (such as instructors appointed prior to migration) are never modified, and repeated executions produce zero duplicates.
- **Whitespace Sanitization & Fallbacks:** Trims whitespace with `btrim` and resolves `full_name` gracefully: `full_name` -> `name` -> email username prefix -> default `'Learner'`.
- **Avatar Sanitization:** Empty or whitespace-only avatar strings are converted to `NULL` via `NULLIF(..., '')`.
- **Preserved Triggers:** Does not interfere with the active `on_auth_user_created` trigger for ongoing registrations.

---

## 4. SQL Privileges & Table Grants Matrix

| Table | `anon` | `authenticated` | `service_role` / `postgres` | Notes |
|---|---|---|---|---|
| **profiles** | `SELECT` | `SELECT, INSERT, UPDATE` | `ALL` | Direct `DELETE` strictly revoked for client roles. |
| **courses** | `SELECT` | `SELECT, INSERT, UPDATE, DELETE` | `ALL` | Row operations governed by RLS. |
| **lessons** | `SELECT` | `SELECT, INSERT, UPDATE, DELETE` | `ALL` | Row operations governed by RLS. |
| **enrollments** | *None* | `SELECT, INSERT, UPDATE, DELETE` | `ALL` | Anon has no privileges on enrollments. |
| **lesson_progress** | *None* | `SELECT, INSERT, UPDATE, DELETE` | `ALL` | Anon has no privileges on progress records. |

---

## 5. Row Level Security (RLS) Policy Matrix (Non-Recursive)

| Table | Operation | Policy Name | Permitted Roles | Policy Rule / Check |
|---|---|---|---|---|
| **profiles** | `SELECT` | `Instructors are viewable by public` | `anon`, `authenticated` | `role = 'instructor'` |
| | `SELECT` | `Users can view own profile` | `authenticated` | `auth.uid() = id` |
| | `SELECT` | `Instructors can view profiles of enrolled learners` | `authenticated` | `_internal.has_enrolled_learner(auth.uid(), id)` |
| | `INSERT` | `Users can insert own profile` | `authenticated` | `auth.uid() = id AND role = 'learner'` |
| | `UPDATE` | `Users can update own profile` | `authenticated` | `auth.uid() = id` (role modification blocked by trigger) |
| | `DELETE` | *None* (Revoked) | *None* | Direct client DELETE prohibited via SQL grants |
| **courses** | `SELECT` | `Published courses viewable by all, drafts by owner or enrolled` | `anon`, `authenticated` | `status = 'published' OR auth.uid() = instructor_id OR _internal.is_enrolled(id, auth.uid())` |
| | `INSERT` | `Instructors can create own courses` | `authenticated` | `auth.uid() = instructor_id AND _internal.is_instructor(auth.uid())` |
| | `UPDATE` | `Instructors can update own courses` | `authenticated` | `auth.uid() = instructor_id AND _internal.is_instructor(auth.uid())` |
| | `DELETE` | `Instructors can delete own courses` | `authenticated` | `auth.uid() = instructor_id AND _internal.is_instructor(auth.uid())` |
| **lessons** | `SELECT` | `Lessons readable by owner, previewers, or enrolled learners` | `anon`, `authenticated` | `_internal.owns_course(...)` OR `(preview_available AND _internal.is_course_published(...))` OR `(_internal.is_course_published(...) AND _internal.is_enrolled(...))` |
| | `INSERT` | `Instructors can insert lessons for own courses` | `authenticated` | `_internal.owns_course(...) AND _internal.is_instructor(...)` |
| | `UPDATE` | `Instructors can update lessons for own courses` | `authenticated` | `_internal.owns_course(...) AND _internal.is_instructor(...)` |
| | `DELETE` | `Instructors can delete lessons for own courses` | `authenticated` | `_internal.owns_course(...) AND _internal.is_instructor(...)` |
| **enrollments** | `SELECT` | `Enrollments readable by learner and course instructor` | `authenticated` | `learner_id = auth.uid() OR _internal.owns_course(course_id, auth.uid())` |
| | `INSERT` | `Learners can enroll in published courses as themselves` | `authenticated` | `learner_id = auth.uid() AND _internal.is_course_published(course_id)` |
| | `UPDATE` | `Learners can update own enrollment` | `authenticated` | `learner_id = auth.uid()` AND lesson belongs to course |
| | `DELETE` | `Learners can delete own enrollment` | `authenticated` | `learner_id = auth.uid()` |
| **lesson_progress** | `SELECT` | `Lesson progress readable by learner and course instructor` | `authenticated` | `learner_id = auth.uid() OR _internal.owns_lesson_course(lesson_id, auth.uid())` |
| | `INSERT` | `Learners can insert own lesson progress for enrolled courses` | `authenticated` | `learner_id = auth.uid() AND _internal.can_record_progress(lesson_id, auth.uid())` |
| | `UPDATE` | `Learners can update own lesson progress` | `authenticated` | `learner_id = auth.uid() AND _internal.can_record_progress(lesson_id, auth.uid())` |
| | `DELETE` | `Learners can delete own lesson progress` | `authenticated` | `learner_id = auth.uid()` |

---

## 6. Storage Security Architecture

```
supabase-storage/
├── course-covers/ (public: true, 5MB limit)
│   └── {instructor_uid}/
│       └── {course_id}/
│           └── cover.webp
│
└── lesson-media/ (public: false, 500MB limit)
    └── {course_id}/
        └── {lesson_id}/
            └── video.mp4
```

### 6.1 Storage Bucket Rules
- **`course-covers` (Public):**
  - Allowed MIME types: `image/jpeg`, `image/png`, `image/webp` (SVG strictly prohibited to prevent Stored XSS).
  - Max file size: 5 MB.
  - Path structure: `{instructor_uid}/{course_id}/{filename}`.
  - Upload permission: Requires `_internal.is_instructor(auth.uid())`, `{instructor_uid} = auth.uid()`, and `_internal.owns_course(course_id, auth.uid())`.
- **`lesson-media` (Private):**
  - Allowed MIME types: `video/mp4`, `video/webm`, `video/quicktime`, `application/pdf`.
  - Max file size: 500 MB.
  - Path structure: `{course_id}/{lesson_id}/{filename}`.
  - Read permission: Requires either:
    1. Caller is the instructor owning `{course_id}` via `_internal.owns_course(...)`.
    2. Caller is an actively enrolled learner in `{course_id}` (which must be published).
    3. The lesson `{lesson_id}` in `{course_id}` has `preview_available = true` and course is published.
  - Write permission: Restricted strictly to the instructor owning `{course_id}` with `{lesson_id}` verified to belong to that course via `_internal.lesson_belongs_to_course(...)`.

---

## 7. Database Policy Testing with pgTAP

Database policy tests are located in:  
[01_schema_and_rls.test.sql](file:///d:/My%20Company%20work/Sprint%2015%20(%20Educore)/supabase/tests/database/01_schema_and_rls.test.sql)

The test suite contains **90 planned assertions** covering:
- Schema & Table existence (5 assertions)
- Internal schema & helper functions existence (2 assertions)
- Primary key constraints (5 assertions)
- Unique and composite constraints (5 assertions)
- Explicit table privileges / least-privilege checks (6 assertions)
- Row Level Security (RLS) enabled on all 5 tables (5 assertions)
- Policy existence checks (9 assertions)
- Storage bucket integrity & configuration (2 assertions)
- Behavioral positive and negative security tests across 6 representative identities (Anonymous visitor, Learner A, Learner B, Instructor A, Instructor B, service_role) (40 assertions)
- Profile backfill & idempotency verification (Scenario J: 11 assertions covering orphaned user provisioning, untrusted metadata escalation defense, whitespace trimming, cascade name fallbacks, avatar sanitization, existing profile immutability, and repeated execution idempotency)
