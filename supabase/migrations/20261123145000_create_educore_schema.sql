-- =============================================================================
-- EduCore LMS — Sprint 15: Database Architecture & Security Foundation
-- Migration: 20261123145000_create_educore_schema.sql
-- Description: Creates the 5 core LMS tables (profiles, courses, lessons,
--              enrollments, lesson_progress), updated_at triggers, auth hooks,
--              defensive mutation triggers, non-recursive Row Level Security (RLS)
--              policies via private security-definer helpers, storage buckets,
--              and storage RLS policies.
-- Safety: Non-destructive, idempotent (uses IF NOT EXISTS / ON CONFLICT).
-- Security Review: Hardened against privilege escalation, search_path hijacking,
--                  SVG XSS, cross-course lesson injection, enrollment hijacking,
--                  circular RLS recursion, and orphaned auth records.
-- =============================================================================

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- =============================================================================
-- 1. UNEXPOSED INTERNAL SCHEMA & SECURITY DEFINER HELPER FUNCTIONS
-- =============================================================================
-- Private schema for non-recursive RLS policy evaluators and administrative checks.
-- Excluded from PostgREST exposure; executable only by permitted database roles.

CREATE SCHEMA IF NOT EXISTS _internal;
REVOKE ALL ON SCHEMA _internal FROM PUBLIC;
GRANT USAGE ON SCHEMA _internal TO anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Helper: Validate trusted administrative context
-- Resolves verified service_role JWT context or database superuser session.
-- Avoids vulnerable CURRENT_USER checks inside SECURITY DEFINER functions.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION _internal.is_admin()
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_jwt_role text;
  v_claims text;
BEGIN
  -- 1. Check direct JWT claim role
  v_jwt_role := NULLIF(pg_catalog.current_setting('request.jwt.claim.role', true), '');
  
  -- 2. Fallback to raw JWT claims JSON payload
  IF v_jwt_role IS NULL THEN
    v_claims := NULLIF(pg_catalog.current_setting('request.jwt.claims', true), '');
    IF v_claims IS NOT NULL THEN
      BEGIN
        v_jwt_role := (v_claims::jsonb ->> 'role');
      EXCEPTION WHEN OTHERS THEN
        v_jwt_role := NULL;
      END;
    END IF;
  END IF;

  -- 3. If explicit service_role JWT is present
  IF v_jwt_role = 'service_role' THEN
    RETURN true;
  END IF;

  -- 4. Check Supabase auth.role() context
  IF auth.role() = 'service_role' THEN
    RETURN true;
  END IF;

  -- 5. Direct database superuser/admin session (e.g., psql / migration runner without client JWT)
  IF v_jwt_role IS NULL 
     AND (auth.role() IS NULL OR auth.role() = 'postgres')
     AND session_user IN ('postgres', 'supabase_admin') THEN
    RETURN true;
  END IF;

  RETURN false;
END;
$$;

-- -----------------------------------------------------------------------------
-- Helper: Verify user has 'instructor' role (bypasses profiles RLS)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION _internal.is_instructor(p_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF p_user_id IS NULL THEN
    RETURN false;
  END IF;
  RETURN EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = p_user_id AND role = 'instructor'
  );
END;
$$;

