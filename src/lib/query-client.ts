import { QueryClient } from "@tanstack/react-query";

/**
 * Creates a configured QueryClient with sensible defaults for EduCore LMS.
 * Configured with 1-minute stale time, 5-minute gc time, disabled window focus refetch,
 * and suppression of automatic retries on auth or permission errors.
 */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60 * 1000, // 1 minute fresh window
        gcTime: 5 * 60 * 1000, // 5 minutes garbage collection threshold
        refetchOnWindowFocus: false,
        refetchOnReconnect: true,
        retry: (failureCount, error) => {
          // Max 2 retries for transient errors
          if (failureCount >= 2) return false;

          // Do NOT retry for auth, permission, or RLS violations
          const message = error instanceof Error ? error.message.toLowerCase() : "";
          if (
            message.includes("401") ||
            message.includes("403") ||
            message.includes("unauthorized") ||
            message.includes("forbidden") ||
            message.includes("permission denied") ||
            message.includes("jwt") ||
            message.includes("not authenticated") ||
            message.includes("row-level security") ||
            message.includes("pgrst")
          ) {
            return false;
          }

          return true;
        },
      },
      mutations: {
        retry: false,
      },
    },
  });
}

/**
 * Explicit helper to wipe all cached data on sign-out or account transition.
 */
export function clearQueryClientCache(queryClient: QueryClient) {
  queryClient.clear();
}
