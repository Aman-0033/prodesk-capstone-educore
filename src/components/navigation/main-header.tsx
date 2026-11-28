"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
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
} from "lucide-react";

interface MainHeaderProps {
  serverUser?: SafeUser | null;
}

export function MainHeader({ serverUser }: MainHeaderProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [isSigningOut, setIsSigningOut] = React.useState(false);

  const zustandUser = useAuthStore((state) => state.user);
  const clearUser = useAuthStore((state) => state.clearUser);
  const queryClient = useQueryClient();

  const activeUser = zustandUser || serverUser;
  const { data: profile } = useCurrentProfile(activeUser?.id);
  const isInstructor = profile?.role === "instructor";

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
    <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/95 backdrop-blur-xs dark:border-gray-800 dark:bg-gray-900/95">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between gap-4">
          {/* Brand & Main Links */}
          <div className="flex items-center gap-6">
            <Link
              href={activeUser ? "/dashboard" : "/courses"}
              className="flex items-center gap-2.5 text-gray-900 dark:text-gray-100 hover:opacity-90 transition-opacity"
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

            {/* Navigation items */}
            <nav className="flex items-center gap-1">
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
                  className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-sm font-medium transition-colors ${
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

          {/* Right Controls */}
          <div className="flex items-center gap-3">
            {activeUser ? (
              <>
                <div className="hidden sm:flex items-center gap-2 text-xs text-gray-600 dark:text-gray-400">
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
                  <span className="hidden sm:inline">{isSigningOut ? "Signing out..." : "Sign out"}</span>
                  <span className="sm:hidden">Exit</span>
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
        </div>
      </div>
    </header>
  );
}
