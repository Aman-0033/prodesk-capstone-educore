import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Refreshes auth tokens and intercepts requests at the network proxy/middleware boundary.
 * Provides early optimistic redirects for protected routes without querying the database.
 */
export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey) {
    // If Supabase credentials are not configured, allow request through
    // Server-side route guards will handle fallback safely
    return supabaseResponse;
  }

  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        supabaseResponse = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  // IMPORTANT: Do not run heavy application logic between createServerClient
  // and supabase.auth.getUser().
  let user = null;
  try {
    const { data } = await supabase.auth.getUser();
    user = data.user;
  } catch {
    user = null;
  }

  // Isolated test environment fixture support (E2E testing only)
  if (!user && process.env.PLAYWRIGHT_TEST === "true") {
    const testAuth = request.cookies.get("educore-test-auth");
    if (testAuth?.value) {
      try {
        const parsed = JSON.parse(decodeURIComponent(testAuth.value));
        user = {
          id: parsed.id || "test-instructor-id",
          email: parsed.email || "instructor@educore.test",
          user_metadata: { full_name: parsed.name || "Test Instructor" },
        } as unknown as typeof user;
      } catch {
        // Fallback
      }
    }
  }

  const pathname = request.nextUrl.pathname;

  // 1. Protected route guard (/dashboard, /instructor, and /learn subroutes)
  const isProtectedRoute =
    pathname === "/dashboard" ||
    pathname.startsWith("/dashboard/") ||
    pathname === "/instructor" ||
    pathname.startsWith("/instructor/") ||
    pathname === "/learn" ||
    pathname.startsWith("/learn/");

  if (!user && isProtectedRoute) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/login";
    redirectUrl.searchParams.set("redirectTo", pathname);
    return NextResponse.redirect(redirectUrl);
  }

  // 2. Auth routes guard: redirect already-authenticated users to /dashboard
  if (user && (pathname === "/login" || pathname === "/register")) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/dashboard";
    return NextResponse.redirect(redirectUrl);
  }

  // 3. Root landing route redirect
  if (pathname === "/") {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = user ? "/dashboard" : "/login";
    return NextResponse.redirect(redirectUrl);
  }

  return supabaseResponse;
}