-- -----------------------------------------------------------------------------
-- Helper: Verify course instructor ownership (bypasses courses RLS)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION _internal.owns_course(p_course_id uuid, p_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF p_course_id IS NULL OR p_user_id IS NULL THEN
    RETURN false;
  END IF;
  RETURN EXISTS (
    SELECT 1 FROM public.courses
    WHERE id = p_course_id AND instructor_id = p_user_id
  );
END;
$$;

-- -----------------------------------------------------------------------------
-- Helper: Verify course publication status (bypasses courses RLS)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION _internal.is_course_published(p_course_id uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF p_course_id IS NULL THEN
    RETURN false;
  END IF;
  RETURN EXISTS (
    SELECT 1 FROM public.courses
    WHERE id = p_course_id AND status = 'published'
  );
END;
$$;

-- -----------------------------------------------------------------------------
-- Helper: Verify learner enrollment in course (bypasses enrollments RLS)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION _internal.is_enrolled(p_course_id uuid, p_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF p_course_id IS NULL OR p_user_id IS NULL THEN
    RETURN false;
  END IF;
  RETURN EXISTS (
    SELECT 1 FROM public.enrollments
    WHERE course_id = p_course_id AND learner_id = p_user_id
  );
END;
$$;

-- -----------------------------------------------------------------------------
-- Helper: Verify instructor has enrolled learner (bypasses profiles/enrollments RLS)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION _internal.has_enrolled_learner(p_instructor_id uuid, p_learner_id uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF p_instructor_id IS NULL OR p_learner_id IS NULL THEN
    RETURN false;
  END IF;
  RETURN EXISTS (
    SELECT 1 FROM public.enrollments e
    JOIN public.courses c ON c.id = e.course_id
    WHERE e.learner_id = p_learner_id
      AND c.instructor_id = p_instructor_id
  );
END;
$$;

-- -----------------------------------------------------------------------------
-- Helper: Verify lesson belongs to a course owned by instructor
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION _internal.owns_lesson_course(p_lesson_id uuid, p_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF p_lesson_id IS NULL OR p_user_id IS NULL THEN
    RETURN false;
  END IF;
  RETURN EXISTS (
    SELECT 1 FROM public.lessons l
    JOIN public.courses c ON c.id = l.course_id
    WHERE l.id = p_lesson_id AND c.instructor_id = p_user_id
  );
END;
$$;

-- -----------------------------------------------------------------------------
-- Helper: Verify lesson belongs to course
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION _internal.lesson_belongs_to_course(p_lesson_id uuid, p_course_id uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF p_lesson_id IS NULL OR p_course_id IS NULL THEN
    RETURN false;
  END IF;
  RETURN EXISTS (
    SELECT 1 FROM public.lessons
    WHERE id = p_lesson_id AND course_id = p_course_id
  );
END;
$$;

-- -----------------------------------------------------------------------------
-- Helper: Verify learner is enrolled in parent course of lesson
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION _internal.can_record_progress(p_lesson_id uuid, p_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF p_lesson_id IS NULL OR p_user_id IS NULL THEN
    RETURN false;
  END IF;
  RETURN EXISTS (
    SELECT 1 FROM public.lessons l
    JOIN public.enrollments e ON e.course_id = l.course_id
    WHERE l.id = p_lesson_id AND e.learner_id = p_user_id
  );
END;
$$;

-- Restrict execution on internal helpers
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA _internal FROM PUBLIC;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA _internal TO anon, authenticated, service_role;

-- =============================================================================
-- 2. UTILITY & SECURITY TRIGGER FUNCTIONS (HARDENED SEARCH_PATH & EXECUTION)
-- =============================================================================

-- Universal updated_at timestamp refresher
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = pg_catalog.timezone('utc'::pg_catalog.text, pg_catalog.now());
  RETURN NEW;
END;
$$;

-- Self-role escalation defense trigger: Prevents non-administrative users from altering their own role
CREATE OR REPLACE FUNCTION public.prevent_self_role_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF OLD.role IS DISTINCT FROM NEW.role THEN
    IF NOT _internal.is_admin() THEN
      RAISE EXCEPTION 'Direct role modification is restricted. Instructor promotion requires administrative approval.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- Automatic profile creation on new user signup
-- Fixed: Uses standard SQL COALESCE instead of invalid schema-qualified pg_catalog.coalesce
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, role, avatar_url)
  VALUES (
    NEW.id,
    COALESCE(
      NEW.raw_user_meta_data->>'full_name',
      NEW.raw_user_meta_data->>'name',
      pg_catalog.split_part(NEW.email, '@', 1),
      'Learner'
    ),
    'learner', -- Always default to learner. Metadata role is untrusted.
    NEW.raw_user_meta_data->>'avatar_url'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

-- Prevent unauthorized course instructor ownership transfer
CREATE OR REPLACE FUNCTION public.prevent_course_instructor_transfer()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF OLD.instructor_id IS DISTINCT FROM NEW.instructor_id THEN
    IF NOT _internal.is_admin() THEN
      RAISE EXCEPTION 'Course ownership cannot be transferred directly.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- Course publication state validator
CREATE OR REPLACE FUNCTION public.validate_course_publication()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  -- Prevent creating a new course directly as published (must have lessons first)
  IF TG_OP = 'INSERT' AND NEW.status = 'published' THEN
    RAISE EXCEPTION 'A course cannot be published upon initial creation. Add curriculum lessons before publishing.';
  END IF;

  -- Prevent publishing a course if it has 0 lessons
  IF TG_OP = 'UPDATE' AND NEW.status = 'published' AND OLD.status = 'draft' THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.lessons WHERE course_id = NEW.id
    ) THEN
      RAISE EXCEPTION 'Cannot publish course: A course must contain at least one lesson before publication.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- Prevent moving lessons between different courses (preserves media paths, progress, and bookmarks)
CREATE OR REPLACE FUNCTION public.prevent_lesson_course_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF OLD.course_id IS DISTINCT FROM NEW.course_id THEN
    RAISE EXCEPTION 'Moving a lesson to a different course is not permitted. Create a new lesson instead.';
  END IF;
  RETURN NEW;
END;
$$;

-- Prevent mutation of immutable enrollment identity keys
CREATE OR REPLACE FUNCTION public.prevent_enrollment_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF OLD.learner_id IS DISTINCT FROM NEW.learner_id THEN
    RAISE EXCEPTION 'Cannot transfer enrollment to another learner.';
  END IF;
  IF OLD.course_id IS DISTINCT FROM NEW.course_id THEN
    RAISE EXCEPTION 'Cannot modify course_id of an existing enrollment.';
  END IF;
  RETURN NEW;
END;
$$;

-- Prevent mutation of immutable lesson progress identity keys
CREATE OR REPLACE FUNCTION public.prevent_lesson_progress_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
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

-- Course publication integrity maintainer: Automatically reverts a published course to draft
-- if all its lessons have been deleted, preventing orphaned empty published courses.
CREATE OR REPLACE FUNCTION public.maintain_course_publication_integrity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.courses c
  SET status = 'draft'
  WHERE c.status = 'published'
    AND NOT EXISTS (
      SELECT 1 FROM public.lessons l WHERE l.course_id = c.id
    );
  RETURN NULL;
END;
$$;

-- Restrict execution on internal trigger functions
REVOKE EXECUTE ON FUNCTION public.handle_updated_at() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.prevent_self_role_escalation() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.prevent_course_instructor_transfer() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.validate_course_publication() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.prevent_lesson_course_mutation() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.prevent_enrollment_mutation() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.prevent_lesson_progress_mutation() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.maintain_course_publication_integrity() FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.handle_updated_at() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.prevent_self_role_escalation() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.handle_new_user() TO postgres, supabase_auth_admin, service_role;
GRANT EXECUTE ON FUNCTION public.prevent_course_instructor_transfer() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.validate_course_publication() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.prevent_lesson_course_mutation() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.prevent_enrollment_mutation() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.prevent_lesson_progress_mutation() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.maintain_course_publication_integrity() TO authenticated, service_role;

-- =============================================================================
-- 3. TABLE DEFINITIONS
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Table 1: PROFILES
-- Extends auth.users. Stores LMS-specific identity, full name, and role.
-- Role strictly defaults to 'learner'. Instructor promotion requires admin action.
-- Deletion from client is prohibited; deletion cascades only from auth.users.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'learner' CHECK (role IN ('learner', 'instructor')),
  avatar_url TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Trigger for profiles.updated_at
DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- Self-role escalation defense trigger
DROP TRIGGER IF EXISTS trg_prevent_self_role_escalation ON public.profiles;
CREATE TRIGGER trg_prevent_self_role_escalation
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_self_role_escalation();

-- Automatic profile creation on new user signup
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- -----------------------------------------------------------------------------
-- Table 2: COURSES
-- Stores course metadata, status (draft/published), category, and owning instructor.
-- Deletion consequence on instructor: ON DELETE RESTRICT to protect enrolled learners.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.courses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  instructor_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT NULL,
  category TEXT NOT NULL,
  level TEXT NOT NULL DEFAULT 'beginner' CHECK (level IN ('beginner', 'intermediate', 'advanced')),
  cover_image_path TEXT NULL,
  estimated_duration_minutes INTEGER NOT NULL DEFAULT 0 CHECK (estimated_duration_minutes >= 0),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Trigger for courses.updated_at
DROP TRIGGER IF EXISTS trg_courses_updated_at ON public.courses;
CREATE TRIGGER trg_courses_updated_at
  BEFORE UPDATE ON public.courses
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- Trigger to prevent instructor ownership transfer
DROP TRIGGER IF EXISTS trg_prevent_course_instructor_transfer ON public.courses;
CREATE TRIGGER trg_prevent_course_instructor_transfer
  BEFORE UPDATE ON public.courses
  FOR EACH ROW EXECUTE FUNCTION public.prevent_course_instructor_transfer();

-- Trigger to validate publication lifecycle
DROP TRIGGER IF EXISTS trg_validate_course_publication ON public.courses;
CREATE TRIGGER trg_validate_course_publication
  BEFORE INSERT OR UPDATE ON public.courses
  FOR EACH ROW EXECUTE FUNCTION public.validate_course_publication();

-- Indexes for courses
CREATE INDEX IF NOT EXISTS idx_courses_instructor_id ON public.courses(instructor_id);
CREATE INDEX IF NOT EXISTS idx_courses_status ON public.courses(status);
CREATE INDEX IF NOT EXISTS idx_courses_category ON public.courses(category);
CREATE INDEX IF NOT EXISTS idx_courses_slug ON public.courses(slug);

-- -----------------------------------------------------------------------------
-- Table 3: LESSONS
-- Stores curriculum lessons within a course. Supports sections and stable reordering.
-- Deletion consequence on course: ON DELETE CASCADE (lessons belong to course).
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.lessons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NULL,
  section_title TEXT NOT NULL DEFAULT 'Overview',
  position INTEGER NOT NULL CHECK (position >= 0),
  duration_seconds INTEGER NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
  media_path TEXT NULL,
  preview_available BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT uq_course_lesson_position UNIQUE (course_id, position) DEFERRABLE INITIALLY DEFERRED,
  CONSTRAINT uq_lessons_id_course_id UNIQUE (id, course_id)
);

-- Trigger for lessons.updated_at
DROP TRIGGER IF EXISTS trg_lessons_updated_at ON public.lessons;
CREATE TRIGGER trg_lessons_updated_at
  BEFORE UPDATE ON public.lessons
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- Trigger to prevent moving lessons between courses
DROP TRIGGER IF EXISTS trg_prevent_lesson_course_mutation ON public.lessons;
CREATE TRIGGER trg_prevent_lesson_course_mutation
  BEFORE UPDATE ON public.lessons
  FOR EACH ROW EXECUTE FUNCTION public.prevent_lesson_course_mutation();

-- Trigger to maintain publication integrity when lessons are deleted
DROP TRIGGER IF EXISTS trg_course_publication_integrity ON public.lessons;
CREATE TRIGGER trg_course_publication_integrity
  AFTER DELETE ON public.lessons
  FOR EACH STATEMENT
  EXECUTE FUNCTION public.maintain_course_publication_integrity();

-- Indexes for lessons
CREATE INDEX IF NOT EXISTS idx_lessons_course_id ON public.lessons(course_id);
CREATE INDEX IF NOT EXISTS idx_lessons_course_position ON public.lessons(course_id, position);

-- -----------------------------------------------------------------------------
-- Table 4: ENROLLMENTS
-- Tracks which learners are enrolled in which courses.
-- PostgreSQL 15+ syntax: ON DELETE SET NULL (last_viewed_lesson_id) ensures
-- that deleting a referenced lesson clears ONLY last_viewed_lesson_id while
-- course_id remains intact and NOT NULL.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  learner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  enrolled_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  last_viewed_lesson_id UUID NULL,
  CONSTRAINT uq_learner_course_enrollment UNIQUE (learner_id, course_id),
  CONSTRAINT fk_enrollments_last_viewed_lesson
    FOREIGN KEY (last_viewed_lesson_id, course_id)
    REFERENCES public.lessons(id, course_id)
    ON DELETE SET NULL (last_viewed_lesson_id)
);

-- Trigger to prevent modifying learner_id or course_id on existing enrollments
DROP TRIGGER IF EXISTS trg_prevent_enrollment_mutation ON public.enrollments;
CREATE TRIGGER trg_prevent_enrollment_mutation
  BEFORE UPDATE ON public.enrollments
  FOR EACH ROW EXECUTE FUNCTION public.prevent_enrollment_mutation();

-- Indexes for enrollments
CREATE INDEX IF NOT EXISTS idx_enrollments_learner_id ON public.enrollments(learner_id);
CREATE INDEX IF NOT EXISTS idx_enrollments_course_id ON public.enrollments(course_id);
CREATE INDEX IF NOT EXISTS idx_enrollments_last_viewed_lesson ON public.enrollments(last_viewed_lesson_id);

-- -----------------------------------------------------------------------------
-- Table 5: LESSON_PROGRESS
-- Tracks completion status and playback position for each lesson per learner.
-- A learner can have at most one progress entry per lesson.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.lesson_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  learner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  lesson_id UUID NOT NULL REFERENCES public.lessons(id) ON DELETE CASCADE,
  completed_at TIMESTAMPTZ NULL,
  last_position_seconds INTEGER NOT NULL DEFAULT 0 CHECK (last_position_seconds >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT uq_learner_lesson_progress UNIQUE (learner_id, lesson_id)
);

-- Trigger for lesson_progress.updated_at
DROP TRIGGER IF EXISTS trg_lesson_progress_updated_at ON public.lesson_progress;
CREATE TRIGGER trg_lesson_progress_updated_at
  BEFORE UPDATE ON public.lesson_progress
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- Trigger to prevent modifying learner_id or lesson_id on existing progress records
DROP TRIGGER IF EXISTS trg_prevent_lesson_progress_mutation ON public.lesson_progress;
CREATE TRIGGER trg_prevent_lesson_progress_mutation
  BEFORE UPDATE ON public.lesson_progress
  FOR EACH ROW EXECUTE FUNCTION public.prevent_lesson_progress_mutation();

-- Indexes for lesson_progress
CREATE INDEX IF NOT EXISTS idx_lesson_progress_learner_id ON public.lesson_progress(learner_id);
CREATE INDEX IF NOT EXISTS idx_lesson_progress_lesson_id ON public.lesson_progress(lesson_id);
CREATE INDEX IF NOT EXISTS idx_lesson_progress_completed ON public.lesson_progress(learner_id, completed_at);

-- =============================================================================
-- 4. EXPLICIT LEAST-PRIVILEGE TABLE GRANTS & REVOKES
-- =============================================================================

-- Revoke all default public permissions across tables
REVOKE ALL ON TABLE public.profiles FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.courses FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.lessons FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.enrollments FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.lesson_progress FROM PUBLIC, anon, authenticated;

-- Least privilege table grants for anon:
-- Anon only needs SELECT on profiles (filtered by RLS to instructors), courses (published), lessons (preview)
-- Anon is strictly denied SELECT, INSERT, UPDATE, DELETE on enrollments and lesson_progress.
GRANT SELECT ON TABLE public.profiles TO anon;
GRANT SELECT ON TABLE public.courses TO anon;
GRANT SELECT ON TABLE public.lessons TO anon;

-- Least privilege table grants for authenticated:
-- Authenticated users get SELECT, INSERT, UPDATE on profiles.
-- DELETE on profiles is strictly prohibited to prevent orphaned auth.users records.
GRANT SELECT, INSERT, UPDATE ON TABLE public.profiles TO authenticated;

-- Authenticated users get standard CRUD on educational content, enrollments, and progress (governed by RLS)
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.courses TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.lessons TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.enrollments TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.lesson_progress TO authenticated;

-- Full administrative access for trusted database and platform roles
GRANT ALL ON TABLE public.profiles TO service_role, postgres;
GRANT ALL ON TABLE public.courses TO service_role, postgres;
GRANT ALL ON TABLE public.lessons TO service_role, postgres;
GRANT ALL ON TABLE public.enrollments TO service_role, postgres;
GRANT ALL ON TABLE public.lesson_progress TO service_role, postgres;

-- =============================================================================
-- 5. ROW LEVEL SECURITY (RLS) POLICIES (NON-RECURSIVE)
-- =============================================================================

-- Enable RLS on all 5 application tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lessons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lesson_progress ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- RLS: PROFILES
-- Privacy Scoped: Anonymous visitors can only see instructor profiles.
-- Authenticated users can view their own profile.
-- Instructors can view profiles of learners enrolled in their courses.
-- Direct DELETE by users is prohibited via table grants.
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Profiles are viewable by public and authenticated users" ON public.profiles;
DROP POLICY IF EXISTS "Instructors are viewable by public" ON public.profiles;
CREATE POLICY "Instructors are viewable by public"
  ON public.profiles FOR SELECT
  USING (role = 'instructor');

DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
CREATE POLICY "Users can view own profile"
  ON public.profiles FOR SELECT
  USING (auth.uid() = id);

DROP POLICY IF EXISTS "Instructors can view profiles of enrolled learners" ON public.profiles;
CREATE POLICY "Instructors can view profiles of enrolled learners"
  ON public.profiles FOR SELECT
  USING (
    auth.uid() IS NOT NULL 
    AND _internal.has_enrolled_learner(auth.uid(), id)
  );

DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
CREATE POLICY "Users can insert own profile"
  ON public.profiles FOR INSERT
  WITH CHECK (auth.uid() = id AND role = 'learner');

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Users can delete own profile" ON public.profiles;

-- -----------------------------------------------------------------------------
-- RLS: COURSES
-- Non-recursive: Uses _internal helpers to verify enrollment and instructor status.
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Published courses viewable by all, drafts by owner" ON public.courses;
DROP POLICY IF EXISTS "Published courses viewable by all, drafts by owner or enrolled" ON public.courses;
CREATE POLICY "Published courses viewable by all, drafts by owner or enrolled"
  ON public.courses FOR SELECT
  USING (
    status = 'published'
    OR (auth.uid() IS NOT NULL AND auth.uid() = instructor_id)
    OR (auth.uid() IS NOT NULL AND _internal.is_enrolled(id, auth.uid()))
  );

DROP POLICY IF EXISTS "Instructors can create own courses" ON public.courses;
CREATE POLICY "Instructors can create own courses"
  ON public.courses FOR INSERT
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND auth.uid() = instructor_id
    AND _internal.is_instructor(auth.uid())
  );

DROP POLICY IF EXISTS "Instructors can update own courses" ON public.courses;
CREATE POLICY "Instructors can update own courses"
  ON public.courses FOR UPDATE
  USING (
    auth.uid() IS NOT NULL
    AND auth.uid() = instructor_id
    AND _internal.is_instructor(auth.uid())
  )
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND auth.uid() = instructor_id
    AND _internal.is_instructor(auth.uid())
  );

DROP POLICY IF EXISTS "Instructors can delete own courses" ON public.courses;
CREATE POLICY "Instructors can delete own courses"
  ON public.courses FOR DELETE
  USING (
    auth.uid() IS NOT NULL
    AND auth.uid() = instructor_id
    AND _internal.is_instructor(auth.uid())
  );

-- -----------------------------------------------------------------------------
-- RLS: LESSONS
-- Non-recursive: Evaluates course ownership, publication, and enrollment via helpers.
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Lessons readable by owner, previewers, or enrolled learners" ON public.lessons;
CREATE POLICY "Lessons readable by owner, previewers, or enrolled learners"
  ON public.lessons FOR SELECT
  USING (
    -- 1. Course instructor
    (auth.uid() IS NOT NULL AND _internal.owns_course(course_id, auth.uid()))
    OR
    -- 2. Preview lesson in a published course
    (preview_available = true AND _internal.is_course_published(course_id))
    OR
    -- 3. Enrolled learner in a published course
    (
      auth.uid() IS NOT NULL
      AND _internal.is_course_published(course_id)
      AND _internal.is_enrolled(course_id, auth.uid())
    )
  );

DROP POLICY IF EXISTS "Instructors can insert lessons for own courses" ON public.lessons;
CREATE POLICY "Instructors can insert lessons for own courses"
  ON public.lessons FOR INSERT
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND _internal.owns_course(course_id, auth.uid())
    AND _internal.is_instructor(auth.uid())
  );

DROP POLICY IF EXISTS "Instructors can update lessons for own courses" ON public.lessons;
CREATE POLICY "Instructors can update lessons for own courses"
  ON public.lessons FOR UPDATE
  USING (
    auth.uid() IS NOT NULL
    AND _internal.owns_course(course_id, auth.uid())
    AND _internal.is_instructor(auth.uid())
  )
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND _internal.owns_course(course_id, auth.uid())
    AND _internal.is_instructor(auth.uid())
  );

