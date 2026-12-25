"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuthStore, type SafeUser } from "@/stores/auth-store";
import { useCurrentProfile } from "@/hooks/use-profile";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import {
  GraduationCap,
  BookOpen,
  LayoutDashboard,
  LogOut,
  User,
  LogIn,
  UserPlus,
  Menu,
  X,
} from "lucide-react";

interface MainHeaderProps {
  serverUser?: SafeUser | null;
}

export function MainHeader({ serverUser }: MainHeaderProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [isSigningOut, setIsSigningOut] = React.useState(false);
  const [menuOpenForPath, setMenuOpenForPath] = React.useState<string | null>(null);
  const menuButtonRef = React.useRef<HTMLButtonElement>(null);
  const isMobileMenuOpen = menuOpenForPath === pathname;

  const setIsMobileMenuOpen = React.useCallback(
    (open: boolean) => {
      setMenuOpenForPath(open ? pathname : null);
    },
    [pathname]
  );

  const zustandUser = useAuthStore((state) => state.user);
  const clearUser = useAuthStore((state) => state.clearUser);
  const queryClient = useQueryClient();

  const activeUser = zustandUser || serverUser;
  const { data: profile } = useCurrentProfile(activeUser?.id);
  const isInstructor = profile?.role === "instructor";

  // Lock body scroll and register Escape key listener when mobile menu is open
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenuOpenForPath(null);
        menuButtonRef.current?.focus();
      }
    };

    if (isMobileMenuOpen) {
      document.body.style.overflow = "hidden";
      window.addEventListener("keydown", handleKeyDown);
    } else {
      document.body.style.overflow = "";
    }

    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isMobileMenuOpen]);

  const handleSignOut = async () => {
    setIsSigningOut(true);
    const supabase = createClient();
    try {
      await supabase.auth.signOut();
      clearUser();
      queryClient.clear();
      setIsMobileMenuOpen(false);
      router.push("/login");
      router.refresh();
    } catch {
      setIsSigningOut(false);
      toast.error("Failed to sign out. Please try again.");
    }
  };

  const navLinks = [
    {
      name: "Catalog",
      href: "/courses",
      active: pathname === "/courses" || (pathname.startsWith("/courses/") && !pathname.includes("/learn")),
      icon: BookOpen,
      public: true,
    },
    {
      name: "Dashboard",
      href: "/dashboard",
      active: pathname === "/dashboard",
      icon: LayoutDashboard,
      public: false,
    },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-gray-200 bg-white/95 backdrop-blur-xs dark:border-gray-800 dark:bg-gray-900/95">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between gap-4">
          {/* Brand & Desktop Nav Links */}
          <div className="flex items-center gap-6">
            <Link
              href={activeUser ? "/dashboard" : "/courses"}
              className="flex items-center gap-2.5 text-gray-900 dark:text-gray-100 hover:opacity-90 transition-opacity shrink-0"
              onClick={() => setIsMobileMenuOpen(false)}
            >
              <div className="flex items-center justify-center w-9 h-9 rounded-lg bg-blue-600 text-white shadow-xs">
                <GraduationCap className="w-5 h-5" />
              </div>
              <div className="flex flex-col">
                <span className="font-bold text-lg leading-tight tracking-tight">
                  EduCore
                </span>
                <span className="text-[10px] font-semibold text-blue-600 dark:text-blue-400 uppercase tracking-wider">
                  Enterprise LMS
                </span>
              </div>
            </Link>

            {/* Desktop Navigation items */}
            <nav className="hidden md:flex items-center gap-1" aria-label="Main Navigation">
              {navLinks.map((item) => {
                if (!item.public && !activeUser) return null;
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                      item.active
                        ? "bg-blue-50 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300"
                        : "text-gray-600 hover:text-gray-900 hover:bg-gray-100 dark:text-gray-300 dark:hover:text-white dark:hover:bg-gray-800"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.name}</span>
                  </Link>
                );
              })}

              {/* Instructor Studio Shortcut if instructor */}
              {isInstructor && (
                <Link
                  href="/instructor"
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                    pathname.startsWith("/instructor")
                      ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300"
                      : "text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/50"
                  }`}
                >
                  <LayoutDashboard className="w-4 h-4" />
                  <span>Instructor Studio</span>
                </Link>
              )}
            </nav>
          </div>

          {/* Right Controls: Desktop */}
          <div className="hidden md:flex items-center gap-3">
            {activeUser ? (
              <>
                <div className="flex items-center gap-2 text-xs text-gray-600 dark:text-gray-400">
                  <div className="w-7 h-7 rounded-full bg-blue-100 dark:bg-blue-900/60 flex items-center justify-center text-blue-700 dark:text-blue-300 font-semibold text-xs">
                    {activeUser.name ? activeUser.name.charAt(0).toUpperCase() : <User className="w-3.5 h-3.5" />}
                  </div>
                  <span className="font-medium text-gray-800 dark:text-gray-200 truncate max-w-[140px]">
                    {activeUser.name}
                  </span>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleSignOut}
                  isLoading={isSigningOut}
                  disabled={isSigningOut}
                  className="flex items-center gap-1.5"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{isSigningOut ? "Signing out..." : "Sign out"}</span>
                </Button>
              </>
            ) : (
              <div className="flex items-center gap-2">
                <Link href="/login">
                  <Button variant="outline" size="sm" className="flex items-center gap-1.5">
                    <LogIn className="w-3.5 h-3.5" />
                    <span>Sign In</span>
                  </Button>
                </Link>
                <Link href="/register">
                  <Button size="sm" className="flex items-center gap-1.5">
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Register</span>
                  </Button>
                </Link>
              </div>
            )}
          </div>

          {/* Mobile Hamburger Toggle Button */}
          <div className="flex md:hidden items-center gap-2">
            <button
              ref={menuButtonRef}
              type="button"
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className="inline-flex items-center justify-center p-2 rounded-lg text-gray-600 hover:text-gray-900 hover:bg-gray-100 dark:text-gray-300 dark:hover:text-white dark:hover:bg-gray-800 focus:outline-hidden focus:ring-2 focus:ring-blue-500"
              aria-controls="main-mobile-navigation-menu"
              aria-expanded={isMobileMenuOpen}
              aria-label={isMobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
              data-testid="main-mobile-menu-button"
            >
              {isMobileMenuOpen ? (
                <X className="w-6 h-6" aria-hidden="true" />
              ) : (
                <Menu className="w-6 h-6" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Navigation Drawer / Panel */}
      {isMobileMenuOpen && (
        <>
          {/* Backdrop overlay */}
          <div
            className="fixed inset-0 top-16 bg-black/50 backdrop-blur-xs z-40 md:hidden animate-fade-in"
            onClick={() => setIsMobileMenuOpen(false)}
            aria-hidden="true"
          />

          {/* Drawer Menu */}
          <div
            id="main-mobile-navigation-menu"
            className="fixed inset-x-0 top-16 z-50 bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-800 shadow-xl max-h-[calc(100dvh-4rem)] overflow-y-auto p-4 md:hidden space-y-4"
            role="dialog"
            aria-modal="true"
            aria-label="Mobile Navigation"
            data-testid="main-mobile-menu"
          >
            {/* User identification info if authenticated */}
            {activeUser && (
              <div className="flex items-center gap-3 p-3 bg-gray-50 dark:bg-gray-800/60 rounded-xl border border-gray-100 dark:border-gray-800">
                <div className="w-9 h-9 rounded-full bg-blue-100 dark:bg-blue-900/60 flex items-center justify-center text-blue-700 dark:text-blue-300 font-bold text-sm shrink-0">
                  {activeUser.name ? activeUser.name.charAt(0).toUpperCase() : <User className="w-4 h-4" />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-gray-900 dark:text-gray-100 truncate">
                    {activeUser.name}
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                    {activeUser.email}
                  </p>
                </div>
              </div>
            )}

            {/* Navigation Links */}
            <nav className="flex flex-col gap-1" aria-label="Mobile Navigation">
              {navLinks.map((item) => {
                if (!item.public && !activeUser) return null;
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setIsMobileMenuOpen(false)}
                    className={`flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                      item.active
                        ? "bg-blue-50 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300"
                        : "text-gray-700 hover:text-gray-900 hover:bg-gray-100 dark:text-gray-200 dark:hover:text-white dark:hover:bg-gray-800"
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.name}</span>
                  </Link>
                );
              })}

              {/* Instructor Studio Shortcut if instructor */}
              {isInstructor && (
                <Link
                  href="/instructor"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className={`flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    pathname.startsWith("/instructor")
                      ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300"
                      : "text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/50"
                  }`}
                >
                  <LayoutDashboard className="w-4 h-4 shrink-0" />
                  <span>Instructor Studio</span>
                </Link>
              )}
            </nav>

            {/* Bottom Actions: Sign In / Register / Sign Out */}
            <div className="pt-3 border-t border-gray-100 dark:border-gray-800 space-y-2">
              {activeUser ? (
                <Button
                  variant="outline"
                  onClick={handleSignOut}
                  isLoading={isSigningOut}
                  disabled={isSigningOut}
                  className="w-full flex items-center justify-center gap-2 text-sm"
                  data-testid="mobile-sign-out-button"
                >
                  <LogOut className="w-4 h-4" />
                  <span>{isSigningOut ? "Signing out..." : "Sign out"}</span>
                </Button>
              ) : (
                <div className="flex flex-col gap-2">
                  <Link href="/login" onClick={() => setIsMobileMenuOpen(false)}>
                    <Button variant="outline" className="w-full flex items-center justify-center gap-2">
                      <LogIn className="w-4 h-4" />
                      <span>Sign In</span>
                    </Button>
                  </Link>
                  <Link href="/register" onClick={() => setIsMobileMenuOpen(false)}>
                    <Button className="w-full flex items-center justify-center gap-2">
                      <UserPlus className="w-4 h-4" />
                      <span>Create Account</span>
                    </Button>
                  </Link>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </header>
  );
}
