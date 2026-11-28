import { createClient } from "../lib/supabase/client";
import type {
  AppSupabaseClient,
  Course,
  Enrollment,
  Lesson,
  LessonProgress,
} from "../types/database";

export type AnalyticsDateFilter = "7d" | "30d" | "90d" | "all";

export interface CourseWithLessons extends Course {
  lessons?: Array<Pick<Lesson, "id" | "course_id" | "title" | "section_title" | "position" | "duration_seconds">>;
}

export interface EnrollmentTrendPoint {
  date: string; // YYYY-MM-DD
  count: number; // New enrollments on this date
  cumulative: number; // Cumulative enrollments up to this date
}

export interface CoursePerformanceMetric {
  courseId: string;
  title: string;
  slug: string;
  status: "draft" | "published";
  category: string;
  level: string;
  lessonCount: number;
  enrollmentCount: number;
  completedLessonsCount: number;
  completionRate: number; // 0 - 100
}

export interface LearnerProgressDistribution {
  bracket: "0-25%" | "26-50%" | "51-75%" | "76-100%";
  count: number;
}

export interface LessonCompletionBreakdown {
  courseId: string;
  title: string;
  completedLessons: number;
  incompleteLessons: number;
}

export interface InstructorAnalyticsData {
  instructorId: string;
  // Summary KPIs
  totalCourses: number;
  publishedCourses: number;
  draftCourses: number;
  totalCurriculumLessons: number; // Unique lessons across all owned courses
  totalEnrollments: number; // Total enrollments across published courses ((learner_id, course_id) pairs)
  totalUniqueLearners: number; // Unique enrolled learner profiles across owned published courses
  totalCompletedLessons: number; // Completed learner-lesson records across owned courses
  averageCompletionRate: number; // Arithmetic mean of course completion rates across enrolled courses (0 - 100)
  overallCompletionRate: number; // Weighted overall completion rate: total completed / total possible capacity (0 - 100)

  // Visualizations data
  coursePerformance: CoursePerformanceMetric[];
  enrollmentTrends: EnrollmentTrendPoint[];
  completionBreakdown: LessonCompletionBreakdown[];
  progressDistribution: LearnerProgressDistribution[];
  statusDistribution: Array<{ name: string; value: number }>;
}

export interface LearnerCourseProgressItem {
  courseId: string;
  title: string;
  slug: string;
  category: string;
  level: string;
  coverImagePath: string | null;
  totalLessons: number;
  completedLessons: number;
  remainingLessons: number;
  progressPercentage: number; // 0 - 100
  lastViewedLessonId: string | null;
  enrolledAt: string;
}

export interface LearnerRecentActivityItem {
  lessonId: string;
  lessonTitle: string;
  courseId: string;
  courseTitle: string;
  courseSlug: string;
  completedAt: string | null;
  updatedAt: string;
  lastPositionSeconds: number;
}

export interface LearnerProgressTrendPoint {
  date: string; // YYYY-MM-DD
  completedCount: number; // Completed lessons on this date
  cumulative: number;
}

export interface LearnerAnalyticsData {
  learnerId: string;
  // Summary KPIs
  totalEnrolledCourses: number;
  completedCourses: number; // 100% complete
  inProgressCourses: number; // >0% and <100%
  notStartedCourses: number; // 0%
  totalLessons: number;
  completedLessons: number;
  remainingLessons: number;
  overallCompletionPercentage: number; // 0 - 100

  // Visualizations & Lists
  courseProgressList: LearnerCourseProgressItem[];
  recentActivity: LearnerRecentActivityItem[];
  progressTrends: LearnerProgressTrendPoint[];
}

function getClient(client?: AppSupabaseClient): AppSupabaseClient {
  return client || createClient();
}

/**
 * Normalizes a date to YYYY-MM-DD in UTC to ensure consistent cross-timezone aggregation.
 */