DROP POLICY IF EXISTS "Instructors can delete lessons for own courses" ON public.lessons;
CREATE POLICY "Instructors can delete lessons for own courses"
  ON public.lessons FOR DELETE
  USING (
    auth.uid() IS NOT NULL
    AND _internal.owns_course(course_id, auth.uid())
    AND _internal.is_instructor(auth.uid())
  );

-- -----------------------------------------------------------------------------
-- RLS: ENROLLMENTS
-- Non-recursive: Uses _internal.owns_course and _internal.is_course_published.
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Enrollments readable by learner and course instructor" ON public.enrollments;
CREATE POLICY "Enrollments readable by learner and course instructor"
  ON public.enrollments FOR SELECT
  USING (
    (auth.uid() IS NOT NULL AND learner_id = auth.uid())
    OR (auth.uid() IS NOT NULL AND _internal.owns_course(course_id, auth.uid()))
  );

DROP POLICY IF EXISTS "Learners can enroll in published courses as themselves" ON public.enrollments;
CREATE POLICY "Learners can enroll in published courses as themselves"
  ON public.enrollments FOR INSERT
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND learner_id = auth.uid()
    AND _internal.is_course_published(course_id)
  );

DROP POLICY IF EXISTS "Learners can update own enrollment" ON public.enrollments;
CREATE POLICY "Learners can update own enrollment"
  ON public.enrollments FOR UPDATE
  USING (auth.uid() IS NOT NULL AND learner_id = auth.uid())
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND learner_id = auth.uid()
    AND (
      last_viewed_lesson_id IS NULL
      OR _internal.lesson_belongs_to_course(last_viewed_lesson_id, course_id)
    )
  );

