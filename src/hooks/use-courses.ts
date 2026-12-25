import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { queryKeys, type CourseCatalogFilters } from "../lib/query-keys";
import {
  createCourse,
  deleteCourse,
  getCatalogCourses,
  getCourseDetail,
  getInstructorCourses,
  updateCourse,
} from "../services/course.service";
import type { CreateCourseInput, UpdateCourseInput } from "../lib/validation/course";
import type {
  Course,
  CourseDetailView,
  CourseWithInstructor,
} from "../types/database";

/**
 * Hook to fetch public published courses for catalog browsing.
 */
export function useCatalogCourses(filters?: CourseCatalogFilters) {
  return useQuery<CourseWithInstructor[], Error>({
    queryKey: queryKeys.courses.catalog(filters),
    queryFn: () => getCatalogCourses(filters),
    staleTime: 60 * 1000,
  });
}

/**
 * Hook to fetch a course detail view by slug or UUID.
 */
export function useCourseDetail(slugOrId?: string | null) {
  return useQuery<CourseDetailView | null, Error>({
    queryKey: queryKeys.courses.detail(slugOrId || ""),
    queryFn: () => getCourseDetail(slugOrId!),
    enabled: Boolean(slugOrId),
    staleTime: 60 * 1000,
  });
}

/**
 * Hook to fetch all courses owned by an instructor (drafts & published).
 * Authenticated-only: does not execute until instructorId is available.
 */
export function useInstructorCourses(instructorId?: string | null) {
  return useQuery<Course[], Error>({
    queryKey: queryKeys.courses.instructor(instructorId || ""),
    queryFn: () => getInstructorCourses(instructorId!),
    enabled: Boolean(instructorId),
    staleTime: 30 * 1000,
  });
}

/**
 * Mutation hook to create a new course in 'draft' status.
 * Invalidates the instructor course list on success.
 */
export function useCreateCourse() {
  const queryClient = useQueryClient();

  return useMutation<Course, Error, CreateCourseInput>({
    mutationFn: (input) => createCourse(input),
    onSuccess: (newCourse) => {
      toast.success("Course created successfully");
      queryClient.invalidateQueries({
        queryKey: queryKeys.courses.instructor(newCourse.instructor_id),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.analytics.instructor(newCourse.instructor_id),
      });
    },
    onError: (err) => {
      toast.error(`Failed to create course: ${err.message}`);
    },
  });
}

/**
 * Mutation hook to update course details or publication status.
 * Selectively invalidates details, instructor list, and public catalog if published.
 */
export function useUpdateCourse() {
  const queryClient = useQueryClient();

  return useMutation<Course, Error, { courseId: string; input: UpdateCourseInput }>({
    mutationFn: ({ courseId, input }) => updateCourse(courseId, input),
    onSuccess: (updated) => {
      toast.success("Course updated successfully");
      queryClient.invalidateQueries({
        queryKey: queryKeys.courses.detail(updated.slug),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.courses.detail(updated.id),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.courses.instructor(updated.instructor_id),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.analytics.instructor(updated.instructor_id),
      });

      // Refresh public catalog so learners see publication, updates, or draft demotions
      queryClient.invalidateQueries({
        queryKey: queryKeys.courses.catalog(),
      });
    },
    onError: (err) => {
      toast.error(`Failed to update course: ${err.message}`);
    },
  });
}

/**
 * Mutation hook to delete a course.
 */
export function useDeleteCourse() {
  const queryClient = useQueryClient();

  return useMutation<void, Error, { courseId: string; instructorId: string }>({
    mutationFn: ({ courseId }) => deleteCourse(courseId),
    onSuccess: (_, { courseId, instructorId }) => {
      toast.success("Course deleted successfully");
      queryClient.invalidateQueries({
        queryKey: queryKeys.courses.instructor(instructorId),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.analytics.instructor(instructorId),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.courses.catalog(),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.courses.detail(courseId),
      });
    },
    onError: (err) => {
      toast.error(`Failed to delete course: ${err.message}`);
    },
  });
}
