"use client";

import * as React from "react";
import Link from "next/link";
import { useAuthStore, type SafeUser } from "@/stores/auth-store";
import { useLearnerEnrollments } from "@/hooks/use-enrollments";
import { useLearnerProgress } from "@/hooks/use-lesson-progress";
import { useCurrentProfile } from "@/hooks/use-profile";
import { getCourseCoverUrl } from "@/services/storage.service";
import type { EnrolledCourseSummary } from "@/types/database";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { LearnerProgressAnalytics } from "./learner-progress-analytics";
import {
  GraduationCap,
  BookOpen,
  CheckCircle2,
  Clock,
  Play,
  Sparkles,
  Trophy,
  ArrowRight,
  LayoutDashboard,
  Compass,
} from "lucide-react";

interface LearnerDashboardProps {
  serverUser: SafeUser;
}

export function LearnerDashboard({ serverUser }: LearnerDashboardProps) {
  const zustandUser = useAuthStore((state) => state.user);
  const activeUser = zustandUser || serverUser;

  const { data: profile } = useCurrentProfile(activeUser?.id);
  const isInstructor = profile?.role === "instructor";

  // 1. Fetch enrollments for the authenticated learner
  const {
    data: enrollments,
    isLoading: isLoadingEnrollments,
    error: enrollmentsError,
    refetch: refetchEnrollments,
  } = useLearnerEnrollments(activeUser?.id);

  // 2. Fetch progress records for the authenticated learner
  const {
    data: progressRecords,
    isLoading: isLoadingProgress,
  } = useLearnerProgress(activeUser?.id);

  // 3. Aggregate data using .map() and .reduce()
  const enrolledSummaries: EnrolledCourseSummary[] = React.useMemo(() => {
    if (!enrollments) return [];

    return enrollments.map((enr) => {
      const lessons = enr.course?.lessons || [];
      const totalLessons = lessons.length;
      const lessonIdSet = new Set(lessons.map((l) => l.id));

      const completedCount =
        progressRecords?.filter(
          (p) => lessonIdSet.has(p.lesson_id) && p.completed_at !== null
        ).length || 0;

      const progressPercentage =
        totalLessons > 0 ? Math.round((completedCount / totalLessons) * 100) : 0;

      return {
        enrollment_id: enr.id,
        enrolled_at: enr.enrolled_at,
        last_viewed_lesson_id: enr.last_viewed_lesson_id,
        course: enr.course,
        total_lessons: totalLessons,
        completed_lessons: completedCount,
        progress_percentage: progressPercentage,
      };
    });
  }, [enrollments, progressRecords]);

  // Aggregate metrics using .reduce()
  const totalCompletedCourses = React.useMemo(() => {
    return enrolledSummaries.reduce(
      (acc, s) => (s.progress_percentage === 100 ? acc + 1 : acc),
      0
    );
  }, [enrolledSummaries]);

  const totalCompletedLessons = React.useMemo(() => {
    return enrolledSummaries.reduce((acc, s) => acc + s.completed_lessons, 0);
  }, [enrolledSummaries]);

  const totalEnrolledCount = enrolledSummaries.length;

  const averageProgress = React.useMemo(() => {
    if (totalEnrolledCount === 0) return 0;
    const total = enrolledSummaries.reduce((acc, s) => acc + s.progress_percentage, 0);
    return Math.round(total / totalEnrolledCount);
  }, [enrolledSummaries, totalEnrolledCount]);

  // Most active resume course (first in-progress course, or most recent)
  const resumeCourse = React.useMemo(() => {
    if (enrolledSummaries.length === 0) return null;
    return (
      enrolledSummaries.find((s) => s.progress_percentage < 100) ||
      enrolledSummaries[0]
    );
  }, [enrolledSummaries]);

  const isLoading = isLoadingEnrollments || isLoadingProgress;

  return (
    <div className="space-y-8" data-testid="learner-dashboard-view">
      {/* Top Banner / Welcome Bar */}
      <div className="rounded-2xl bg-linear-to-r from-blue-900 via-indigo-900 to-slate-900 text-white p-5 sm:p-8 shadow-md flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-500/20 text-blue-200 border border-blue-400/30">
              <Sparkles className="w-3 h-3 text-blue-300" />
              <span>Learner Workspace</span>
            </span>
            {isInstructor && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-500/20 text-indigo-200 border border-indigo-400/30">
                <span>Instructor Role</span>
              </span>
            )}
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
            Welcome back, <span data-testid="user-name">{activeUser.name}</span>!
          </h1>
          <p className="text-sm text-blue-100/80 max-w-xl">
            Track your progress across enrolled courses, resume active lessons, and explore new engineering curriculum.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link href="/courses">
            <Button variant="outline" className="bg-white/10 hover:bg-white/20 text-white border-white/20 flex items-center gap-2">
              <Compass className="w-4 h-4" />
              <span>Browse Catalog</span>
            </Button>
          </Link>
          {isInstructor && (
            <Link href="/instructor">
              <Button className="bg-indigo-600 hover:bg-indigo-500 text-white flex items-center gap-2">
                <LayoutDashboard className="w-4 h-4" />
                <span>Instructor Studio</span>
              </Button>
            </Link>
          )}
        </div>
      </div>

      {/* Aggregate Statistics Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-4 shadow-xs space-y-1">
          <span className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            Enrolled
          </span>
          <div className="text-2xl font-black text-gray-900 dark:text-gray-100">
            {isLoading ? "..." : totalEnrolledCount}
          </div>
          <span className="text-[11px] text-gray-500 dark:text-gray-400">Total active courses</span>
        </div>

        <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-4 shadow-xs space-y-1">
          <span className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            Completed
          </span>
          <div className="text-2xl font-black text-gray-900 dark:text-gray-100">
            {isLoading ? "..." : totalCompletedCourses}
          </div>
          <span className="text-[11px] text-gray-500 dark:text-gray-400">Courses 100% finished</span>
        </div>

        <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-4 shadow-xs space-y-1">
          <span className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider flex items-center gap-1.5">
            <Trophy className="w-3.5 h-3.5 text-amber-500" />
            Lessons
          </span>
          <div className="text-2xl font-black text-gray-900 dark:text-gray-100">
            {isLoading ? "..." : totalCompletedLessons}
          </div>
          <span className="text-[11px] text-gray-500 dark:text-gray-400">Lessons completed</span>
        </div>

        <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-4 shadow-xs space-y-1">
          <span className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-purple-600" />
            Avg. Progress
          </span>
          <div className="text-2xl font-black text-gray-900 dark:text-gray-100">
            {isLoading ? "..." : `${averageProgress}%`}
          </div>
          <span className="text-[11px] text-gray-500 dark:text-gray-400">Overall completion rate</span>
        </div>
      </div>

      {/* Error state */}
      {enrollmentsError && (
        <Alert variant="error" title="Failed to load learner enrollments">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mt-2">
            <span>{enrollmentsError.message}</span>
            <Button size="sm" variant="outline" onClick={() => refetchEnrollments()} className="self-start sm:self-auto">
              Retry
            </Button>
          </div>
        </Alert>
      )}

      {/* Resume Course Hero Banner (if active courses exist) */}
      {!isLoading && resumeCourse && (
        <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl p-6 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-3 max-w-xl">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider">
                Continue Learning
              </span>
              <span className="text-xs text-gray-400">•</span>
              <span className="text-xs text-gray-500 font-medium">{resumeCourse.course.category}</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-gray-100 leading-snug">
              {resumeCourse.course.title}
            </h2>
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-gray-600 dark:text-gray-400 font-medium">
                <span>
                  {resumeCourse.completed_lessons} of {resumeCourse.total_lessons} lessons completed
                </span>
                <span>{resumeCourse.progress_percentage}%</span>
              </div>
              <div className="w-full bg-gray-100 dark:bg-gray-800 h-2.5 rounded-full overflow-hidden">
                <div
                  className="bg-blue-600 h-full rounded-full transition-all duration-300"
                  style={{ width: `${resumeCourse.progress_percentage}%` }}
                />
              </div>
            </div>
          </div>

          <div className="shrink-0 w-full md:w-auto">
            <Link
              href={`/learn/${resumeCourse.course.id}/${
                resumeCourse.last_viewed_lesson_id || resumeCourse.course.lessons?.[0]?.id || ""
              }`}
              className="block"
            >
              <Button variant="primary" className="w-full md:w-auto flex items-center justify-center gap-2 py-3 px-6 text-sm font-semibold shadow-xs">
                <Play className="w-4 h-4 fill-current" />
                <span>Resume Lesson</span>
              </Button>
            </Link>
          </div>
        </div>
      )}

      {/* Enrolled Courses Listing */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-gray-900 dark:text-gray-100">
            My Enrolled Courses
          </h2>
          <span className="text-xs text-gray-500">
            {isLoading ? "Loading..." : `${totalEnrolledCount} courses enrolled`}
          </span>
        </div>

        {/* Loading skeletons */}
        {isLoading && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className="animate-pulse rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 overflow-hidden"
              >
                <div className="h-40 bg-gray-200 dark:bg-gray-800" />
                <div className="p-5 space-y-3">
                  <div className="h-5 w-24 bg-gray-200 dark:bg-gray-800 rounded" />
                  <div className="h-6 w-3/4 bg-gray-200 dark:bg-gray-800 rounded" />
                  <div className="h-2 w-full bg-gray-200 dark:bg-gray-800 rounded" />
                  <div className="h-9 w-full bg-gray-200 dark:bg-gray-800 rounded" />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Empty state */}
        {!isLoading && !enrollmentsError && enrolledSummaries.length === 0 && (
          <div className="rounded-2xl border border-dashed border-gray-300 dark:border-gray-800 bg-white dark:bg-gray-900/60 p-8 sm:p-12 text-center space-y-4">
            <div className="w-14 h-14 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 mx-auto flex items-center justify-center">
              <GraduationCap className="w-7 h-7" />
            </div>
            <div className="max-w-md mx-auto space-y-1">
              <h3 className="text-lg font-bold text-gray-900 dark:text-gray-100">
                No course enrollments yet
              </h3>
              <p className="text-sm text-gray-500 dark:text-gray-400">
                You&apos;re not enrolled in any courses yet. Explore the course catalog.
              </p>
            </div>
            <Link href="/courses">
              <Button variant="primary" className="inline-flex items-center gap-2">
                <Compass className="w-4 h-4" />
                <span>Browse Course Catalog</span>
              </Button>
            </Link>
          </div>
        )}

        {/* Enrolled Courses Grid */}
        {!isLoading && !enrollmentsError && enrolledSummaries.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6" data-testid="enrolled-courses-grid">
            {enrolledSummaries.map((summary) => {
              const coverUrl = getCourseCoverUrl(summary.course.cover_image_path);
              const isCompleted = summary.progress_percentage === 100;
              const targetLessonId =
                summary.last_viewed_lesson_id || summary.course.lessons?.[0]?.id || "";

              return (
                <div
                  key={summary.enrollment_id}
                  className="flex flex-col rounded-xl border border-gray-200 bg-white shadow-xs hover:shadow-md transition-all duration-200 overflow-hidden dark:border-gray-800 dark:bg-gray-900"
                  data-testid={`enrolled-course-card-${summary.course.id}`}
                >
                  {/* Thumbnail */}
                  <div className="relative h-40 w-full bg-linear-to-br from-blue-700 via-indigo-800 to-slate-900 flex items-center justify-center overflow-hidden">
                    {coverUrl ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={coverUrl}
                        alt={summary.course.title}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex flex-col items-center justify-center text-white/80 p-4 text-center">
                        <BookOpen className="w-8 h-8 mb-1 opacity-70" />
                        <span className="text-[10px] font-semibold uppercase tracking-wider opacity-70">
                          {summary.course.category}
                        </span>
                      </div>
                    )}

                    {/* Status Badge */}
                    <div className="absolute top-3 right-3 z-10">
                      <Badge
                        variant={isCompleted ? "success" : "default"}
                        className="text-xs font-semibold shadow-xs"
                      >
                        {isCompleted ? "Completed" : "In Progress"}
                      </Badge>
                    </div>
                  </div>

                  {/* Body */}
                  <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs text-gray-500">
                        <span className="font-semibold text-blue-600 dark:text-blue-400 uppercase tracking-wide">
                          {summary.course.category}
                        </span>
                        <span className="capitalize">{summary.course.level}</span>
                      </div>

                      <h3 className="font-bold text-base text-gray-900 dark:text-gray-100 line-clamp-2 leading-snug">
                        {summary.course.title}
                      </h3>
                    </div>

                    {/* Progress Bar & Counter */}
                    <div className="space-y-1.5 pt-2 border-t border-gray-100 dark:border-gray-800">
                      <div className="flex justify-between text-xs text-gray-600 dark:text-gray-400 font-medium">
                        <span>
                          {summary.completed_lessons} of {summary.total_lessons} lessons
                        </span>
                        <span className="font-semibold">{summary.progress_percentage}%</span>
                      </div>
                      <div className="w-full bg-gray-100 dark:bg-gray-800 h-2 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            isCompleted ? "bg-emerald-500" : "bg-blue-600"
                          }`}
                          style={{ width: `${summary.progress_percentage}%` }}
                        />
                      </div>
                    </div>

                    {/* Action Button */}
                    <div className="pt-2 flex items-center gap-2">
                      <Link
                        href={`/learn/${summary.course.id}/${targetLessonId}`}
                        className="flex-1"
                      >
                        <Button
                          variant={isCompleted ? "outline" : "primary"}
                          size="sm"
                          className="w-full flex items-center justify-center gap-1.5"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>{isCompleted ? "Review Course" : "Continue"}</span>
                        </Button>
                      </Link>

                      <Link href={`/courses/${summary.course.slug}`}>
                        <Button
                          variant="outline"
                          size="sm"
                          title="View Course Curriculum"
                          className="px-2.5"
                        >
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Button>
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Progress Analytics Section */}
      <LearnerProgressAnalytics serverUser={serverUser} />

      {/* Safe display model verification anchor for backward compatibility */}
      <div className="hidden" aria-hidden="true">
        <span data-testid="user-email">{activeUser.email}</span>
        <span data-testid="user-uid">{activeUser.id}</span>
      </div>
    </div>
  );
}