DROP POLICY IF EXISTS "Learners can delete own enrollment" ON public.enrollments;
CREATE POLICY "Learners can delete own enrollment"
  ON public.enrollments FOR DELETE
  USING (auth.uid() IS NOT NULL AND learner_id = auth.uid());

-- -----------------------------------------------------------------------------
-- RLS: LESSON_PROGRESS
-- Non-recursive: Uses _internal.owns_lesson_course and _internal.can_record_progress.
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Lesson progress readable by learner and course instructor" ON public.lesson_progress;
CREATE POLICY "Lesson progress readable by learner and course instructor"
  ON public.lesson_progress FOR SELECT
  USING (
    (auth.uid() IS NOT NULL AND learner_id = auth.uid())
    OR (auth.uid() IS NOT NULL AND _internal.owns_lesson_course(lesson_id, auth.uid()))
  );

DROP POLICY IF EXISTS "Learners can insert own lesson progress for enrolled courses" ON public.lesson_progress;
CREATE POLICY "Learners can insert own lesson progress for enrolled courses"
  ON public.lesson_progress FOR INSERT
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND learner_id = auth.uid()
    AND _internal.can_record_progress(lesson_id, auth.uid())
  );

DROP POLICY IF EXISTS "Learners can update own lesson progress" ON public.lesson_progress;
CREATE POLICY "Learners can update own lesson progress"
  ON public.lesson_progress FOR UPDATE
  USING (auth.uid() IS NOT NULL AND learner_id = auth.uid())
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND learner_id = auth.uid()
    AND _internal.can_record_progress(lesson_id, auth.uid())
  );

