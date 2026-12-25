"use client";

import * as React from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { useDeleteCourse } from "@/hooks/use-courses";
import { AlertTriangle, Trash2 } from "lucide-react";
import type { Course } from "@/types/database";

interface CourseDeleteDialogProps {
  course: Course | null;
  isOpen: boolean;
  onClose: () => void;
  onDeleted?: (courseId: string) => void;
}

export function CourseDeleteDialog({
  course,
  isOpen,
  onClose,
  onDeleted,
}: CourseDeleteDialogProps) {
  const deleteMutation = useDeleteCourse();
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  if (!course) return null;

  const handleClose = () => {
    setErrorMessage(null);
    onClose();
  };

  const handleDelete = async () => {
    setErrorMessage(null);
    deleteMutation.mutate(
      {
        courseId: course.id,
        instructorId: course.instructor_id,
      },
      {
        onSuccess: () => {
          handleClose();
          if (onDeleted) onDeleted(course.id);
        },
        onError: (err) => {
          setErrorMessage(err.message || "Failed to delete course. Please try again.");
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
          <span>Confirm Course Deletion</span>
        </div>
      }
      description="Permanent removal of course and associated LMS data"
    >
      <div className="space-y-4">
        {errorMessage && (
          <Alert variant="error" title="Deletion Error">
            {errorMessage}
          </Alert>
        )}

        <div className="rounded-lg bg-gray-50 dark:bg-gray-800/60 p-4 border border-gray-200 dark:border-gray-700">
          <div className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">
            Course to be deleted
          </div>
          <div className="text-base font-bold text-gray-900 dark:text-gray-100 break-words">
            {course.title}
          </div>
          <div className="text-xs text-gray-500 font-mono mt-1">
            ID: {course.id}
          </div>
        </div>

        <div className="text-sm text-gray-600 dark:text-gray-300 space-y-2">
          <p>
            Are you sure you want to delete this course? This action is <strong className="text-red-600 dark:text-red-400">irreversible</strong>.
          </p>
          <div className="text-xs text-gray-500 dark:text-gray-400 bg-amber-50 dark:bg-amber-950/40 p-3 rounded-md border border-amber-200 dark:border-amber-900">
            <strong>Foreign key cascade behavior:</strong> In accordance with the database schema, deleting this course permanently cascades and deletes:
            <ul className="list-disc list-inside mt-1 space-y-0.5">
              <li>All curriculum lessons belonging to this course (via <code>lessons.course_id ON DELETE CASCADE</code>)</li>
              <li>All learner enrollment records (via <code>enrollments.course_id ON DELETE CASCADE</code>)</li>
              <li>All associated learner progress records (via <code>lesson_progress.lesson_id ON DELETE CASCADE</code>)</li>
            </ul>
            <p className="mt-2 text-[11px] text-gray-500">
              If the database rejects the deletion (e.g., due to RLS policies or database restrictions), an error will be displayed and the course will remain in your dashboard.
            </p>
          </div>
        </div>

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
            <span>{deleteMutation.isPending ? "Deleting..." : "Delete Course"}</span>
          </Button>
        </div>
      </div>
    </Modal>
  );
}
