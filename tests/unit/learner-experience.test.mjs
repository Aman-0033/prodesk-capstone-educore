import test from "node:test";
import assert from "node:assert/strict";
import {
  getCourseCoverUrl,
  getLessonMediaSignedUrl,
} from "../../src/services/storage.service.ts";
import {
  getEnrollmentDetail,
  updateEnrollmentLastViewed,
} from "../../src/services/enrollment.service.ts";
import {
  getCourseLessonProgress,
  upsertLessonProgress,
} from "../../src/services/progress.service.ts";
import {
  getCatalogCourses,
  getCourseDetail,
} from "../../src/services/course.service.ts";
import { createQueryClient } from "../../src/lib/query-client.ts";
import { queryKeys } from "../../src/lib/query-keys.ts";

// -----------------------------------------------------------------------------
// 1. Storage & Private Media Security Tests
// -----------------------------------------------------------------------------

test("Storage: getCourseCoverUrl handles public URLs, storage paths, and empty inputs", () => {
  // Empty or null
  assert.equal(getCourseCoverUrl(null), null);
  assert.equal(getCourseCoverUrl(""), null);

  // Absolute URL
  const externalUrl = "https://images.unsplash.com/photo-course.jpg";
  assert.equal(getCourseCoverUrl(externalUrl), externalUrl);

  // Relative storage path
  const mockClient = {
    storage: {
      from: (bucket) => {
        assert.equal(bucket, "course-covers");
        return {
          getPublicUrl: (path) => ({
            data: { publicUrl: `https://storage.educore.test/public/course-covers/${path}` },
          }),
        };
      },
    },
  };

  const resolved = getCourseCoverUrl("instructor_1/course_1/cover.webp", mockClient);
  assert.equal(
    resolved,
    "https://storage.educore.test/public/course-covers/instructor_1/course_1/cover.webp"
  );
});

test("Storage: getLessonMediaSignedUrl enforces path security and rejects mismatched course/lesson contexts", async () => {
  const courseId = "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11";
  const lessonId = "b0eebc99-9c0b-4ef8-bb6d-6bb9bd380b22";
  const maliciousPath = "c0eebc99-9c0b-4ef8-bb6d-6bb9bd380c33/other-lesson/private.mp4";

  await assert.rejects(
    async () => {
      await getLessonMediaSignedUrl({
        courseId,
        lessonId,
        mediaPath: maliciousPath,
      });
    },
    {
      message: /Access Denied: Requested media path does not match the active course and lesson security context/,
    }
  );
});

test("Storage: getLessonMediaSignedUrl strictly rejects path traversal attempts with dot-dot or backslashes", async () => {
  const courseId = "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11";
  const lessonId = "b0eebc99-9c0b-4ef8-bb6d-6bb9bd380b22";
  const traversalPath1 = `${courseId}/${lessonId}/../../secret.mp4`;
  const traversalPath2 = `${courseId}/${lessonId}\\escaped.mp4`;

  await assert.rejects(
    async () => {
      await getLessonMediaSignedUrl({
        courseId,
        lessonId,
        mediaPath: traversalPath1,
      });
    },
    {
      message: /Access Denied: Path traversal sequences are strictly prohibited/,
    }
  );

  await assert.rejects(
    async () => {
      await getLessonMediaSignedUrl({
        courseId,
        lessonId,
        mediaPath: traversalPath2,
      });
    },
    {
      message: /Access Denied: Path traversal sequences are strictly prohibited/,
    }
  );
});

