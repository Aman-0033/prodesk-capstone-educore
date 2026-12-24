"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCourseDetail } from "@/hooks/use-courses";
import { useEnrollmentDetail, useEnrollCourse } from "@/hooks/use-enrollments";
import { useCourseLessonProgress } from "@/hooks/use-lesson-progress";
import { useAuthStore, type SafeUser } from "@/stores/auth-store";
import { getCourseCoverUrl } from "@/services/storage.service";
import type { Lesson } from "@/types/database";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { Modal } from "@/components/ui/modal";
import {
  BookOpen,
  Clock,
  User,
  CheckCircle2,
  Lock,
  Play,
  PlayCircle,
  ArrowLeft,
  GraduationCap,
  ShieldCheck,
  ExternalLink,
  ChevronRight,
} from "lucide-react";

interface CourseDetailViewProps {
  slug: string;
  serverUser?: SafeUser | null;
}

export function CourseDetailView({ slug, serverUser }: CourseDetailViewProps) {
  const router = useRouter();
  const zustandUser = useAuthStore((state) => state.user);
  const activeUser = zustandUser || serverUser;

  const [previewLesson, setPreviewLesson] = React.useState<Lesson | null>(null);

  const {
    data: course,
    isLoading: isLoadingCourse,
    error: courseError,
    refetch,
  } = useCourseDetail(slug);

  const courseId = course?.id;

  const {
    data: enrollment,
    isLoading: isCheckingEnrollment,
  } = useEnrollmentDetail(activeUser?.id, courseId);

  const { data: progressRecords } = useCourseLessonProgress(activeUser?.id, courseId);

  const enrollMutation = useEnrollCourse();

  const isEnrolled = Boolean(enrollment);
  const isInstructor = activeUser?.id && course?.instructor_id === activeUser.id;

  // Group lessons by section_title
  const courseLessons = course?.lessons;
  const sections = React.useMemo(() => {
    if (!courseLessons) return [];

    const grouped: Record<string, Lesson[]> = {};
    for (const lesson of courseLessons) {
      const section = lesson.section_title || "Overview";
      if (!grouped[section]) grouped[section] = [];
      grouped[section].push(lesson);
    }

    return Object.entries(grouped).map(([sectionTitle, lessons]) => ({
      title: sectionTitle,
      lessons: lessons.sort((a, b) => a.position - b.position),
    }));
  }, [courseLessons]);

  // Set of completed lesson IDs for enrolled learner
  const completedLessonIds = React.useMemo(() => {
    const set = new Set<string>();
    progressRecords?.forEach((p) => {
      if (p.completed_at) set.add(p.lesson_id);
    });
    return set;
  }, [progressRecords]);

  const handleEnroll = () => {
    if (!activeUser) {
      router.push(`/login?redirectTo=${encodeURIComponent(`/courses/${slug}`)}`);
      return;
    }

    if (!courseId) return;
    enrollMutation.mutate(courseId);
  };

  const formatDuration = (minutes: number) => {
    if (!minutes || minutes <= 0) return "Self-paced";
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    if (hours === 0) return `${mins} mins`;
    if (mins === 0) return `${hours} hrs`;
    return `${hours} hrs ${mins} mins`;
  };

  const formatSeconds = (totalSeconds: number) => {
    if (!totalSeconds || totalSeconds <= 0) return "5m";
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    if (mins === 0) return `${secs}s`;
    return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
  };

  // Loading skeleton
  if (isLoadingCourse) {
    return (
      <div className="space-y-8 animate-pulse max-w-7xl mx-auto">
        <div className="h-6 w-48 bg-gray-200 dark:bg-gray-800 rounded" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-6">
            <div className="h-10 w-3/4 bg-gray-200 dark:bg-gray-800 rounded" />
            <div className="h-24 w-full bg-gray-200 dark:bg-gray-800 rounded" />
            <div className="h-48 w-full bg-gray-200 dark:bg-gray-800 rounded" />
          </div>
          <div className="h-96 bg-gray-200 dark:bg-gray-800 rounded-xl" />
        </div>
      </div>
    );
  }

  // Error or Not Found boundary (RLS hides drafts or missing records)
  if (courseError || !course) {
    return (
      <div className="max-w-2xl mx-auto py-12 text-center space-y-6">
        <div className="w-16 h-16 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 mx-auto flex items-center justify-center">
          <BookOpen className="w-8 h-8" />
        </div>
        <div className="space-y-2">
          <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">
            Course Not Available
          </h1>
          <p className="text-gray-600 dark:text-gray-400 text-sm max-w-md mx-auto">
            {courseError?.message ||
              "The requested course does not exist, has not been published yet, or you do not have permission to view it."}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <Link href="/courses">
            <Button variant="outline" className="flex items-center gap-2">
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Course Catalog</span>
            </Button>
          </Link>
          {courseError && (
            <Button variant="primary" onClick={() => refetch()}>
              Try Again
            </Button>
          )}
        </div>
      </div>
    );
  }

  const coverUrl = getCourseCoverUrl(course.cover_image_path);
  const totalLessons = course.lessons?.length || 0;
  const firstLessonId = course.lessons?.[0]?.id;
  const continueLessonId = enrollment?.last_viewed_lesson_id || firstLessonId;

  return (
    <div className="space-y-10" data-testid="course-detail-view">
      {/* Breadcrumb Navigation */}
      <nav className="flex flex-wrap items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
        <Link href="/courses" className="hover:text-blue-600 transition-colors flex items-center gap-1">
          <ArrowLeft className="w-3 h-3" />
          <span>Course Catalog</span>
        </Link>
        <ChevronRight className="w-3 h-3" />
        <span className="text-gray-700 dark:text-gray-300 font-medium">{course.category}</span>
        <ChevronRight className="w-3 h-3" />
        <span className="text-gray-900 dark:text-gray-100 truncate max-w-xs">{course.title}</span>
      </nav>

      {/* Main Two-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 lg:gap-12 items-start">
        {/* Left Column: Course Header, Description, Curriculum */}
        <div className="lg:col-span-2 space-y-8">
          {/* Header Info */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="default" className="text-xs uppercase font-semibold">
                {course.category}
              </Badge>
              <Badge
                variant={
                  course.level === "advanced"
                    ? "danger"
                    : course.level === "intermediate"
                    ? "warning"
                    : "default"
                }
                className="capitalize text-xs font-medium"
              >
                {course.level} Level
              </Badge>
              {isEnrolled && (
                <Badge variant="success" className="text-xs font-medium flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>Enrolled</span>
                </Badge>
              )}
            </div>

            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-gray-900 dark:text-gray-100 leading-tight">
              {course.title}
            </h1>

            <p className="text-base sm:text-lg text-gray-600 dark:text-gray-300 leading-relaxed">
              {course.description || "In-depth enterprise curriculum designed for production engineering teams."}
            </p>

            {/* Quick Metadata Bar */}
            <div className="flex flex-wrap items-center gap-6 pt-2 text-sm text-gray-500 dark:text-gray-400 border-t border-gray-100 dark:border-gray-800">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-gray-400" />
                <span>Duration: <strong>{formatDuration(course.estimated_duration_minutes)}</strong></span>
              </div>
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-gray-400" />
                <span>Lessons: <strong>{totalLessons} lessons</strong></span>
              </div>
            </div>
          </div>

          {/* Instructor Public Profile Card */}
          <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-4 sm:p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              {course.instructor?.avatar_url ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={course.instructor.avatar_url}
                  alt={course.instructor.full_name || "Instructor"}
                  className="w-12 h-12 rounded-full object-cover border border-gray-200 dark:border-gray-700"
                />
              ) : (
                <div className="w-12 h-12 rounded-full bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold text-lg">
                  {course.instructor?.full_name?.charAt(0).toUpperCase() || <User className="w-6 h-6" />}
                </div>
              )}
              <div>
                <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">
                  Course Author
                </span>
                <h3 className="font-bold text-gray-900 dark:text-gray-100 text-base">
                  {course.instructor?.full_name || "EduCore Lead Instructor"}
                </h3>
              </div>
            </div>
            <div className="text-xs text-gray-400 flex items-center gap-1">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              <span>Verified Instructor</span>
            </div>
          </div>

          {/* Published Curriculum Section */}
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold text-gray-900 dark:text-gray-100">
                  Course Curriculum
                </h2>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  {sections.length} modules • {totalLessons} lessons
                </p>
              </div>
            </div>

            {sections.length === 0 ? (
              <div className="p-8 border border-dashed rounded-xl text-center text-sm text-gray-500">
                No curriculum lessons published yet.
              </div>
            ) : (
              <div className="space-y-4">
                {sections.map((section, sIdx) => (
                  <div
                    key={sIdx}
                    className="border border-gray-200 dark:border-gray-800 rounded-xl bg-white dark:bg-gray-900 overflow-hidden shadow-xs"
                  >
                    <div className="bg-gray-50 dark:bg-gray-800/60 px-4 py-3 border-b border-gray-200 dark:border-gray-800 flex items-center justify-between">
                      <span className="font-semibold text-sm text-gray-800 dark:text-gray-200">
                        {section.title}
                      </span>
                      <span className="text-xs text-gray-400">
                        {section.lessons.length} {section.lessons.length === 1 ? "lesson" : "lessons"}
                      </span>
                    </div>

                    <div className="divide-y divide-gray-100 dark:divide-gray-800/80">
                      {section.lessons.map((lesson) => {
                        const isCompleted = completedLessonIds.has(lesson.id);
                        const canAccess = isEnrolled || isInstructor || lesson.preview_available;

                        return (
                          <div
                            key={lesson.id}
                            className={`px-4 py-3.5 flex items-center justify-between gap-3 transition-colors ${
                              canAccess
                                ? "hover:bg-blue-50/50 dark:hover:bg-blue-950/20 cursor-pointer"
                                : "opacity-80"
                            }`}
                            onClick={() => {
                              if (isEnrolled && firstLessonId) {
                                router.push(`/learn/${course.id}/${lesson.id}`);
                              } else if (lesson.preview_available) {
                                setPreviewLesson(lesson);
                              }
                            }}
                          >
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                              {/* Status Icon */}
                              {isCompleted ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                              ) : canAccess ? (
                                <PlayCircle className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                              ) : (
                                <Lock className="w-4 h-4 text-gray-400 shrink-0" />
                              )}

                              <div className="truncate">
                                <span className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate block">
                                  {lesson.title}
                                </span>
                                {lesson.description && (
                                  <span className="text-xs text-gray-500 dark:text-gray-400 line-clamp-1">
                                    {lesson.description}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              {lesson.preview_available && !isEnrolled && (
                                <Badge variant="success" className="text-[10px] uppercase font-bold tracking-wider">
                                  Preview
                                </Badge>
                              )}
                              <span className="text-xs text-gray-400 font-mono">
                                {formatSeconds(lesson.duration_seconds)}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Enrollment Card (Sticky) */}
        <div className="lg:col-span-1">
          <div className="sticky top-24 rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 shadow-md overflow-hidden space-y-6 p-6">
            {/* Cover Image */}
            <div className="relative h-48 -mx-6 -mt-6 bg-linear-to-br from-blue-700 via-indigo-900 to-slate-900 flex items-center justify-center overflow-hidden">
              {coverUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={coverUrl}
                  alt={course.title}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex flex-col items-center justify-center text-white/80 p-4 text-center">
                  <BookOpen className="w-12 h-12 mb-2 opacity-75" />
                  <span className="text-xs font-semibold tracking-wider uppercase opacity-75">
                    {course.category}
                  </span>
                </div>
              )}
            </div>

            {/* Enrollment Pricing / Status */}
            <div className="space-y-2">
              <div className="flex items-baseline justify-between">
                <span className="text-2xl font-black text-gray-900 dark:text-gray-100">
                  Free
                </span>
                <span className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold uppercase tracking-wider">
                  Open Enrollment
                </span>
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Full access to curriculum, lesson player, guided assignments, and progress tracking.
              </p>
            </div>

            {/* Enrollment Mutation Error */}
            {enrollMutation.error && (
              <Alert variant="error" title="Enrollment failed">
                {enrollMutation.error.message}
              </Alert>
            )}

            {/* Action Buttons */}
            <div className="space-y-3">
              {/* Scenario 1: User is the Course Instructor */}
              {isInstructor ? (
                <div className="space-y-2">
                  <div className="p-3 bg-blue-50 dark:bg-blue-950/50 rounded-lg text-xs text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-900 flex items-center gap-2">
                    <GraduationCap className="w-4 h-4 shrink-0" />
                    <span>You authored this course.</span>
                  </div>
                  <Link href={`/instructor/courses/${course.id}`}>
                    <Button variant="outline" className="w-full flex items-center justify-center gap-2">
                      <ExternalLink className="w-4 h-4" />
                      <span>Manage in Studio</span>
                    </Button>
                  </Link>
                </div>
              ) : isEnrolled ? (
                /* Scenario 2: User is Enrolled Learner */
                <div className="space-y-3">
                  <div className="p-3 bg-emerald-50 dark:bg-emerald-950/50 rounded-lg text-xs text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>You are actively enrolled in this course.</span>
                  </div>
                  <Link href={`/learn/${course.id}/${continueLessonId || ""}`} className="block">
                    <Button variant="primary" className="w-full flex items-center justify-center gap-2 py-3 text-base">
                      <Play className="w-4 h-4 fill-current" />
                      <span>Continue Learning</span>
                    </Button>
                  </Link>
                </div>
              ) : !activeUser ? (
                /* Scenario 3: Anonymous Visitor */
                <div className="space-y-2">
                  <Button
                    variant="primary"
                    onClick={handleEnroll}
                    className="w-full py-3 text-base font-semibold shadow-sm"
                  >
                    Sign in to Enroll
                  </Button>
                  <p className="text-[11px] text-center text-gray-500">
                    Sign in with your account to enroll and start learning.
                  </p>
                </div>
              ) : (
                /* Scenario 4: Authenticated Learner Not Yet Enrolled */
                <div className="space-y-2">
                  <Button
                    variant="primary"
                    onClick={handleEnroll}
                    isLoading={enrollMutation.isPending || isCheckingEnrollment}
                    disabled={enrollMutation.isPending || isCheckingEnrollment}
                    className="w-full py-3 text-base font-semibold shadow-sm"
                    data-testid="enroll-course-button"
                  >
                    {enrollMutation.isPending ? "Enrolling..." : "Enroll in Course"}
                  </Button>
                  <p className="text-[11px] text-center text-gray-500">
                    Instant access upon enrollment. No payment required.
                  </p>
                </div>
              )}
            </div>

            {/* Course Features List */}
            <div className="pt-4 border-t border-gray-100 dark:border-gray-800 space-y-2 text-xs text-gray-600 dark:text-gray-300">
              <span className="font-semibold text-gray-900 dark:text-gray-100 block mb-2">
                Course Includes:
              </span>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" />
                <span>{totalLessons} structured curriculum lessons</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" />
                <span>Persistent lesson completion tracking</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" />
                <span>Resume playback checkpoint bookmarks</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" />
                <span>Direct learning workspace access</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Lesson Preview Modal for Visitors / Previews */}
      {previewLesson && (
        <Modal
          isOpen={Boolean(previewLesson)}
          onClose={() => setPreviewLesson(null)}
          title={`Lesson Preview: ${previewLesson.title}`}
          description={`Section: ${previewLesson.section_title} • Duration: ${formatSeconds(previewLesson.duration_seconds)}`}
        >
          <div className="space-y-4 py-2">
            <div className="p-4 bg-blue-50 dark:bg-blue-950/60 rounded-lg text-sm text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-900">
              <span className="font-semibold block mb-1">Preview Available</span>
              This lesson has been configured for public preview by the course instructor.
            </div>

            {previewLesson.description ? (
              <div className="text-sm text-gray-700 dark:text-gray-300 leading-relaxed whitespace-pre-line">
                {previewLesson.description}
              </div>
            ) : (
              <p className="text-xs text-gray-500 italic">No additional notes provided for this lesson.</p>
            )}

            <div className="pt-4 border-t border-gray-200 dark:border-gray-800 flex flex-wrap justify-between items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => setPreviewLesson(null)}>
                Close Preview
              </Button>
              {!isEnrolled && (
                <Button variant="primary" size="sm" onClick={handleEnroll}>
                  {activeUser ? "Enroll to access all lessons" : "Sign in to Enroll"}
                </Button>
              )}
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
