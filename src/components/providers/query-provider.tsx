"use client";

import * as React from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { Toaster } from "sonner";
import type { AuthChangeEvent, Session } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { createQueryClient, clearQueryClientCache } from "@/lib/query-client";

export { createQueryClient, clearQueryClientCache };

interface QueryProviderProps {
  children: React.ReactNode;
}

/**
 * EduCore QueryProvider client component.
 * Instantiates QueryClient inside component state to guarantee safe App Router lifecycle
 * and prevent cache cross-contamination across concurrent server renders.
 *
 * Automatically monitors Supabase authentication state and wipes user query caches
 * on logout or account switch.
 */
export function QueryProvider({ children }: QueryProviderProps) {
  // Safe lifecycle pattern: QueryClient initialized once per client React tree mount
  const [queryClient] = React.useState(() => createQueryClient());

  React.useEffect(() => {
    const supabase = createClient();
    let currentUserId: string | null = null;

    // Check initial user session id
    supabase.auth.getSession().then(({ data }: { data: { session: Session | null } }) => {
      currentUserId = data.session?.user?.id ?? null;
    });

    // Listen to Supabase auth events for strict cache isolation
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event: AuthChangeEvent, session: Session | null) => {
      const nextUserId = session?.user?.id ?? null;

      if (event === "SIGNED_OUT") {
        // Clear all cached server state on logout to prevent private data leakage
        queryClient.clear();
        currentUserId = null;
      } else if (event === "SIGNED_IN") {
        if (currentUserId && nextUserId && currentUserId !== nextUserId) {
          // Account switch detected
          queryClient.clear();
        }
        currentUserId = nextUserId;
      } else if (event === "USER_UPDATED" || event === "TOKEN_REFRESHED") {
        if (currentUserId && nextUserId && currentUserId !== nextUserId) {
          queryClient.clear();
          currentUserId = nextUserId;
        }
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      <Toaster position="top-right" richColors closeButton />
      {process.env.NODE_ENV === "development" && (
        <ReactQueryDevtools initialIsOpen={false} buttonPosition="bottom-right" />
      )}
    </QueryClientProvider>
  );
}