test("Storage: getLessonMediaSignedUrl requests signed URL from private lesson-media bucket with expiration", async () => {
  const courseId = "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11";
  const lessonId = "b0eebc99-9c0b-4ef8-bb6d-6bb9bd380b22";
  const validPath = `${courseId}/${lessonId}/architecture-overview.mp4`;

  let requestedBucket = "";
  let requestedPath = "";
  let requestedExpiry = 0;

  const mockClient = {
    storage: {
      from: (bucket) => {
        requestedBucket = bucket;
        return {
          createSignedUrl: async (path, expiresIn) => {
            requestedPath = path;
            requestedExpiry = expiresIn;
            return {
              data: { signedUrl: `https://storage.educore.test/signed/${bucket}/${path}?token=exp123` },
              error: null,
            };
          },
        };
      },
    },
  };

  const signedUrl = await getLessonMediaSignedUrl({
    courseId,
    lessonId,
    mediaPath: validPath,
    expiresInSeconds: 3600,
    client: mockClient,
  });

  assert.equal(requestedBucket, "lesson-media");
  assert.equal(requestedPath, validPath);
  assert.equal(requestedExpiry, 3600);
  assert.ok(signedUrl?.includes("architecture-overview.mp4"));
});

test("Storage: getLessonMediaSignedUrl returns external URLs unmodified", async () => {
  const courseId = "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11";
  const lessonId = "b0eebc99-9c0b-4ef8-bb6d-6bb9bd380b22";
  const externalVideoUrl = "https://cdn.example.com/videos/lesson.mp4";

  const url = await getLessonMediaSignedUrl({
    courseId,
    lessonId,
    mediaPath: externalVideoUrl,
  });

  assert.equal(url, externalVideoUrl);
});

// -----------------------------------------------------------------------------
// 2. Enrollment Service Tests
// -----------------------------------------------------------------------------

test("Enrollment service: getEnrollmentDetail checks enrollment for learner and course", async () => {
  const mockClient = {
    from: (table) => {
      assert.equal(table, "enrollments");
      return {
        select: () => ({
          eq: (field1, val1) => {
            assert.equal(field1, "learner_id");
            assert.equal(val1, "learner_123");
            return {
              eq: (field2, val2) => {
                assert.equal(field2, "course_id");
                assert.equal(val2, "course_456");
                return {
                  maybeSingle: async () => ({
                    data: {
                      id: "enr_1",
                      learner_id: "learner_123",
                      course_id: "course_456",
                      enrolled_at: "2026-11-28T00:00:00Z",
                      last_viewed_lesson_id: "lesson_1",
                    },
                    error: null,
                  }),
                };
              },
            };
          },
        }),
      };
    },
  };

  const enrollment = await getEnrollmentDetail("learner_123", "course_456", mockClient);
  assert.ok(enrollment);
  assert.equal(enrollment.id, "enr_1");
  assert.equal(enrollment.last_viewed_lesson_id, "lesson_1");
});

test("Enrollment service: updateEnrollmentLastViewed updates bookmark on enrollment", async () => {
  let updatedPayload = null;

  const mockClient = {
    from: (table) => {
      assert.equal(table, "enrollments");
      return {
        update: (payload) => {
          updatedPayload = payload;
          return {
            eq: () => ({
              select: () => ({
                single: async () => ({
                  data: { id: "enr_1", ...payload },
                  error: null,
                }),
              }),
            }),
          };
        },
      };
    },
  };

  const updated = await updateEnrollmentLastViewed("enr_1", "lesson_new", mockClient);
  assert.equal(updatedPayload?.last_viewed_lesson_id, "lesson_new");
  assert.equal(updated.last_viewed_lesson_id, "lesson_new");
});

// -----------------------------------------------------------------------------
// 3. Progress Service Tests
// -----------------------------------------------------------------------------

