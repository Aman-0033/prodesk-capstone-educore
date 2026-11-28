import test from "node:test";
import assert from "node:assert/strict";
import {
  aggregateEnrollmentTrends,
  aggregateInstructorMetrics,
  aggregateLearnerAnalytics,
  formatUtcDateKey,
  toDateKey,
  getInstructorAnalytics,
  getLearnerAnalytics,
} from "../../src/services/analytics.service.ts";
import { queryKeys } from "../../src/lib/query-keys.ts";

test("Analytics: formatUtcDateKey and toDateKey format ISO timestamps consistently without timezone shift", () => {
  // Test across explicit UTC dates
  const d1 = new Date(Date.UTC(2026, 10, 28, 14, 30, 0)); // Nov 28, 2026
  assert.equal(formatUtcDateKey(d1), "2026-11-28");

  const d2 = new Date(Date.UTC(2026, 0, 1, 0, 0, 0)); // Jan 1, 2026
  assert.equal(formatUtcDateKey(d2), "2026-01-01");

  // toDateKey handles ISO strings and invalid values
  assert.equal(toDateKey("2026-11-28T14:30:00Z"), "2026-11-28");
  assert.equal(toDateKey("invalid-date-string"), "");
});

test("Analytics: aggregateEnrollmentTrends filters by date range (7d, 30d, 90d, all)", () => {
  const refDate = new Date(Date.UTC(2026, 10, 28, 12, 0, 0)); // Nov 28, 2026

  const enrollments = [
    { id: "e1", learner_id: "l1", course_id: "c1", enrolled_at: "2026-11-28T08:00:00Z" }, // Today (within 7d, 30d, 90d)
    { id: "e2", learner_id: "l2", course_id: "c1", enrolled_at: "2026-11-25T10:00:00Z" }, // 3 days ago (within 7d, 30d, 90d)
    { id: "e3", learner_id: "l3", course_id: "c1", enrolled_at: "2026-11-10T10:00:00Z" }, // 18 days ago (within 30d, 90d; outside 7d)
    { id: "e4", learner_id: "l4", course_id: "c1", enrolled_at: "2026-10-01T10:00:00Z" }, // 58 days ago (within 90d; outside 30d)
    { id: "e5", learner_id: "l5", course_id: "c1", enrolled_at: "2026-05-01T10:00:00Z" }, // 210 days ago (outside 90d; only in 'all')
  ];

  // 7-day filter returns 7 daily points
  const trends7d = aggregateEnrollmentTrends(enrollments, "7d", refDate);
  assert.equal(trends7d.length, 7);
  const totalCount7d = trends7d.reduce((sum, p) => sum + p.count, 0);
  assert.equal(totalCount7d, 2); // e1 and e2 only

  // 30-day filter returns 30 daily points
  const trends30d = aggregateEnrollmentTrends(enrollments, "30d", refDate);
  assert.equal(trends30d.length, 30);
  const totalCount30d = trends30d.reduce((sum, p) => sum + p.count, 0);
  assert.equal(totalCount30d, 3); // e1, e2, e3

  // 90-day filter returns 90 daily points
  const trends90d = aggregateEnrollmentTrends(enrollments, "90d", refDate);
  assert.equal(trends90d.length, 90);
  const totalCount90d = trends90d.reduce((sum, p) => sum + p.count, 0);
  assert.equal(totalCount90d, 4); // e1, e2, e3, e4

  // 'all' returns only distinct dates with enrollments sorted chronologically
  const trendsAll = aggregateEnrollmentTrends(enrollments, "all", refDate);
  assert.equal(trendsAll.length, 5);
  const finalCumulative = trendsAll[trendsAll.length - 1].cumulative;
  assert.equal(finalCumulative, 5);
});

test("Analytics: aggregateEnrollmentTrends handles empty history and deduplicates records", () => {
  const refDate = new Date(Date.UTC(2026, 10, 28, 12, 0, 0));

  // Empty enrollments array
  const emptyResult = aggregateEnrollmentTrends([], "30d", refDate);
  assert.deepEqual(emptyResult, []);

  // Duplicate enrollment IDs must not double count
  const duplicates = [
    { id: "e1", learner_id: "l1", course_id: "c1", enrolled_at: "2026-11-28T08:00:00Z" },
    { id: "e1", learner_id: "l1", course_id: "c1", enrolled_at: "2026-11-28T08:00:00Z" }, // Exact duplicate
  ];
  const dedupedResult = aggregateEnrollmentTrends(duplicates, "7d", refDate);
  const totalCount = dedupedResult.reduce((sum, p) => sum + p.count, 0);
  assert.equal(totalCount, 1);
});

