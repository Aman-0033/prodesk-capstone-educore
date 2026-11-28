import test from "node:test";
import assert from "node:assert/strict";
import {
  getCurrentUserProfile,
  getProfileById,
  updateCurrentProfile,
} from "../../src/services/profile.service.ts";
import {
  getCatalogCourses,
  getCourseDetail,
  getInstructorCourses,
  createCourse,
} from "../../src/services/course.service.ts";
import {
  getLessonsByCourse,
  createLesson,
} from "../../src/services/lesson.service.ts";
import {
  getLearnerEnrollments,
  enrollInCourse,
} from "../../src/services/enrollment.service.ts";
import {
  getLearnerProgress,
  upsertLessonProgress,
} from "../../src/services/progress.service.ts";

test("Profile service: handles missing auth session gracefully", async () => {
  const mockClient = {
    auth: {
      getUser: async () => ({ data: { user: null }, error: null }),
    },
  };

  const profile = await getCurrentUserProfile(mockClient);
  assert.equal(profile, null);
});

test("Profile service: throws meaningful error when Supabase query fails", async () => {
  const mockClient = {
    auth: {
      getUser: async () => ({
        data: { user: { id: "usr_1" } },
        error: null,
      }),
    },
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: null,
            error: { message: "Database connection failed", code: "PGRST500" },
          }),
        }),
      }),
    }),
  };

  await assert.rejects(
    async () => {
      await getCurrentUserProfile(mockClient);
    },
    {
      message: /Database connection failed \(PGRST500\)/,
    }
  );
});

test("Profile service: getProfileById fetches profile and requires userId", async () => {
  const mockClient = {
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: { id: "usr_instructor", full_name: "Instructor Jane", role: "instructor" },
            error: null,
          }),
        }),
      }),
    }),
  };

  const profile = await getProfileById("usr_instructor", mockClient);
  assert.ok(profile);
  assert.equal(profile.full_name, "Instructor Jane");

  await assert.rejects(async () => {
    await getProfileById("", mockClient);
  });
});

test("Profile service: update validates input before executing", async () => {
  const mockClient = {
    auth: {
      getUser: async () => ({
        data: { user: { id: "usr_1" } },
        error: null,
      }),
    },
  };

  // Full name too short (< 2 chars)
  await assert.rejects(async () => {
    await updateCurrentProfile({ full_name: "A" }, mockClient);
  });
});

test("Course service: catalog returns empty array when no courses exist", async () => {
  const mockClient = {
    from: () => ({
      select: () => ({
        eq: () => ({
          order: async () => ({
            data: [],
            error: null,
          }),
        }),
      }),
    }),
  };

  const courses = await getCatalogCourses(undefined, mockClient);
  assert.deepEqual(courses, []);
});

test("Course service: getCourseDetail resolves detail with sorted lessons", async () => {
  const mockClient = {
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: {
              id: "crs_1",
              title: "Next.js Architecture",
              slug: "nextjs-architecture",
              instructor: [{ id: "inst_1", full_name: "Lead Dev", avatar_url: null }],
              lessons: [
                { id: "les_2", position: 2, title: "State" },
                { id: "les_1", position: 1, title: "Intro" },
              ],
            },
            error: null,
          }),
        }),
      }),
    }),
  };

  const detail = await getCourseDetail("nextjs-architecture", mockClient);
  assert.ok(detail);
  assert.equal(detail.title, "Next.js Architecture");
  assert.equal(detail.lessons[0].title, "Intro");
  assert.equal(detail.lessons[1].title, "State");
});

test("Course service: getInstructorCourses fetches courses for given instructor", async () => {
  const mockClient = {
    from: () => ({
      select: () => ({
        eq: () => ({
          order: async () => ({
            data: [{ id: "crs_1", instructor_id: "inst_1", title: "My Course" }],
            error: null,
          }),
        }),
      }),
    }),
  };

  const courses = await getInstructorCourses("inst_1", mockClient);
  assert.equal(courses.length, 1);
  assert.equal(courses[0].instructor_id, "inst_1");
});

test("Course service: creates course with 'draft' status", async () => {
  let insertedPayload = null;

  const mockClient = {
    auth: {
      getUser: async () => ({
        data: { user: { id: "inst_1" } },
        error: null,
      }),
    },
    from: () => ({
      insert: (payload) => {
        insertedPayload = payload;
        return {
          select: () => ({
            single: async () => ({
              data: { id: "crs_new", ...payload },
              error: null,
            }),
          }),
        };
      },
    }),
  };

  const course = await createCourse(
    {
      title: "Advanced TypeScript Architecture",
      category: "Software Engineering",
      level: "advanced",
      estimated_duration_minutes: 120,
    },
    mockClient
  );

  assert.equal(course.status, "draft");
  assert.equal(insertedPayload.instructor_id, "inst_1");
  assert.equal(insertedPayload.status, "draft");
});

test("Lesson service: getLessonsByCourse returns ordered lessons", async () => {
  const mockClient = {
    from: () => ({
      select: () => ({
        eq: () => ({
          order: async () => ({
            data: [
              { id: "les_1", position: 1, title: "Overview" },
              { id: "les_2", position: 2, title: "Architecture" },
            ],
            error: null,
          }),
        }),
      }),
    }),
  };

  const lessons = await getLessonsByCourse("crs_1", mockClient);
  assert.equal(lessons.length, 2);
  assert.equal(lessons[0].position, 1);
});

test("Lesson service: validates lesson input and rejects invalid course UUID", async () => {
  await assert.rejects(async () => {
    await createLesson({
      course_id: "not-a-uuid",
      title: "Introduction",
      position: 0,
    });
  });
});

test("Enrollment service: handles empty enrollment list cleanly", async () => {
  const mockClient = {
    from: () => ({
      select: () => ({
        eq: () => ({
          order: async () => ({
            data: [],
            error: null,
          }),
        }),
      }),
    }),
  };

  const enrollments = await getLearnerEnrollments("learner_1", mockClient);
  assert.deepEqual(enrollments, []);
});

test("Enrollment service: enrollInCourse attaches authenticated user ID", async () => {
  let insertedData = null;

  const mockClient = {
    auth: {
      getUser: async () => ({
        data: { user: { id: "learner_authenticated" } },
        error: null,
      }),
    },
    from: () => ({
      insert: (payload) => {
        insertedData = payload;
        return {
          select: () => ({
            single: async () => ({
              data: { id: "enr_new", ...payload },
              error: null,
            }),
          }),
        };
      },
    }),
  };

  const enrollment = await enrollInCourse("crs_1", mockClient);
  assert.ok(enrollment);
  assert.equal(insertedData.learner_id, "learner_authenticated");
  assert.equal(insertedData.course_id, "crs_1");
});

test("Progress service: getLearnerProgress fetches learner progress records", async () => {
  const mockClient = {
    from: () => ({
      select: () => ({
        eq: async () => ({
          data: [{ id: "prog_1", learner_id: "learner_1", lesson_id: "les_1" }],
          error: null,
        }),
      }),
    }),
  };

  const progress = await getLearnerProgress("learner_1", mockClient);
  assert.equal(progress.length, 1);
  assert.equal(progress[0].lesson_id, "les_1");
});

test("Progress service: validates lessonId and requires authentication", async () => {
  const unauthClient = {
    auth: {
      getUser: async () => ({ data: { user: null }, error: null }),
    },
  };

  await assert.rejects(
    async () => {
      await upsertLessonProgress({ lessonId: "les_1", completed: true }, unauthClient);
    },
    {
      message: /Authentication required/,
    }
  );
});