test("Progress service: upsertLessonProgress saves completion timestamp and playback checkpoint", async () => {
  let upsertPayload = null;
  let onConflictTarget = null;

  const mockClient = {
    auth: {
      getUser: async () => ({
        data: { user: { id: "learner_active" } },
        error: null,
      }),
    },
    from: (table) => {
      assert.equal(table, "lesson_progress");
      return {
        upsert: (payload, options) => {
          upsertPayload = payload;
          onConflictTarget = options?.onConflict;
          return {
            select: () => ({
              single: async () => ({
                data: { id: "prog_1", ...payload, updated_at: new Date().toISOString() },
                error: null,
              }),
            }),
          };
        },
      };
    },
  };

  const result = await upsertLessonProgress(
    {
      lessonId: "lesson_100",
      completed: true,
      lastPositionSeconds: 125.7,
    },
    mockClient
  );

  assert.equal(onConflictTarget, "learner_id,lesson_id");
  assert.equal(upsertPayload?.learner_id, "learner_active");
  assert.equal(upsertPayload?.lesson_id, "lesson_100");
  assert.equal(upsertPayload?.last_position_seconds, 125);
  assert.ok(upsertPayload?.completed_at);
  assert.ok(result);
});

test("Progress service: getCourseLessonProgress skips progress query if course has zero lessons", async () => {
  let progressTableQueried = false;

  const mockClient = {
    from: (table) => {
      if (table === "lessons") {
        return {
          select: () => ({
            eq: async () => ({
              data: [],
              error: null,
            }),
          }),
        };
      }
      if (table === "lesson_progress") {
        progressTableQueried = true;
      }
      return {};
    },
  };

  const progress = await getCourseLessonProgress("learner_1", "course_empty", mockClient);
  assert.deepEqual(progress, []);
  assert.equal(progressTableQueried, false);
});

// -----------------------------------------------------------------------------
// 4. Catalog & Detail Query Consistency Tests
// -----------------------------------------------------------------------------

test("Course service: getCatalogCourses queries published courses only and applies filters", async () => {
  let statusFilter = "";
  let categoryFilter = "";
  let levelFilter = "";
  let searchFilter = "";

  const mockClient = {
    from: (table) => {
      assert.equal(table, "courses");
      const builder = {
        select: () => builder,
        eq: (col, val) => {
          if (col === "status") statusFilter = val;
          if (col === "category") categoryFilter = val;
          if (col === "level") levelFilter = val;
          return builder;
        },
        ilike: (col, val) => {
          if (col === "title") searchFilter = val;
          return builder;
        },
        order: async () => ({
          data: [
            {
              id: "c1",
              title: "Next.js 16 Enterprise Architecture",
              status: "published",
              category: "Frontend",
              level: "advanced",
              instructor: { id: "i1", full_name: "Lead Architect" },
            },
          ],
          error: null,
        }),
      };
      return builder;
    },
  };

  const courses = await getCatalogCourses(
    {
      category: "Frontend",
      level: "advanced",
      search: "Next.js",
    },
    mockClient
  );

  assert.equal(statusFilter, "published");
  assert.equal(categoryFilter, "Frontend");
  assert.equal(levelFilter, "advanced");
  assert.equal(searchFilter, "%Next.js%");
  assert.equal(courses.length, 1);
  assert.equal(courses[0].title, "Next.js 16 Enterprise Architecture");
});

test("Course service: getCourseDetail sorts lessons ascending by position", async () => {
  const mockClient = {
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: {
              id: "course_sorted",
              title: "Architecture Masterclass",
              status: "published",
              instructor: { id: "inst_1", full_name: "Instructor" },
              lessons: [
                { id: "l3", title: "Conclusion", position: 3 },
                { id: "l1", title: "Introduction", position: 1 },
                { id: "l2", title: "Core Design", position: 2 },
              ],
            },
            error: null,
          }),
        }),
      }),
    }),
  };

  const detail = await getCourseDetail("course_sorted", mockClient);
  assert.ok(detail);
  assert.equal(detail.lessons[0].id, "l1");
  assert.equal(detail.lessons[1].id, "l2");
  assert.equal(detail.lessons[2].id, "l3");
});

// -----------------------------------------------------------------------------
// 5. Learner Cache Invalidation Tests
// -----------------------------------------------------------------------------

