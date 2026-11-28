import test from "node:test";
import assert from "node:assert/strict";
import {
  createCourse,
  updateCourse,
  deleteCourse,
} from "../../src/services/course.service.ts";
import {
  createLesson,
  updateLesson,
  deleteLesson,
  reorderLessons,
} from "../../src/services/lesson.service.ts";
import {
  uploadCourseCover,
  deleteCourseCover,
} from "../../src/services/storage.service.ts";

test("Instructor service: createCourse rejects unauthenticated callers", async () => {
  const unauthClient = {
    auth: {
      getUser: async () => ({ data: { user: null }, error: new Error("No session") }),
    },
  };

  await assert.rejects(
    async () => {
      await createCourse(
        {
          title: "Kubernetes in Production",
          category: "DevOps",
        },
        unauthClient
      );
    },
    {
      message: /Authentication required to create a course/,
    }
  );
});

test("Instructor service: createCourse auto-generates slug and binds instructor_id", async () => {
  let insertedData = null;

  const mockClient = {
    auth: {
      getUser: async () => ({
        data: { user: { id: "instructor_123" } },
        error: null,
      }),
    },
    from: (table) => {
      assert.equal(table, "courses");
      return {
        insert: (payload) => {
          insertedData = payload;
          return {
            select: () => ({
              single: async () => ({
                data: { id: "crs_new_1", ...payload },
                error: null,
              }),
            }),
          };
        },
      };
    },
  };

  const course = await createCourse(
    {
      title: "Scalable Distributed Systems",
      category: "Architecture",
      level: "advanced",
      estimated_duration_minutes: 360,
    },
    mockClient
  );

  assert.equal(course.id, "crs_new_1");
  assert.equal(insertedData.instructor_id, "instructor_123");
  assert.equal(insertedData.status, "draft");
  assert.match(insertedData.slug, /^scalable-distributed-systems-[a-z0-9]+$/);
});

test("Instructor service: updateCourse validates ID and updates course", async () => {
  let updatePayload = null;
  let updateFilter = null;

  const mockClient = {
    auth: {
      getUser: async () => ({
        data: { user: { id: "instructor_123" } },
        error: null,
      }),
    },
    from: (table) => {
      assert.equal(table, "courses");
      return {
        update: (payload) => {
          updatePayload = payload;
          return {
            eq: (col, val) => {
              updateFilter = { col, val };
              return {
                select: () => ({
                  single: async () => ({
                    data: { id: val, ...payload },
                    error: null,
                  }),
                }),
              };
            },
          };
        },
      };
    },
  };

  const updated = await updateCourse(
    "crs_1",
    {
      title: "Updated Architecture Title",
      status: "published",
    },
    mockClient
  );

  assert.equal(updated.title, "Updated Architecture Title");
  assert.equal(updateFilter.col, "id");
  assert.equal(updateFilter.val, "crs_1");
  assert.equal(updatePayload.status, "published");
});

test("Instructor service: deleteCourse deletes target course by ID and attempts storage cleanup after DB delete", async () => {
  let deletedId = null;
  const executionOrder = [];

  const mockClient = {
    from: (table) => {
      assert.equal(table, "courses");
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: async () => {
              executionOrder.push("select-cover");
              return { data: { cover_image_path: "user1/crs_to_delete/cover.png" }, error: null };
            },
          }),
        }),
        delete: () => ({
          eq: (col, val) => {
            assert.equal(col, "id");
            deletedId = val;
            executionOrder.push("delete-db");
            return Promise.resolve({ error: null });
          },
        }),
      };
    },
    storage: {
      from: () => ({
        remove: async () => {
          executionOrder.push("delete-storage");
          return { error: null };
        },
      }),
    },
  };

  await deleteCourse("crs_to_delete", mockClient);
  assert.equal(deletedId, "crs_to_delete");
  // Verified execution sequence: database deletion happens BEFORE storage deletion
  assert.deepEqual(executionOrder, ["select-cover", "delete-db", "delete-storage"]);
});

test("Instructor service: deleteCourse never cleans up storage if database deletion fails", async () => {
  let storageCleaned = false;

  const mockClient = {
    from: (table) => {
      assert.equal(table, "courses");
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: { cover_image_path: "user1/crs_fail/cover.png" },
              error: null,
            }),
          }),
        }),
        delete: () => ({
          eq: () => Promise.resolve({ error: { message: "Foreign key violation", code: "23503" } }),
        }),
      };
    },
    storage: {
      from: () => ({
        remove: async () => {
          storageCleaned = true;
          return { error: null };
        },
      }),
    },
  };

  await assert.rejects(
    () => deleteCourse("crs_fail", mockClient),
    /Failed to delete course crs_fail/
  );
  assert.equal(storageCleaned, false, "Storage must NOT be touched if database deletion fails");
});

test("Instructor service: deleteCourse preserves DB deletion success even if storage cleanup fails", async () => {
  let dbDeleted = false;

  const mockClient = {
    from: (table) => {
      assert.equal(table, "courses");
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: { cover_image_path: "user1/crs_orphaned/cover.png" },
              error: null,
            }),
          }),
        }),
        delete: () => ({
          eq: () => {
            dbDeleted = true;
            return Promise.resolve({ error: null });
          },
        }),
      };
    },
    storage: {
      from: () => ({
        remove: async () => ({
          error: { message: "Storage permission denied after course deletion" },
        }),
      }),
    },
  };

  // Should succeed and not throw despite storage error
  await deleteCourse("crs_orphaned", mockClient);
  assert.equal(dbDeleted, true);
});

