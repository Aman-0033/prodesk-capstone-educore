-- =============================================================================
-- EduCore LMS — Sprint 15: Existing User Profile Backfill Migration
-- Migration: 20261123150000_backfill_existing_auth_profiles.sql
-- Description: Backfills missing public.profiles records for existing auth.users
--              who registered prior to the creation of the profiles table.
-- Safety: Additive, idempotent (ON CONFLICT (id) DO NOTHING).
-- Security Review: Hardcoded 'learner' role prevents privilege escalation from
--                  untrusted user metadata. Existing profiles are never overwritten.
-- =============================================================================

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
