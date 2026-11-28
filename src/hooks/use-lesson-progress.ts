import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "../lib/query-keys";
import {
  getCourseLessonProgress,
  getLearnerProgress,
  getLessonProgress,
  upsertLessonProgress,
  type UpsertLessonProgressInput,
} from "../services/progress.service";
import type { LessonProgress } from "../types/database";

/**
 * Hook to fetch all progress records for the authenticated learner.
 * Authenticated-only: does not execute without a verified learnerId.
 */
export function useLearnerProgress(learnerId?: string | null) {
  return useQuery<LessonProgress[], Error>({
    queryKey: queryKeys.lessonProgress.learner(learnerId || ""),
    queryFn: () => getLearnerProgress(learnerId!),
    enabled: Boolean(learnerId),
    staleTime: 30 * 1000,
  });
}

/**
 * Hook to fetch progress records for all lessons in a course.
 */
export function useCourseLessonProgress(
  learnerId?: string | null,
  courseId?: string | null
) {
  return useQuery<LessonProgress[], Error>({
    queryKey: queryKeys.lessonProgress.byCourse(learnerId || "", courseId || ""),
    queryFn: () => getCourseLessonProgress(learnerId!, courseId!),
    enabled: Boolean(learnerId && courseId),
    staleTime: 30 * 1000,
  });
}

/**
 * Hook to fetch progress for a single lesson.
 */
export function useLessonProgress(
  learnerId?: string | null,
  lessonId?: string | null
) {
  return useQuery<LessonProgress | null, Error>({
    queryKey: queryKeys.lessonProgress.byLesson(learnerId || "", lessonId || ""),
    queryFn: () => getLessonProgress(learnerId!, lessonId!),
    enabled: Boolean(learnerId && lessonId),
    staleTime: 30 * 1000,
  });
}

/**
 * Mutation hook to record or update lesson completion and playback position.
 * Selectively invalidates progress queries for the target lesson, course, and learner.
 */
export function useUpsertLessonProgress() {
  const queryClient = useQueryClient();

  return useMutation<
    LessonProgress,
    Error,
    UpsertLessonProgressInput & { courseId?: string }
  >({
    mutationFn: (input) => upsertLessonProgress(input),
    onSuccess: (progress, variables) => {
      // Direct cache update for instant UI feedback without waiting for refetch
      queryClient.setQueryData(
        queryKeys.lessonProgress.byLesson(progress.learner_id, progress.lesson_id),
        progress
      );

      // Invalidate specific lesson progress
      queryClient.invalidateQueries({
        queryKey: queryKeys.lessonProgress.byLesson(
          progress.learner_id,
          progress.lesson_id
        ),
      });

      // Invalidate course-level progress if courseId was provided
      if (variables.courseId) {
        queryClient.invalidateQueries({
          queryKey: queryKeys.lessonProgress.byCourse(
            progress.learner_id,
            variables.courseId
          ),
        });
      }

      // Invalidate overall learner progress list
      queryClient.invalidateQueries({
        queryKey: queryKeys.lessonProgress.learner(progress.learner_id),
      });

      // Invalidate learner enrollments so dashboard recalculates completion percentage
      queryClient.invalidateQueries({
        queryKey: queryKeys.enrollments.learner(progress.learner_id),
      });

      // Invalidate learner and instructor analytics
      queryClient.invalidateQueries({
        queryKey: queryKeys.analytics.learner(progress.learner_id),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.analytics.all,
      });
    },
  });
}
