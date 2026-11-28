import { test, expect, Page } from "@playwright/test";

interface MockDB {
  courses: Array<{
    id: string;
    instructor_id: string;
    title: string;
    slug: string;
    description: string | null;
    category: string;
    level: "beginner" | "intermediate" | "advanced";
    cover_image_path: string | null;
    estimated_duration_minutes: number;
    status: "draft" | "published";
    created_at: string;
    updated_at: string;
  }>;
  lessons: Array<{
    id: string;
    course_id: string;
    title: string;
    description: string | null;
    section_title: string;
    position: number;
    duration_seconds: number;
    media_path: string | null;
    preview_available: boolean;
    created_at: string;
    updated_at: string;
  }>;
}

const DEFAULT_COURSE_ID = "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11";
const DEFAULT_LESSON_ID = "b0eebc99-9c0b-4ef8-bb6d-6bb9bd380b22";

function createInitialDB(): MockDB {
  return {
    courses: [
      {
        id: DEFAULT_COURSE_ID,
        instructor_id: "test-instructor-id",
        title: "Foundations of TypeScript",
        slug: "foundations-of-typescript",
        description: "Comprehensive guide to static typing in modern web development.",
        category: "Frontend Development",
        level: "beginner",
        cover_image_path: null,
        estimated_duration_minutes: 90,
        status: "draft",
        created_at: new Date(Date.now() - 86400000).toISOString(),
        updated_at: new Date(Date.now() - 86400000).toISOString(),
      },
    ],
    lessons: [
      {
        id: DEFAULT_LESSON_ID,
        course_id: DEFAULT_COURSE_ID,
        title: "Introduction and Setup",
        description: "Installing TypeScript and configuring tsconfig.json.",
        section_title: "Getting Started",
        position: 0,
        duration_seconds: 300,
        media_path: null,
        preview_available: true,
        created_at: new Date(Date.now() - 86400000).toISOString(),
        updated_at: new Date(Date.now() - 86400000).toISOString(),
      },
    ],
  };
}

async function authenticateInstructor(page: Page) {
  const session = {
    access_token: "fake-instructor-token",
    token_type: "bearer",
    refresh_token: "fake-refresh-token",
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: {
      id: "test-instructor-id",
      aud: "authenticated",
      role: "authenticated",
      email: "ada@educore.test",
    },
  };

  await page.context().addCookies([
    {
      name: "educore-test-auth",
      value: encodeURIComponent(
        JSON.stringify({
          id: "test-instructor-id",
          name: "Dr. Ada Lovelace",
          email: "ada@educore.test",
        })
      ),
      domain: "localhost",
      path: "/",
    },
    {
      name: "educore-test-role",
      value: "instructor",
      domain: "localhost",
      path: "/",
    },
    {
      name: "sb-rbifxlnndafdwlpygefv-auth-token",
      value: "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url"),
      domain: "localhost",
      path: "/",
    },
  ]);
}

async function authenticateLearner(page: Page) {
  const session = {
    access_token: "fake-learner-token",
    token_type: "bearer",
    refresh_token: "fake-refresh-token",
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: {
      id: "test-learner-id",
      aud: "authenticated",
      role: "authenticated",
      email: "learner@educore.test",
    },
  };

  await page.context().addCookies([
    {
      name: "educore-test-auth",
      value: encodeURIComponent(
        JSON.stringify({
          id: "test-learner-id",
          name: "Test Learner",
          email: "learner@educore.test",
        })
      ),
      domain: "localhost",
      path: "/",
    },
    {
      name: "educore-test-role",
      value: "learner",
      domain: "localhost",
      path: "/",
    },
    {
      name: "sb-rbifxlnndafdwlpygefv-auth-token",
      value: "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url"),
      domain: "localhost",
      path: "/",
    },
  ]);
}

