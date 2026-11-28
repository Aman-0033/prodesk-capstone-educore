-- =============================================================================
-- EduCore LMS — pgTAP Database Security & RLS Policy Test Suite
-- File: supabase/tests/database/01_schema_and_rls.test.sql
-- Execution: npx supabase test db (requires local Supabase / Docker environment)
-- =============================================================================

BEGIN;

-- Number of planned assertions
SELECT plan(90);

-- =============================================================================
-- 1. SCHEMA INTEGRITY: TABLE EXISTENCE (5 assertions)
-- =============================================================================
SELECT has_table('public', 'profiles', 'public.profiles table must exist');
SELECT has_table('public', 'courses', 'public.courses table must exist');
SELECT has_table('public', 'lessons', 'public.lessons table must exist');
SELECT has_table('public', 'enrollments', 'public.enrollments table must exist');
SELECT has_table('public', 'lesson_progress', 'public.lesson_progress table must exist');

-- =============================================================================
-- 2. SCHEMA INTEGRITY: INTERNAL SCHEMA & HELPERS (2 assertions)
-- =============================================================================
SELECT has_schema('_internal', '_internal private schema must exist');
SELECT has_function('_internal', 'is_admin', ARRAY[]::text[], '_internal.is_admin helper must exist');

-- =============================================================================
-- 3. PRIMARY KEY TESTS (5 assertions)
-- =============================================================================
SELECT has_pk('public', 'profiles', 'profiles must have a primary key (id)');
SELECT has_pk('public', 'courses', 'courses must have a primary key (id)');
SELECT has_pk('public', 'lessons', 'lessons must have a primary key (id)');
SELECT has_pk('public', 'enrollments', 'enrollments must have a primary key (id)');
SELECT has_pk('public', 'lesson_progress', 'lesson_progress must have a primary key (id)');

-- =============================================================================
-- 4. UNIQUE CONSTRAINT TESTS (5 assertions)
-- =============================================================================
SELECT col_is_unique('public', 'courses', 'slug', 'courses.slug must be unique');
SELECT col_is_unique('public', 'enrollments', ARRAY['learner_id', 'course_id'], 'enrollments must enforce unique (learner_id, course_id)');
SELECT col_is_unique('public', 'lesson_progress', ARRAY['learner_id', 'lesson_id'], 'lesson_progress must enforce unique (learner_id, lesson_id)');
SELECT col_is_unique('public', 'lessons', ARRAY['course_id', 'position'], 'lessons must enforce unique (course_id, position)');
SELECT col_is_unique('public', 'lessons', ARRAY['id', 'course_id'], 'lessons must enforce unique (id, course_id) for composite FK');

-- =============================================================================
-- 5. TABLE GRANTS & LEAST PRIVILEGE CHECKS (6 assertions)
-- =============================================================================
SELECT table_privs_are('public', 'profiles', 'anon', ARRAY['SELECT'], 'anon role has strictly SELECT on profiles');
SELECT table_privs_are('public', 'courses', 'anon', ARRAY['SELECT'], 'anon role has strictly SELECT on courses');
SELECT table_privs_are('public', 'lessons', 'anon', ARRAY['SELECT'], 'anon role has strictly SELECT on lessons');
SELECT table_privs_are('public', 'enrollments', 'anon', ARRAY[]::text[], 'anon role has NO privileges on enrollments');
SELECT table_privs_are('public', 'lesson_progress', 'anon', ARRAY[]::text[], 'anon role has NO privileges on lesson_progress');
SELECT table_privs_are('public', 'profiles', 'authenticated', ARRAY['SELECT', 'INSERT', 'UPDATE'], 'authenticated role has SELECT, INSERT, UPDATE on profiles (DELETE strictly withheld)');

