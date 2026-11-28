import test from "node:test";
import assert from "node:assert/strict";
import { queryKeys } from "../../src/lib/query-keys.ts";

test("Query Keys: profile keys are structured and user-scoped", () => {
  assert.deepEqual(queryKeys.profiles.all, ["profiles"]);
  assert.deepEqual(queryKeys.profiles.current("usr_123"), [
    "profiles",
    "current",
    "usr_123",
  ]);
  assert.deepEqual(queryKeys.profiles.detail("usr_456"), [
    "profiles",
    "detail",
    "usr_456",
  ]);

  // Ensure different users produce distinct keys
  assert.notDeepEqual(
    queryKeys.profiles.current("usr_123"),
    queryKeys.profiles.current("usr_999")
  );
});

test("Query Keys: course catalog queries are separated from private instructor queries", () => {
  assert.deepEqual(queryKeys.courses.all, ["courses"]);

  // Public catalog queries
  const catalogDefault = queryKeys.courses.catalog();
  assert.deepEqual(catalogDefault, ["courses", "catalog", {}]);

  const catalogFiltered = queryKeys.courses.catalog({
    category: "Development",
    level: "beginner",
    search: "React",
  });
  assert.deepEqual(catalogFiltered, [
    "courses",
    "catalog",
    { category: "Development", level: "beginner", search: "React" },
  ]);

  // Private instructor queries require instructor ID
  const instructorKey = queryKeys.courses.instructor("inst_abc");
  assert.deepEqual(instructorKey, ["courses", "instructor", "inst_abc"]);

  // Ensure public catalog key and private instructor key never collide
  assert.notEqual(catalogDefault[1], instructorKey[1]);
});

test("Query Keys: lesson keys support course listing and detail lookup", () => {
  assert.deepEqual(queryKeys.lessons.all, ["lessons"]);
  assert.deepEqual(queryKeys.lessons.byCourse("course_xyz"), [
    "lessons",
    "course",
    "course_xyz",
  ]);
  assert.deepEqual(queryKeys.lessons.detail("lesson_001"), [
    "lessons",
    "detail",
    "lesson_001",
  ]);
  assert.deepEqual(queryKeys.lessons.detail("lesson_001", "usr_123"), [
    "lessons",
    "detail",
    "lesson_001",
    "usr_123",
  ]);
});

test("Query Keys: enrollment keys are strictly scoped to learner ID", () => {
  assert.deepEqual(queryKeys.enrollments.all, ["enrollments"]);
  assert.deepEqual(queryKeys.enrollments.learner("learner_789"), [
    "enrollments",
    "learner",
    "learner_789",
  ]);
  assert.deepEqual(
    queryKeys.enrollments.detail("learner_789", "course_xyz"),
    ["enrollments", "detail", "learner_789", "course_xyz"]
  );
});

test("Query Keys: lesson progress keys isolate learner data", () => {
  assert.deepEqual(queryKeys.lessonProgress.all, ["lesson_progress"]);
  assert.deepEqual(queryKeys.lessonProgress.learner("learner_789"), [
    "lesson_progress",
    "learner",
    "learner_789",
  ]);
  assert.deepEqual(
    queryKeys.lessonProgress.byCourse("learner_789", "course_xyz"),
    ["lesson_progress", "course", "learner_789", "course_xyz"]
  );
  assert.deepEqual(
    queryKeys.lessonProgress.byLesson("learner_789", "lesson_001"),
    ["lesson_progress", "lesson", "learner_789", "lesson_001"]
  );
});

test("Query Keys: analytics keys are scoped to user and support date filters", () => {
  assert.deepEqual(queryKeys.analytics.all, ["analytics"]);
  assert.deepEqual(queryKeys.analytics.instructor("inst_123"), [
    "analytics",
    "instructor",
    "inst_123",
    "30d",
  ]);
  assert.deepEqual(queryKeys.analytics.instructor("inst_123", "7d"), [
    "analytics",
    "instructor",
    "inst_123",
    "7d",
  ]);
  assert.deepEqual(queryKeys.analytics.learner("learner_456"), [
    "analytics",
    "learner",
    "learner_456",
  ]);
  // Different instructors or learners produce isolated keys
  assert.notDeepEqual(
    queryKeys.analytics.instructor("inst_123"),
    queryKeys.analytics.instructor("inst_999")
  );
});

test("Query Keys: media signedUrl keys are structured and user-isolated", () => {
  assert.deepEqual(queryKeys.media.all, ["media"]);
  assert.deepEqual(queryKeys.media.signedUrl("crs_1", "les_1"), [
    "media",
    "signedUrl",
    "crs_1",
    "les_1",
  ]);
  assert.deepEqual(queryKeys.media.signedUrl("crs_1", "les_1", "usr_1"), [
    "media",
    "signedUrl",
    "crs_1",
    "les_1",
    "usr_1",
  ]);
  assert.notDeepEqual(
    queryKeys.media.signedUrl("crs_1", "les_1", "usr_1"),
    queryKeys.media.signedUrl("crs_1", "les_1", "usr_2")
  );
});