async function setupMockSupabase(page: Page, db: MockDB, simulateDeleteFailure = false) {
  // Intercept Auth API user endpoint for client-side service calls
  await page.route("**/auth/v1/user*", async (route) => {
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        id: "test-instructor-id",
        aud: "authenticated",
        role: "authenticated",
        email: "ada@educore.test",
        user_metadata: { full_name: "Dr. Ada Lovelace" },
      }),
    });
  });

  // Intercept Rest API courses endpoint
  await page.route("**/rest/v1/courses*", async (route) => {
    const request = route.request();
    const method = request.method();
    const url = new URL(request.url());

    if (method === "GET") {
      const idMatch = url.searchParams.get("id");
      const slugMatch = url.searchParams.get("slug");

      if (idMatch && idMatch.startsWith("eq.")) {
        const id = idMatch.replace("eq.", "");
        const course = db.courses.find((c) => c.id === id);
        if (!course) {
          return route.fulfill({ status: 200, contentType: "application/json", body: "null" });
        }
        const courseLessons = db.lessons
          .filter((l) => l.course_id === id)
          .sort((a, b) => a.position - b.position);
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            ...course,
            instructor: { id: course.instructor_id, full_name: "Dr. Ada Lovelace", avatar_url: null },
            lessons: courseLessons,
          }),
        });
      }

      if (slugMatch && slugMatch.startsWith("eq.")) {
        const slug = slugMatch.replace("eq.", "");
        const course = db.courses.find((c) => c.slug === slug);
        if (!course) {
          return route.fulfill({ status: 200, contentType: "application/json", body: "null" });
        }
        const courseLessons = db.lessons
          .filter((l) => l.course_id === course.id)
          .sort((a, b) => a.position - b.position);
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            ...course,
            instructor: { id: course.instructor_id, full_name: "Dr. Ada Lovelace", avatar_url: null },
            lessons: courseLessons,
          }),
        });
      }

      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(db.courses),
      });
    }

    if (method === "POST") {
      const payload = JSON.parse(request.postData() || "{}");
      const idSuffix = Date.now().toString().slice(-12).padStart(12, "0");
      const newCourse = {
        id: `c0eebc99-9c0b-4ef8-bb6d-${idSuffix}`,
        instructor_id: payload.instructor_id || "test-instructor-id",
        title: payload.title,
        slug: payload.slug || `slug-${idSuffix}`,
        description: payload.description ?? null,
        category: payload.category,
        level: payload.level || "beginner",
        cover_image_path: payload.cover_image_path ?? null,
        estimated_duration_minutes: payload.estimated_duration_minutes || 0,
        status: payload.status || "draft",
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      db.courses.unshift(newCourse);
      return route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify(newCourse),
      });
    }

    if (method === "PATCH") {
      const idMatch = url.searchParams.get("id");
      const id = idMatch?.replace("eq.", "");
      const payload = JSON.parse(request.postData() || "{}");
      const course = db.courses.find((c) => c.id === id);
      if (course) {
        Object.assign(course, payload, { updated_at: new Date().toISOString() });
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(course),
        });
      }
      return route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ message: "Not found" }) });
    }

    if (method === "DELETE") {
      if (simulateDeleteFailure) {
        return route.fulfill({
          status: 403,
          contentType: "application/json",
          body: JSON.stringify({
            code: "42501",
            message: "new row violates row-level security policy for table courses",
          }),
        });
      }
      const idMatch = url.searchParams.get("id");
      const id = idMatch?.replace("eq.", "");
      db.courses = db.courses.filter((c) => c.id !== id);
      db.lessons = db.lessons.filter((l) => l.course_id !== id);
      return route.fulfill({ status: 204 });
    }

    return route.continue();
  });

  // Intercept Rest API lessons endpoint
  await page.route("**/rest/v1/lessons*", async (route) => {
    const request = route.request();
    const method = request.method();
    const url = new URL(request.url());

    if (method === "GET") {
      const courseIdMatch = url.searchParams.get("course_id");
      if (courseIdMatch) {
        const courseId = courseIdMatch.replace("eq.", "");
        const lessons = db.lessons
          .filter((l) => l.course_id === courseId)
          .sort((a, b) => a.position - b.position);
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(lessons),
        });
      }
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(db.lessons),
      });
    }

    if (method === "POST") {
      const payload = JSON.parse(request.postData() || "{}");
      const idSuffix = Date.now().toString().slice(-12).padStart(12, "0");
      const newLesson = {
        id: `d0eebc99-9c0b-4ef8-bb6d-${idSuffix}`,
        course_id: payload.course_id,
        title: payload.title,
        description: payload.description ?? null,
        section_title: payload.section_title || "Overview",
        position: payload.position ?? db.lessons.length,
        duration_seconds: payload.duration_seconds || 0,
        media_path: payload.media_path ?? null,
        preview_available: Boolean(payload.preview_available),
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      db.lessons.push(newLesson);
      return route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify(newLesson),
      });
    }

    if (method === "PATCH") {
      const idMatch = url.searchParams.get("id");
      const id = idMatch?.replace("eq.", "");
      const payload = JSON.parse(request.postData() || "{}");
      const lesson = db.lessons.find((l) => l.id === id);
      if (lesson) {
        Object.assign(lesson, payload, { updated_at: new Date().toISOString() });
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(lesson),
        });
      }
      return route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ message: "Lesson not found" }) });
    }

    if (method === "DELETE") {
      const idMatch = url.searchParams.get("id");
      const id = idMatch?.replace("eq.", "");
      db.lessons = db.lessons.filter((l) => l.id !== id);
      return route.fulfill({ status: 204 });
    }

    return route.continue();
  });
}

