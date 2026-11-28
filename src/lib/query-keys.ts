import type { CourseLevel } from "../types/database";

/**
 * Filter criteria for public course catalog queries.
 */
export interface CourseCatalogFilters {
  category?: string;
  level?: CourseLevel;
  search?: string;
}

/**
 * Centralized Query Key Factory for EduCore LMS.
 * Follows strict hierarchical naming conventions.
 *
 * Security & Isolation Rules:
 * - Private user data keys MUST include the authenticated user ID.
 * - Public catalog queries are strictly isolated from private instructor/learner queries.
 * - Invalidation can target root entities, specific lists, or individual records.
 */
export const queryKeys = {
  profiles: {
    all: ["profiles"] as const,
    current: (userId: string) => [...queryKeys.profiles.all, "current", userId] as const,
    detail: (userId: string) => [...queryKeys.profiles.all, "detail", userId] as const,
  },

  courses: {
    all: ["courses"] as const,
    catalog: (filters?: CourseCatalogFilters) =>
      [...queryKeys.courses.all, "catalog", filters ?? {}] as const,
    detail: (slugOrId: string) => [...queryKeys.courses.all, "detail", slugOrId] as const,
    instructor: (instructorId: string) =>
      [...queryKeys.courses.all, "instructor", instructorId] as const,
  },

  lessons: {
    all: ["lessons"] as const,
    byCourse: (courseId: string) =>
      [...queryKeys.lessons.all, "course", courseId] as const,
    detail: (lessonId: string, userId?: string) =>
      userId
        ? ([...queryKeys.lessons.all, "detail", lessonId, userId] as const)
        : ([...queryKeys.lessons.all, "detail", lessonId] as const),
  },

  enrollments: {
    all: ["enrollments"] as const,
    learner: (learnerId: string) =>
      [...queryKeys.enrollments.all, "learner", learnerId] as const,
    detail: (learnerId: string, courseId: string) =>
      [...queryKeys.enrollments.all, "detail", learnerId, courseId] as const,
  },

  lessonProgress: {
    all: ["lesson_progress"] as const,
    learner: (learnerId: string) =>
      [...queryKeys.lessonProgress.all, "learner", learnerId] as const,
    byCourse: (learnerId: string, courseId: string) =>
      [...queryKeys.lessonProgress.all, "course", learnerId, courseId] as const,
    byLesson: (learnerId: string, lessonId: string) =>
      [...queryKeys.lessonProgress.all, "lesson", learnerId, lessonId] as const,
  },

  analytics: {
    all: ["analytics"] as const,
    instructor: (instructorId: string, filter?: string) =>
      [...queryKeys.analytics.all, "instructor", instructorId, filter ?? "30d"] as const,
    learner: (learnerId: string) =>
      [...queryKeys.analytics.all, "learner", learnerId] as const,
  },

  media: {
    all: ["media"] as const,
    signedUrl: (courseId: string, lessonId: string, userId?: string) =>
      userId
        ? ([...queryKeys.media.all, "signedUrl", courseId, lessonId, userId] as const)
        : ([...queryKeys.media.all, "signedUrl", courseId, lessonId] as const),
  },
} as const;