DROP POLICY IF EXISTS "Learners can delete own lesson progress" ON public.lesson_progress;
CREATE POLICY "Learners can delete own lesson progress"
  ON public.lesson_progress FOR DELETE
  USING (auth.uid() IS NOT NULL AND learner_id = auth.uid());

-- =============================================================================
-- 6. SUPABASE STORAGE BUCKETS & STORAGE RLS POLICIES
-- =============================================================================

-- Ensure storage buckets exist
-- Note: image/svg+xml is deliberately excluded to prevent Stored Cross-Site Scripting (XSS).
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'course-covers',
    'course-covers',
    true,
    5242880, -- 5 MB limit
    ARRAY['image/jpeg', 'image/png', 'image/webp']
  ),
  (
    'lesson-media',
    'lesson-media',
    false,
    524288000, -- 500 MB limit
    ARRAY['video/mp4', 'video/webm', 'video/quicktime', 'application/pdf']
  )
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- -----------------------------------------------------------------------------
-- Storage Policies: course-covers (Public Bucket)
-- Path pattern: {instructor_uid}/{course_id}/{filename}
-- Enforces that {course_id} is a valid UUID and matches an existing course owned by the instructor.
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Public can view course covers" ON storage.objects;
CREATE POLICY "Public can view course covers"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'course-covers');