-- =============================================================================
-- 6. ROW LEVEL SECURITY (RLS) ENABLED CHECKS (5 assertions)
-- =============================================================================
SELECT row_eq(
  $$ SELECT relrowsecurity FROM pg_class WHERE relname = 'profiles' AND relnamespace = 'public'::regnamespace $$,
  ROW(true),
  'RLS must be enabled on profiles'
);
SELECT row_eq(
  $$ SELECT relrowsecurity FROM pg_class WHERE relname = 'courses' AND relnamespace = 'public'::regnamespace $$,
  ROW(true),
  'RLS must be enabled on courses'
);
SELECT row_eq(
  $$ SELECT relrowsecurity FROM pg_class WHERE relname = 'lessons' AND relnamespace = 'public'::regnamespace $$,
  ROW(true),
  'RLS must be enabled on lessons'
);
SELECT row_eq(
  $$ SELECT relrowsecurity FROM pg_class WHERE relname = 'enrollments' AND relnamespace = 'public'::regnamespace $$,
  ROW(true),
  'RLS must be enabled on enrollments'
);
SELECT row_eq(
  $$ SELECT relrowsecurity FROM pg_class WHERE relname = 'lesson_progress' AND relnamespace = 'public'::regnamespace $$,
  ROW(true),
  'RLS must be enabled on lesson_progress'
);

-- =============================================================================
-- 7. POLICY EXISTENCE CHECKS (9 assertions)
-- =============================================================================
SELECT policy_cmd_is('public', 'profiles', 'Instructors are viewable by public', 'SELECT', 'Instructors are viewable by public policy exists on profiles');
SELECT policy_cmd_is('public', 'profiles', 'Users can view own profile', 'SELECT', 'Users can view own profile policy exists on profiles');
SELECT policy_cmd_is('public', 'profiles', 'Instructors can view profiles of enrolled learners', 'SELECT', 'Instructors can view profiles of enrolled learners policy exists on profiles');
SELECT policy_cmd_is('public', 'courses', 'Published courses viewable by all, drafts by owner or enrolled', 'SELECT', 'Published courses viewable by all policy exists on courses');
SELECT policy_cmd_is('public', 'courses', 'Instructors can create own courses', 'INSERT', 'Instructors can create own courses policy exists on courses');
SELECT policy_cmd_is('public', 'lessons', 'Lessons readable by owner, previewers, or enrolled learners', 'SELECT', 'Lessons readable by owner previewers or enrolled learners policy exists on lessons');
SELECT policy_cmd_is('public', 'enrollments', 'Enrollments readable by learner and course instructor', 'SELECT', 'Enrollments readable by learner and course instructor policy exists on enrollments');
SELECT policy_cmd_is('public', 'enrollments', 'Learners can enroll in published courses as themselves', 'INSERT', 'Learners can enroll in published courses as themselves policy exists on enrollments');
SELECT policy_cmd_is('public', 'lesson_progress', 'Learners can insert own lesson progress for enrolled courses', 'INSERT', 'Learners can insert own lesson progress for enrolled courses policy exists on lesson_progress');

-- =============================================================================
-- 8. STORAGE BUCKET INTEGRITY CHECKS (2 assertions)
-- =============================================================================
SELECT row_eq(
  $$ SELECT public, file_size_limit FROM storage.buckets WHERE id = 'course-covers' $$,
  ROW(true, 5242880::bigint),
  'Bucket course-covers must be public with 5MB limit'
);
SELECT row_eq(
  $$ SELECT public, file_size_limit FROM storage.buckets WHERE id = 'lesson-media' $$,
  ROW(false, 524288000::bigint),
  'Bucket lesson-media must be private with 500MB limit'
);

-- =============================================================================
-- 9. BEHAVIORAL SECURITY & ACCESS CONTROL TESTS WITH REPRESENTATIVE IDENTITIES
-- =============================================================================

-- Setup test fixtures: create mock users in auth.users & public.profiles
DO $$
DECLARE
  v_learner_a UUID := '11111111-1111-1111-1111-111111111111';
  v_learner_b UUID := '22222222-2222-2222-2222-222222222222';
  v_inst_a    UUID := '33333333-3333-3333-3333-333333333333';
  v_inst_b    UUID := '44444444-4444-4444-4444-444444444444';
