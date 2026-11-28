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
} from "lucide-react";

interface InstructorHeaderProps {
  serverUser: SafeUser;
}

export function InstructorHeader({ serverUser }: InstructorHeaderProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [isSigningOut, setIsSigningOut] = React.useState(false);

  const zustandUser = useAuthStore((state) => state.user);
  const clearUser = useAuthStore((state) => state.clearUser);
  const queryClient = useQueryClient();
  const activeUser = zustandUser || serverUser;

  const handleSignOut = async () => {
    setIsSigningOut(true);
    const supabase = createClient();
    try {
      await supabase.auth.signOut();
      clearUser();
      queryClient.clear();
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
    <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/95 backdrop-blur-xs dark:border-gray-800 dark:bg-gray-900/95">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between gap-4">
          {/* Brand & Studio Title */}
          <div className="flex items-center gap-6">
            <Link
              href="/instructor"
              className="flex items-center gap-3 text-gray-900 dark:text-gray-100 hover:opacity-90 transition-opacity"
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

            {/* Main Nav items */}
            <nav className="hidden md:flex items-center gap-1">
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

          {/* Right Controls */}
          <div className="flex items-center gap-3">
            <Link
              href="/dashboard"
              className="hidden sm:inline-flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100 px-2.5 py-1.5 rounded-md hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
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
        </div>

        {/* Mobile Subnavigation */}
        <div className="flex md:hidden items-center gap-1 border-t border-gray-100 dark:border-gray-800 py-2 overflow-x-auto">
          {navLinks.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap ${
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
      </div>
    </header>
  );
}