test.describe("Stage 3A Route Protection & Authorization Tests", () => {
  test("Anonymous visitor: all 6 instructor routes redirect to /login with appropriate redirectTo", async ({
    page,
  }) => {
    // 1. /instructor
    await page.goto("/instructor");
    await expect(page).toHaveURL(/\/login\?redirectTo=%2Finstructor/);

    // 2. /instructor/courses
    await page.goto("/instructor/courses");
    await expect(page).toHaveURL(/\/login\?redirectTo=%2Finstructor%2Fcourses/);

    // 3. /instructor/courses/new
    await page.goto("/instructor/courses/new");
    await expect(page).toHaveURL(/\/login\?redirectTo=%2Finstructor%2Fcourses%2Fnew/);

    // 4. /instructor/courses/:id
    await page.goto(`/instructor/courses/${DEFAULT_COURSE_ID}`);
    await expect(page).toHaveURL(/\/login/);

    // 5. /instructor/courses/:id/edit
    await page.goto(`/instructor/courses/${DEFAULT_COURSE_ID}/edit`);
    await expect(page).toHaveURL(/\/login/);

    // 6. /instructor/courses/:id/curriculum
    await page.goto(`/instructor/courses/${DEFAULT_COURSE_ID}/curriculum`);
    await expect(page).toHaveURL(/\/login/);
  });

  test("Learner access restriction: authenticated learner navigating to /instructor is redirected to /dashboard", async ({
    page,
  }) => {
    await authenticateLearner(page);

    await page.goto("/instructor");
    await expect(page).toHaveURL(/\/dashboard/);

    await page.goto("/instructor/courses");
    await expect(page).toHaveURL(/\/dashboard/);

    await page.goto("/instructor/courses/new");
    await expect(page).toHaveURL(/\/dashboard/);
  });
});