BEGIN
  -- Insert into auth.users (mock auth identities)
  INSERT INTO auth.users (id, email)
  VALUES 
    (v_learner_a, 'learner_a@educore.test'),
    (v_learner_b, 'learner_b@educore.test'),
    (v_inst_a,    'instructor_a@educore.test'),
    (v_inst_b,    'instructor_b@educore.test')
  ON CONFLICT (id) DO NOTHING;

  -- Insert corresponding profiles
  INSERT INTO public.profiles (id, full_name, role)
  VALUES
    (v_learner_a, 'Learner Alpha', 'learner'),
    (v_learner_b, 'Learner Beta', 'learner'),
    (v_inst_a,    'Instructor Alice', 'instructor'),
    (v_inst_b,    'Instructor Bob', 'instructor')
  ON CONFLICT (id) DO UPDATE
    SET full_name = EXCLUDED.full_name,
        role = EXCLUDED.role;
END $$;

-- -----------------------------------------------------------------------------
-- Scenario A: Anonymous Visitor Access (4 assertions)
-- -----------------------------------------------------------------------------
SET LOCAL ROLE anon;
SET LOCAL "request.jwt.claims" TO '{"role":"anon"}';

-- Anon can see instructor profiles but cannot see learner profiles
SELECT is(
  (SELECT count(*)::integer FROM public.profiles WHERE role = 'learner'),
  0,
  'Anon visitor cannot view learner profiles'
);

SELECT is(
  (SELECT count(*)::integer FROM public.profiles WHERE role = 'instructor'),
  2,
  'Anon visitor can view instructor public profiles'
);

-- Anon cannot insert courses
SELECT throws_matching(
  $$ INSERT INTO public.courses (instructor_id, title, slug, category)
     VALUES ('33333333-3333-3333-3333-333333333333', 'Hacked Course', 'hacked', 'Tech') $$,
  'permission denied|violates row-level security',
  'Anon visitor cannot insert courses'
);

-- Anon cannot select from enrollments (table grant denied)
SELECT throws_matching(
  $$ SELECT count(*) FROM public.enrollments $$,
  'permission denied',
  'Anon visitor cannot select from enrollments'
);

-- -----------------------------------------------------------------------------
-- Scenario B: Learner A Access & Isolation (5 assertions)
-- -----------------------------------------------------------------------------
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" TO '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';

-- Learner A can see own profile
SELECT is(
  (SELECT count(*)::integer FROM public.profiles WHERE id = '11111111-1111-1111-1111-111111111111'),
  1,
  'Learner A can view own profile'
);

-- Learner A cannot see Learner B profile
SELECT is(
  (SELECT count(*)::integer FROM public.profiles WHERE id = '22222222-2222-2222-2222-222222222222'),
  0,
  'Learner A cannot view Learner B profile'
);

-- Learner A cannot self-elevate to instructor (defense trigger)
SELECT throws_matching(
  $$ UPDATE public.profiles SET role = 'instructor' WHERE id = '11111111-1111-1111-1111-111111111111' $$,
  'Direct role modification is restricted',
  'Learner A self-role elevation is blocked by trigger'
);

-- Learner A cannot delete own profile from client (withheld table grant)
SELECT throws_matching(
  $$ DELETE FROM public.profiles WHERE id = '11111111-1111-1111-1111-111111111111' $$,
  'permission denied',
  'Client direct DELETE on profiles is denied by table grant'
);

-- Learner A cannot insert courses
SELECT throws_matching(
  $$ INSERT INTO public.courses (instructor_id, title, slug, category)
     VALUES ('11111111-1111-1111-1111-111111111111', 'Learner Course', 'learner-course', 'Tech') $$,
  'violates row-level security',
  'Learner A cannot create courses'
);

