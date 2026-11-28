"use client";

import * as React from "react";
import Link from "next/link";
import { useInstructorCourses } from "@/hooks/use-courses";
import { useCurrentProfile } from "@/hooks/use-profile";
import { useAuthStore } from "@/stores/auth-store";
import { CourseListView } from "./course-list-view";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import {
  BookOpen,
  CheckCircle,
  FileText,
  Clock,
  PlusCircle,
  Sparkles,
  BarChart3,
} from "lucide-react";

export function StudioOverview() {
  const storeUser = useAuthStore((state) => state.user);
  const instructorId = storeUser?.id || "";

  const { data: profile } = useCurrentProfile(instructorId);
  const { data: courses = [] } = useInstructorCourses(instructorId);

  // Compute metrics
  const totalCourses = courses.length;
  const publishedCourses = courses.filter((c) => c.status === "published").length;
  const draftCourses = courses.filter((c) => c.status === "draft").length;
  const totalMinutes = courses.reduce(
    (acc, curr) => acc + (curr.estimated_duration_minutes || 0),
    0
  );
  const totalHours = (totalMinutes / 60).toFixed(1);

  const isInstructorRole = profile?.role === "instructor";

  return (
    <div className="space-y-8">
      {/* Studio Header Banner */}
      <div className="rounded-2xl border border-gray-200 bg-linear-to-r from-blue-900 to-indigo-900 p-6 sm:p-8 text-white shadow-sm dark:border-gray-800">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-500/30 text-blue-200 border border-blue-400/30">
              <Sparkles className="w-3.5 h-3.5 text-blue-300" />
              <span>Sprint 15 Instructor Workspace</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Welcome to Instructor Studio, {storeUser?.name || "Instructor"}!
            </h1>
            <p className="text-xs sm:text-sm text-blue-100/80 leading-relaxed">
              Create, organize, and publish enterprise LMS curriculum. All operations are backed by strict Supabase PostgreSQL Row Level Security (RLS) policies.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button
              asChild
              variant="outline"
              size="md"
              className="bg-white/10 hover:bg-white/20 text-white border-white/20 font-semibold shadow-xs"
            >
              <Link href="/instructor/analytics" className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4" />
                <span>Analytics</span>
              </Link>
            </Button>
            <Button
              asChild
              variant="secondary"
              size="md"
              className="bg-white text-blue-900 hover:bg-blue-50 font-semibold shadow-xs"
            >
              <Link href="/instructor/courses/new" className="flex items-center gap-2">
                <PlusCircle className="w-4 h-4" />
                <span>New Course</span>
              </Link>
            </Button>
          </div>
        </div>
      </div>

      {/* Role Verification Warning (if user is learner) */}
      {profile && !isInstructorRole && (
        <Alert variant="warning" title="Learner Role Detected">
          <div className="space-y-1">
            <p>
              Your profile is currently registered as a <strong>learner</strong> ({profile.role}). Supabase Row Level Security (RLS) restricts course creation to accounts with the <code>instructor</code> role.
            </p>
            <p className="text-xs opacity-80">
              In production, instructors are provisioned by system administrators. Submitting a new course while authenticated as a learner will trigger a database RLS permission error.
            </p>
          </div>
        </Alert>
      )}

      {/* Metrics Cards Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        {/* Total Courses */}
        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-xs dark:border-gray-800 dark:bg-gray-900 space-y-2">
          <div className="flex items-center justify-between text-gray-500 dark:text-gray-400">
            <span className="text-xs font-medium uppercase tracking-wider">Total Courses</span>
            <BookOpen className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          </div>
          <div className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-gray-100">
            {totalCourses}
          </div>
          <div className="text-[11px] text-gray-500">Authored under your profile</div>
        </div>

        {/* Published Courses */}
        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-xs dark:border-gray-800 dark:bg-gray-900 space-y-2">
          <div className="flex items-center justify-between text-gray-500 dark:text-gray-400">
            <span className="text-xs font-medium uppercase tracking-wider">Published</span>
            <CheckCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="text-2xl sm:text-3xl font-bold text-emerald-600 dark:text-emerald-400">
            {publishedCourses}
          </div>
          <div className="text-[11px] text-gray-500">Live in public catalog</div>
        </div>

        {/* Drafts */}
        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-xs dark:border-gray-800 dark:bg-gray-900 space-y-2">
          <div className="flex items-center justify-between text-gray-500 dark:text-gray-400">
            <span className="text-xs font-medium uppercase tracking-wider">Drafts</span>
            <FileText className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="text-2xl sm:text-3xl font-bold text-amber-600 dark:text-amber-400">
            {draftCourses}
          </div>
          <div className="text-[11px] text-gray-500">In-progress curriculums</div>
        </div>

        {/* Content Duration */}
        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-xs dark:border-gray-800 dark:bg-gray-900 space-y-2">
          <div className="flex items-center justify-between text-gray-500 dark:text-gray-400">
            <span className="text-xs font-medium uppercase tracking-wider">Estimated Hours</span>
            <Clock className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          </div>
          <div className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-gray-100">
            {totalHours}
          </div>
          <div className="text-[11px] text-gray-500">{totalMinutes} total minutes</div>
        </div>
      </div>

      {/* Embedded Course List */}
      <CourseListView initialInstructorId={instructorId} />
    </div>
  );
}
