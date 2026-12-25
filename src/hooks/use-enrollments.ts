import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { queryKeys } from "../lib/query-keys";
import {
  cancelEnrollment,
  enrollInCourse,
  getEnrollmentDetail,
  getLearnerEnrollments,
  updateEnrollmentLastViewed,
  type EnrollmentWithCourse,
} from "../services/enrollment.service";
import type { Enrollment } from "../types/database";

/**
 * Hook to fetch all active enrollments for a learner.
 * Authenticated-only: does not execute without a verified learnerId.
 */
export function useLearnerEnrollments(learnerId?: string | null) {
  return useQuery<EnrollmentWithCourse[], Error>({
    queryKey: queryKeys.enrollments.learner(learnerId || ""),
    queryFn: () => getLearnerEnrollments(learnerId!),
    enabled: Boolean(learnerId),
    staleTime: 60 * 1000,
  });
}

/**
 * Hook to check if a learner is enrolled in a specific course.
 */
export function useEnrollmentDetail(
  learnerId?: string | null,
  courseId?: string | null
) {
  return useQuery<Enrollment | null, Error>({
    queryKey: queryKeys.enrollments.detail(learnerId || "", courseId || ""),
    queryFn: () => getEnrollmentDetail(learnerId!, courseId!),
    enabled: Boolean(learnerId && courseId),
    staleTime: 60 * 1000,
  });
}

/**
 * Mutation hook to enroll the authenticated user into a published course.
 * Invalidates learner enrollments and enrollment detail on success.
 */
export function useEnrollCourse() {
  const queryClient = useQueryClient();

  return useMutation<Enrollment, Error, string>({
    mutationFn: (courseId) => enrollInCourse(courseId),
    onSuccess: (newEnrollment) => {
      toast.success("Successfully enrolled in course!");
      queryClient.invalidateQueries({
        queryKey: queryKeys.enrollments.learner(newEnrollment.learner_id),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.enrollments.detail(
          newEnrollment.learner_id,
          newEnrollment.course_id
        ),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.courses.detail(newEnrollment.course_id),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.lessons.byCourse(newEnrollment.course_id),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.analytics.learner(newEnrollment.learner_id),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.analytics.all,
      });
    },
    onError: (err) => {
      toast.error(`Enrollment failed: ${err.message}`);
    },
  });
}

/**
 * Mutation hook to update the last viewed lesson bookmark on an enrollment.
 */
export function useUpdateEnrollmentLastViewed() {
  const queryClient = useQueryClient();

  return useMutation<
    Enrollment,
    Error,
    {
      enrollmentId: string;
      lessonId: string | null;
      learnerId: string;
      courseId: string;
    }
  >({
    mutationFn: ({ enrollmentId, lessonId }) =>
      updateEnrollmentLastViewed(enrollmentId, lessonId),
    onSuccess: (updated, { learnerId, courseId }) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.enrollments.detail(learnerId, courseId),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.analytics.learner(learnerId),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.analytics.all,
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.enrollments.learner(learnerId),
      });
    },
  });
}

/**
 * Mutation hook to cancel / unenroll from a course.
 */
export function useCancelEnrollment() {
  const queryClient = useQueryClient();

  return useMutation<
    void,
    Error,
    { enrollmentId: string; learnerId: string; courseId: string }
  >({
    mutationFn: ({ enrollmentId }) => cancelEnrollment(enrollmentId),
    onSuccess: (_, { learnerId, courseId }) => {
      toast.info("Unenrolled from course.");
      queryClient.invalidateQueries({
        queryKey: queryKeys.enrollments.learner(learnerId),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.enrollments.detail(learnerId, courseId),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.analytics.learner(learnerId),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.analytics.all,
      });
    },
    onError: (err) => {
      toast.error(`Enrollment failed: ${err.message}`);
    },
  });
}