DROP POLICY IF EXISTS "Instructors can upload course covers to own path" ON storage.objects;
CREATE POLICY "Instructors can upload course covers to own path"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'course-covers'
    AND auth.role() = 'authenticated'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND (storage.foldername(name))[2] ~ '^[0-9a-fA-F-]{36}$'
    AND _internal.owns_course(((storage.foldername(name))[2])::uuid, auth.uid())
    AND _internal.is_instructor(auth.uid())
  );

DROP POLICY IF EXISTS "Instructors can update own course covers" ON storage.objects;
CREATE POLICY "Instructors can update own course covers"
  ON storage.objects FOR UPDATE
  USING (
    bucket_id = 'course-covers'
    AND auth.role() = 'authenticated'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND (storage.foldername(name))[2] ~ '^[0-9a-fA-F-]{36}$'
    AND _internal.owns_course(((storage.foldername(name))[2])::uuid, auth.uid())
    AND _internal.is_instructor(auth.uid())
  )
  WITH CHECK (
    bucket_id = 'course-covers'
    AND auth.role() = 'authenticated'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND (storage.foldername(name))[2] ~ '^[0-9a-fA-F-]{36}$'
    AND _internal.owns_course(((storage.foldername(name))[2])::uuid, auth.uid())
    AND _internal.is_instructor(auth.uid())
  );