test("Instructor service: updateCourse cleans up old cover image and preserves DB success if storage fails", async () => {
  let dbUpdated = false;
  let storageAttempted = false;

  const mockClient = {
    auth: {
      getUser: async () => ({
        data: { user: { id: "instructor_123" } },
        error: null,
      }),
    },
    from: (table) => {
      assert.equal(table, "courses");
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: { cover_image_path: "user1/crs_1/old_cover.png" },
              error: null,
            }),
          }),
        }),
        update: (payload) => ({
          eq: () => ({
            select: () => ({
              single: async () => {
                dbUpdated = true;
                return {
                  data: { id: "crs_1", ...payload },
                  error: null,
                };
              },
            }),
          }),
        }),
      };
    },
    storage: {
      from: (bucket) => {
        assert.equal(bucket, "course-covers");
        return {
          remove: async (paths) => {
            storageAttempted = true;
            assert.deepEqual(paths, ["user1/crs_1/old_cover.png"]);
            // Simulate storage failure
            return { error: { message: "Simulated network failure on storage delete" } };
          },
        };
      },
    },
  };

  const updated = await updateCourse(
    "crs_1",
    {
      cover_image_path: "user1/crs_1/new_cover.png",
    },
    mockClient
  );

  assert.equal(dbUpdated, true);
  assert.equal(storageAttempted, true);
  assert.equal(updated.cover_image_path, "user1/crs_1/new_cover.png");
});

test("Instructor service: createLesson, updateLesson, and deleteLesson operate on curriculum", async () => {
  let insertedLesson = null;
  let updatedLesson = null;
  let deletedLessonId = null;

  const mockClient = {
    from: (table) => {
      assert.equal(table, "lessons");
      return {
        insert: (payload) => {
          insertedLesson = payload;
          return {
            select: () => ({
              single: async () => ({
                data: { id: "les_1", ...payload },
                error: null,
              }),
            }),
          };
        },
        update: (payload) => ({
          eq: () => ({
            select: () => ({
              single: async () => {
                updatedLesson = payload;
                return { data: { id: "les_1", ...payload }, error: null };
              },
            }),
          }),
        }),
        delete: () => ({
          eq: (col, val) => {
            deletedLessonId = val;
            return Promise.resolve({ error: null });
          },
        }),
      };
    },
  };

  // 1. Create Lesson
  const newLesson = await createLesson(
    {
      course_id: "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
      title: "Getting Started with Containers",
      section_title: "Module 1",
      position: 0,
      duration_seconds: 300,
    },
    mockClient
  );
  assert.equal(newLesson.title, "Getting Started with Containers");
  assert.equal(insertedLesson.course_id, "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11");

  // 2. Update Lesson
  await updateLesson(
    "les_1",
    {
      title: "Advanced Container Networking",
    },
    mockClient
  );
  assert.equal(updatedLesson.title, "Advanced Container Networking");

  // 3. Delete Lesson
  await deleteLesson("les_1", mockClient);
  assert.equal(deletedLessonId, "les_1");
});

test("Instructor service: reorderLessons batches updates per lesson", async () => {
  const updatedPositions = [];

  const mockClient = {
    from: (table) => {
      assert.equal(table, "lessons");
      return {
        update: (payload) => ({
          eq: (col1, val1) => ({
            eq: (col2, val2) => {
              updatedPositions.push({ id: val1, position: payload.position, courseId: val2 });
              return Promise.resolve({ error: null });
            },
          }),
        }),
      };
    },
  };

  await reorderLessons(
    "crs_1",
    [
      { id: "les_1", position: 1 },
      { id: "les_2", position: 0 },
    ],
    mockClient
  );

  assert.equal(updatedPositions.length, 2);
  assert.equal(updatedPositions[0].id, "les_1");
  assert.equal(updatedPositions[0].position, 1);
  assert.equal(updatedPositions[1].id, "les_2");
  assert.equal(updatedPositions[1].position, 0);
});

test("Instructor storage: uploadCourseCover strictly builds RLS-compliant storage path", async () => {
  let uploadedPath = null;
  let uploadedBucket = null;

  const mockClient = {
    auth: {
      getUser: async () => ({
        data: { user: { id: "instructor_uuid_456" } },
        error: null,
      }),
    },
    storage: {
      from: (bucket) => {
        uploadedBucket = bucket;
        return {
          upload: async (path) => {
            uploadedPath = path;
            return { error: null };
          },
          getPublicUrl: (path) => ({
            data: { publicUrl: `https://test.supabase.co/storage/v1/object/public/course-covers/${path}` },
          }),
        };
      },
    },
  };

  const fakeFile = {
    name: "cover-banner.webp",
    size: 500000,
    type: "image/webp",
  };

  const result = await uploadCourseCover({
    courseId: "course_uuid_789",
    file: fakeFile,
    client: mockClient,
  });

  assert.equal(uploadedBucket, "course-covers");
  // Enforces {instructor_uid}/{course_id}/{filename} pattern
  assert.ok(uploadedPath.startsWith("instructor_uuid_456/course_uuid_789/"));
  assert.ok(result.publicUrl.includes("course-covers"));
});

test("Instructor storage: deleteCourseCover removes file from course-covers bucket", async () => {
  let removedFiles = null;

  const mockClient = {
    storage: {
      from: (bucket) => {
        assert.equal(bucket, "course-covers");
        return {
          remove: async (paths) => {
            removedFiles = paths;
            return { error: null };
          },
        };
      },
    },
  };

  await deleteCourseCover({
    path: "https://test.supabase.co/storage/v1/object/public/course-covers/user1/crs1/img.png",
    client: mockClient,
  });

  assert.deepEqual(removedFiles, ["user1/crs1/img.png"]);
});