test("Analytics: aggregateInstructorMetrics calculates summary KPIs accurately", () => {
  const refDate = new Date(Date.UTC(2026, 10, 28, 12, 0, 0));

  const courses = [
    {
      id: "c1",
      instructor_id: "inst_1",
      title: "Advanced Next.js 16",
      slug: "advanced-nextjs-16",
      category: "Frontend",
      level: "advanced",
      status: "published",
      cover_image_path: null,
      estimated_duration_minutes: 120,
      created_at: "2026-11-01T00:00:00Z",
      updated_at: "2026-11-01T00:00:00Z",
      lessons: [
        { id: "l1", course_id: "c1", title: "L1", section_title: "M1", position: 0, duration_seconds: 300 },
        { id: "l2", course_id: "c1", title: "L2", section_title: "M1", position: 1, duration_seconds: 300 },
      ],
    },
    {
      id: "c2",
      instructor_id: "inst_1",
      title: "PostgreSQL Internals",
      slug: "postgresql-internals",
      category: "Database",
      level: "intermediate",
      status: "published",
      cover_image_path: null,
      estimated_duration_minutes: 180,
      created_at: "2026-11-05T00:00:00Z",
      updated_at: "2026-11-05T00:00:00Z",
      lessons: [
        { id: "l3", course_id: "c2", title: "L3", section_title: "M1", position: 0, duration_seconds: 400 },
        { id: "l4", course_id: "c2", title: "L4", section_title: "M1", position: 1, duration_seconds: 400 },
      ],
    },
    {
      id: "c3",
      instructor_id: "inst_1",
      title: "Unpublished Draft Course",
      slug: "unpublished-draft-course",
      category: "DevOps",
      level: "beginner",
      status: "draft",
      cover_image_path: null,
      estimated_duration_minutes: 60,
      created_at: "2026-11-20T00:00:00Z",
      updated_at: "2026-11-20T00:00:00Z",
      lessons: [],
    },
  ];

  const enrollments = [
    { id: "e1", learner_id: "user_a", course_id: "c1", enrolled_at: "2026-11-10T00:00:00Z" },
    { id: "e2", learner_id: "user_b", course_id: "c1", enrolled_at: "2026-11-12T00:00:00Z" },
    { id: "e3", learner_id: "user_a", course_id: "c2", enrolled_at: "2026-11-15T00:00:00Z" },
  ];

  const progressRecords = [
    // user_a in c1: completed l1 and l2 (100% of c1)
    { id: "p1", learner_id: "user_a", lesson_id: "l1", completed_at: "2026-11-11T00:00:00Z", last_position_seconds: 300, updated_at: "2026-11-11T00:00:00Z" },
    { id: "p2", learner_id: "user_a", lesson_id: "l2", completed_at: "2026-11-12T00:00:00Z", last_position_seconds: 300, updated_at: "2026-11-12T00:00:00Z" },
    // user_b in c1: completed l1 only (50% of c1)
    { id: "p3", learner_id: "user_b", lesson_id: "l1", completed_at: "2026-11-13T00:00:00Z", last_position_seconds: 300, updated_at: "2026-11-13T00:00:00Z" },
    // user_a in c2: completed l3 only (50% of c2)
    { id: "p4", learner_id: "user_a", lesson_id: "l3", completed_at: "2026-11-16T00:00:00Z", last_position_seconds: 400, updated_at: "2026-11-16T00:00:00Z" },
    // Incomplete progress record (completed_at is null) - must NOT count towards completed lessons
    { id: "p5", learner_id: "user_a", lesson_id: "l4", completed_at: null, last_position_seconds: 150, updated_at: "2026-11-17T00:00:00Z" },
  ];

  const data = aggregateInstructorMetrics(courses, enrollments, progressRecords, "30d", refDate);

  // 1. KPI verification
  assert.equal(data.totalCourses, 3);
  assert.equal(data.publishedCourses, 2);
  assert.equal(data.draftCourses, 1);
  assert.equal(data.totalCurriculumLessons, 4); // 2 in c1 + 2 in c2 + 0 in c3
  assert.equal(data.totalEnrollments, 3);
  assert.equal(data.totalUniqueLearners, 2); // user_a and user_b
  assert.equal(data.totalCompletedLessons, 4); // p1, p2, p3, p4 (p5 is incomplete)

  // 2. Course performance calculation
  // c1: 2 enrollments * 2 lessons = 4 possible completions; 3 completed -> 75%
  const c1Perf = data.coursePerformance.find((cp) => cp.courseId === "c1");
  assert.equal(c1Perf?.enrollmentCount, 2);
  assert.equal(c1Perf?.completedLessonsCount, 3);
  assert.equal(c1Perf?.completionRate, 75);

  // c2: 1 enrollment * 2 lessons = 2 possible completions; 1 completed -> 50%
  const c2Perf = data.coursePerformance.find((cp) => cp.courseId === "c2");
  assert.equal(c2Perf?.enrollmentCount, 1);
  assert.equal(c2Perf?.completedLessonsCount, 1);
  assert.equal(c2Perf?.completionRate, 50);

  // Average completion rate across enrolled courses: (75 + 50) / 2 = 62.5 -> round to 63% (or 62%)
  assert.equal(data.averageCompletionRate, 63);

  // Overall completion rate: 4 completed / 6 possible completions = 66.67% -> 67%
  assert.equal(data.overallCompletionRate, 67);

  // 3. Status distribution
  assert.deepEqual(data.statusDistribution, [
    { name: "Published", value: 2 },
    { name: "Draft", value: 1 },
  ]);

  // 4. Learner progress distribution into brackets
  // user_a in c1: 100% (bracket 76-100%)
  // user_b in c1: 50% (bracket 26-50%)
  // user_a in c2: 50% (bracket 26-50%)
  const b2650 = data.progressDistribution.find((b) => b.bracket === "26-50%");
  assert.equal(b2650?.count, 2);
  const b76100 = data.progressDistribution.find((b) => b.bracket === "76-100%");
  assert.equal(b76100?.count, 1);
});

