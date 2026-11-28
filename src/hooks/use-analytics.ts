"use client";

import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "../lib/query-keys";
import {
  getInstructorAnalytics,
  getLearnerAnalytics,
  type AnalyticsDateFilter,
  type InstructorAnalyticsData,
  type LearnerAnalyticsData,
} from "../services/analytics.service";

/**
 * Query hook to fetch aggregated analytics for an authenticated instructor.
 * Scoped strictly by instructorId and dateFilter in queryKey.
 */
export function useInstructorAnalytics(
  instructorId: string | undefined,
  dateFilter: AnalyticsDateFilter = "30d"
) {
  return useQuery<InstructorAnalyticsData, Error>({
    queryKey: instructorId
      ? queryKeys.analytics.instructor(instructorId, dateFilter)
      : (["analytics", "instructor", "disabled"] as const),
    queryFn: () => {
      if (!instructorId) {
        throw new Error("Instructor ID is required to fetch instructor analytics");
      }
      return getInstructorAnalytics(instructorId, dateFilter);
    },
    enabled: Boolean(instructorId),
    staleTime: 60 * 1000, // 1 minute
  });
}

/**
 * Query hook to fetch aggregated progress analytics for an authenticated learner.
 * Scoped strictly by learnerId in queryKey.
 */
export function useLearnerAnalytics(learnerId: string | undefined) {
  return useQuery<LearnerAnalyticsData, Error>({
    queryKey: learnerId
      ? queryKeys.analytics.learner(learnerId)
      : (["analytics", "learner", "disabled"] as const),
    queryFn: () => {
      if (!learnerId) {
        throw new Error("Learner ID is required to fetch learner analytics");
      }
      return getLearnerAnalytics(learnerId);
    },
    enabled: Boolean(learnerId),
    staleTime: 60 * 1000, // 1 minute
  });
}