DROP POLICY IF EXISTS "Instructors can delete own course covers" ON storage.objects;
CREATE POLICY "Instructors can delete own course covers"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'course-covers'
    AND auth.role() = 'authenticated'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND (storage.foldername(name))[2] ~ '^[0-9a-fA-F-]{36}$'
    AND _internal.owns_course(((storage.foldername(name))[2])::uuid, auth.uid())
    AND _internal.is_instructor(auth.uid())
  );

-- -----------------------------------------------------------------------------
-- Storage Policies: lesson-media (Private Bucket)
-- Path pattern: {course_id}/{lesson_id}/{filename}
-- Enforces that {course_id} and {lesson_id} are valid UUIDs, and that {lesson_id}
-- belongs strictly to {course_id}.
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Authorized users can read lesson media" ON storage.objects;
CREATE POLICY "Authorized users can read lesson media"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'lesson-media'
    AND (
      -- 1. Instructor owns the parent course
      (
        auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
        AND _internal.owns_course(((storage.foldername(name))[1])::uuid, auth.uid())
      )
      OR
      -- 2. Learner is actively enrolled in published course
      (
        auth.role() = 'authenticated'
        AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
        AND _internal.is_course_published(((storage.foldername(name))[1])::uuid)
        AND _internal.is_enrolled(((storage.foldername(name))[1])::uuid, auth.uid())
      )
      OR
      -- 3. Lesson is configured as preview_available in published course
      (
        (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
        AND (storage.foldername(name))[2] ~ '^[0-9a-fA-F-]{36}$'
        AND _internal.is_course_published(((storage.foldername(name))[1])::uuid)
        AND EXISTS (
          SELECT 1 FROM public.lessons l
          WHERE l.id = ((storage.foldername(name))[2])::uuid
            AND l.course_id = ((storage.foldername(name))[1])::uuid
            AND l.preview_available = true
        )
      )
    )
  );

