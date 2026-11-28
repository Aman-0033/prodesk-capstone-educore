import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "../lib/query-keys";
import {
  getCurrentUserProfile,
  getProfileById,
  updateCurrentProfile,
} from "../services/profile.service";
import type { UpdateProfileInput } from "../lib/validation/profile";
import type { Profile } from "../types/database";

/**
 * Hook to fetch the currently authenticated user's profile.
 * Only executes when a verified userId is provided.
 */
export function useCurrentProfile(userId?: string | null) {
  return useQuery<Profile | null, Error>({
    queryKey: queryKeys.profiles.current(userId || ""),
    queryFn: () => getCurrentUserProfile(),
    enabled: Boolean(userId),
    staleTime: 60 * 1000,
  });
}

/**
 * Hook to fetch any profile by ID.
 * Governed by Supabase RLS.
 */
export function useProfileById(userId?: string | null) {
  return useQuery<Profile | null, Error>({
    queryKey: queryKeys.profiles.detail(userId || ""),
    queryFn: () => getProfileById(userId!),
    enabled: Boolean(userId),
    staleTime: 2 * 60 * 1000,
  });
}

/**
 * Mutation hook to update the authenticated user's profile.
 * Automatically invalidates target profile queries on success.
 */
export function useUpdateProfile() {
  const queryClient = useQueryClient();

  return useMutation<Profile, Error, UpdateProfileInput>({
    mutationFn: (input) => updateCurrentProfile(input),
    onSuccess: (updatedProfile) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.profiles.current(updatedProfile.id),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.profiles.detail(updatedProfile.id),
      });
    },
  });
}