-- -----------------------------------------------------------------------------
-- Scenario C: Instructor A Course Creation, Ownership, & Publication Lifecycle (7 assertions)
-- -----------------------------------------------------------------------------
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" TO '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}';

-- Instructor A cannot change their own role
SELECT throws_matching(
  $$ UPDATE public.profiles SET role = 'learner' WHERE id = '33333333-3333-3333-3333-333333333333' $$,
  'Direct role modification is restricted',
  'Instructor A self-role modification is blocked by trigger'
);

-- Instructor A cannot insert course with Instructor B ID
SELECT throws_matching(
  $$ INSERT INTO public.courses (instructor_id, title, slug, category, status)
     VALUES ('44444444-4444-4444-4444-444444444444', 'Stolen Course', 'stolen-course', 'Tech', 'draft') $$,
  'violates row-level security',
  'Instructor A cannot create a course under Instructor B UID'
);

-- Instructor A cannot create course directly with status = 'published'
SELECT throws_matching(
  $$ INSERT INTO public.courses (instructor_id, title, slug, category, status)
     VALUES ('33333333-3333-3333-3333-333333333333', 'Premature Course', 'premature-course', 'Tech', 'published') $$,
  'A course cannot be published upon initial creation',
  'Course cannot be created directly as published before lessons exist'
);

-- Instructor A creates valid draft course
INSERT INTO public.courses (id, instructor_id, title, slug, category, status)
VALUES ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '33333333-3333-3333-3333-333333333333', 'Course Alpha', 'course-alpha', 'Tech', 'draft');