test("Analytics: aggregateInstructorMetrics safely handles empty course list and division by zero", () => {
  const emptyMetrics = aggregateInstructorMetrics([], [], []);
  assert.equal(emptyMetrics.totalCourses, 0);
  assert.equal(emptyMetrics.publishedCourses, 0);
  assert.equal(emptyMetrics.draftCourses, 0);
  assert.equal(emptyMetrics.totalEnrollments, 0);
  assert.equal(emptyMetrics.totalCompletedLessons, 0);
  assert.equal(emptyMetrics.averageCompletionRate, 0);
  assert.equal(emptyMetrics.overallCompletionRate, 0);
  assert.deepEqual(emptyMetrics.coursePerformance, []);
  assert.deepEqual(emptyMetrics.enrollmentTrends, []);

  // Course with 0 lessons and 0 enrollments
  const courseWithZeroLessons = [
    {
      id: "c_zero",
      instructor_id: "inst_1",
      title: "Zero Lessons Course",
      slug: "zero-lessons",
      category: "General",
      level: "beginner",
      status: "published",
      cover_image_path: null,
      estimated_duration_minutes: 0,
      created_at: "2026-11-01T00:00:00Z",
      updated_at: "2026-11-01T00:00:00Z",
      lessons: [],
    },
  ];

  const zeroMetrics = aggregateInstructorMetrics(courseWithZeroLessons, [], []);
  assert.equal(zeroMetrics.totalCourses, 1);
  assert.equal(zeroMetrics.averageCompletionRate, 0);
  assert.equal(zeroMetrics.coursePerformance[0].completionRate, 0);
});

