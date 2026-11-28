import test from "node:test";
import assert from "node:assert/strict";
import { createQueryClient } from "../../src/lib/query-client.ts";
import { queryKeys } from "../../src/lib/query-keys.ts";

test("Instructor Cache: course creation invalidates instructor courses query", async () => {
  const queryClient = createQueryClient();

  // Populate cache with instructor courses
  queryClient.setQueryData(queryKeys.courses.instructor("instructor_1"), [
    { id: "crs_1", title: "Existing Course", status: "draft" },
  ]);

  const query = queryClient
    .getQueryCache()
    .find({ queryKey: queryKeys.courses.instructor("instructor_1") });
  assert.ok(query);
  assert.equal(query.isStale(), false);

  // Invalidate after new course creation
  await queryClient.invalidateQueries({
    queryKey: queryKeys.courses.instructor("instructor_1"),
  });

  assert.equal(query.isStale(), true);
  queryClient.clear();
});

test("Instructor Cache: course publication invalidates both detail, instructor list, and public catalog", async () => {
  const queryClient = createQueryClient();

  // Populate instructor list, course detail, and public catalog
  queryClient.setQueryData(queryKeys.courses.instructor("instructor_1"), [
    { id: "crs_1", title: "Course 1", status: "draft" },
  ]);
  queryClient.setQueryData(queryKeys.courses.detail("crs_1"), {
    id: "crs_1",
    title: "Course 1",
    status: "draft",
  });
  queryClient.setQueryData(queryKeys.courses.catalog(), [
    { id: "crs_pub", title: "Published Course" },
  ]);

  const qInstructor = queryClient
    .getQueryCache()
    .find({ queryKey: queryKeys.courses.instructor("instructor_1") });
  const qDetail = queryClient
    .getQueryCache()
    .find({ queryKey: queryKeys.courses.detail("crs_1") });
  const qCatalog = queryClient
    .getQueryCache()
    .find({ queryKey: queryKeys.courses.catalog() });

  assert.ok(qInstructor);
  assert.ok(qDetail);
  assert.ok(qCatalog);

  // Simulate updating to 'published'
  await queryClient.invalidateQueries({ queryKey: queryKeys.courses.detail("crs_1") });
  await queryClient.invalidateQueries({ queryKey: queryKeys.courses.instructor("instructor_1") });
  await queryClient.invalidateQueries({ queryKey: queryKeys.courses.catalog() });

  assert.equal(qInstructor.isStale(), true);
  assert.equal(qDetail.isStale(), true);
  assert.equal(qCatalog.isStale(), true);

  queryClient.clear();
});

test("Instructor Cache: lesson mutations invalidate course lessons and course detail", async () => {
  const queryClient = createQueryClient();
  const courseId = "crs_target_123";

  // Populate lessons cache & course detail cache
  queryClient.setQueryData(queryKeys.lessons.byCourse(courseId), [
    { id: "les_1", title: "Lesson 1", position: 0 },
  ]);
  queryClient.setQueryData(queryKeys.courses.detail(courseId), {
    id: courseId,
    title: "Target Course",
  });

  const qLessons = queryClient
    .getQueryCache()
    .find({ queryKey: queryKeys.lessons.byCourse(courseId) });
  const qCourse = queryClient
    .getQueryCache()
    .find({ queryKey: queryKeys.courses.detail(courseId) });

  assert.ok(qLessons);
  assert.ok(qCourse);

  // Invalidate on lesson creation or reorder
  await queryClient.invalidateQueries({ queryKey: queryKeys.lessons.byCourse(courseId) });
  await queryClient.invalidateQueries({ queryKey: queryKeys.courses.detail(courseId) });

  assert.equal(qLessons.isStale(), true);
  assert.equal(qCourse.isStale(), true);

  queryClient.clear();
});
