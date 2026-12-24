"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import {
  createLessonSchema,
  updateLessonSchema,
  type CreateLessonInput,
  type UpdateLessonInput,
} from "@/lib/validation/lesson";
import { useCreateLesson, useUpdateLesson } from "@/hooks/use-lessons";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Alert } from "@/components/ui/alert";
import { Video } from "lucide-react";
import type { Lesson } from "@/types/database";

interface LessonModalProps {
  isOpen: boolean;
  onClose: () => void;
  courseId: string;
  lesson?: Lesson | null; // If provided, edit mode; otherwise, create mode
  nextPosition?: number;
}

export function LessonModal({
  isOpen,
  onClose,
  courseId,
  lesson,
  nextPosition = 0,
}: LessonModalProps) {
  const isEdit = Boolean(lesson);
  const createMutation = useCreateLesson();
  const updateMutation = useUpdateLesson();
  const [serverError, setServerError] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<{
    title: string;
    section_title: string;
    duration_minutes: number;
    description?: string;
    preview_available: boolean;
  }>({
    defaultValues: {
      title: "",
      section_title: "Overview",
      duration_minutes: 5,
      description: "",
      preview_available: false,
    },
  });

  // Reset form when modal opens or lesson changes
  React.useEffect(() => {
    if (isOpen) {
      if (lesson) {
        reset({
          title: lesson.title,
          section_title: lesson.section_title,
          duration_minutes: Math.round((lesson.duration_seconds || 0) / 60),
          description: lesson.description || "",
          preview_available: lesson.preview_available,
        });
      } else {
        reset({
          title: "",
          section_title: "Overview",
          duration_minutes: 5,
          description: "",
          preview_available: false,
        });
      }
    }
  }, [isOpen, lesson, reset]);

  const isPending = createMutation.isPending || updateMutation.isPending || isSubmitting;

  const onSubmit = async (data: {
    title: string;
    section_title: string;
    duration_minutes: number;
    description?: string;
    preview_available: boolean;
  }) => {
    setServerError(null);
    const durationSeconds = Math.max(0, Math.round(Number(data.duration_minutes || 0) * 60));

    try {
      if (isEdit && lesson) {
        const updatePayload: UpdateLessonInput = {
          title: data.title.trim(),
          section_title: data.section_title.trim(),
          duration_seconds: durationSeconds,
          description: data.description?.trim() || null,
          preview_available: Boolean(data.preview_available),
        };

        // Validate via Zod
        updateLessonSchema.parse(updatePayload);

        await updateMutation.mutateAsync({
          lessonId: lesson.id,
          input: updatePayload,
        });
      } else {
        const createPayload: CreateLessonInput = {
          course_id: courseId,
          title: data.title.trim(),
          section_title: data.section_title.trim() || "Overview",
          position: nextPosition,
          duration_seconds: durationSeconds,
          description: data.description?.trim() || null,
          preview_available: Boolean(data.preview_available),
        };

        // Validate via Zod
        createLessonSchema.parse(createPayload);

        await createMutation.mutateAsync(createPayload);
      }

      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to save lesson.";
      setServerError(msg);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        if (!isPending) onClose();
      }}
      title={
        <div className="flex items-center gap-2">
          <Video className="w-5 h-5 text-blue-600 dark:text-blue-400" />
          <span>{isEdit ? "Edit Lesson" : "Add New Lesson"}</span>
        </div>
      }
      description={
        isEdit
          ? "Update lesson curriculum details and properties"
          : "Add a new lesson topic to this course curriculum"
      }
      maxWidth="lg"
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        {serverError && (
          <Alert variant="error" title="Validation / Submission Error">
            {serverError}
          </Alert>
        )}

        {/* Lesson Title */}
        <div className="space-y-1.5">
          <Label htmlFor="lesson-title" required>
            Lesson Title
          </Label>
          <Input
            id="lesson-title"
            placeholder="e.g. Introduction to Server Components"
            {...register("title", {
              required: "Lesson title is required",
              minLength: { value: 2, message: "Title must be at least 2 characters long" },
              maxLength: { value: 150, message: "Title must not exceed 150 characters" },
            })}
            hasError={Boolean(errors.title)}
            disabled={isPending}
          />
          {errors.title && (
            <p className="text-xs text-red-600 dark:text-red-400">
              {errors.title.message}
            </p>
          )}
        </div>

        {/* Section Title */}
        <div className="space-y-1.5">
          <Label htmlFor="lesson-section" required>
            Section / Module Name
          </Label>
          <Input
            id="lesson-section"
            placeholder="e.g. Module 1: Foundations"
            {...register("section_title", {
              required: "Section title is required",
              maxLength: { value: 100, message: "Section title must not exceed 100 characters" },
            })}
            hasError={Boolean(errors.section_title)}
            disabled={isPending}
          />
          {errors.section_title && (
            <p className="text-xs text-red-600 dark:text-red-400">
              {errors.section_title.message}
            </p>
          )}
        </div>

        {/* Estimated Duration */}
        <div className="space-y-1.5">
          <Label htmlFor="lesson-duration">
            Lesson Duration (Minutes)
          </Label>
          <Input
            id="lesson-duration"
            type="number"
            min="0"
            step="1"
            placeholder="10"
            {...register("duration_minutes", {
              min: { value: 0, message: "Duration must be 0 or greater" },
            })}
            hasError={Boolean(errors.duration_minutes)}
            disabled={isPending}
          />
          {errors.duration_minutes && (
            <p className="text-xs text-red-600 dark:text-red-400">
              {errors.duration_minutes.message}
            </p>
          )}
        </div>

        {/* Preview Available Checkbox */}
        <div className="rounded-lg border border-gray-200 dark:border-gray-800 p-3.5 bg-gray-50/50 dark:bg-gray-800/40">
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              {...register("preview_available")}
              disabled={isPending}
              className="mt-1 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 dark:border-gray-700"
            />
            <div className="text-xs space-y-0.5">
              <span className="font-semibold text-gray-900 dark:text-gray-100 block">
                Allow Free Preview
              </span>
              <span className="text-gray-500 dark:text-gray-400 block">
                If enabled, non-enrolled prospective learners can watch or review this lesson.
              </span>
            </div>
          </label>
        </div>

        {/* Notes / Description */}
        <div className="space-y-1.5">
          <Label htmlFor="lesson-description">
            Lesson Notes &amp; Instructions <span className="text-xs font-normal text-gray-400">(Optional)</span>
          </Label>
          <Textarea
            id="lesson-description"
            rows={3}
            placeholder="Detailed learning objectives, resources, or code walkthrough notes..."
            {...register("description")}
            disabled={isPending}
          />
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-end gap-3 pt-3 border-t border-gray-100 dark:border-gray-800">
          <Button
            type="button"
            variant="outline"
            size="md"
            onClick={onClose}
            disabled={isPending}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="md"
            isLoading={isPending}
            disabled={isPending}
          >
            {isPending
              ? isEdit
                ? "Updating lesson..."
                : "Adding lesson..."
              : isEdit
              ? "Update Lesson"
              : "Add Lesson"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
