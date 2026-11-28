import { test, expect, Page } from "@playwright/test";

interface MockDB {
  profiles: Array<{
    id: string;
    full_name: string;
    role: "learner" | "instructor";
    avatar_url: string | null;
  }>;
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
  enrollments: Array<{
    id: string;
    learner_id: string;
    course_id: string;
    enrolled_at: string;
    last_viewed_lesson_id: string | null;
  }>;
  lesson_progress: Array<{
    id: string;
    learner_id: string;
    lesson_id: string;
    completed_at: string | null;
    last_position_seconds: number;
    updated_at: string;
  }>;
}

const PUBLISHED_COURSE_ID = "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11";
const DRAFT_COURSE_ID = "d0eebc99-9c0b-4ef8-bb6d-6bb9bd380d44";
const LESSON_1_ID = "b0eebc99-9c0b-4ef8-bb6d-6bb9bd380b11";
const LESSON_2_ID = "b0eebc99-9c0b-4ef8-bb6d-6bb9bd380b22";

function createMockDB(): MockDB {
  return {
    profiles: [
      {
        id: "instructor-1",
        full_name: "Dr. Ada Lovelace",
        role: "instructor",
        avatar_url: null,
      },
      {
        id: "test-learner-id",
        full_name: "Grace Hopper",
        role: "learner",
        avatar_url: null,
      },
    ],
    courses: [
      {
        id: PUBLISHED_COURSE_ID,
        instructor_id: "instructor-1",
        title: "Enterprise TypeScript Architecture",
        slug: "enterprise-typescript-architecture",
        description: "Comprehensive guide to static typing in large-scale enterprise web applications.",
        category: "Frontend Development",
        level: "advanced",
        cover_image_path: null,
        estimated_duration_minutes: 120,
        status: "published",
        created_at: new Date(Date.now() - 86400000).toISOString(),
        updated_at: new Date(Date.now() - 86400000).toISOString(),
      },
      {
        id: DRAFT_COURSE_ID,
        instructor_id: "instructor-1",
        title: "Unpublished Secret Draft Course",
        slug: "unpublished-secret-draft",
        description: "This course draft should never be visible to learners or public visitors.",
        category: "Security",
        level: "intermediate",
        cover_image_path: null,
        estimated_duration_minutes: 60,
        status: "draft",
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    ],
    lessons: [
      {
        id: LESSON_1_ID,
        course_id: PUBLISHED_COURSE_ID,
        title: "TypeScript Compiler Internals",
        description: "Understanding AST parsing, type checking phases, and emitter pipelines.",
        section_title: "Core Architecture",
        position: 0,
        duration_seconds: 600,
        media_path: `${PUBLISHED_COURSE_ID}/${LESSON_1_ID}/compiler.mp4`,
        preview_available: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      {
        id: LESSON_2_ID,
        course_id: PUBLISHED_COURSE_ID,
        title: "Type-Safe Domain Modeling",
        description: "Branded types, template literal types, and nominal typing patterns.",
        section_title: "Core Architecture",
        position: 1,
        duration_seconds: 900,
        media_path: `${PUBLISHED_COURSE_ID}/${LESSON_2_ID}/domain.mp4`,
        preview_available: false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    ],
    enrollments: [],
    lesson_progress: [],
  };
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
          name: "Grace Hopper",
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

async function setupLearnerMockSupabase(page: Page, db: MockDB) {
  // Auth user endpoint
  await page.route("**/auth/v1/user*", async (route) => {
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        id: "test-learner-id",
        aud: "authenticated",
        role: "authenticated",
        email: "learner@educore.test",
        user_metadata: { full_name: "Grace Hopper" },
      }),
    });
  });

  // Profiles endpoint
  await page.route("**/rest/v1/profiles*", async (route) => {
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        id: "test-learner-id",
        full_name: "Grace Hopper",
        role: "learner",
        avatar_url: null,
      }),
    });
  });

  // Courses endpoint
  await page.route("**/rest/v1/courses*", async (route) => {
    const request = route.request();
    const method = request.method();
    const url = new URL(request.url());

    if (method === "GET") {
      const idMatch = url.searchParams.get("id");
      const slugMatch = url.searchParams.get("slug");
      const statusMatch = url.searchParams.get("status");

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

      // Catalog query: filter published courses only
      let result = [...db.courses];
      if (statusMatch && statusMatch.startsWith("eq.")) {
        const status = statusMatch.replace("eq.", "");
        result = result.filter((c) => c.status === status);
      }

      const searchMatch = url.searchParams.get("title");
      if (searchMatch && searchMatch.startsWith("ilike.")) {
        const term = searchMatch.replace("ilike.", "").replaceAll("%", "").toLowerCase();
        result = result.filter((c) => c.title.toLowerCase().includes(term));
      }

      const categoryMatch = url.searchParams.get("category");
      if (categoryMatch && categoryMatch.startsWith("eq.")) {
        const cat = categoryMatch.replace("eq.", "");
        result = result.filter((c) => c.category === cat);
      }

      const levelMatch = url.searchParams.get("level");
      if (levelMatch && levelMatch.startsWith("eq.")) {
        const lvl = levelMatch.replace("eq.", "");
        result = result.filter((c) => c.level === lvl);
      }

      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(
          result.map((c) => ({
            ...c,
            instructor: { id: c.instructor_id, full_name: "Dr. Ada Lovelace", avatar_url: null },
          }))
        ),
      });
    }

    return route.continue();
  });

  // Lessons endpoint
  await page.route("**/rest/v1/lessons*", async (route) => {
    const url = new URL(route.request().url());
    const idMatch = url.searchParams.get("id");

    if (idMatch && idMatch.startsWith("eq.")) {
      const id = idMatch.replace("eq.", "");
      const lesson = db.lessons.find((l) => l.id === id);
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(lesson || null),
      });
    }

    const courseIdMatch = url.searchParams.get("course_id");
    if (courseIdMatch && courseIdMatch.startsWith("eq.")) {
      const courseId = courseIdMatch.replace("eq.", "");
      const courseLessons = db.lessons.filter((l) => l.course_id === courseId);
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(courseLessons),
      });
    }

    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(db.lessons),
    });
  });

  // Enrollments endpoint
  await page.route("**/rest/v1/enrollments*", async (route) => {
    const request = route.request();
    const method = request.method();
    const url = new URL(request.url());

    if (method === "GET") {
      const learnerMatch = url.searchParams.get("learner_id");
      const courseMatch = url.searchParams.get("course_id");

      // Check single enrollment
      if (learnerMatch && courseMatch) {
        const learnerId = learnerMatch.replace("eq.", "");
        const courseId = courseMatch.replace("eq.", "");
        const enr = db.enrollments.find(
          (e) => e.learner_id === learnerId && e.course_id === courseId
        );
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(enr || null),
        });
      }

      // Check learner's enrollments list
      if (learnerMatch) {
        const learnerId = learnerMatch.replace("eq.", "");
        const list = db.enrollments
          .filter((e) => e.learner_id === learnerId)
          .map((enr) => {
            const course = db.courses.find((c) => c.id === enr.course_id);
            const courseLessons = db.lessons.filter((l) => l.course_id === enr.course_id);
            return {
              ...enr,
              course: course ? { ...course, lessons: courseLessons } : null,
            };
          });

        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(list),
        });
      }

      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(db.enrollments),
      });
    }

    if (method === "POST") {
      const payload = JSON.parse(request.postData() || "{}");
      const newEnrollment = {
        id: `enr-${Date.now()}`,
        learner_id: payload.learner_id || "test-learner-id",
        course_id: payload.course_id,
        enrolled_at: new Date().toISOString(),
        last_viewed_lesson_id: null,
      };
      db.enrollments.push(newEnrollment);
      return route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify(newEnrollment),
      });
    }

    if (method === "PATCH") {
      const payload = JSON.parse(request.postData() || "{}");
      const idMatch = url.searchParams.get("id");
      const id = idMatch?.replace("eq.", "");
      const enr = db.enrollments.find((e) => e.id === id);
      if (enr) {
        Object.assign(enr, payload);
      }
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(enr || payload),
      });
    }

    return route.continue();
  });

  // Lesson Progress endpoint
  await page.route("**/rest/v1/lesson_progress*", async (route) => {
    const request = route.request();
    const method = request.method();
    const url = new URL(request.url());

    if (method === "GET") {
      const learnerMatch = url.searchParams.get("learner_id");
      const lessonMatch = url.searchParams.get("lesson_id");

      // Handle IN query for course lesson progress: lesson_id=in.(...)
      if (learnerMatch && lessonMatch && lessonMatch.startsWith("in.")) {
        const learnerId = learnerMatch.replace("eq.", "");
        const rawIds = lessonMatch.replace("in.(", "").replace(")", "");
        const ids = rawIds.split(",");
        const list = db.lesson_progress.filter(
          (p) => p.learner_id === learnerId && ids.includes(p.lesson_id)
        );
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(list),
        });
      }

      // Handle single lesson progress query: lesson_id=eq....
      if (learnerMatch && lessonMatch && lessonMatch.startsWith("eq.")) {
        const learnerId = learnerMatch.replace("eq.", "");
        const lessonId = lessonMatch.replace("eq.", "");
        const progress = db.lesson_progress.find(
          (p) => p.learner_id === learnerId && p.lesson_id === lessonId
        );
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(progress || null),
        });
      }

      if (learnerMatch) {
        const learnerId = learnerMatch.replace("eq.", "");
        const list = db.lesson_progress.filter((p) => p.learner_id === learnerId);
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(list),
        });
      }

      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(db.lesson_progress),
      });
    }

    if (method === "POST") {
      // Upsert: handle both array and object payloads from Supabase PostgREST
      const raw = JSON.parse(request.postData() || "{}");
      const payload = Array.isArray(raw) ? raw[0] : raw;
      let existing = db.lesson_progress.find(
        (p) => p.learner_id === payload.learner_id && p.lesson_id === payload.lesson_id
      );

      if (existing) {
        Object.assign(existing, payload, { updated_at: new Date().toISOString() });
      } else {
        existing = {
          id: `prog-${Date.now()}`,
          learner_id: payload.learner_id || "test-learner-id",
          lesson_id: payload.lesson_id,
          completed_at: payload.completed_at !== undefined ? payload.completed_at : null,
          last_position_seconds: payload.last_position_seconds || 0,
          updated_at: new Date().toISOString(),
        };
        db.lesson_progress.push(existing);
      }

      return route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify(existing),
      });
    }

    return route.continue();
  });

  // Storage private signed URL endpoint
  await page.route("**/storage/v1/object/sign/lesson-media/**", async (route) => {
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        signedURL: "https://educore.test/mock-media/lesson-video.mp4?token=authorized",
        signedUrl: "https://educore.test/mock-media/lesson-video.mp4?token=authorized",
      }),
    });
  });

  // Intercept media asset URL so browser video player doesn't query server or stall
  await page.route("https://educore.test/mock-media/**", async (route) => {
    return route.fulfill({
      status: 200,
      contentType: "video/mp4",
      body: Buffer.from(""),
    });
  });
}