SELECT is(
  (SELECT count(*)::integer FROM public.courses WHERE id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  1,
  'Instructor A can create draft course'
);

-- Instructor A cannot publish course while it has 0 lessons
SELECT throws_matching(
  $$ UPDATE public.courses SET status = 'published' WHERE id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' $$,
  'A course must contain at least one lesson before publication',
  'Publishing an empty course is blocked'
);

-- Instructor A adds Lesson 1
INSERT INTO public.lessons (id, course_id, title, position, duration_seconds)
VALUES ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Lesson 1', 0, 300);

-- Now publishing succeeds
UPDATE public.courses SET status = 'published' WHERE id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
SELECT is(
  (SELECT status FROM public.courses WHERE id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  'published',
  'Course with lessons can be published'
);

-- Instructor A cannot transfer course to Instructor B
SELECT throws_matching(
  $$ UPDATE public.courses SET instructor_id = '44444444-4444-4444-4444-444444444444' WHERE id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' $$,
  'Course ownership cannot be transferred|violates row-level security',
  'Instructor A cannot transfer course ownership'
);

-- -----------------------------------------------------------------------------
-- Scenario D: Instructor B Cross-Course Isolation (3 assertions)
-- -----------------------------------------------------------------------------
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" TO '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated"}';

-- Instructor B creates their own course Beta with Lesson Beta
INSERT INTO public.courses (id, instructor_id, title, slug, category, status)
VALUES ('bbbbbbbb-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '44444444-4444-4444-4444-444444444444', 'Course Beta', 'course-beta', 'Design', 'draft');

INSERT INTO public.lessons (id, course_id, title, position, duration_seconds)
VALUES ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'bbbbbbbb-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Lesson Beta 1', 0, 200);

-- Instructor B cannot update Instructor A's course
UPDATE public.courses SET title = 'Defaced Title' WHERE id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
SELECT is(
  (SELECT title FROM public.courses WHERE id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  'Course Alpha',
  'Instructor B cannot update Instructor A course'
);

-- Instructor B cannot insert lessons into Instructor A's course
SELECT throws_matching(
  $$ INSERT INTO public.lessons (course_id, title, position)
     VALUES ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Hostile Lesson', 1) $$,
  'violates row-level security',
  'Instructor B cannot add lessons to Instructor A course'
);

-- Instructor B cannot delete Instructor A's course
DELETE FROM public.courses WHERE id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
SELECT is(
  (SELECT count(*)::integer FROM public.courses WHERE id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  1,
  'Instructor B cannot delete Instructor A course'
);

-- -----------------------------------------------------------------------------
-- Scenario E: Learner Enrollment, Cross-Course Injection, & Composite FK Deletion (8 assertions)
-- -----------------------------------------------------------------------------
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" TO '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';

-- Learner A enrolls into published Course Alpha
INSERT INTO public.enrollments (id, learner_id, course_id)
VALUES ('cccccccc-cccc-cccc-cccc-cccccccccccc', '11111111-1111-1111-1111-111111111111', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');

SELECT is(
  (SELECT count(*)::integer FROM public.enrollments WHERE id = 'cccccccc-cccc-cccc-cccc-cccccccccccc'),
  1,
  'Learner A can enroll into published course'
);

-- Learner A cannot enroll Learner B
SELECT throws_matching(
  $$ INSERT INTO public.enrollments (learner_id, course_id)
     VALUES ('22222222-2222-2222-2222-222222222222', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa') $$,
  'violates row-level security',
  'Learner A cannot enroll Learner B'
);

-- Learner A cannot modify course_id on their enrollment
SELECT throws_matching(
  $$ UPDATE public.enrollments SET course_id = 'bbbbbbbb-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
     WHERE id = 'cccccccc-cccc-cccc-cccc-cccccccccccc' $$,
  'Cannot modify course_id of an existing enrollment',
  'Mutation of enrollment course_id is blocked by trigger'
);

-- Cross-Course Lesson Injection Defense:
-- Learner A cannot set last_viewed_lesson_id to a lesson belonging to Course Beta
SELECT throws_matching(
  $$ UPDATE public.enrollments 
     SET last_viewed_lesson_id = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee'
     WHERE id = 'cccccccc-cccc-cccc-cccc-cccccccccccc' $$,
  'violates foreign key constraint|fk_enrollments_last_viewed_lesson|violates row-level security',
  'Cross-course lesson injection is blocked by composite FK'
);

-- Learner A sets last_viewed_lesson_id to Lesson 1 of Course Alpha
UPDATE public.enrollments 
SET last_viewed_lesson_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
WHERE id = 'cccccccc-cccc-cccc-cccc-cccccccccccc';

SELECT is(
  (SELECT last_viewed_lesson_id FROM public.enrollments WHERE id = 'cccccccc-cccc-cccc-cccc-cccccccccccc'),
  'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid,
  'Learner A can bookmark valid lesson within enrolled course'
);

-- Instructor A adds Lesson 2 to Course Alpha
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" TO '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}';

INSERT INTO public.lessons (id, course_id, title, position, duration_seconds)
VALUES ('ffffffff-ffff-ffff-ffff-ffffffffffff', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Lesson 2', 1, 400);

-- Instructor A deletes Lesson 2 (another lesson in the same course)
DELETE FROM public.lessons WHERE id = 'ffffffff-ffff-ffff-ffff-ffffffffffff';

-- Enrollment last_viewed_lesson_id remains intact (still Lesson 1)
SELECT is(
  (SELECT last_viewed_lesson_id FROM public.enrollments WHERE id = 'cccccccc-cccc-cccc-cccc-cccccccccccc'),
  'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid,
  'Deleting unrelated lesson preserves last_viewed_lesson_id'
);

-- Instructor A deletes Lesson 1 (the currently bookmarked last_viewed_lesson)
DELETE FROM public.lessons WHERE id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

-- Composite FK ON DELETE SET NULL (last_viewed_lesson_id) must clear ONLY last_viewed_lesson_id
SELECT is(
  (SELECT last_viewed_lesson_id FROM public.enrollments WHERE id = 'cccccccc-cccc-cccc-cccc-cccccccccccc'),
  NULL,
  'Deleting referenced lesson clears last_viewed_lesson_id to NULL'
);

-- Verify course_id was NOT unexpectedly nulled on the enrollment
SELECT is(
  (SELECT course_id FROM public.enrollments WHERE id = 'cccccccc-cccc-cccc-cccc-cccccccccccc'),
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid,
  'Enrollment course_id remains intact and NOT NULL after lesson deletion'
);

-- -----------------------------------------------------------------------------
-- Scenario F: Course Publication Integrity on Lesson Deletion (3 assertions)
-- -----------------------------------------------------------------------------
-- Course Alpha had its only remaining lessons deleted above.
-- The statement trigger trg_course_publication_integrity must automatically transition it to 'draft'.
SELECT is(
  (SELECT status FROM public.courses WHERE id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  'draft',
  'Course is automatically transitioned to draft after deleting final lesson'
);

-- Instructor A cannot publish Course Alpha while it remains empty (0 lessons)
SELECT throws_matching(
  $$ UPDATE public.courses SET status = 'published' WHERE id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' $$,
  'A course must contain at least one lesson before publication',
  'Attempting to re-publish empty course is rejected'
);

-- Instructor A adds Lesson 3 and publishes Course Alpha again
INSERT INTO public.lessons (id, course_id, title, position, duration_seconds)
VALUES ('11112222-3333-4444-5555-666677778888', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Lesson 3', 0, 500);

UPDATE public.courses SET status = 'published' WHERE id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

SELECT is(
  (SELECT status FROM public.courses WHERE id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  'published',
  'Course can be re-published once replacement lesson is added'
);

-- -----------------------------------------------------------------------------
-- Scenario G: Lesson Progress Isolation & Immutability (5 assertions)
-- -----------------------------------------------------------------------------
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" TO '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';

-- Learner A records progress on Lesson 3
INSERT INTO public.lesson_progress (id, learner_id, lesson_id, last_position_seconds)
VALUES ('dddddddd-dddd-dddd-dddd-dddddddddddd', '11111111-1111-1111-1111-111111111111', '11112222-3333-4444-5555-666677778888', 120);

SELECT is(
  (SELECT last_position_seconds FROM public.lesson_progress WHERE id = 'dddddddd-dddd-dddd-dddd-dddddddddddd'),
  120,
  'Learner A can track progress on enrolled lesson'
);

-- Learner A cannot modify lesson_id on progress record
SELECT throws_matching(
  $$ UPDATE public.lesson_progress SET lesson_id = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee'
     WHERE id = 'dddddddd-dddd-dddd-dddd-dddddddddddd' $$,
  'Cannot modify lesson_id on an existing progress record',
  'Mutation of progress lesson_id is blocked by trigger'
);

-- Learner A cannot modify learner_id on progress record
SELECT throws_matching(
  $$ UPDATE public.lesson_progress SET learner_id = '22222222-2222-2222-2222-222222222222'
     WHERE id = 'dddddddd-dddd-dddd-dddd-dddddddddddd' $$,
  'Cannot transfer lesson progress to another learner',
  'Mutation of progress learner_id is blocked by trigger'
);

-- Learner B Isolation
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" TO '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';

-- Learner B cannot read Learner A progress
SELECT is(
  (SELECT count(*)::integer FROM public.lesson_progress WHERE id = 'dddddddd-dddd-dddd-dddd-dddddddddddd'),
  0,
  'Learner B cannot see Learner A progress'
);

-- Learner B cannot update Learner A progress
UPDATE public.lesson_progress SET last_position_seconds = 999 WHERE id = 'dddddddd-dddd-dddd-dddd-dddddddddddd';

-- Verify as Learner A that progress was not modified
SET LOCAL "request.jwt.claims" TO '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
SELECT is(
  (SELECT last_position_seconds FROM public.lesson_progress WHERE id = 'dddddddd-dddd-dddd-dddd-dddddddddddd'),
  120,
  'Learner B cannot modify Learner A progress'
);

-- -----------------------------------------------------------------------------
-- Scenario H: RLS Non-recursion & Cross-Table Access Verification (3 assertions)
-- -----------------------------------------------------------------------------
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" TO '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}';

-- Instructor A can view profile of enrolled Learner A without RLS recursion
SELECT is(
  (SELECT count(*)::integer FROM public.profiles WHERE id = '11111111-1111-1111-1111-111111111111'),
  1,
  'Instructor A can view enrolled learner profile via non-recursive policy'
);

-- Instructor B cannot view Learner A profile
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" TO '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated"}';

SELECT is(
  (SELECT count(*)::integer FROM public.profiles WHERE id = '11111111-1111-1111-1111-111111111111'),
  0,
  'Instructor B cannot view Learner A profile'
);

-- Complex multi-table join executes smoothly without circular recursion error
SET LOCAL "request.jwt.claims" TO '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}';
SELECT is(
  (SELECT count(*)::integer 
   FROM public.courses c
   JOIN public.lessons l ON l.course_id = c.id
   WHERE c.status = 'published'),
  1,
  'Complex cross-table SELECT executes without circular RLS recursion'
);

-- -----------------------------------------------------------------------------
-- Scenario I: Trusted Administrative Role (service_role) (2 assertions)
-- -----------------------------------------------------------------------------
SET LOCAL ROLE service_role;
SET LOCAL "request.jwt.claims" TO '{"role":"service_role"}';

-- Service role can promote Learner A to instructor
UPDATE public.profiles SET role = 'instructor' WHERE id = '11111111-1111-1111-1111-111111111111';
SELECT is(
  (SELECT role FROM public.profiles WHERE id = '11111111-1111-1111-1111-111111111111'),
  'instructor',
  'Service role can elevate user to instructor'
);

-- Service role can transfer course ownership
UPDATE public.courses 
SET instructor_id = '44444444-4444-4444-4444-444444444444' 
WHERE id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

SELECT is(
  (SELECT instructor_id FROM public.courses WHERE id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  '44444444-4444-4444-4444-444444444444'::uuid,
  'Service role can execute administrative course ownership transfer'
);

-- -----------------------------------------------------------------------------
-- Scenario J: Profile Backfill & Idempotency Verification (11 assertions)
-- -----------------------------------------------------------------------------
RESET ROLE;
SET LOCAL "request.jwt.claims" TO '';

-- Setup simulated pre-existing auth users who registered prior to profiles table
DO $$
DECLARE
  v_backfill_1 UUID := 'b1111111-1111-1111-1111-111111111111';
  v_backfill_2 UUID := 'b2222222-2222-2222-2222-222222222222';
  v_backfill_3 UUID := 'b3333333-3333-3333-3333-333333333333';
  v_backfill_4 UUID := 'b4444444-4444-4444-4444-444444444444';
  v_backfill_5 UUID := 'b5555555-5555-5555-5555-555555555555';
BEGIN
  -- Insert auth identities
  INSERT INTO auth.users (id, email, raw_user_meta_data)
  VALUES
    (v_backfill_1, 'orphan1@educore.test', '{"full_name": "  Orphan Alpha  ", "role": "instructor", "avatar_url": "  https://example.com/alpha.png  "}'::jsonb),
    (v_backfill_2, 'orphan2@educore.test', '{"name": "Orphan Beta", "role": "admin", "avatar_url": "   "}'::jsonb),
    (v_backfill_3, 'orphan3@educore.test', '{}'::jsonb),
    (v_backfill_4, NULL, '{}'::jsonb),
    (v_backfill_5, 'preserved.inst@educore.test', '{"full_name": "Attacker Impersonator", "role": "learner"}'::jsonb)
  ON CONFLICT (id) DO NOTHING;

  -- Delete profiles for users 1-4 to simulate orphaned pre-existing users without profile records
  DELETE FROM public.profiles WHERE id IN (v_backfill_1, v_backfill_2, v_backfill_3, v_backfill_4);

  -- Set user 5 as a pre-existing instructor to verify preservation
  UPDATE public.profiles 
  SET full_name = 'Preserved Instructor', role = 'instructor', avatar_url = 'https://example.com/orig.png'
  WHERE id = v_backfill_5;
END $$;

-- Switch to postgres / service_role context to execute backfill migration logic
SET LOCAL ROLE postgres;
SET LOCAL "request.jwt.claims" TO '';

-- Execute backfill query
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

-- 1. Orphaned auth user receives profile
SELECT is(
  (SELECT count(*)::integer FROM public.profiles WHERE id = 'b1111111-1111-1111-1111-111111111111'),
  1,
  'Orphaned auth user receives a profile after backfill'
);

-- 2. Full name trimmed
SELECT is(
  (SELECT full_name FROM public.profiles WHERE id = 'b1111111-1111-1111-1111-111111111111'),
  'Orphan Alpha',
  'Backfilled profile full_name is correctly trimmed'
);

-- 3. Role is learner regardless of untrusted metadata escalation
SELECT is(
  (SELECT role FROM public.profiles WHERE id = 'b1111111-1111-1111-1111-111111111111'),
  'learner',
  'Backfilled profile role defaults to learner regardless of metadata role escalation attempt'
);

-- 4. Avatar url trimmed
SELECT is(
  (SELECT avatar_url FROM public.profiles WHERE id = 'b1111111-1111-1111-1111-111111111111'),
  'https://example.com/alpha.png',
  'Backfilled profile avatar_url is correctly trimmed'
);

-- 5. Fallback to name
SELECT is(
  (SELECT full_name FROM public.profiles WHERE id = 'b2222222-2222-2222-2222-222222222222'),
  'Orphan Beta',
  'Backfilled profile falls back to name when full_name is absent'
);

-- 6. Whitespace avatar turned to NULL
SELECT is(
  (SELECT avatar_url FROM public.profiles WHERE id = 'b2222222-2222-2222-2222-222222222222'),
  NULL,
  'Empty/whitespace avatar_url is converted to NULL'
);

-- 7. Fallback to email username prefix
SELECT is(
  (SELECT full_name FROM public.profiles WHERE id = 'b3333333-3333-3333-3333-333333333333'),
  'orphan3',
  'Backfilled profile falls back to email prefix when metadata is empty'
);

-- 8. Fallback to default 'Learner' when email and metadata are absent
SELECT is(
  (SELECT full_name FROM public.profiles WHERE id = 'b4444444-4444-4444-4444-444444444444'),
  'Learner',
  'Backfilled profile falls back to Learner default when metadata and email are absent'
);

-- 9. Existing profile role preserved
SELECT is(
  (SELECT role FROM public.profiles WHERE id = 'b5555555-5555-5555-5555-555555555555'),
  'instructor',
  'Existing profile role is preserved and not overwritten by backfill'
);

-- 10. Existing profile full_name preserved
SELECT is(
  (SELECT full_name FROM public.profiles WHERE id = 'b5555555-5555-5555-5555-555555555555'),
  'Preserved Instructor',
  'Existing profile full_name is preserved and not overwritten by backfill'
);

-- 11. Idempotency on repeated execution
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

SELECT is(
  (SELECT count(*)::integer FROM public.profiles WHERE id IN (
    'b1111111-1111-1111-1111-111111111111',
    'b2222222-2222-2222-2222-222222222222',
    'b3333333-3333-3333-3333-333333333333',
    'b4444444-4444-4444-4444-444444444444',
    'b5555555-5555-5555-5555-555555555555'
  )),
  5,
  'Repeated execution of profile backfill query is idempotent and produces no duplicate profiles'
);

-- Finish test suite and rollback test transaction
SELECT * FROM finish();
ROLLBACK;
