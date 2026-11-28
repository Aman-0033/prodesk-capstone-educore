import { createClient } from "../lib/supabase/client";
import type { AppSupabaseClient, Profile, ProfileUpdate } from "../types/database";
import { updateProfileSchema, type UpdateProfileInput } from "../lib/validation/profile";

function getClient(client?: AppSupabaseClient): AppSupabaseClient {
  return client || createClient();
}

/**
 * Fetches the authenticated user's profile from the database.
 * Does not trust client-supplied identity; verifies the active auth session.
 */
export async function getCurrentUserProfile(
  client?: AppSupabaseClient
): Promise<Profile | null> {
  const supabase = getClient(client);

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return null;
  }

  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name, role, avatar_url, created_at, updated_at")
    .eq("id", user.id)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to fetch current user profile: ${error.message} (${error.code})`);
  }

  return data as Profile | null;
}

/**
 * Fetches any profile by user ID.
 * Access is governed by Supabase RLS (public can view instructors, instructors can view enrolled learners).
 */
export async function getProfileById(
  userId: string,
  client?: AppSupabaseClient
): Promise<Profile | null> {
  if (!userId) {
    throw new Error("User ID is required to fetch profile");
  }

  const supabase = getClient(client);

  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name, role, avatar_url, created_at, updated_at")
    .eq("id", userId)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to fetch profile for user ${userId}: ${error.message} (${error.code})`);
  }

  return data as Profile | null;
}

/**
 * Updates the authenticated user's permitted profile fields (full_name, avatar_url).
 * Note: Database trigger prevents role escalation; client-side deletion is prohibited.
 */
export async function updateCurrentProfile(
  input: UpdateProfileInput,
  client?: AppSupabaseClient
): Promise<Profile> {
  const validated = updateProfileSchema.parse(input);
  const supabase = getClient(client);

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    throw new Error("Authentication required to update profile");
  }

  const updatePayload: ProfileUpdate = {};
  if (validated.full_name !== undefined) updatePayload.full_name = validated.full_name;
  if (validated.avatar_url !== undefined) {
    updatePayload.avatar_url = validated.avatar_url === "" ? null : validated.avatar_url;
  }

  const { data, error } = await supabase
    .from("profiles")
    .update(updatePayload)
    .eq("id", user.id)
    .select("id, full_name, role, avatar_url, created_at, updated_at")
    .single();

  if (error) {
    throw new Error(`Failed to update profile: ${error.message} (${error.code})`);
  }

  return data as Profile;
}