DROP POLICY IF EXISTS "Instructors can upload lesson media to own course" ON storage.objects;
CREATE POLICY "Instructors can upload lesson media to own course"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'lesson-media'
    AND auth.role() = 'authenticated'
    AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    AND (storage.foldername(name))[2] ~ '^[0-9a-fA-F-]{36}$'
    AND _internal.owns_course(((storage.foldername(name))[1])::uuid, auth.uid())
    AND _internal.lesson_belongs_to_course(((storage.foldername(name))[2])::uuid, ((storage.foldername(name))[1])::uuid)
    AND _internal.is_instructor(auth.uid())
  );

DROP POLICY IF EXISTS "Instructors can update lesson media for own course" ON storage.objects;
CREATE POLICY "Instructors can update lesson media for own course"
  ON storage.objects FOR UPDATE
  USING (
    bucket_id = 'lesson-media'
    AND auth.role() = 'authenticated'
    AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    AND (storage.foldername(name))[2] ~ '^[0-9a-fA-F-]{36}$'
    AND _internal.owns_course(((storage.foldername(name))[1])::uuid, auth.uid())
    AND _internal.lesson_belongs_to_course(((storage.foldername(name))[2])::uuid, ((storage.foldername(name))[1])::uuid)
    AND _internal.is_instructor(auth.uid())
  )
  WITH CHECK (
    bucket_id = 'lesson-media'
    AND auth.role() = 'authenticated'
    AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    AND (storage.foldername(name))[2] ~ '^[0-9a-fA-F-]{36}$'
    AND _internal.owns_course(((storage.foldername(name))[1])::uuid, auth.uid())
    AND _internal.lesson_belongs_to_course(((storage.foldername(name))[2])::uuid, ((storage.foldername(name))[1])::uuid)
    AND _internal.is_instructor(auth.uid())
  );

DROP POLICY IF EXISTS "Instructors can delete lesson media for own course" ON storage.objects;
CREATE POLICY "Instructors can delete lesson media for own course"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'lesson-media'
    AND auth.role() = 'authenticated'
    AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    AND (storage.foldername(name))[2] ~ '^[0-9a-fA-F-]{36}$'
    AND _internal.owns_course(((storage.foldername(name))[1])::uuid, auth.uid())
    AND _internal.lesson_belongs_to_course(((storage.foldername(name))[2])::uuid, ((storage.foldername(name))[1])::uuid)
    AND _internal.is_instructor(auth.uid())
  );