export function formatUtcDateKey(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Parses an ISO date string into a normalized YYYY-MM-DD date key.
 */
export function toDateKey(dateStr: string): string {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return "";
  return formatUtcDateKey(d);
}

/**
 * Pure aggregation function: Filters enrollments by a date range and aggregates daily trends.
 * Uses .map() and .reduce() exclusively.
 */
export function aggregateEnrollmentTrends(
  enrollments: Enrollment[],
  filter: AnalyticsDateFilter = "30d",
  referenceDate: Date = new Date()
): EnrollmentTrendPoint[] {
  if (!enrollments || enrollments.length === 0) {
    return [];
  }

  // Deduplicate enrollments by unique ID to prevent double counting
  const uniqueEnrollments = Array.from(
    new Map(enrollments.map((e) => [e.id, e])).values()
  );

  const nowMs = referenceDate.getTime();
  let cutoffMs = 0;
  let daySpan = 0;

  if (filter === "7d") {
    daySpan = 7;
    cutoffMs = nowMs - 7 * 24 * 60 * 60 * 1000;
  } else if (filter === "30d") {
    daySpan = 30;
    cutoffMs = nowMs - 30 * 24 * 60 * 60 * 1000;
  } else if (filter === "90d") {
    daySpan = 90;
    cutoffMs = nowMs - 90 * 24 * 60 * 60 * 1000;
  }

  // Filter enrollments within the selected window
  const filtered = filter === "all"
    ? uniqueEnrollments
    : uniqueEnrollments.filter((e) => {
        const t = new Date(e.enrolled_at).getTime();
        return !isNaN(t) && t >= cutoffMs && t <= nowMs;
      });

  // Count enrollments per day using .reduce()
  const dailyCounts = filtered.reduce<Record<string, number>>((acc, enrollment) => {
    const key = toDateKey(enrollment.enrolled_at);
    if (key) {
      acc[key] = (acc[key] || 0) + 1;
    }
    return acc;
  }, {});

  // For fixed day spans ('7d', '30d', '90d'), construct a complete contiguous date series
  if (daySpan > 0) {
    const points: EnrollmentTrendPoint[] = [];
    let runningCumulative = 0;

    // First calculate cumulative count of enrollments prior to the window
    const priorCount = filter === "all"
      ? 0
      : uniqueEnrollments.filter((e) => {
          const t = new Date(e.enrolled_at).getTime();
          return !isNaN(t) && t < cutoffMs;
        }).length;

    runningCumulative = priorCount;

    for (let i = daySpan - 1; i >= 0; i--) {
      const d = new Date(nowMs - i * 24 * 60 * 60 * 1000);
      const dateKey = formatUtcDateKey(d);
      const count = dailyCounts[dateKey] || 0;
      runningCumulative += count;

      points.push({
        date: dateKey,
        count,
        cumulative: runningCumulative,
      });
    }

    return points;
  }

  // For 'all', sort unique dates chronologically
  const sortedDates = Object.keys(dailyCounts).sort();
  if (sortedDates.length === 0) return [];

  let runningTotal = 0;
  return sortedDates.map((date) => {
    const count = dailyCounts[date];
    runningTotal += count;
    return {
      date,
      count,
      cumulative: runningTotal,
    };
  });
}

/**
 * Pure aggregation function: Computes comprehensive Instructor Analytics metrics.
 * Uses .map() and .reduce() strictly without mutating inputs.
 */
export function aggregateInstructorMetrics(
  courses: CourseWithLessons[],
  enrollments: Enrollment[],
  progressRecords: LessonProgress[],
  dateFilter: AnalyticsDateFilter = "30d",
  referenceDate: Date = new Date()
): InstructorAnalyticsData {
  const safeCourses = courses || [];
  const safeEnrollments = enrollments || [];
  const safeProgress = progressRecords || [];

  // Deduplicate courses and map lessons
  const courseMap = new Map(safeCourses.map((c) => [c.id, c]));

  // Deduplicate enrollments by unique ID and ensure course exists in instructor scope
  const validEnrollments = Array.from(
    new Map(
      safeEnrollments
        .filter((e) => courseMap.has(e.course_id))
        .map((e) => [`${e.learner_id}_${e.course_id}`, e])
    ).values()
  );

  // Group enrollments by course_id using .reduce()
  const enrollmentsByCourse = validEnrollments.reduce<Record<string, Enrollment[]>>(
    (acc, enr) => {
      if (!acc[enr.course_id]) acc[enr.course_id] = [];
      acc[enr.course_id].push(enr);
      return acc;
    },
    {}
  );

  // Build lesson lookup: lessonId -> courseId
  const lessonToCourseMap = new Map<string, string>();
  safeCourses.forEach((c) => {
    (c.lessons || []).forEach((l) => {
      lessonToCourseMap.set(l.id, c.id);
    });
  });

  // Filter progress records belonging to instructor's lessons and completed
  const validCompletedProgress = safeProgress.filter(
    (p) => Boolean(p.completed_at) && lessonToCourseMap.has(p.lesson_id)
  );

  // Group completed progress by course_id using .reduce()
  const completedByCourse = validCompletedProgress.reduce<Record<string, LessonProgress[]>>(
    (acc, p) => {
      const courseId = lessonToCourseMap.get(p.lesson_id);
      if (courseId) {
        if (!acc[courseId]) acc[courseId] = [];
        acc[courseId].push(p);
      }
      return acc;
    },
    {}
  );

  // Group completed progress by (learner_id, course_id) for learner bracket analysis
  const completedByLearnerCourse = validCompletedProgress.reduce<Record<string, number>>(
    (acc, p) => {
      const courseId = lessonToCourseMap.get(p.lesson_id);
      if (courseId) {
        const key = `${p.learner_id}_${courseId}`;
        acc[key] = (acc[key] || 0) + 1;
      }
      return acc;
    },
    {}
  );

  // 1. KPI Cards
  const totalCourses = safeCourses.length;
  const publishedCourses = safeCourses.filter((c) => c.status === "published").length;
  const draftCourses = safeCourses.filter((c) => c.status === "draft").length;

  // Total unique curriculum lessons across all owned courses
  const totalCurriculumLessons = safeCourses.reduce(
    (acc, c) => acc + (c.lessons?.length || 0),
    0
  );

  // Total enrollments across published courses ((learner_id, course_id) pairs)
  const totalEnrollments = safeCourses
    .filter((c) => c.status === "published")
    .reduce((acc, c) => acc + (enrollmentsByCourse[c.id]?.length || 0), 0);

  // Unique enrolled learners across owned published courses
  const totalUniqueLearners = new Set(
    validEnrollments
      .filter((e) => {
        const c = courseMap.get(e.course_id);
        return c && c.status === "published";
      })
      .map((e) => e.learner_id)
  ).size;

  const totalCompletedLessons = validCompletedProgress.length;

  // 2. Course Performance Metrics
  const coursePerformance: CoursePerformanceMetric[] = safeCourses.map((course) => {
    const lessons = course.lessons || [];
    const lessonCount = lessons.length;
    const courseEnrs = enrollmentsByCourse[course.id] || [];
    const enrollmentCount = courseEnrs.length;
    const completedProgressList = completedByCourse[course.id] || [];
    const completedLessonsCount = completedProgressList.length;

    // Total possible completions = enrollmentCount * lessonCount
    const totalPossible = enrollmentCount * lessonCount;
    const completionRate = totalPossible > 0
      ? Math.round((completedLessonsCount / totalPossible) * 100)
      : 0;

    return {
      courseId: course.id,
      title: course.title,
      slug: course.slug,
      status: course.status,
      category: course.category,
      level: course.level,
      lessonCount,
      enrollmentCount,
      completedLessonsCount,
      completionRate,
    };
  });

  // Calculate Average Completion Rate:
  // Defined as the arithmetic mean of completion rates across published courses with enrollments and lessons
  const eligibleCoursesForAverage = coursePerformance.filter(
    (cp) => cp.status === "published" && cp.lessonCount > 0 && cp.enrollmentCount > 0
  );

  const averageCompletionRate = eligibleCoursesForAverage.length > 0
    ? Math.round(
        eligibleCoursesForAverage.reduce((acc, cp) => acc + cp.completionRate, 0) /
          eligibleCoursesForAverage.length
      )
    : 0;

  // Overall Completion Rate: total completed / total possible across all published courses
  const totalPossibleOverall = safeCourses
    .filter((c) => c.status === "published")
    .reduce((acc, c) => {
      const lCount = c.lessons?.length || 0;
      const eCount = enrollmentsByCourse[c.id]?.length || 0;
      return acc + lCount * eCount;
    }, 0);

  const overallCompletionRate = totalPossibleOverall > 0
    ? Math.round((totalCompletedLessons / totalPossibleOverall) * 100)
    : 0;

  // 3. Lesson Completion Breakdown (for stacked bar chart)
  const completionBreakdown: LessonCompletionBreakdown[] = coursePerformance
    .filter((cp) => cp.enrollmentCount > 0)
    .map((cp) => {
      const totalCapacity = cp.enrollmentCount * cp.lessonCount;
      const incomplete = Math.max(0, totalCapacity - cp.completedLessonsCount);
      return {
        courseId: cp.courseId,
        title: cp.title.length > 24 ? `${cp.title.substring(0, 24)}...` : cp.title,
        completedLessons: cp.completedLessonsCount,
        incompleteLessons: incomplete,
      };
    });

  // 4. Learner Progress Distribution (0-25%, 26-50%, 51-75%, 76-100%)
  const distributionBuckets = { "0-25%": 0, "26-50%": 0, "51-75%": 0, "76-100%": 0 };

  validEnrollments.forEach((enr) => {
    const course = courseMap.get(enr.course_id);
    const lessonCount = course?.lessons?.length || 0;
    if (lessonCount === 0) {
      distributionBuckets["0-25%"]++;
      return;
    }

    const completed = completedByLearnerCourse[`${enr.learner_id}_${enr.course_id}`] || 0;
    const pct = Math.round((completed / lessonCount) * 100);

    if (pct <= 25) distributionBuckets["0-25%"]++;
    else if (pct <= 50) distributionBuckets["26-50%"]++;
    else if (pct <= 75) distributionBuckets["51-75%"]++;
    else distributionBuckets["76-100%"]++;
  });

  const progressDistribution: LearnerProgressDistribution[] = [
    { bracket: "0-25%", count: distributionBuckets["0-25%"] },
    { bracket: "26-50%", count: distributionBuckets["26-50%"] },
    { bracket: "51-75%", count: distributionBuckets["51-75%"] },
    { bracket: "76-100%", count: distributionBuckets["76-100%"] },
  ];

  // 5. Status Distribution (Donut / Pie chart)
  const statusDistribution = [
    { name: "Published", value: publishedCourses },
    { name: "Draft", value: draftCourses },
  ];

  // 6. Enrollment Trends
  const enrollmentTrends = aggregateEnrollmentTrends(validEnrollments, dateFilter, referenceDate);

  return {
    instructorId: safeCourses[0]?.instructor_id || "",
    totalCourses,
    publishedCourses,
    draftCourses,
    totalCurriculumLessons,
    totalEnrollments,
    totalUniqueLearners,
    totalCompletedLessons,
    averageCompletionRate,
    overallCompletionRate,
    coursePerformance,
    enrollmentTrends,
    completionBreakdown,
    progressDistribution,
    statusDistribution,
  };
}

/**
 * Pure aggregation function: Computes comprehensive Learner Progress Analytics.
 * Scoped strictly to the authenticated learner.
 */
export function aggregateLearnerAnalytics(
  learnerId: string,
  enrollmentsWithCourse: Array<Enrollment & { course: CourseWithLessons }>,
  progressRecords: LessonProgress[]
): LearnerAnalyticsData {
  const safeEnrollments = enrollmentsWithCourse || [];
  const safeProgress = progressRecords || [];

  // Set of completed lesson IDs
  const completedLessonIdSet = new Set(
    safeProgress.filter((p) => Boolean(p.completed_at)).map((p) => p.lesson_id)
  );

  // Lesson lookup: lessonId -> { lessonTitle, courseTitle, courseSlug, courseId }
  const lessonDetailsMap = new Map<
    string,
    { lessonTitle: string; courseTitle: string; courseSlug: string; courseId: string }
  >();

  // 1. Course Progress List
  const courseProgressList: LearnerCourseProgressItem[] = safeEnrollments.map((enr) => {
    const course = enr.course;
    const lessons = course?.lessons || [];
    const totalLessons = lessons.length;

    lessons.forEach((l) => {
      lessonDetailsMap.set(l.id, {
        lessonTitle: l.title,
        courseTitle: course.title,
        courseSlug: course.slug,
        courseId: course.id,
      });
    });

    const completedLessons = lessons.filter((l) => completedLessonIdSet.has(l.id)).length;
    const remainingLessons = Math.max(0, totalLessons - completedLessons);
    const progressPercentage = totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;

    return {
      courseId: course.id,
      title: course.title,
      slug: course.slug,
      category: course.category,
      level: course.level,
      coverImagePath: course.cover_image_path,
      totalLessons,
      completedLessons,
      remainingLessons,
      progressPercentage,
      lastViewedLessonId: enr.last_viewed_lesson_id,
      enrolledAt: enr.enrolled_at,
    };
  });

  // 2. Summary KPIs
  const totalEnrolledCourses = courseProgressList.length;
  const completedCourses = courseProgressList.filter((c) => c.progressPercentage === 100 && c.totalLessons > 0).length;
  const inProgressCourses = courseProgressList.filter((c) => c.progressPercentage > 0 && c.progressPercentage < 100).length;
  const notStartedCourses = courseProgressList.filter((c) => c.progressPercentage === 0).length;

  const totalLessons = courseProgressList.reduce((acc, c) => acc + c.totalLessons, 0);
  const completedLessons = courseProgressList.reduce((acc, c) => acc + c.completedLessons, 0);
  const remainingLessons = Math.max(0, totalLessons - completedLessons);
  const overallCompletionPercentage = totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;

  // 3. Recent Learning Activity
  // Sorted by updated_at or completed_at descending
  const recentActivity: LearnerRecentActivityItem[] = safeProgress
    .filter((p) => lessonDetailsMap.has(p.lesson_id))
    .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
    .slice(0, 10)
    .map((p) => {
      const meta = lessonDetailsMap.get(p.lesson_id)!;
      return {
        lessonId: p.lesson_id,
        lessonTitle: meta.lessonTitle,
        courseId: meta.courseId,
        courseTitle: meta.courseTitle,
        courseSlug: meta.courseSlug,
        completedAt: p.completed_at,
        updatedAt: p.updated_at,
        lastPositionSeconds: p.last_position_seconds,
      };
    });

  // 4. Progress Over Time (completions by day)
  const completionsByDate = safeProgress
    .filter((p) => Boolean(p.completed_at))
    .reduce<Record<string, number>>((acc, p) => {
      const key = toDateKey(p.completed_at!);
      if (key) {
        acc[key] = (acc[key] || 0) + 1;
      }
      return acc;
    }, {});

  const sortedDates = Object.keys(completionsByDate).sort();
  let cumulative = 0;
  const progressTrends: LearnerProgressTrendPoint[] = sortedDates.map((date) => {
    const completedCount = completionsByDate[date];
    cumulative += completedCount;
    return {
      date,
      completedCount,
      cumulative,
    };
  });

  return {
    learnerId,
    totalEnrolledCourses,
    completedCourses,
    inProgressCourses,
    notStartedCourses,
    totalLessons,
    completedLessons,
    remainingLessons,
    overallCompletionPercentage,
    courseProgressList,
    recentActivity,
    progressTrends,
  };
}

// ---------------------------------------------------------------------------
// Supabase Data Access Functions
// ---------------------------------------------------------------------------

/**
 * Fetches all courses, enrollments, and progress records for the instructor's courses
 * governed strictly by PostgreSQL Row Level Security (RLS).
 */
export async function getInstructorAnalytics(
  instructorId: string,
  dateFilter: AnalyticsDateFilter = "30d",
  client?: AppSupabaseClient
): Promise<InstructorAnalyticsData> {
  if (!instructorId) {
    throw new Error("Instructor ID is required to fetch instructor analytics");
  }

  const supabase = getClient(client);

  // 1. Fetch courses owned by the instructor, including lessons
  const { data: rawCourses, error: coursesError } = await supabase
    .from("courses")
    .select(`
      id,
      instructor_id,
      title,
      slug,
      description,
      category,
      level,
      cover_image_path,
      estimated_duration_minutes,
      status,
      created_at,
      updated_at,
      lessons (
        id,
        course_id,
        title,
        section_title,
        position,
        duration_seconds
      )
    `)
    .eq("instructor_id", instructorId)
    .order("created_at", { ascending: true });

  if (coursesError) {
    throw new Error(`Failed to fetch instructor courses for analytics: ${coursesError.message} (${coursesError.code})`);
  }

  const courses = (rawCourses || []) as CourseWithLessons[];
  const courseIds = courses.map((c) => c.id);

  if (courseIds.length === 0) {
    return aggregateInstructorMetrics([], [], [], dateFilter);
  }

  // 2. Fetch enrollments for the instructor's courses
  // RLS: "Enrollments readable by learner and course instructor" allows instructor to read
  const { data: rawEnrollments, error: enrollError } = await supabase
    .from("enrollments")
    .select("id, learner_id, course_id, enrolled_at, last_viewed_lesson_id")
    .in("course_id", courseIds)
    .order("enrolled_at", { ascending: true });

  if (enrollError) {
    throw new Error(`Failed to fetch course enrollments for analytics: ${enrollError.message} (${enrollError.code})`);
  }

  const enrollments = (rawEnrollments || []) as Enrollment[];

  // 3. Fetch lesson progress for all lessons in these courses
  // RLS: "Lesson progress readable by learner and course instructor" allows instructor to read
  const allLessonIds = courses.flatMap((c) => (c.lessons || []).map((l) => l.id));

  let progressRecords: LessonProgress[] = [];
  if (allLessonIds.length > 0) {
    const { data: rawProgress, error: progressError } = await supabase
      .from("lesson_progress")
      .select("id, learner_id, lesson_id, completed_at, last_position_seconds, updated_at")
      .in("lesson_id", allLessonIds);

    if (progressError) {
      throw new Error(`Failed to fetch lesson progress for analytics: ${progressError.message} (${progressError.code})`);
    }

    progressRecords = (rawProgress || []) as LessonProgress[];
  }

  return aggregateInstructorMetrics(courses, enrollments, progressRecords, dateFilter);
}

/**
 * Fetches analytics for an individual learner, reusing getLearnerEnrollments and getLearnerProgress.
 */
export async function getLearnerAnalytics(
  learnerId: string,
  client?: AppSupabaseClient
): Promise<LearnerAnalyticsData> {
  if (!learnerId) {
    throw new Error("Learner ID is required to fetch learner analytics");
  }

  const supabase = getClient(client);

  // 1. Fetch learner enrollments with joined course details
  const { data: rawEnrollments, error: enrollError } = await supabase
    .from("enrollments")
    .select(`
      id,
      learner_id,
      course_id,
      enrolled_at,
      last_viewed_lesson_id,
      course:courses (
        id,
        instructor_id,
        title,
        slug,
        description,
        category,
        level,
        cover_image_path,
        estimated_duration_minutes,
        status,
        created_at,
        updated_at,
        lessons (
          id,
          course_id,
          title,
          section_title,
          position,
          duration_seconds
        )
      )
    `)
    .eq("learner_id", learnerId)
    .order("enrolled_at", { ascending: false });

  if (enrollError) {
    throw new Error(`Failed to fetch learner enrollments for analytics: ${enrollError.message} (${enrollError.code})`);
  }

  const rawList = (rawEnrollments as unknown as Array<{ course: unknown }>) || [];
  const enrollmentsWithCourse = rawList.map((item) => ({
    ...item,
    course: Array.isArray(item.course) ? item.course[0] : item.course,
  })) as Array<Enrollment & { course: CourseWithLessons }>;

  // 2. Fetch learner progress
  const { data: rawProgress, error: progressError } = await supabase
    .from("lesson_progress")
    .select("id, learner_id, lesson_id, completed_at, last_position_seconds, updated_at")
    .eq("learner_id", learnerId);

  if (progressError) {
    throw new Error(`Failed to fetch learner progress for analytics: ${progressError.message} (${progressError.code})`);
  }

  const progressRecords = (rawProgress || []) as LessonProgress[];

  return aggregateLearnerAnalytics(learnerId, enrollmentsWithCourse, progressRecords);
}