test("Learner Cache: enrollment invalidation marks learner enrollments and course detail stale", async () => {
  const queryClient = createQueryClient();
  const learnerId = "learner_cache_test";
  const courseId = "course_cache_test";

  // Pre-seed cache
  queryClient.setQueryData(queryKeys.enrollments.learner(learnerId), []);
  queryClient.setQueryData(queryKeys.enrollments.detail(learnerId, courseId), null);
  queryClient.setQueryData(queryKeys.courses.detail(courseId), { id: courseId, title: "Course" });

  const qEnrollments = queryClient
    .getQueryCache()
    .find({ queryKey: queryKeys.enrollments.learner(learnerId) });
  const qDetail = queryClient
    .getQueryCache()
    .find({ queryKey: queryKeys.enrollments.detail(learnerId, courseId) });
  const qCourse = queryClient
    .getQueryCache()
    .find({ queryKey: queryKeys.courses.detail(courseId) });

  assert.ok(qEnrollments && !qEnrollments.isStale());
  assert.ok(qDetail && !qDetail.isStale());
  assert.ok(qCourse && !qCourse.isStale());

  // Simulate invalidations performed by useEnrollCourse
  await queryClient.invalidateQueries({
    queryKey: queryKeys.enrollments.learner(learnerId),
  });
  await queryClient.invalidateQueries({
    queryKey: queryKeys.enrollments.detail(learnerId, courseId),
  });
  await queryClient.invalidateQueries({
    queryKey: queryKeys.courses.detail(courseId),
  });

  assert.equal(qEnrollments.isStale(), true);
  assert.equal(qDetail.isStale(), true);
  assert.equal(qCourse.isStale(), true);

  queryClient.clear();
});

test("Learner Cache: progress upsert invalidates lesson progress, course progress, and dashboard summary", async () => {
  const queryClient = createQueryClient();
  const learnerId = "learner_progress_test";
  const courseId = "course_progress_test";
  const lessonId = "lesson_progress_test";

  queryClient.setQueryData(queryKeys.lessonProgress.byLesson(learnerId, lessonId), {
    completed_at: null,
    last_position_seconds: 0,
  });
  queryClient.setQueryData(queryKeys.lessonProgress.byCourse(learnerId, courseId), []);
  queryClient.setQueryData(queryKeys.lessonProgress.learner(learnerId), []);
  queryClient.setQueryData(queryKeys.enrollments.learner(learnerId), []);

  const qLesson = queryClient
    .getQueryCache()
    .find({ queryKey: queryKeys.lessonProgress.byLesson(learnerId, lessonId) });
  const qCourse = queryClient
    .getQueryCache()
    .find({ queryKey: queryKeys.lessonProgress.byCourse(learnerId, courseId) });
  const qLearner = queryClient
    .getQueryCache()
    .find({ queryKey: queryKeys.lessonProgress.learner(learnerId) });
  const qEnrollments = queryClient
    .getQueryCache()
    .find({ queryKey: queryKeys.enrollments.learner(learnerId) });

  assert.ok(!qLesson?.isStale());
  assert.ok(!qCourse?.isStale());
  assert.ok(!qLearner?.isStale());
  assert.ok(!qEnrollments?.isStale());

  // Simulate useUpsertLessonProgress invalidations
  await queryClient.invalidateQueries({
    queryKey: queryKeys.lessonProgress.byLesson(learnerId, lessonId),
  });
  await queryClient.invalidateQueries({
    queryKey: queryKeys.lessonProgress.byCourse(learnerId, courseId),
  });
  await queryClient.invalidateQueries({
    queryKey: queryKeys.lessonProgress.learner(learnerId),
  });
  await queryClient.invalidateQueries({
    queryKey: queryKeys.enrollments.learner(learnerId),
  });

  assert.equal(qLesson.isStale(), true);
  assert.equal(qCourse.isStale(), true);
  assert.equal(qLearner.isStale(), true);
  assert.equal(qEnrollments.isStale(), true);

  queryClient.clear();
});