test.describe("Stage 3A Instructor Studio End-to-End CRUD Workflows", () => {
  let db: MockDB;

  test.beforeEach(async ({ page }) => {
    db = createInitialDB();
    await authenticateInstructor(page);
    await setupMockSupabase(page, db);
  });

  test("Step 1: Instructor opens course listing and inspects controls", async ({ page }) => {
    await page.goto("/instructor/courses");

    // Header and title check
    await expect(page.getByRole("heading", { name: /course management/i })).toBeVisible();
    await expect(page.getByText(/manage your draft and published courses/i)).toBeVisible();

    // Verify existing course from fixture is rendered
    await expect(page.getByRole("link", { name: "Foundations of TypeScript" })).toBeVisible();
    await expect(page.getByText("Draft", { exact: true })).toBeVisible();

    // Search input and action buttons
    await expect(page.getByPlaceholder(/search by title/i)).toBeVisible();
    await expect(page.getByRole("link", { name: /create course/i }).first()).toBeVisible();
  });

  test("Step 2 & 3: Instructor creates draft course and it appears in the listing", async ({ page }) => {
    await page.goto("/instructor/courses/new");

    await expect(page.getByRole("heading", { name: /create new course/i })).toBeVisible();

    // Fill form
    await page.getByLabel(/^course title/i).fill("Advanced Distributed Systems Architecture");
    await page.getByLabel(/^category/i).selectOption("Backend Engineering");
    await page.getByLabel(/^difficulty level/i).selectOption("advanced");
    await page.getByLabel(/^estimated duration/i).fill("180");
    await page.getByLabel(/course description/i).fill("A complete guide to designing high-throughput fault-tolerant systems.");

    // Submit form
    await page.getByRole("button", { name: /create draft course/i }).click();

    // Verify redirect to curriculum manager
    await expect(page).toHaveURL(/\/instructor\/courses\/c0eebc99-9c0b-4ef8-bb6d-\d+\/curriculum/, { timeout: 10000 });
    await expect(page.getByRole("heading", { name: /curriculum manager/i })).toBeVisible();

    // Navigate back to course listing and verify course appears
    await page.goto("/instructor/courses");
    await expect(page.getByText("Advanced Distributed Systems Architecture")).toBeVisible();
  });

  test("Step 4 & 5: Instructor opens, edits course, and updated info appears", async ({ page }) => {
    const course = db.courses[0];
    await page.goto(`/instructor/courses/${course.id}/edit`);

    await expect(page.getByRole("heading", { name: /edit course/i })).toBeVisible();
    await expect(page.getByLabel(/^course title/i)).toHaveValue("Foundations of TypeScript");

    // Edit fields
    await page.getByLabel(/^course title/i).fill("Foundations of TypeScript & Type Systems");
    await page.getByLabel(/^difficulty level/i).selectOption("intermediate");
    await page.getByLabel(/^estimated duration/i).fill("150");

    // Save changes
    await page.getByRole("button", { name: /save changes/i }).click();
    await expect(page.getByText(/course details updated successfully/i)).toBeVisible();

    // Verify database and UI updated
    expect(db.courses[0].title).toBe("Foundations of TypeScript & Type Systems");
    expect(db.courses[0].level).toBe("intermediate");
    expect(db.courses[0].estimated_duration_minutes).toBe(150);
  });

  test("Step 6: Instructor creates curriculum lessons", async ({ page }) => {
    const course = db.courses[0];
    await page.goto(`/instructor/courses/${course.id}/curriculum`);

    await expect(page.getByRole("heading", { name: /curriculum manager/i })).toBeVisible();

    // Open Add Lesson modal
    await page.getByRole("button", { name: /add lesson/i }).first().click();
    await expect(page.getByRole("heading", { name: /add new lesson/i })).toBeVisible();

    // Fill lesson details
    await page.getByLabel(/^lesson title/i).fill("Generics and Utility Types");
    await page.getByLabel(/section \/ module name/i).fill("Advanced Concepts");
    await page.getByLabel(/lesson duration/i).fill("12");
    await page.getByLabel(/allow free preview/i).check();

    // Submit
    await page.getByRole("dialog").getByRole("button", { name: /^add lesson$/i }).click();

    // Verify modal closes and lesson appears
    await expect(page.getByText("Generics and Utility Types")).toBeVisible();
    await expect(page.getByText("Advanced Concepts")).toBeVisible();
  });

  test("Step 7: Instructor edits a lesson", async ({ page }) => {
    const course = db.courses[0];
    await page.goto(`/instructor/courses/${course.id}/curriculum`);

    await expect(page.getByText("Introduction and Setup")).toBeVisible();

    // Click edit on the existing lesson
    await page.getByRole("button", { name: /^edit Introduction and Setup/i }).click();
    await expect(page.getByRole("heading", { name: /edit lesson/i })).toBeVisible();

    // Update lesson title
    await page.getByLabel(/^lesson title/i).fill("Introduction, Setup & Tooling");
    await page.getByRole("button", { name: /update lesson/i }).click();

    // Verify updated title
    await expect(page.getByText("Introduction, Setup & Tooling")).toBeVisible();
    expect(db.lessons[0].title).toBe("Introduction, Setup & Tooling");
  });

  test("Step 8: Instructor reorders lessons", async ({ page }) => {
    const course = db.courses[0];
    // Add a second lesson to the test fixture with valid UUID
    db.lessons.push({
      id: "b0eebc99-9c0b-4ef8-bb6d-6bb9bd380b23",
      course_id: course.id,
      title: "Primitive and Object Types",
      description: "Working with strings, numbers, arrays, and objects.",
      section_title: "Getting Started",
      position: 1,
      duration_seconds: 450,
      media_path: null,
      preview_available: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });

    await page.goto(`/instructor/courses/${course.id}/curriculum`);

    // Verify both lessons present
    await expect(page.getByText("Introduction and Setup")).toBeVisible();
    await expect(page.getByText("Primitive and Object Types")).toBeVisible();

    // Click move down on the first lesson
    await page.getByLabel(/move Introduction and Setup down/i).click();

    // Wait for mutation to complete and verify order in state
    await page.waitForTimeout(500);
    const sorted = [...db.lessons].sort((a, b) => a.position - b.position);
    expect(sorted[0].title).toBe("Primitive and Object Types");
  });

  test("Step 9: Instructor deletes a lesson with confirmation dialog", async ({ page }) => {
    const course = db.courses[0];
    await page.goto(`/instructor/courses/${course.id}/curriculum`);

    await expect(page.getByText("Introduction and Setup")).toBeVisible();

    // Click delete lesson
    await page.getByLabel(/delete Introduction and Setup/i).click();

    // Confirmation dialog
    await expect(page.getByRole("heading", { name: /confirm lesson deletion/i })).toBeVisible();
    await expect(page.getByText(/are you sure you want to delete this lesson/i)).toBeVisible();

    // Confirm deletion
    await page.getByRole("button", { name: /^delete lesson$/i }).click();

    // Verify dialog closes and lesson heading is removed
    await expect(page.getByRole("heading", { name: /confirm lesson deletion/i })).not.toBeVisible();
    await expect(page.getByRole("heading", { name: "Introduction and Setup" })).not.toBeVisible();
    expect(db.lessons.length).toBe(0);
  });

  test("Step 10a & 10b: Instructor attempts course deletion; verified dialog cascade description and handles failure", async ({
    page,
  }) => {
    // Setup with simulated delete failure (e.g. database permission violation)
    await setupMockSupabase(page, db, true);

    await page.goto("/instructor/courses");
    await expect(page.getByText("Foundations of TypeScript")).toBeVisible();

    // Open delete dialog from course card
    await page.getByLabel(/delete Foundations of TypeScript/i).click();

    // Verify dialog header and foreign-key cascade explanation
    await expect(page.getByRole("heading", { name: /confirm course deletion/i })).toBeVisible();
    await expect(page.getByText(/foreign key cascade behavior/i)).toBeVisible();
    await expect(page.getByText(/lessons\.course_id on delete cascade/i)).toBeVisible();
    await expect(page.getByText(/enrollments\.course_id on delete cascade/i)).toBeVisible();
    await expect(page.getByText(/lesson_progress\.lesson_id on delete cascade/i)).toBeVisible();

    // Attempt deletion
    await page.getByRole("button", { name: /^delete course$/i }).click();

    // Verify failed deletion displays error alert and course is preserved
    await expect(page.getByRole("dialog").getByText(/row-level security policy/i)).toBeVisible();
    await expect(page.getByRole("heading", { name: /confirm course deletion/i })).toBeVisible();

    // Cancel modal
    await page.getByRole("button", { name: /cancel/i }).click();
    await expect(page.getByText("Foundations of TypeScript")).toBeVisible();
  });

  test("Step 10c: Instructor deletes course successfully; course removed from listing", async ({ page }) => {
    await page.goto("/instructor/courses");
    await expect(page.getByText("Foundations of TypeScript")).toBeVisible();

    // Open delete dialog
    await page.getByLabel(/delete Foundations of TypeScript/i).click();
    await expect(page.getByRole("heading", { name: /confirm course deletion/i })).toBeVisible();

    // Confirm deletion
    await page.getByRole("button", { name: /^delete course$/i }).click();

    // Verify course is removed and empty state appears
    await expect(page.getByRole("link", { name: "Foundations of TypeScript" })).not.toBeVisible();
    await expect(page.getByText(/no courses created yet/i)).toBeVisible();
    expect(db.courses.length).toBe(0);
  });

  test("Cross-instructor authorization: navigating to another instructor's course displays unauthorized", async ({
    page,
  }) => {
    // Add another instructor's course to DB with valid UUID
    const otherCourse = {
      id: "f0eebc99-9c0b-4ef8-bb6d-6bb9bd380a99",
      instructor_id: "other-instructor-uid",
      title: "Another Instructor's Private Course",
      slug: "other-instructor-private-course",
      description: "Private course not owned by Ada",
      category: "Cybersecurity",
      level: "advanced" as const,
      cover_image_path: null,
      estimated_duration_minutes: 60,
      status: "draft" as const,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    db.courses.push(otherCourse);

    await page.goto(`/instructor/courses/${otherCourse.id}/edit`);

    // Verify unauthorized error message is displayed
    await expect(
      page.getByText(/you do not have permission to edit or manage this course/i)
    ).toBeVisible();
  });
});