test("Analytics: aggregateInstructorMetrics enforces instructor course ownership scope", () => {
  // Course belonging to instructor A
  const coursesA = [
    {
      id: "c_own",
      instructor_id: "inst_A",
      title: "Instructor A Course",
      slug: "inst-a-course",
      category: "Frontend",
      level: "beginner",
      status: "published",
      cover_image_path: null,
      estimated_duration_minutes: 60,
      created_at: "2026-11-01T00:00:00Z",
      updated_at: "2026-11-01T00:00:00Z",
      lessons: [{ id: "l_own", course_id: "c_own", title: "L1", section_title: "S1", position: 0, duration_seconds: 100 }],
    },
  ];

  // Enrollments containing an enrollment for course B (belonging to another instructor)
  const enrollments = [
    { id: "e_valid", learner_id: "learner_1", course_id: "c_own", enrolled_at: "2026-11-02T00:00:00Z" },
    { id: "e_alien", learner_id: "learner_2", course_id: "c_other_instructor", enrolled_at: "2026-11-02T00:00:00Z" },
  ];

  // Progress records containing progress for another instructor's lesson
  const progress = [
    { id: "p_valid", learner_id: "learner_1", lesson_id: "l_own", completed_at: "2026-11-03T00:00:00Z", last_position_seconds: 100, updated_at: "2026-11-03T00:00:00Z" },
    { id: "p_alien", learner_id: "learner_2", lesson_id: "l_other_instructor", completed_at: "2026-11-03T00:00:00Z", last_position_seconds: 100, updated_at: "2026-11-03T00:00:00Z" },
  ];

  const result = aggregateInstructorMetrics(coursesA, enrollments, progress);
  // Alien enrollment and progress are ignored because course and lesson are not owned by Instructor A
  assert.equal(result.totalEnrollments, 1);
  assert.equal(result.totalCompletedLessons, 1);
});

test("Analytics: aggregateLearnerAnalytics scopes metrics to authenticated learner and computes completion %", () => {
  const learnerId = "learner_xyz";

  const enrollments = [
    {
      id: "enr_1",
      learner_id: learnerId,
      course_id: "crs_1",
      enrolled_at: "2026-11-01T10:00:00Z",
      last_viewed_lesson_id: "lsn_2",
      course: {
        id: "crs_1",
        instructor_id: "inst_1",
        title: "Docker Mastery",
        slug: "docker-mastery",
        category: "DevOps",
        level: "intermediate",
        cover_image_path: null,
        estimated_duration_minutes: 180,
        status: "published",
        created_at: "2026-10-01T00:00:00Z",
        updated_at: "2026-10-01T00:00:00Z",
        lessons: [
          { id: "lsn_1", course_id: "crs_1", title: "Intro to Containers", section_title: "M1", position: 0, duration_seconds: 300 },
          { id: "lsn_2", course_id: "crs_1", title: "Dockerfile Architecture", section_title: "M1", position: 1, duration_seconds: 600 },
        ],
      },
    },
    {
      id: "enr_2",
      learner_id: learnerId,
      course_id: "crs_2",
      enrolled_at: "2026-11-05T10:00:00Z",
      last_viewed_lesson_id: null,
      course: {
        id: "crs_2",
        instructor_id: "inst_2",
        title: "Kubernetes in Production",
        slug: "kubernetes-production",
        category: "DevOps",
        level: "advanced",
        cover_image_path: null,
        estimated_duration_minutes: 240,
        status: "published",
        created_at: "2026-10-05T00:00:00Z",
        updated_at: "2026-10-05T00:00:00Z",
        lessons: [
          { id: "lsn_3", course_id: "crs_2", title: "Pods and Nodes", section_title: "M1", position: 0, duration_seconds: 400 },
          { id: "lsn_4", course_id: "crs_2", title: "Deployments and Services", section_title: "M1", position: 1, duration_seconds: 500 },
        ],
      },
    },
  ];

  const progressRecords = [
    // Completed lsn_1 on Nov 2
    { id: "prg_1", learner_id: learnerId, lesson_id: "lsn_1", completed_at: "2026-11-02T12:00:00Z", last_position_seconds: 300, updated_at: "2026-11-02T12:00:00Z" },
    // Completed lsn_2 on Nov 3 (Docker course 100% complete)
    { id: "prg_2", learner_id: learnerId, lesson_id: "lsn_2", completed_at: "2026-11-03T15:00:00Z", last_position_seconds: 600, updated_at: "2026-11-03T15:00:00Z" },
    // In progress on lsn_3 (not completed yet)
    { id: "prg_3", learner_id: learnerId, lesson_id: "lsn_3", completed_at: null, last_position_seconds: 120, updated_at: "2026-11-06T18:00:00Z" },
  ];

  const learnerData = aggregateLearnerAnalytics(learnerId, enrollments, progressRecords);

  // KPIs
  assert.equal(learnerData.learnerId, learnerId);
  assert.equal(learnerData.totalEnrolledCourses, 2);
  assert.equal(learnerData.completedCourses, 1); // crs_1 is 100%
  assert.equal(learnerData.inProgressCourses, 0); // crs_2 has 0 completed lessons (inProgress requires >0% and <100%)
  assert.equal(learnerData.notStartedCourses, 1); // crs_2 has 0 completed lessons
  assert.equal(learnerData.totalLessons, 4);
  assert.equal(learnerData.completedLessons, 2);
  assert.equal(learnerData.remainingLessons, 2);
  assert.equal(learnerData.overallCompletionPercentage, 50); // 2 of 4 = 50%

  // Course progress items
  const crs1 = learnerData.courseProgressList.find((c) => c.courseId === "crs_1");
  assert.equal(crs1?.progressPercentage, 100);
  assert.equal(crs1?.remainingLessons, 0);

  const crs2 = learnerData.courseProgressList.find((c) => c.courseId === "crs_2");
  assert.equal(crs2?.progressPercentage, 0);
  assert.equal(crs2?.remainingLessons, 2);

  // Recent activity: ordered by updated_at descending
  assert.equal(learnerData.recentActivity.length, 3);
  assert.equal(learnerData.recentActivity[0].lessonId, "lsn_3"); // updated Nov 6
  assert.equal(learnerData.recentActivity[1].lessonId, "lsn_2"); // updated Nov 3

  // Progress over time: 2 completions on Nov 2 and Nov 3
  assert.equal(learnerData.progressTrends.length, 2);
  assert.equal(learnerData.progressTrends[0].date, "2026-11-02");
  assert.equal(learnerData.progressTrends[0].completedCount, 1);
  assert.equal(learnerData.progressTrends[1].date, "2026-11-03");
  assert.equal(learnerData.progressTrends[1].completedCount, 1);
  assert.equal(learnerData.progressTrends[1].cumulative, 2);
});

