"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { useAuthStore, type SafeUser } from "@/stores/auth-store";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  GraduationCap,
  BookOpen,
  PlusCircle,
  LayoutDashboard,
  LogOut,
  ExternalLink,
  BarChart3,
  Menu,
  X,
} from "lucide-react";

interface InstructorHeaderProps {
  serverUser: SafeUser;
}

export function InstructorHeader({ serverUser }: InstructorHeaderProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [isSigningOut, setIsSigningOut] = React.useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = React.useState(false);

  const zustandUser = useAuthStore((state) => state.user);
  const clearUser = useAuthStore((state) => state.clearUser);
  const queryClient = useQueryClient();
  const activeUser = zustandUser || serverUser;

  // Lock body scroll and register Escape key listener when mobile menu is open
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsMobileMenuOpen(false);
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
    }
  };

  const navLinks = [
    {
      name: "Studio Overview",
      href: "/instructor",
      active: pathname === "/instructor",
      icon: LayoutDashboard,
    },
    {
      name: "Courses",
      href: "/instructor/courses",
      active: pathname === "/instructor/courses" || (pathname.startsWith("/instructor/courses/") && !pathname.includes("/new")),
      icon: BookOpen,
    },
    {
      name: "Analytics",
      href: "/instructor/analytics",
      active: pathname === "/instructor/analytics",
      icon: BarChart3,
    },
    {
      name: "New Course",
      href: "/instructor/courses/new",
      active: pathname === "/instructor/courses/new",
      icon: PlusCircle,
    },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-gray-200 bg-white/95 backdrop-blur-xs dark:border-gray-800 dark:bg-gray-900/95">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between gap-4">
          {/* Brand & Studio Title */}
          <div className="flex items-center gap-6">
            <Link
              href="/instructor"
              className="flex items-center gap-3 text-gray-900 dark:text-gray-100 hover:opacity-90 transition-opacity shrink-0"
              onClick={() => setIsMobileMenuOpen(false)}
            >
              <div className="flex items-center justify-center w-9 h-9 rounded-lg bg-blue-600 text-white shadow-xs">
                <GraduationCap className="w-5 h-5" />
              </div>
              <div className="flex flex-col">
                <span className="font-bold text-lg leading-tight tracking-tight">
                  EduCore
                </span>
                <span className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                  Instructor Studio
                </span>
              </div>
            </Link>

            {/* Desktop Navigation items */}
            <nav className="hidden md:flex items-center gap-1" aria-label="Instructor Studio Navigation">
              {navLinks.map((item) => {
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
            </nav>
          </div>

          {/* Right Controls: Desktop */}
          <div className="hidden md:flex items-center gap-3">
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100 px-2.5 py-1.5 rounded-md hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
              title="Switch to Learner Dashboard"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Learner View</span>
            </Link>

            <div className="hidden lg:flex items-center gap-2 border-l border-gray-200 dark:border-gray-800 pl-3">
              <span className="text-xs text-gray-500 dark:text-gray-400">
                Instructor:
              </span>
              <Badge variant="secondary" className="font-mono text-xs">
                {activeUser.email}
              </Badge>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={handleSignOut}
              isLoading={isSigningOut}
              disabled={isSigningOut}
              className="flex items-center gap-1.5 text-xs"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{isSigningOut ? "Signing out..." : "Sign out"}</span>
            </Button>
          </div>

          {/* Mobile Hamburger Toggle Button */}
          <div className="flex md:hidden items-center gap-2">
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className="inline-flex items-center justify-center p-2 rounded-lg text-gray-600 hover:text-gray-900 hover:bg-gray-100 dark:text-gray-300 dark:hover:text-white dark:hover:bg-gray-800 focus:outline-hidden focus:ring-2 focus:ring-blue-500"
              aria-controls="instructor-mobile-navigation-menu"
              aria-expanded={isMobileMenuOpen}
              aria-label={isMobileMenuOpen ? "Close instructor navigation menu" : "Open instructor navigation menu"}
              data-testid="instructor-mobile-menu-button"
            >
              {isMobileMenuOpen ? (
                <X className="w-6 h-6" aria-hidden="true" />
              ) : (
                <Menu className="w-6 h-6" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Horizontal Subnavigation bar (when drawer is closed) */}
        {!isMobileMenuOpen && (
          <div className="flex md:hidden items-center gap-1 border-t border-gray-100 dark:border-gray-800 py-2 overflow-x-auto">
            {navLinks.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 ${
                    item.active
                      ? "bg-blue-50 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300"
                      : "text-gray-600 hover:text-gray-900 hover:bg-gray-100 dark:text-gray-300 dark:hover:text-white dark:hover:bg-gray-800"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.name}</span>
                </Link>
              );
            })}
          </div>
        )}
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
            id="instructor-mobile-navigation-menu"
            className="fixed inset-x-0 top-16 z-50 bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-800 shadow-xl max-h-[calc(100dvh-4rem)] overflow-y-auto p-4 md:hidden space-y-4"
            role="dialog"
            aria-modal="true"
            aria-label="Instructor Studio Mobile Navigation"
            data-testid="instructor-mobile-menu"
          >
            {/* Instructor identification info */}
            <div className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-800/60 rounded-xl border border-gray-100 dark:border-gray-800">
              <div className="min-w-0 flex-1">
                <span className="text-[10px] font-semibold text-blue-600 dark:text-blue-400 uppercase tracking-wider block">
                  Instructor Studio Account
                </span>
                <p className="text-xs font-mono font-medium text-gray-800 dark:text-gray-200 truncate mt-0.5">
                  {activeUser.email}
                </p>
              </div>
              <Badge variant="secondary" className="text-[10px]">
                Instructor
              </Badge>
            </div>

            {/* Navigation Links */}
            <nav className="flex flex-col gap-1">
              {navLinks.map((item) => {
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

              {/* Switch to Learner Dashboard */}
              <Link
                href="/dashboard"
                onClick={() => setIsMobileMenuOpen(false)}
                className="flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-100 dark:text-gray-300 dark:hover:text-white dark:hover:bg-gray-800 transition-colors"
              >
                <ExternalLink className="w-4 h-4 shrink-0" />
                <span>Switch to Learner View</span>
              </Link>
            </nav>

            {/* Sign Out Button */}
            <div className="pt-3 border-t border-gray-100 dark:border-gray-800">
              <Button
                variant="outline"
                onClick={handleSignOut}
                isLoading={isSigningOut}
                disabled={isSigningOut}
                className="w-full flex items-center justify-center gap-2 text-sm"
                data-testid="instructor-mobile-sign-out-button"
              >
                <LogOut className="w-4 h-4" />
                <span>{isSigningOut ? "Signing out..." : "Sign out"}</span>
              </Button>
            </div>
          </div>
        </>
      )}
    </header>
  );
}
