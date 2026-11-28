"use client";

import * as React from "react";
import Link from "next/link";
import {
  useCourseLessons,
  useReorderLessons,
} from "@/hooks/use-lessons";
import { useCourseDetail, useUpdateCourse } from "@/hooks/use-courses";
import { useAuthStore } from "@/stores/auth-store";
import { LessonModal } from "./lesson-modal";
import { LessonDeleteDialog } from "./lesson-delete-dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import {
  Layers,
  PlusCircle,
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  Edit,
  Trash2,
  Clock,
  RefreshCw,
  Video,
} from "lucide-react";
import type { Lesson } from "@/types/database";

interface CurriculumEditorProps {
  courseId: string;
}

export function CurriculumEditor({ courseId }: CurriculumEditorProps) {
  // Query course detail & lessons
  const {
    data: course,
    isLoading: isCourseLoading,
    refetch: refetchCourse,
  } = useCourseDetail(courseId);

  const {
    data: lessons = [],
    isLoading: isLessonsLoading,
    isError: isLessonsError,
    error: lessonsError,
    refetch: refetchLessons,
    isFetching,
  } = useCourseLessons(courseId);

  const reorderMutation = useReorderLessons();
  const updateCourseMutation = useUpdateCourse();
  const storeUser = useAuthStore((state) => state.user);

  // Modals state
  const [isAddModalOpen, setIsAddModalOpen] = React.useState(false);
  const [editingLesson, setEditingLesson] = React.useState<Lesson | null>(null);
  const [deletingLesson, setDeletingLesson] = React.useState<Lesson | null>(null);
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  // Sort lessons by position
  const sortedLessons = React.useMemo(() => {
    return [...lessons].sort((a, b) => a.position - b.position);
  }, [lessons]);

  // Group lessons by section
  const sections = React.useMemo(() => {
    const map = new Map<string, Lesson[]>();
    sortedLessons.forEach((lesson) => {
      const section = lesson.section_title || "Overview";
      if (!map.has(section)) {
        map.set(section, []);
      }
      map.get(section)!.push(lesson);
    });
    return Array.from(map.entries()).map(([sectionTitle, items]) => ({
      sectionTitle,
      lessons: items,
    }));
  }, [sortedLessons]);

  // Total duration in minutes
  const totalDurationMinutes = React.useMemo(() => {
    const totalSeconds = lessons.reduce((acc, l) => acc + (l.duration_seconds || 0), 0);
    return Math.round(totalSeconds / 60);
  }, [lessons]);

  // Calculate next position for new lesson
  const nextPosition = React.useMemo(() => {
    if (lessons.length === 0) return 0;
    return Math.max(...lessons.map((l) => l.position)) + 1;
  }, [lessons]);

  // Move lesson Up in the order
  const handleMoveUp = async (currentIndex: number) => {
    if (currentIndex <= 0) return;
    const current = sortedLessons[currentIndex];
    const prev = sortedLessons[currentIndex - 1];

    const updates = [
      { id: current.id, position: prev.position },
      { id: prev.id, position: current.position },
    ];

    try {
      await reorderMutation.mutateAsync({ courseId, updates });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to reorder lessons.";
      setErrorMessage(msg);
    }
  };

  // Move lesson Down in the order
  const handleMoveDown = async (currentIndex: number) => {
    if (currentIndex >= sortedLessons.length - 1) return;
    const current = sortedLessons[currentIndex];
    const next = sortedLessons[currentIndex + 1];

    const updates = [
      { id: current.id, position: next.position },
      { id: next.id, position: current.position },
    ];

    try {
      await reorderMutation.mutateAsync({ courseId, updates });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to reorder lessons.";
      setErrorMessage(msg);
    }
  };

  // Toggle Publication Status (Draft <-> Published)
  const handleTogglePublication = async () => {
    if (!course) return;
    setErrorMessage(null);
    setStatusMessage(null);

    const targetStatus = course.status === "published" ? "draft" : "published";

    if (targetStatus === "published" && lessons.length === 0) {
      setErrorMessage("Cannot publish course: At least 1 curriculum lesson is required.");
      return;
    }

    try {
      await updateCourseMutation.mutateAsync({
        courseId: course.id,
        input: { status: targetStatus },
      });
      setStatusMessage(
        targetStatus === "published"
          ? "Course successfully published to the public catalog."
          : "Course moved back to draft status."
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to update publication status.";
      setErrorMessage(msg);
    }
  };

  if (isCourseLoading || isLessonsLoading) {
    return (
      <div className="max-w-5xl mx-auto space-y-6 animate-pulse">
        <div className="h-4 w-32 bg-gray-200 dark:bg-gray-800 rounded" />
        <div className="h-8 w-72 bg-gray-200 dark:bg-gray-800 rounded" />
        <div className="h-64 rounded-xl bg-gray-200 dark:bg-gray-800" />
      </div>
    );
  }

  if (isLessonsError) {
    return (
      <div className="max-w-2xl mx-auto space-y-4 py-8">
        <Alert variant="error" title="Failed to load curriculum">
          {lessonsError?.message || "Could not retrieve curriculum lessons."}
        </Alert>
        <Button
          variant="outline"
          size="sm"
          onClick={() => refetchLessons()}
          className="flex items-center gap-1.5"
        >
          <RefreshCw className="w-4 h-4" />
          <span>Retry</span>
        </Button>
      </div>
    );
  }

  // Cross-instructor isolation: Enforce authoring ownership
  if (!course && !isCourseLoading) {
    return (
      <div className="max-w-2xl mx-auto space-y-4 py-8">
        <Alert variant="error" title="Course Not Found">
          The requested course could not be loaded, or you do not have permission to view it under PostgreSQL Row Level Security.
        </Alert>
        <Button asChild variant="outline" size="sm">
          <Link href="/instructor/courses" className="flex items-center gap-1.5">
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Courses</span>
          </Link>
        </Button>
      </div>
    );
  }

  if (course && storeUser && course.instructor_id !== storeUser.id) {
    return (
      <div className="max-w-2xl mx-auto space-y-4 py-8">
        <Alert variant="error" title="Unauthorized">
          You do not have permission to edit or manage this course curriculum. Curriculum authoring is restricted strictly to the authoring instructor.
        </Alert>
        <Button asChild variant="outline" size="sm">
          <Link href="/instructor/courses" className="flex items-center gap-1.5">
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Courses</span>
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Back and Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-gray-200 dark:border-gray-800 pb-5">
        <div className="space-y-1">
          <Link
            href={`/instructor/courses/${courseId}/edit`}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100 transition-colors mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Course Settings</span>
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-gray-100 flex items-center gap-2">
            <Layers className="w-6 h-6 text-blue-600 dark:text-blue-400" />
            <span>Curriculum Manager</span>
          </h1>
          <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400">
            {course?.title || "Course"} &bull; {lessons.length} {lessons.length === 1 ? "lesson" : "lessons"} &bull; {totalDurationMinutes} min total
          </p>
        </div>

        {/* Actions bar */}
        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              refetchLessons();
              refetchCourse();
            }}
            disabled={isFetching}
            className="flex items-center gap-1.5 text-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? "animate-spin" : ""}`} />
            <span>Sync</span>
          </Button>

          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={() => setIsAddModalOpen(true)}
            className="flex items-center gap-1.5 text-xs shadow-xs"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Add Lesson</span>
          </Button>
        </div>
      </div>

      {/* Notifications */}
      {errorMessage && (
        <Alert variant="error" title="Curriculum Error">
          {errorMessage}
        </Alert>
      )}

      {statusMessage && (
        <Alert variant="success" title="Success">
          {statusMessage}
        </Alert>
      )}

      {/* Course Publication Status Banner */}
      {course && (
        <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex flex-col">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
                  Course Status:
                </span>
                <Badge variant={course.status === "published" ? "success" : "warning"}>
                  {course.status === "published" ? "Published (Live)" : "Draft (Private)"}
                </Badge>
              </div>
              <span className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                {course.status === "published"
                  ? "This course is visible in the public course catalog."
                  : lessons.length === 0
                  ? "Add at least 1 lesson before publishing."
                  : "Draft mode is active. Ready to publish when your curriculum is complete."}
              </span>
            </div>
          </div>

          <Button
            variant={course.status === "published" ? "outline" : "primary"}
            size="sm"
            onClick={handleTogglePublication}
            isLoading={updateCourseMutation.isPending}
            disabled={updateCourseMutation.isPending || (course.status === "draft" && lessons.length === 0)}
            className="text-xs"
          >
            {course.status === "published" ? "Revert to Draft" : "Publish Course"}
          </Button>
        </div>
      )}

      {/* Lessons List by Section */}
      {lessons.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-gray-300 dark:border-gray-800 bg-white dark:bg-gray-900/40 p-12 text-center space-y-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
            <Video className="h-7 w-7" />
          </div>
          <div className="max-w-md space-y-1">
            <h3 className="text-lg font-bold text-gray-900 dark:text-gray-100">
              No lessons in curriculum yet
            </h3>
            <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400">
              Your course currently has 0 lessons. Create your first lesson to define sections, topics, and study duration.
            </p>
          </div>
          <Button
            type="button"
            variant="primary"
            size="md"
            onClick={() => setIsAddModalOpen(true)}
            className="flex items-center gap-2"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Add First Lesson</span>
          </Button>
        </div>
      ) : (
        <div className="space-y-6">
          {sections.map(({ sectionTitle, lessons: sectionLessons }) => (
            <div
              key={sectionTitle}
              className="rounded-2xl border border-gray-200 bg-white shadow-xs dark:border-gray-800 dark:bg-gray-900 overflow-hidden"
            >
              {/* Section Header */}
              <div className="bg-gray-50/80 dark:bg-gray-800/60 border-b border-gray-100 dark:border-gray-800 px-5 py-3.5 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="font-bold text-sm text-gray-900 dark:text-gray-100">
                    {sectionTitle}
                  </span>
                  <span className="text-xs text-gray-500 bg-gray-200/80 dark:bg-gray-700 px-2 py-0.5 rounded-full font-mono">
                    {sectionLessons.length} {sectionLessons.length === 1 ? "lesson" : "lessons"}
                  </span>
                </div>
              </div>

              {/* Lessons within section */}
              <div className="divide-y divide-gray-100 dark:divide-gray-800">
                {sectionLessons.map((lesson) => {
                  const globalIndex = sortedLessons.findIndex((l) => l.id === lesson.id);
                  const isFirst = globalIndex === 0;
                  const isLast = globalIndex === sortedLessons.length - 1;

                  return (
                    <div
                      key={lesson.id}
                      className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-gray-50/50 dark:hover:bg-gray-800/30 transition-colors"
                    >
                      {/* Left: Position & Title */}
                      <div className="flex items-start gap-3 flex-1 min-w-0">
                        <span className="inline-flex items-center justify-center h-7 w-7 rounded-lg bg-gray-100 dark:bg-gray-800 text-xs font-mono font-bold text-gray-700 dark:text-gray-300 shrink-0">
                          #{lesson.position + 1}
                        </span>

                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="text-sm font-semibold text-gray-900 dark:text-gray-100 truncate">
                              {lesson.title}
                            </h4>
                            {lesson.preview_available && (
                              <Badge variant="success" className="text-[10px] py-0 px-2">
                                Free Preview
                              </Badge>
                            )}
                          </div>

                          {lesson.description && (
                            <p className="text-xs text-gray-500 dark:text-gray-400 line-clamp-1">
                              {lesson.description}
                            </p>
                          )}

                          <div className="flex items-center gap-3 text-xs text-gray-400">
                            <span className="flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {Math.round((lesson.duration_seconds || 0) / 60)} min
                            </span>
                            {lesson.media_path && (
                              <span className="text-blue-500 font-mono text-[11px] truncate max-w-xs">
                                Media attached
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Right: Reorder & Edit / Delete actions */}
                      <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
                        {/* Move Up */}
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleMoveUp(globalIndex)}
                          disabled={isFirst || reorderMutation.isPending}
                          aria-label={`Move ${lesson.title} up`}
                          className="h-8 w-8 p-0"
                          title="Move up"
                        >
                          <ArrowUp className="w-3.5 h-3.5 text-gray-600 dark:text-gray-300" />
                        </Button>

                        {/* Move Down */}
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleMoveDown(globalIndex)}
                          disabled={isLast || reorderMutation.isPending}
                          aria-label={`Move ${lesson.title} down`}
                          className="h-8 w-8 p-0"
                          title="Move down"
                        >
                          <ArrowDown className="w-3.5 h-3.5 text-gray-600 dark:text-gray-300" />
                        </Button>

                        {/* Edit */}
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setEditingLesson(lesson)}
                          aria-label={`Edit ${lesson.title}`}
                          className="h-8 px-2.5 text-xs flex items-center gap-1"
                        >
                          <Edit className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </Button>

                        {/* Delete */}
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setDeletingLesson(lesson)}
                          aria-label={`Delete ${lesson.title}`}
                          className="h-8 w-8 p-0 text-gray-400 hover:text-red-600 hover:border-red-300 dark:hover:text-red-400 transition-colors"
                          title="Delete lesson"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Lesson Add / Edit Modal */}
      <LessonModal
        isOpen={isAddModalOpen || Boolean(editingLesson)}
        onClose={() => {
          setIsAddModalOpen(false);
          setEditingLesson(null);
        }}
        courseId={courseId}
        lesson={editingLesson}
        nextPosition={nextPosition}
      />

      {/* Lesson Delete Dialog */}
      <LessonDeleteDialog
        lesson={deletingLesson}
        isOpen={Boolean(deletingLesson)}
        onClose={() => setDeletingLesson(null)}
        totalLessonCount={lessons.length}
        isCoursePublished={course?.status === "published"}
      />
    </div>
  );
}
