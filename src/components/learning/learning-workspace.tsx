"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { useCourseDetail } from "@/hooks/use-courses";
import { useLessonDetail } from "@/hooks/use-lessons";
import { useEnrollmentDetail, useUpdateEnrollmentLastViewed } from "@/hooks/use-enrollments";
import {
  useCourseLessonProgress,
  useLessonProgress,
  useUpsertLessonProgress,
} from "@/hooks/use-lesson-progress";
import { useAuthStore, type SafeUser } from "@/stores/auth-store";
import { queryKeys } from "@/lib/query-keys";
import { getLessonMediaSignedUrl } from "@/services/storage.service";
import { AiPracticeQuiz } from "./ai-practice-quiz";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Circle,
  Play,
  PlayCircle,
  FileText,
  Lock,
  Menu,
  X,
  GraduationCap,
  ExternalLink,
  BookOpen,
  RefreshCw,
  Sparkles,
} from "lucide-react";

interface LearningWorkspaceProps {
  courseId: string;
  lessonId: string;
  serverUser: SafeUser;
}

export function LearningWorkspace({
  courseId,
  lessonId,
  serverUser,
}: LearningWorkspaceProps) {
  const zustandUser = useAuthStore((state) => state.user);
  const activeUser = zustandUser || serverUser;

  // Mobile curriculum drawer toggle state (desktop sidebar is always visible via Tailwind lg:flex)
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = React.useState(false);
  const curriculumToggleRef = React.useRef<HTMLButtonElement>(null);

  // Lock body scroll and support Escape key dismissal on mobile curriculum drawer
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsMobileDrawerOpen(false);
        curriculumToggleRef.current?.focus();
      }
    };

    if (isMobileDrawerOpen) {
      document.body.style.overflow = "hidden";
      window.addEventListener("keydown", handleKeyDown);
    } else {
      document.body.style.overflow = "";
    }

    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isMobileDrawerOpen]);

  const videoRef = React.useRef<HTMLVideoElement>(null);
  const lastSavedPositionRef = React.useRef<number>(0);

  // 1. Fetch Course details (includes sorted lessons)
  const {
    data: course,
    isLoading: isLoadingCourse,
    error: courseError,
  } = useCourseDetail(courseId);

  // 2. Fetch specific lesson details
  const {
    data: lesson,
    isLoading: isLoadingLesson,
    error: lessonError,
  } = useLessonDetail(lessonId, activeUser?.id);

  // 3. Fetch enrollment status
  const {
    data: enrollment,
    isLoading: isCheckingEnrollment,
  } = useEnrollmentDetail(activeUser?.id, courseId);

  // 4. Fetch progress for all lessons in course
  const {
    data: courseProgressRecords,
  } = useCourseLessonProgress(activeUser?.id, courseId);

  // 5. Fetch progress for active lesson
  const {
    data: activeLessonProgress,
  } = useLessonProgress(activeUser?.id, lessonId);

  // Mutations
  const upsertProgressMutation = useUpsertLessonProgress();
  const updateBookmarkMutation = useUpdateEnrollmentLastViewed();

  const isInstructor = activeUser?.id && course?.instructor_id === activeUser.id;
  const isEnrolled = Boolean(enrollment);
  const isPreview = Boolean(lesson?.preview_available && course?.status === "published");
  const isAuthorized = isInstructor || isEnrolled || isPreview;

  // Sorted list of lessons in curriculum
  const courseLessons = course?.lessons;
  const lessons = React.useMemo(() => {
    return courseLessons ? [...courseLessons].sort((a, b) => a.position - b.position) : [];
  }, [courseLessons]);

  // Current lesson index, previous and next targets
  const currentIndex = lessons.findIndex((l) => l.id === lessonId);
  const previousLesson = currentIndex > 0 ? lessons[currentIndex - 1] : null;
  const nextLesson = currentIndex >= 0 && currentIndex < lessons.length - 1 ? lessons[currentIndex + 1] : null;

  // Map of completed lesson IDs
  const completedLessonIdMap = React.useMemo(() => {
    const map = new Map<string, boolean>();
    courseProgressRecords?.forEach((p) => {
      if (p.completed_at) map.set(p.lesson_id, true);
    });
    return map;
  }, [courseProgressRecords]);

  const isCurrentLessonCompleted = Boolean(
    activeLessonProgress?.completed_at || completedLessonIdMap.get(lessonId)
  );

  // Calculate overall course completion percentage
  const completedCount = completedLessonIdMap.size;
  const totalLessons = lessons.length;
  const completionPercentage = totalLessons > 0 ? Math.round((completedCount / totalLessons) * 100) : 0;

  // Group lessons by section_title
  const sections = React.useMemo(() => {
    const grouped: Record<string, typeof lessons> = {};
    for (const l of lessons) {
      const section = l.section_title || "Overview";
      if (!grouped[section]) grouped[section] = [];
      grouped[section].push(l);
    }
    return Object.entries(grouped).map(([title, items]) => ({
      title,
      lessons: items,
    }));
  }, [lessons]);

  // Update enrollment last_viewed_lesson_id bookmark once per (enrollmentId, lessonId) visit
  const enrollmentId = enrollment?.id;
  const lastViewed = enrollment?.last_viewed_lesson_id;
  const learnerId = activeUser?.id;
  const updateBookmark = updateBookmarkMutation.mutate;
  const lastBookmarkedRef = React.useRef<string | null>(null);

  React.useEffect(() => {
    const key = enrollmentId && lessonId ? `${enrollmentId}:${lessonId}` : null;
    if (key && lastViewed !== lessonId && learnerId && lastBookmarkedRef.current !== key) {
      lastBookmarkedRef.current = key;
      updateBookmark({
        enrollmentId: enrollmentId!,
        lessonId,
        learnerId,
        courseId,
      });
    }
  }, [enrollmentId, lessonId, lastViewed, learnerId, courseId, updateBookmark]);

  // Resolve private lesson media signed URL via TanStack Query
  const lessonMediaPath = lesson?.media_path;
  const {
    data: mediaSignedUrl,
    isLoading: isLoadingMedia,
    error: mediaQueryError,
    refetch: refetchMediaSignedUrl,
  } = useQuery({
    queryKey: queryKeys.media.signedUrl(courseId, lessonId, activeUser?.id),
    queryFn: async () => {
      if (!lessonMediaPath || !isAuthorized) return null;
      return await getLessonMediaSignedUrl({
        courseId,
        lessonId,
        mediaPath: lessonMediaPath,
        expiresInSeconds: 3600,
      });
    },
    enabled: Boolean(courseId && lessonId && lessonMediaPath && isAuthorized),
    staleTime: 50 * 60 * 1000,
    refetchInterval: 50 * 60 * 1000,
    refetchIntervalInBackground: false,
  });

  const mediaError = mediaQueryError instanceof Error ? mediaQueryError.message : null;

  // Handle video playback error
  const handleVideoError = () => {
    if (lessonMediaPath && isAuthorized) {
      refetchMediaSignedUrl();
    }
  };

  // Set resume position when video metadata loads
  const handleLoadedMetadata = () => {
    if (videoRef.current && activeLessonProgress?.last_position_seconds) {
      const resumeSecs = activeLessonProgress.last_position_seconds;
      if (resumeSecs > 0 && resumeSecs < videoRef.current.duration - 2) {
        videoRef.current.currentTime = resumeSecs;
        lastSavedPositionRef.current = resumeSecs;
      }
    }
  };

  // Throttled position saving (every 15 seconds, and on pause)
  const savePlaybackPosition = (currentSeconds: number, force = false) => {
    if (!isEnrolled) return;
    const rounded = Math.floor(currentSeconds);

    if (force || Math.abs(rounded - lastSavedPositionRef.current) >= 15) {
      lastSavedPositionRef.current = rounded;
      upsertProgressMutation.mutate({
        lessonId,
        lastPositionSeconds: rounded,
        courseId,
      });
    }
  };

  const handleTimeUpdate = () => {
    if (videoRef.current) {
      savePlaybackPosition(videoRef.current.currentTime, false);
    }
  };

  const handlePause = () => {
    if (videoRef.current) {
      savePlaybackPosition(videoRef.current.currentTime, true);
    }
  };

  const handleVideoEnded = () => {
    if (videoRef.current && isEnrolled) {
      savePlaybackPosition(videoRef.current.duration, true);
      if (!isCurrentLessonCompleted) {
        upsertProgressMutation.mutate({
          lessonId,
          completed: true,
          courseId,
        });
        toast.success("Lesson completed!");
      }
    }
  };

  // Toggle completion status with toast feedback
  const handleToggleCompletion = () => {
    if (!isEnrolled) return;
    const nextCompleted = !isCurrentLessonCompleted;

    upsertProgressMutation.mutate(
      {
        lessonId,
        completed: nextCompleted,
        courseId,
      },
      {
        onSuccess: () => {
          if (nextCompleted) {
            toast.success("Lesson marked as complete!");
          } else {
            toast.info("Lesson marked as incomplete.");
          }
        },
        onError: (err) => {
          toast.error(`Failed to update progress: ${err.message}`);
        },
      }
    );
  };

  const formatSeconds = (totalSeconds: number) => {
    if (!totalSeconds || totalSeconds <= 0) return "5m";
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    if (mins === 0) return `${secs}s`;
    return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
  };

  // Loading state
  if (isLoadingCourse || isLoadingLesson || isCheckingEnrollment) {
    return (
      <div className="min-h-screen bg-gray-900 text-white flex items-center justify-center p-8">
        <div className="flex flex-col items-center gap-3 animate-pulse">
          <GraduationCap className="w-10 h-10 text-blue-500" />
          <span className="text-sm text-gray-400">Loading learning workspace...</span>
        </div>
      </div>
    );
  }

  // Course or lesson not found
  if (courseError || lessonError || !course || !lesson) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-950 p-8 flex items-center justify-center">
        <div className="max-w-md w-full bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl p-6 text-center space-y-4">
          <h2 className="text-xl font-bold text-gray-900 dark:text-gray-100">Lesson Not Found</h2>
          <p className="text-sm text-gray-500">
            {courseError?.message || lessonError?.message || "This lesson could not be located."}
          </p>
          <Link href="/dashboard">
            <Button variant="outline">Return to Dashboard</Button>
          </Link>
        </div>
      </div>
    );
  }

  // Access Denied: User is not authorized to view this lesson
  if (!isAuthorized) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-950 p-8 flex items-center justify-center">
        <div className="max-w-md w-full bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl p-6 text-center space-y-4 shadow-md">
          <div className="w-12 h-12 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 mx-auto flex items-center justify-center">
            <Lock className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-xl font-bold text-gray-900 dark:text-gray-100">Enrollment Required</h2>
            <p className="text-sm text-gray-500">
              You must be actively enrolled in <strong>{course.title}</strong> to view this lesson.
            </p>
          </div>
          <div className="flex flex-col gap-2 pt-2">
            <Link href={`/courses/${course.slug}`}>
              <Button variant="primary" className="w-full">
                View Course &amp; Enroll
              </Button>
            </Link>
            <Link href="/dashboard">
              <Button variant="outline" className="w-full">
                Back to Dashboard
              </Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const isVideo =
    lesson.media_path?.endsWith(".mp4") ||
    lesson.media_path?.endsWith(".webm") ||
    lesson.media_path?.endsWith(".mov") ||
    lesson.media_path?.endsWith(".m4v");

  const isPdf = lesson.media_path?.endsWith(".pdf");

  return (
    <div className="min-h-screen flex flex-col bg-gray-950 text-gray-100" data-testid="learning-workspace">
      {/* Top Workspace Header */}
      <header className="h-14 border-b border-gray-800 bg-gray-900/90 backdrop-blur-xs px-4 flex items-center justify-between gap-4 sticky top-0 z-30">
        <div className="flex items-center gap-3 truncate min-w-0">
          <Link
            href="/dashboard"
            className="flex items-center gap-1.5 text-xs text-gray-400 hover:text-white transition-colors shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Dashboard</span>
          </Link>

          <span className="text-gray-600 shrink-0">|</span>

          <span className="font-semibold text-sm text-white truncate max-w-xs md:max-w-md">
            {course.title}
          </span>
        </div>

        {/* Progress & Sidebar Toggle */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="hidden sm:flex items-center gap-2 text-xs text-gray-300">
            <div className="w-24 bg-gray-800 h-2 rounded-full overflow-hidden">
              <div
                className="bg-blue-500 h-full rounded-full transition-all duration-300"
                style={{ width: `${completionPercentage}%` }}
              />
            </div>
            <span className="font-mono text-xs">{completionPercentage}%</span>
          </div>

          <button
            ref={curriculumToggleRef}
            type="button"
            onClick={() => setIsMobileDrawerOpen(!isMobileDrawerOpen)}
            className="lg:hidden p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-gray-800 transition-colors focus:outline-hidden focus:ring-2 focus:ring-blue-500"
            title="Toggle curriculum menu"
            aria-label={isMobileDrawerOpen ? "Close curriculum navigation menu" : "Open curriculum navigation menu"}
            aria-expanded={isMobileDrawerOpen}
            aria-controls="curriculum-mobile-sidebar"
            data-testid="curriculum-toggle-button"
          >
            {isMobileDrawerOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Main Workspace Body */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Left / Center: Main Player & Lesson Content */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 space-y-6 max-w-5xl mx-auto w-full min-w-0">
          {/* Media Player Area */}
          <div className="rounded-2xl bg-black border border-gray-800 overflow-hidden shadow-2xl relative w-full">
            {lesson.media_path ? (
              isLoadingMedia ? (
                <div className="aspect-video flex flex-col items-center justify-center gap-3 bg-gray-900 text-gray-400">
                  <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
                  <span className="text-xs">Preparing secure media stream...</span>
                </div>
              ) : mediaError ? (
                <div className="aspect-video flex flex-col items-center justify-center gap-3 bg-gray-900 p-6 text-center">
                  <Alert variant="error" title="Media Stream Error">
                    {mediaError}
                  </Alert>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => refetchMediaSignedUrl()}
                    className="flex items-center gap-1.5 text-xs border-gray-700 text-gray-100 hover:bg-gray-800 hover:text-white"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Renew Media Stream</span>
                  </Button>
                </div>
              ) : isVideo && mediaSignedUrl ? (
                <div className="aspect-video bg-black flex items-center justify-center w-full">
                  <video
                    ref={videoRef}
                    src={mediaSignedUrl}
                    controls
                    playsInline
                    preload="metadata"
                    onLoadedMetadata={handleLoadedMetadata}
                    onTimeUpdate={handleTimeUpdate}
                    onPause={handlePause}
                    onEnded={handleVideoEnded}
                    onError={handleVideoError}
                    className="w-full h-full object-contain"
                    data-testid="lesson-video-player"
                  />
                </div>
              ) : isPdf && mediaSignedUrl ? (
                <div className="p-8 text-center space-y-4 bg-gray-900">
                  <FileText className="w-12 h-12 text-blue-400 mx-auto" />
                  <div className="space-y-1">
                    <h3 className="font-bold text-white text-base">Lesson PDF Resource</h3>
                    <p className="text-xs text-gray-400">
                      This lesson includes a downloadable technical document or worksheet.
                    </p>
                  </div>
                  <a
                    href={mediaSignedUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-block"
                  >
                    <Button
                      variant="outline"
                      size="sm"
                      className="flex items-center gap-2 border-gray-700 text-gray-100 hover:bg-gray-800 hover:text-white"
                    >
                      <ExternalLink className="w-4 h-4" />
                      <span>Open Document in New Tab</span>
                    </Button>
                  </a>
                </div>
              ) : (
                <div className="aspect-video flex flex-col items-center justify-center gap-2 bg-gray-900 text-gray-400 p-6 text-center">
                  <PlayCircle className="w-10 h-10 text-gray-600" />
                  <span className="text-sm font-medium">Media format not supported directly</span>
                  {mediaSignedUrl && (
                    <a href={mediaSignedUrl} target="_blank" rel="noopener noreferrer">
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-gray-700 text-gray-100 hover:bg-gray-800 hover:text-white"
                      >
                        Download Resource
                      </Button>
                    </a>
                  )}
                </div>
              )
            ) : (
              /* No media asset: Clean Reading / Instruction Banner */
              <div className="py-12 px-6 text-center bg-linear-to-b from-gray-900 to-gray-950 border-b border-gray-800 space-y-3">
                <div className="w-12 h-12 rounded-full bg-blue-500/10 text-blue-400 mx-auto flex items-center justify-center">
                  <BookOpen className="w-6 h-6" />
                </div>
                <div className="max-w-md mx-auto space-y-1">
                  <h3 className="text-lg font-bold text-white">Reading &amp; Exercise Module</h3>
                  <p className="text-xs text-gray-400">
                    Review the lesson notes, guidelines, and exercise instructions below.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Lesson Header & Completion Controls */}
          <div className="bg-gray-900 border border-gray-800 rounded-2xl p-4 sm:p-6 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-semibold text-blue-400 uppercase tracking-wider">
                    {lesson.section_title}
                  </span>
                  <span className="text-xs text-gray-600">•</span>
                  <span className="text-xs text-gray-400">{formatSeconds(lesson.duration_seconds)}</span>
                  {isPreview && (
                    <Badge variant="success" className="text-[10px] uppercase tracking-wider">
                      Preview Lesson
                    </Badge>
                  )}
                </div>
                <h1 className="text-xl sm:text-2xl font-bold text-white leading-tight break-words">
                  {lesson.title}
                </h1>
              </div>

              {/* Action Buttons: Practice Quiz & Mark Complete */}
              <div className="flex flex-wrap items-center gap-2.5 shrink-0 self-start sm:self-auto">
                <a href="#ai-practice-quiz">
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex items-center gap-1.5 border-blue-500/30 text-blue-300 hover:bg-blue-950/40"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-blue-400" />
                    <span>Practice Quiz</span>
                  </Button>
                </a>

                {isEnrolled && (
                  <Button
                    variant={isCurrentLessonCompleted ? "outline" : "primary"}
                    size="sm"
                    onClick={handleToggleCompletion}
                    isLoading={upsertProgressMutation.isPending}
                    className={`flex items-center gap-2 ${
                      isCurrentLessonCompleted
                        ? "border-emerald-500/40 bg-emerald-950/30 text-emerald-200 hover:bg-emerald-950/60 hover:text-emerald-100"
                        : ""
                    }`}
                    data-testid="toggle-lesson-complete-button"
                  >
                    <CheckCircle2
                      className={`w-4 h-4 ${isCurrentLessonCompleted ? "text-emerald-400" : "text-white"
                        }`}
                    />
                    <span>
                      {isCurrentLessonCompleted ? "Mark as Incomplete" : "Mark as Complete"}
                    </span>
                  </Button>
                )}
              </div>
            </div>

            {/* Lesson Notes / Description */}
            {lesson.description && (
              <div className="pt-4 border-t border-gray-800 text-sm text-gray-300 leading-relaxed whitespace-pre-line">
                {lesson.description}
              </div>
            )}
          </div>

          {/* ======================================================== */}
          {/* EDUCORE AI PRACTICE QUIZ GENERATOR DISPLAY PANEL */}
          {/* ======================================================== */}
          <AiPracticeQuiz
            key={lessonId}
            courseId={courseId}
            lessonId={lessonId}
            lessonTitle={lesson.title}
          />

          {/* Bottom Lesson Navigation: Previous & Next */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            {previousLesson ? (
              <Button
                asChild
                variant="outline"
                size="sm"
                className="border-gray-700 bg-gray-900/60 text-gray-100 hover:bg-gray-800 hover:text-white"
              >
                <Link href={`/learn/${courseId}/${previousLesson.id}`} className="flex items-center gap-2 max-w-full">
                  <ChevronLeft className="w-4 h-4 shrink-0" />
                  <span className="hidden sm:inline truncate max-w-[220px]">Previous: {previousLesson.title}</span>
                  <span className="sm:hidden">Previous</span>
                </Link>
              </Button>
            ) : (
              <div />
            )}

            {nextLesson ? (
              <Button asChild variant="primary" size="sm">
                <Link href={`/learn/${courseId}/${nextLesson.id}`} className="flex items-center gap-2 max-w-full">
                  <span className="hidden sm:inline truncate max-w-[220px]">Next: {nextLesson.title}</span>
                  <span className="sm:hidden">Next</span>
                  <ChevronRight className="w-4 h-4 shrink-0" />
                </Link>
              </Button>
            ) : (
              <div className="text-xs font-semibold text-emerald-400 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Final Lesson of Course</span>
              </div>
            )}
          </div>
        </main>

        {/* Right / Sidebar: Desktop Curriculum Sidebar */}
        <aside
          className="hidden lg:flex w-80 lg:w-96 border-l border-gray-800 bg-gray-900 flex-col shrink-0 overflow-hidden"
          data-testid="curriculum-sidebar"
        >
          <div className="p-4 border-b border-gray-800 flex items-center justify-between shrink-0">
            <div>
              <h3 className="font-bold text-sm text-white">Course Curriculum</h3>
              <span className="text-xs text-gray-400">
                {completedCount} of {totalLessons} completed ({completionPercentage}%)
              </span>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-gray-800/60">
            {sections.map((section, sIdx) => (
              <div key={sIdx} className="py-2">
                <div className="px-4 py-2 text-xs font-semibold text-gray-400 uppercase tracking-wider bg-gray-950/40">
                  {section.title}
                </div>

                <div>
                  {section.lessons.map((item) => {
                    const isActive = item.id === lessonId;
                    const isItemCompleted = completedLessonIdMap.get(item.id);

                    return (
                      <Link
                        key={item.id}
                        href={`/learn/${courseId}/${item.id}`}
                        className={`px-4 py-3 flex items-start gap-3 transition-colors ${isActive
                          ? "bg-blue-600/20 text-blue-200 border-l-4 border-blue-500"
                          : "hover:bg-gray-800/60 text-gray-300 hover:text-white"
                          }`}
                      >
                        <div className="mt-0.5 shrink-0">
                          {isItemCompleted ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                          ) : isActive ? (
                            <Play className="w-3.5 h-3.5 text-blue-400 fill-current" />
                          ) : (
                            <Circle className="w-3.5 h-3.5 text-gray-600" />
                          )}
                        </div>

                        <div className="flex-1 min-w-0">
                          <span className="text-xs font-medium block truncate">
                            {item.title}
                          </span>
                          <span className="text-[11px] text-gray-500 font-mono">
                            {formatSeconds(item.duration_seconds)}
                          </span>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </aside>

        {/* Mobile Curriculum Drawer & Backdrop */}
        {isMobileDrawerOpen && (
          <>
            <div
              className="fixed inset-0 bg-black/60 z-40 lg:hidden animate-fade-in"
              onClick={() => setIsMobileDrawerOpen(false)}
              aria-hidden="true"
            />
            <aside
              id="curriculum-mobile-sidebar"
              role="dialog"
              aria-modal="true"
              aria-label="Course Curriculum"
              className="fixed inset-y-0 right-0 z-50 w-80 max-w-[85vw] border-l border-gray-800 bg-gray-900 flex flex-col shadow-2xl lg:hidden overflow-hidden"
              data-testid="curriculum-mobile-sidebar"
            >
              <div className="p-4 border-b border-gray-800 flex items-center justify-between shrink-0">
                <div>
                  <h3 className="font-bold text-sm text-white">Course Curriculum</h3>
                  <span className="text-xs text-gray-400">
                    {completedCount} of {totalLessons} completed ({completionPercentage}%)
                  </span>
                </div>
                <button
                  onClick={() => setIsMobileDrawerOpen(false)}
                  className="p-1 text-gray-400 hover:text-white rounded"
                  aria-label="Close curriculum sidebar"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-gray-800/60">
                {sections.map((section, sIdx) => (
                  <div key={sIdx} className="py-2">
                    <div className="px-4 py-2 text-xs font-semibold text-gray-400 uppercase tracking-wider bg-gray-950/40">
                      {section.title}
                    </div>

                    <div>
                      {section.lessons.map((item) => {
                        const isActive = item.id === lessonId;
                        const isItemCompleted = completedLessonIdMap.get(item.id);

                        return (
                          <Link
                            key={item.id}
                            href={`/learn/${courseId}/${item.id}`}
                            onClick={() => setIsMobileDrawerOpen(false)}
                            className={`px-4 py-3 flex items-start gap-3 transition-colors ${isActive
                              ? "bg-blue-600/20 text-blue-200 border-l-4 border-blue-500"
                              : "hover:bg-gray-800/60 text-gray-300 hover:text-white"
                              }`}
                          >
                            <div className="mt-0.5 shrink-0">
                              {isItemCompleted ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                              ) : isActive ? (
                                <Play className="w-3.5 h-3.5 text-blue-400 fill-current" />
                              ) : (
                                <Circle className="w-3.5 h-3.5 text-gray-600" />
                              )}
                            </div>

                            <div className="flex-1 min-w-0">
                              <span className="text-xs font-medium block truncate">
                                {item.title}
                              </span>
                              <span className="text-[11px] text-gray-500 font-mono">
                                {formatSeconds(item.duration_seconds)}
                              </span>
                            </div>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </aside>
          </>
        )}
      </div>
    </div>
  );
}
