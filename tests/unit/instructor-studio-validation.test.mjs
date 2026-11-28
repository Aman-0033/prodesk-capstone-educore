import test from "node:test";
import assert from "node:assert/strict";
import {
  createCourseSchema,
  updateCourseSchema,
} from "../../src/lib/validation/course.ts";
import {
  createLessonSchema,
  updateLessonSchema,
} from "../../src/lib/validation/lesson.ts";
import {
  validateCourseCoverFile,
  MAX_COVER_FILE_SIZE,
} from "../../src/services/storage.service.ts";

test("Instructor validation: createCourseSchema validates valid draft course input", () => {
  const result = createCourseSchema.safeParse({
    title: "Enterprise Architecture in Next.js",
    category: "Software Engineering",
    level: "advanced",
    estimated_duration_minutes: 180,
    description: "Deep dive into App Router and SSR architecture.",
  });

  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.status, "draft");
    assert.equal(result.data.level, "advanced");
  }
});

test("Instructor validation: createCourseSchema rejects invalid titles and non-draft status", () => {
  // Title too short (< 3 characters)
  const shortTitle = createCourseSchema.safeParse({
    title: "AB",
    category: "Engineering",
  });
  assert.equal(shortTitle.success, false);
  assert.match(shortTitle.error.issues[0].message, /at least 3 characters/i);

  // Status cannot be created as published
  const publishAttempt = createCourseSchema.safeParse({
    title: "Valid Course Title",
    category: "Engineering",
    status: "published",
  });
  assert.equal(publishAttempt.success, false);
});

test("Instructor validation: createCourseSchema validates slug format strictly", () => {
  // Valid slug
  const validSlug = createCourseSchema.safeParse({
    title: "Microservices with Node.js",
    category: "Backend",
    slug: "microservices-with-nodejs",
  });
  assert.equal(validSlug.success, true);

  // Invalid slug with uppercase or spaces
  const invalidSlug = createCourseSchema.safeParse({
    title: "Microservices with Node.js",
    category: "Backend",
    slug: "Microservices With Node.js!",
  });
  assert.equal(invalidSlug.success, false);
});

test("Instructor validation: updateCourseSchema validates partial updates and status change", () => {
  const validUpdate = updateCourseSchema.safeParse({
    title: "Updated Course Title",
    status: "published",
    estimated_duration_minutes: 240,
  });
  assert.equal(validUpdate.success, true);
});

test("Instructor validation: createLessonSchema requires valid course UUID and title", () => {
  // Valid lesson
  const valid = createLessonSchema.safeParse({
    course_id: "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
    title: "Understanding Server Actions",
    section_title: "Module 2: Mutating State",
    position: 0,
    duration_seconds: 420,
    preview_available: true,
  });
  assert.equal(valid.success, true);

  // Invalid course UUID
  const invalidUuid = createLessonSchema.safeParse({
    course_id: "not-a-valid-uuid",
    title: "Understanding Server Actions",
    position: 0,
  });
  assert.equal(invalidUuid.success, false);

  // Title too short (< 2 characters)
  const shortTitle = createLessonSchema.safeParse({
    course_id: "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
    title: "A",
    position: 0,
  });
  assert.equal(shortTitle.success, false);
});

test("Instructor validation: updateLessonSchema validates partial updates", () => {
  const valid = updateLessonSchema.safeParse({
    title: "Advanced Mutation Patterns",
    duration_seconds: 600,
    preview_available: true,
  });
  assert.equal(valid.success, true);
});

test("Instructor validation: validateCourseCoverFile validates file formats and size", () => {
  // Allowed types: JPEG, PNG, WebP
  assert.equal(
    validateCourseCoverFile({ size: 1024, type: "image/jpeg" }).valid,
    true
  );
  assert.equal(
    validateCourseCoverFile({ size: 1024, type: "image/png" }).valid,
    true
  );
  assert.equal(
    validateCourseCoverFile({ size: 1024, type: "image/webp" }).valid,
    true
  );

  // Prohibited types: SVG (prevent XSS), GIF, PDF, etc.
  const svgCheck = validateCourseCoverFile({ size: 1024, type: "image/svg+xml" });
  assert.equal(svgCheck.valid, false);
  assert.match(svgCheck.error, /only jpeg, png, and webp/i);

  // Size limit check (> 5 MB)
  const oversizedCheck = validateCourseCoverFile({
    size: MAX_COVER_FILE_SIZE + 1024,
    type: "image/jpeg",
  });
  assert.equal(oversizedCheck.valid, false);
  assert.match(oversizedCheck.error, /exceeds the maximum allowed limit of 5 MB/i);
});
