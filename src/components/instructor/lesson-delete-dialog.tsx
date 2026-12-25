"use client";

import * as React from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { useDeleteLesson } from "@/hooks/use-lessons";
import { AlertTriangle, Trash2 } from "lucide-react";
import type { Lesson } from "@/types/database";

interface LessonDeleteDialogProps {
  lesson: Lesson | null;
  isOpen: boolean;
  onClose: () => void;
  totalLessonCount?: number;
  isCoursePublished?: boolean;
}

export function LessonDeleteDialog({
  lesson,
  isOpen,
  onClose,
  totalLessonCount = 1,
  isCoursePublished = false,
}: LessonDeleteDialogProps) {
  const deleteMutation = useDeleteLesson();
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  if (!lesson) return null;

  const handleClose = () => {
    setErrorMessage(null);
    onClose();
  };

  const isLastLessonOfPublishedCourse =
    isCoursePublished && totalLessonCount <= 1;

  const handleDelete = async () => {
    setErrorMessage(null);
    deleteMutation.mutate(
      {
        lessonId: lesson.id,
        courseId: lesson.course_id,
      },
      {
        onSuccess: () => {
          handleClose();
        },
        onError: (err) => {
          setErrorMessage(err.message || "Failed to delete lesson.");
        },
      }
    );
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        if (!deleteMutation.isPending) handleClose();
      }}
      title={
        <div className="flex items-center gap-2 text-red-600 dark:text-red-400">
          <AlertTriangle className="w-5 h-5" />
          <span>Confirm Lesson Deletion</span>
        </div>
      }
      description="Remove curriculum lesson from this course"
    >
      <div className="space-y-4">
        {errorMessage && (
          <Alert variant="error" title="Deletion Error">
            {errorMessage}
          </Alert>
        )}

        <div className="rounded-lg bg-gray-50 dark:bg-gray-800/60 p-4 border border-gray-200 dark:border-gray-700">
          <div className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">
            Lesson to be deleted
          </div>
          <div className="text-base font-bold text-gray-900 dark:text-gray-100">
            {lesson.title}
          </div>
          <div className="text-xs text-gray-500 mt-1">
            Section: {lesson.section_title} &bull; Position #{lesson.position + 1}
          </div>
        </div>

        {isLastLessonOfPublishedCourse ? (
          <div className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 p-3 rounded-md border border-amber-200 dark:border-amber-900 space-y-1">
            <strong className="block font-semibold">
              Course Demotion Trigger Notice:
            </strong>
            <p>
              This is the only remaining lesson in this published course. Deleting it will cause the PostgreSQL database trigger (<code>maintain_course_publication_integrity</code>) to automatically revert the course status from <strong>published</strong> to <strong>draft</strong>.
            </p>
          </div>
        ) : (
          <p className="text-sm text-gray-600 dark:text-gray-300">
            Are you sure you want to delete this lesson? Learner progress records associated with this lesson will be permanently removed.
          </p>
        )}

        <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
          <Button
            type="button"
            variant="outline"
            size="md"
            onClick={onClose}
            disabled={deleteMutation.isPending}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="danger"
            size="md"
            onClick={handleDelete}
            isLoading={deleteMutation.isPending}
            disabled={deleteMutation.isPending}
            className="flex items-center gap-1.5"
          >
            <Trash2 className="w-4 h-4" />
            <span>{deleteMutation.isPending ? "Deleting..." : "Delete Lesson"}</span>
          </Button>
        </div>
      </div>
    </Modal>
  );
}