test("Analytics: aggregateLearnerAnalytics handles zero enrolled courses and courses with no lessons", () => {
  const emptyData = aggregateLearnerAnalytics("learner_empty", [], []);
  assert.equal(emptyData.totalEnrolledCourses, 0);
  assert.equal(emptyData.completedCourses, 0);
  assert.equal(emptyData.totalLessons, 0);
  assert.equal(emptyData.completedLessons, 0);
  assert.equal(emptyData.remainingLessons, 0);
  assert.equal(emptyData.overallCompletionPercentage, 0);
  assert.deepEqual(emptyData.courseProgressList, []);
  assert.deepEqual(emptyData.recentActivity, []);
  assert.deepEqual(emptyData.progressTrends, []);

  // Course with 0 lessons
  const zeroLessonEnrollment = [
    {
      id: "enr_zero",
      learner_id: "learner_empty",
      course_id: "crs_zero",
      enrolled_at: "2026-11-01T00:00:00Z",
      last_viewed_lesson_id: null,
      course: {
        id: "crs_zero",
        instructor_id: "inst_1",
        title: "Empty Course",
        slug: "empty-course",
        category: "Other",
        level: "beginner",
        cover_image_path: null,
        estimated_duration_minutes: 0,
        status: "published",
        created_at: "2026-11-01T00:00:00Z",
        updated_at: "2026-11-01T00:00:00Z",
        lessons: [],
      },
    },
  ];

  const zeroLessonData = aggregateLearnerAnalytics("learner_empty", zeroLessonEnrollment, []);
  assert.equal(zeroLessonData.totalEnrolledCourses, 1);
  assert.equal(zeroLessonData.completedCourses, 0);
  assert.equal(zeroLessonData.overallCompletionPercentage, 0);
  assert.equal(zeroLessonData.courseProgressList[0].progressPercentage, 0);
});

test("Analytics: getInstructorAnalytics and getLearnerAnalytics validate required parameters", async () => {
  await assert.rejects(
    () => getInstructorAnalytics(""),
    /Instructor ID is required to fetch instructor analytics/
  );

  await assert.rejects(
    () => getLearnerAnalytics(""),
    /Learner ID is required to fetch learner analytics/
  );
});

test("Analytics: queryKeys.analytics is properly structured and user-isolated", () => {
  assert.deepEqual(queryKeys.analytics.all, ["analytics"]);
  assert.deepEqual(queryKeys.analytics.instructor("inst_1", "7d"), [
    "analytics",
    "instructor",
    "inst_1",
    "7d",
  ]);
  assert.deepEqual(queryKeys.analytics.learner("learner_1"), [
    "analytics",
    "learner",
    "learner_1",
  ]);
});
