import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { queryKeys } from "../lib/query-keys";
import {
  createLesson,
  deleteLesson,
  getLessonById,
  getLessonsByCourse,
  reorderLessons,
  updateLesson,
} from "../services/lesson.service";
import type { CreateLessonInput, UpdateLessonInput } from "../lib/validation/lesson";
import type { Lesson } from "../types/database";

/**
 * Hook to fetch curriculum lessons for a given course.
 */
export function useCourseLessons(courseId?: string | null) {
  return useQuery<Lesson[], Error>({
    queryKey: queryKeys.lessons.byCourse(courseId || ""),
    queryFn: () => getLessonsByCourse(courseId!),
    enabled: Boolean(courseId),
    staleTime: 60 * 1000,
  });
}

/**
 * Hook to fetch a single lesson by ID.
 * Supports optional userId to prevent cross-account cache pollution for user-dependent lesson views.
 */
export function useLessonDetail(lessonId?: string | null, userId?: string | null) {
  return useQuery<Lesson | null, Error>({
    queryKey: queryKeys.lessons.detail(lessonId || "", userId || undefined),
    queryFn: () => getLessonById(lessonId!),
    enabled: Boolean(lessonId),
    staleTime: 60 * 1000,
  });
}

/**
 * Mutation hook to create a new lesson.
 * Invalidates the parent course's lessons query and course detail on success.
 */
export function useCreateLesson() {
  const queryClient = useQueryClient();

  return useMutation<Lesson, Error, CreateLessonInput>({
    mutationFn: (input) => createLesson(input),
    onSuccess: (newLesson) => {
      toast.success("Lesson added to curriculum");
      queryClient.invalidateQueries({
        queryKey: queryKeys.lessons.byCourse(newLesson.course_id),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.courses.detail(newLesson.course_id),
      });
    },
    onError: (err) => {
      toast.error(`Failed to create lesson: ${err.message}`);
    },
  });
}

/**
 * Mutation hook to update a lesson.
 */
export function useUpdateLesson() {
  const queryClient = useQueryClient();

  return useMutation<Lesson, Error, { lessonId: string; input: UpdateLessonInput }>({
    mutationFn: ({ lessonId, input }) => updateLesson(lessonId, input),
    onSuccess: (updated) => {
      toast.success("Lesson updated successfully");
      queryClient.invalidateQueries({
        queryKey: queryKeys.lessons.detail(updated.id),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.lessons.byCourse(updated.course_id),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.courses.detail(updated.course_id),
      });
    },
    onError: (err) => {
      toast.error(`Failed to update lesson: ${err.message}`);
    },
  });
}

/**
 * Mutation hook to delete a lesson.
 */
export function useDeleteLesson() {
  const queryClient = useQueryClient();

  return useMutation<void, Error, { lessonId: string; courseId: string }>({
    mutationFn: ({ lessonId }) => deleteLesson(lessonId),
    onSuccess: (_, { lessonId, courseId }) => {
      toast.success("Lesson deleted successfully");
      queryClient.invalidateQueries({
        queryKey: queryKeys.lessons.byCourse(courseId),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.lessons.detail(lessonId),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.courses.detail(courseId),
      });
    },
    onError: (err) => {
      toast.error(`Failed to delete lesson: ${err.message}`);
    },
  });
}

/**
 * Mutation hook to batch reorder lessons in a course.
 */
export function useReorderLessons() {
  const queryClient = useQueryClient();

  return useMutation<
    void,
    Error,
    { courseId: string; updates: Array<{ id: string; position: number }> }
  >({
    mutationFn: ({ courseId, updates }) => reorderLessons(courseId, updates),
    onSuccess: (_, { courseId }) => {
      toast.success("Lesson order updated");
      queryClient.invalidateQueries({
        queryKey: queryKeys.lessons.byCourse(courseId),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.courses.detail(courseId),
      });
    },
    onError: (err) => {
      toast.error(`Failed to reorder lessons: ${err.message}`);
    },
  });
}