// -----------------------------------------------------------------------------
// Test Suite: Learner Experience End-to-End Workflows
// -----------------------------------------------------------------------------

test.describe("Sprint 15 Stage 3B — Learner Experience E2E Workflows", () => {
  test("Feature 1: Anonymous visitor can view catalog, search by keyword, and see published courses only", async ({
    page,
  }) => {
    const db = createMockDB();
    await setupLearnerMockSupabase(page, db);

    await page.goto("/courses");

    // Check catalog banner and title
    await expect(page.getByRole("heading", { name: /learn with direction/i })).toBeVisible();

    // Published course card is visible
    await expect(page.getByText("Enterprise TypeScript Architecture")).toBeVisible();

    // Unpublished draft course MUST NOT be visible
    await expect(page.getByText("Unpublished Secret Draft Course")).not.toBeVisible();

    // Test search filter
    const searchInput = page.getByPlaceholder(/search published courses/i);
    await searchInput.fill("TypeScript");
    await expect(page.getByText("Enterprise TypeScript Architecture")).toBeVisible();

    // Test search for non-matching term displays empty state
    await searchInput.fill("NonExistentTopic123");
    await expect(page.getByText(/no published courses found/i)).toBeVisible();

    // Reset filters restores listing
    await page.getByRole("button", { name: /reset filters/i }).first().click();
    await expect(page.getByText("Enterprise TypeScript Architecture")).toBeVisible();
  });

  test("Feature 2: Anonymous visitor opening course detail can view curriculum but is prompted to sign in to enroll", async ({
    page,
  }) => {
    const db = createMockDB();
    await setupLearnerMockSupabase(page, db);

    await page.goto("/courses/enterprise-typescript-architecture");

    // Course title, description, and author visible
    await expect(
      page.getByRole("heading", { name: "Enterprise TypeScript Architecture", exact: true })
    ).toBeVisible();
    await expect(page.getByText("Dr. Ada Lovelace")).toBeVisible();

    // Curriculum lessons visible
    await expect(page.getByText("TypeScript Compiler Internals")).toBeVisible();
    await expect(page.getByText("Type-Safe Domain Modeling")).toBeVisible();

    // Enrollment CTA for visitor
    const enrollBtn = page.getByRole("button", { name: /sign in to enroll/i });
    await expect(enrollBtn).toBeVisible();

    // Clicking redirects to login with redirectTo query param
    await enrollBtn.click();
    await expect(page).toHaveURL(/\/login\?redirectTo=/);
  });

  test("Feature 3: Authenticated learner can enroll in course, preventing duplicate enrollment", async ({
    page,
  }) => {
    const db = createMockDB();
    await authenticateLearner(page);
    await setupLearnerMockSupabase(page, db);

    await page.goto("/courses/enterprise-typescript-architecture");

    // Authenticated learner sees "Enroll in Course" button
    const enrollButton = page.getByTestId("enroll-course-button");
    await expect(enrollButton).toBeVisible();

    // Click enroll
    await enrollButton.click();

    // Button transitions to "Continue Learning" and enrolled banner appears
    await expect(page.getByText(/you are actively enrolled/i)).toBeVisible();
    await expect(page.getByRole("button", { name: /continue learning/i })).toBeVisible();

    // Verify record was added to db
    expect(db.enrollments.length).toBe(1);
    expect(db.enrollments[0].course_id).toBe(PUBLISHED_COURSE_ID);
    expect(db.enrollments[0].learner_id).toBe("test-learner-id");
  });

  test("Feature 4: Learner Dashboard displays enrolled courses, progress stats, and continue learning action", async ({
    page,
  }) => {
    const db = createMockDB();
    // Pre-seed an enrollment
    db.enrollments.push({
      id: "enr-existing-1",
      learner_id: "test-learner-id",
      course_id: PUBLISHED_COURSE_ID,
      enrolled_at: new Date().toISOString(),
      last_viewed_lesson_id: LESSON_1_ID,
    });

    await authenticateLearner(page);
    await setupLearnerMockSupabase(page, db);

    await page.goto("/dashboard");

    // Dashboard title with learner name
    await expect(page.getByRole("heading", { name: /welcome back, grace hopper!/i })).toBeVisible();

    // Statistics cards
    await expect(page.getByText("Total active courses")).toBeVisible();

    // Enrolled course card is visible in grid
    await expect(page.getByTestId(`enrolled-course-card-${PUBLISHED_COURSE_ID}`)).toBeVisible();
    await expect(
      page.getByTestId(`enrolled-course-card-${PUBLISHED_COURSE_ID}`).getByText("Enterprise TypeScript Architecture")
    ).toBeVisible();

    // "Continue Learning" / "Resume Lesson" buttons visible
    await expect(page.getByRole("button", { name: /resume lesson/i })).toBeVisible();
  });

  test("Feature 5: Learning workspace displays curriculum, video player, and persists progress completion", async ({
    page,
  }) => {
    test.setTimeout(60000);
    const db = createMockDB();
    // Seed enrollment
    db.enrollments.push({
      id: "enr-existing-1",
      learner_id: "test-learner-id",
      course_id: PUBLISHED_COURSE_ID,
      enrolled_at: new Date().toISOString(),
      last_viewed_lesson_id: null,
    });

    await authenticateLearner(page);
    await setupLearnerMockSupabase(page, db);

    // Open lesson 1
    await page.goto(`/learn/${PUBLISHED_COURSE_ID}/${LESSON_1_ID}`);

    // Workspace loads with lesson title and section
    await expect(page.getByRole("heading", { name: "TypeScript Compiler Internals" })).toBeVisible();

    // Ensure client hydration is complete: signed URL resolved and video element mounted
    await expect(page.locator("video")).toBeVisible({ timeout: 10000 });

    // Mark as complete button
    const completeButton = page.getByTestId("toggle-lesson-complete-button");
    await expect(completeButton).toBeVisible();
    await expect(completeButton).toHaveText(/mark as complete/i);

    // Click mark as complete
    await completeButton.evaluate((btn: HTMLElement) => btn.click());

    // Button updates to "Mark as Incomplete"
    await expect(completeButton).toHaveText(/mark as incomplete/i, { timeout: 15000 });

    // Verify DB progress record was saved
    expect(db.lesson_progress.length).toBe(1);
    expect(db.lesson_progress[0].completed_at).not.toBeNull();

    // Navigation: Next lesson link works
    const nextLink = page.getByRole("link", { name: /next/i });
    await expect(nextLink).toBeVisible();
    await nextLink.click();

    // Next lesson URL loaded
    await expect(page).toHaveURL(new RegExp(`/learn/${PUBLISHED_COURSE_ID}/${LESSON_2_ID}`), { timeout: 10000 });
    await expect(page.getByRole("heading", { name: "Type-Safe Domain Modeling" })).toBeVisible();
  });

  test("Feature 6: Security boundary: non-enrolled user navigating to private lesson gets Enrollment Required", async ({
    page,
  }) => {
    const db = createMockDB();
    // Database has 0 enrollments for learner
    await authenticateLearner(page);
    await setupLearnerMockSupabase(page, db);

    // Attempt to access non-preview lesson directly
    await page.goto(`/learn/${PUBLISHED_COURSE_ID}/${LESSON_2_ID}`);

    // Access blocked: shows enrollment required boundary
    await expect(page.getByRole("heading", { name: /enrollment required/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /view course & enroll/i })).toBeVisible();
  });

  test("Feature 7: Security boundary: anonymous visitor navigating to /learn route is redirected to /login", async ({
    page,
  }) => {
    const db = createMockDB();
    await setupLearnerMockSupabase(page, db);

    await page.goto(`/learn/${PUBLISHED_COURSE_ID}/${LESSON_1_ID}`);
    await expect(page).toHaveURL(/\/login\?redirectTo=/);
  });
});
