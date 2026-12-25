import { test, expect, Page } from "@playwright/test";

const PUBLISHED_COURSE_ID = "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11";
const LESSON_1_ID = "b0eebc99-9c0b-4ef8-bb6d-6bb9bd380b11";

function setupMockDatabase() {
  return {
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
    ],
    lessons: [
      {
        id: LESSON_1_ID,
        course_id: PUBLISHED_COURSE_ID,
        title: "TypeScript Compiler Internals",
        description: "Understanding AST parsing, type checking phases, and emitter pipelines in enterprise compilers.",
        section_title: "Core Architecture",
        position: 0,
        duration_seconds: 600,
        media_path: null,
        preview_available: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    ],
    enrollments: [
      {
        id: "enr-1",
        learner_id: "test-learner-id",
        course_id: PUBLISHED_COURSE_ID,
        enrolled_at: new Date().toISOString(),
        last_viewed_lesson_id: LESSON_1_ID,
      },
    ],
    lesson_progress: [] as Array<{
      id: string;
      learner_id: string;
      lesson_id: string;
      completed_at: string | null;
      last_position_seconds: number;
      updated_at: string;
    }>,
  };
}

async function setupMockRoutes(page: Page, db: ReturnType<typeof setupMockDatabase>) {
  // Profiles endpoint
  await page.route("**/rest/v1/profiles*", async (route) => {
    const cookies = await page.context().cookies();
    const roleCookie = cookies.find((c) => c.name === "educore-test-role")?.value;
    const isInstructor = roleCookie === "instructor";
    const profile = isInstructor
      ? {
          id: "instructor-1",
          full_name: "Dr. Ada Lovelace",
          role: "instructor",
          avatar_url: null,
        }
      : {
          id: "test-learner-id",
          full_name: "Grace Hopper",
          role: "learner",
          avatar_url: null,
        };

    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(profile),
    });
  });

  // Courses endpoint
  await page.route("**/rest/v1/courses*", async (route) => {
    const url = new URL(route.request().url());
    const idMatch = url.searchParams.get("id");
    const slugMatch = url.searchParams.get("slug");
    const instructorMatch = url.searchParams.get("instructor_id");

    if (instructorMatch && instructorMatch.startsWith("eq.")) {
      const instId = instructorMatch.replace("eq.", "");
      const coursesForInstructor = db.courses.filter((c) => c.instructor_id === instId);
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(
          coursesForInstructor.map((c) => ({
            ...c,
            lessons: db.lessons.filter((l) => l.course_id === c.id),
          }))
        ),
      });
    }

    if (idMatch && idMatch.startsWith("eq.")) {
      const id = idMatch.replace("eq.", "");
      const course = db.courses.find((c) => c.id === id);
      const courseLessons = db.lessons.filter((l) => l.course_id === id);
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ...course,
          instructor: { id: "instructor-1", full_name: "Dr. Ada Lovelace", avatar_url: null },
          lessons: courseLessons,
        }),
      });
    }

    if (slugMatch && slugMatch.startsWith("eq.")) {
      const slug = slugMatch.replace("eq.", "");
      const course = db.courses.find((c) => c.slug === slug);
      const courseLessons = db.lessons.filter((l) => l.course_id === course?.id);
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ...course,
          instructor: { id: "instructor-1", full_name: "Dr. Ada Lovelace", avatar_url: null },
          lessons: courseLessons,
        }),
      });
    }

    const searchMatch = url.searchParams.get("title");
    let result = db.courses;
    if (searchMatch && searchMatch.startsWith("ilike.")) {
      const term = searchMatch.replace("ilike.", "").replaceAll("%", "").toLowerCase();
      result = result.filter((c) => c.title.toLowerCase().includes(term));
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
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(db.lessons),
    });
  });

  // Enrollments endpoint
  await page.route("**/rest/v1/enrollments*", async (route) => {
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(
        db.enrollments.map((enr) => ({
          ...enr,
          course: {
            ...db.courses[0],
            lessons: db.lessons,
          },
        }))
      ),
    });
  });

  // Lesson progress endpoint
  await page.route("**/rest/v1/lesson_progress*", async (route) => {
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(db.lesson_progress),
    });
  });
}

async function loginAsLearner(page: Page) {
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
  ]);
}

async function loginAsInstructor(page: Page) {
  await page.context().addCookies([
    {
      name: "educore-test-auth",
      value: encodeURIComponent(
        JSON.stringify({
          id: "instructor-1",
          name: "Dr. Ada Lovelace",
          email: "instructor@educore.test",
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
  ]);
}

test.describe("Sprint 16: Mobile Hamburger Navigation (P0)", () => {
  test("Mobile hamburger menu opens, closes, traps focus/escape, and closes on link selection", async ({
    page,
  }) => {
    // Standard mobile viewport (393px - iPhone 14 Pro)
    await page.setViewportSize({ width: 393, height: 852 });

    const db = setupMockDatabase();
    await setupMockRoutes(page, db);

    await page.goto("/courses");
    await page.waitForLoadState("networkidle");

    // Hamburger button must be visible at mobile breakpoint
    const menuButton = page.locator('[data-testid="main-mobile-menu-button"]');
    await expect(menuButton).toBeVisible();
    await expect(menuButton).toHaveAttribute("aria-expanded", "false");

    // Click to open menu
    await menuButton.click();
    await expect(menuButton).toHaveAttribute("aria-expanded", "true");

    const mobileMenu = page.locator('[data-testid="main-mobile-menu"]');
    await expect(mobileMenu).toBeVisible();

    // Verify unauthenticated links (Catalog, Sign In, Create Account)
    await expect(mobileMenu.getByRole("link", { name: "Catalog" })).toBeVisible();
    await expect(mobileMenu.getByRole("link", { name: "Sign In" })).toBeVisible();

    // Test Escape key closes menu
    await page.keyboard.press("Escape");
    await expect(mobileMenu).toBeHidden();
    await expect(menuButton).toHaveAttribute("aria-expanded", "false");

    // Test clicking navigation link closes menu
    await menuButton.click();
    await expect(mobileMenu).toBeVisible();
    const catalogLink = mobileMenu.getByRole("link", { name: "Catalog" });
    await catalogLink.click();
    await expect(mobileMenu).toBeHidden();
  });

  test("Authenticated learner sees Dashboard link, identity info, and Sign out in mobile menu", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 });

    const db = setupMockDatabase();
    await setupMockRoutes(page, db);
    await loginAsLearner(page);

    await page.goto("/dashboard");
    await page.waitForLoadState("networkidle");

    const menuButton = page.locator('[data-testid="main-mobile-menu-button"]');
    await expect(menuButton).toBeVisible();
    await menuButton.click();

    const mobileMenu = page.locator('[data-testid="main-mobile-menu"]');
    await expect(mobileMenu).toBeVisible();

    // Verify authenticated user details
    await expect(mobileMenu.getByText("Grace Hopper")).toBeVisible();
    await expect(mobileMenu.getByRole("link", { name: "Dashboard" })).toBeVisible();
    await expect(page.locator('[data-testid="mobile-sign-out-button"]')).toBeVisible();

    // Close with button
    await menuButton.click();
    await expect(mobileMenu).toBeHidden();
  });

  test("Instructor Studio has functioning mobile hamburger navigation", async ({ page }) => {
    await page.setViewportSize({ width: 393, height: 852 });

    const db = setupMockDatabase();
    await setupMockRoutes(page, db);
    await loginAsInstructor(page);

    await page.goto("/instructor");
    await page.waitForLoadState("networkidle");

    const instructorMenuButton = page.locator('[data-testid="instructor-mobile-menu-button"]');
    await expect(instructorMenuButton).toBeVisible();

    await instructorMenuButton.click();
    const instructorMenu = page.locator('[data-testid="instructor-mobile-menu"]');
    await expect(instructorMenu).toBeVisible();

    await expect(instructorMenu.getByRole("link", { name: "Studio Overview" })).toBeVisible();
    await expect(instructorMenu.getByRole("link", { name: "Courses" })).toBeVisible();
    await expect(instructorMenu.getByRole("link", { name: "Analytics" })).toBeVisible();
    await expect(instructorMenu.getByRole("link", { name: "New Course" })).toBeVisible();
    await expect(page.locator('[data-testid="instructor-mobile-sign-out-button"]')).toBeVisible();

    // Escape closes menu
    await page.keyboard.press("Escape");
    await expect(instructorMenu).toBeHidden();
  });
});

test.describe("Sprint 16: Responsive Viewports & Layout Audit (P0)", () => {
  const auditViewports = [
    { name: "Small mobile (320px)", width: 320, height: 568 },
    { name: "Standard mobile (360px)", width: 360, height: 640 },
    { name: "iPhone 14 Pro (393px)", width: 393, height: 852 },
    { name: "Large mobile (430px)", width: 430, height: 932 },
    { name: "Tablet (768px)", width: 768, height: 1024 },
    { name: "Desktop (1440px)", width: 1440, height: 900 },
  ];

  for (const vp of auditViewports) {
    test(`Course Catalog has no horizontal overflow at ${vp.name}`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });

      const db = setupMockDatabase();
      await setupMockRoutes(page, db);

      await page.goto("/courses");
      await page.waitForLoadState("networkidle");

      // Verify no horizontal document overflow
      const isOverflown = await page.evaluate(() => {
        return document.documentElement.scrollWidth > window.innerWidth;
      });
      expect(isOverflown).toBe(false);

      // Verify grid rendered cleanly
      const grid = page.locator('[data-testid="course-catalog-grid"]');
      await expect(grid).toBeVisible();
    });
  }

  test("Learner Dashboard displays cleanly without horizontal overflow at 320px", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });

    const db = setupMockDatabase();
    await setupMockRoutes(page, db);
    await loginAsLearner(page);

    await page.goto("/dashboard");
    await page.waitForLoadState("networkidle");

    const isOverflown = await page.evaluate(() => {
      return document.documentElement.scrollWidth > window.innerWidth;
    });
    expect(isOverflown).toBe(false);
  });
});

test.describe("Sprint 16: 1024px Viewport Coverage & Responsive Audit (P0)", () => {
  test("Course Catalog renders cleanly without horizontal overflow at 1024px", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });

    const db = setupMockDatabase();
    await setupMockRoutes(page, db);

    await page.goto("/courses");
    await page.waitForLoadState("networkidle");

    const isOverflown = await page.evaluate(() => {
      return document.documentElement.scrollWidth > window.innerWidth;
    });
    expect(isOverflown).toBe(false);

    const grid = page.locator('[data-testid="course-catalog-grid"]');
    await expect(grid).toBeVisible();
  });

  test("Learning Workspace renders cleanly without horizontal overflow at 1024px", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });

    const db = setupMockDatabase();
    await setupMockRoutes(page, db);
    await loginAsLearner(page);

    await page.goto(`/learn/${PUBLISHED_COURSE_ID}/${LESSON_1_ID}`);
    await page.waitForLoadState("networkidle");

    const isOverflown = await page.evaluate(() => {
      return document.documentElement.scrollWidth > window.innerWidth;
    });
    expect(isOverflown).toBe(false);

    await expect(page.locator("h1")).toBeVisible();
    await expect(page.locator('[data-testid="curriculum-sidebar"]')).toBeVisible();
  });

  test("Curriculum sidebar transitions cleanly at 1024px boundary without horizontal overflow", async ({ page }) => {
    const db = setupMockDatabase();
    await setupMockRoutes(page, db);
    await loginAsLearner(page);

    // 1. At 1024px (desktop lg breakpoint): sidebar visible, mobile menu toggle hidden
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto(`/learn/${PUBLISHED_COURSE_ID}/${LESSON_1_ID}`);
    await page.waitForLoadState("networkidle");

    const sidebar = page.locator('[data-testid="curriculum-sidebar"]');
    const toggleButton = page.locator('[data-testid="curriculum-toggle-button"]');

    await expect(sidebar).toBeVisible();
    await expect(toggleButton).toBeHidden();

    let isOverflown = await page.evaluate(() => {
      return document.documentElement.scrollWidth > window.innerWidth;
    });
    expect(isOverflown).toBe(false);

    // 2. Transition below 1024px (1023px tablet/mobile breakpoint): sidebar hidden, toggle button visible
    await page.setViewportSize({ width: 1023, height: 768 });
    await expect(sidebar).toBeHidden();
    await expect(toggleButton).toBeVisible();

    isOverflown = await page.evaluate(() => {
      return document.documentElement.scrollWidth > window.innerWidth;
    });
    expect(isOverflown).toBe(false);

    // 3. Open mobile drawer and verify no overflow
    await toggleButton.click();
    isOverflown = await page.evaluate(() => {
      return document.documentElement.scrollWidth > window.innerWidth;
    });
    expect(isOverflown).toBe(false);
  });

  test("Analytics Dashboard displays without horizontal overflow at 1024px", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });

    const db = setupMockDatabase();
    await setupMockRoutes(page, db);

    // 1. Learner Analytics on /dashboard
    await loginAsLearner(page);
    await page.goto("/dashboard");
    await page.waitForLoadState("networkidle");

    let isOverflown = await page.evaluate(() => {
      return document.documentElement.scrollWidth > window.innerWidth;
    });
    expect(isOverflown).toBe(false);

    // 2. Instructor Analytics on /instructor/analytics
    await loginAsInstructor(page);
    await page.goto("/instructor/analytics");
    await page.waitForLoadState("networkidle");

    isOverflown = await page.evaluate(() => {
      return document.documentElement.scrollWidth > window.innerWidth;
    });
    expect(isOverflown).toBe(false);
  });
});

test.describe("Sprint 16: Branded Empty States (P2)", () => {
  test("Course Catalog displays branded empty state when search finds no matches", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });

    const db = setupMockDatabase();
    await setupMockRoutes(page, db);

    await page.goto("/courses");
    await page.waitForLoadState("networkidle");

    const searchInput = page.getByPlaceholder("Search published courses by title...");
    await searchInput.fill("NonExistentCourseXYZ123");

    // Wait for debounce and empty state
    await expect(page.getByText("No courses match your search. Try adjusting your filters.")).toBeVisible();
  });

  test("Learner Dashboard displays branded empty state when learner has zero enrollments", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1024, height: 768 });

    const db = setupMockDatabase();
    db.enrollments = []; // 0 enrollments
    await setupMockRoutes(page, db);
    await loginAsLearner(page);

    await page.goto("/dashboard");
    await page.waitForLoadState("networkidle");

    await expect(page.getByText("You're not enrolled in any courses yet. Explore the course catalog.")).toBeVisible();
  });
});

test.describe("Sprint 16: AI Injection — Practice Quiz Generator (P1)", () => {
  test("Learning Workspace displays Generate Practice Quiz button and interactive quiz flow", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1024, height: 768 });

    const db = setupMockDatabase();
    await setupMockRoutes(page, db);
    await loginAsLearner(page);

    // Mock Next.js Server Action response for Practice Quiz generation
    await page.route("**/learn/**", async (route) => {
      const request = route.request();
      // If this is a Server Action POST
      if (request.method() === "POST" && request.headers()["next-action"]) {
        const mockQuiz = {
          success: true,
          data: {
            questions: [
              {
                question: "What is AST parsing in modern compiler pipelines?",
                options: [
                  "Converting source tokens into an Abstract Syntax Tree",
                  "Executing machine code directly in memory",
                  "Formatting CSS stylesheet rules",
                  "Compressing video streams for transport",
                ],
                correctAnswerIndex: 0,
                explanation: "Parsing transforms lexer tokens into a syntax tree representing program semantics.",
              },
              {
                question: "Which phase follows syntax analysis in standard compilers?",
                options: [
                  "Type checking and semantic analysis",
                  "Garbage collection",
                  "HTML layout calculation",
                  "Network transmission",
                ],
                correctAnswerIndex: 0,
                explanation: "Semantic analysis verifies types and symbols after the AST is built.",
              },
              {
                question: "What is the role of an emitter in compiler architecture?",
                options: [
                  "Emitting transformed target code or bytecode from validated AST",
                  "Managing browser session cookies",
                  "Handling HTTP route redirection",
                  "Encrypting user passwords",
                ],
                correctAnswerIndex: 0,
                explanation: "The emitter writes out JavaScript, bytecode, or machine instructions.",
              },
              {
                question: "Why does TypeScript perform static type verification?",
                options: [
                  "To catch errors at build-time before runtime execution",
                  "To increase JavaScript bundle file size",
                  "To replace backend databases",
                  "To disable CSS media queries",
                ],
                correctAnswerIndex: 0,
                explanation: "Static typing catches syntax and semantic mismatches before production runtime.",
              },
              {
                question: "Where are compiler diagnostics reported in development workflows?",
                options: [
                  "During terminal typecheck and IDE language server inspection",
                  "Exclusively in production database logs",
                  "Only inside end-user browser alerts",
                  "In the operating system kernel log",
                ],
                correctAnswerIndex: 0,
                explanation: "Language servers and tsc report diagnostics directly in the developer terminal and IDE.",
              },
            ],
          },
        };

        return route.fulfill({
          status: 200,
          contentType: "text/x-component",
          body: `0:{"a":${JSON.stringify(mockQuiz)}}\n`,
        });
      }
      return route.continue();
    });

    await page.goto(`/learn/${PUBLISHED_COURSE_ID}/${LESSON_1_ID}`);
    await page.waitForLoadState("networkidle");

    // 1. Verify Generate Practice Quiz button exists
    const generateBtn = page.locator('[data-testid="generate-quiz-button"]');
    await expect(generateBtn).toBeVisible();

    // 2. Verify empty state banner before generation
    const emptyState = page.locator('[data-testid="quiz-empty-state"]');
    await expect(emptyState).toBeVisible();
    await expect(emptyState.getByText("Generate a practice quiz to test your understanding of this lesson.")).toBeVisible();

    // 3. Click Generate Practice Quiz
    await generateBtn.click();

    // 4. Verify 5 questions render in interactive container
    const quizContainer = page.locator('[data-testid="quiz-interactive-container"]');
    await expect(quizContainer).toBeVisible({ timeout: 10000 });

    for (let i = 0; i < 5; i++) {
      await expect(page.locator(`[data-testid="quiz-question-${i}"]`)).toBeVisible();
    }

    // 5. Select answers for all 5 questions
    for (let i = 0; i < 5; i++) {
      const optionBtn = page.locator(`[data-testid="question-${i}-option-0"]`);
      await optionBtn.click();
    }

    // 6. Submit Quiz
    const submitBtn = page.locator('[data-testid="submit-quiz-button"]');
    await expect(submitBtn).toBeEnabled();
    await submitBtn.click();

    // 7. Verify Score Banner and explanations
    const scoreBanner = page.locator('[data-testid="quiz-score-banner"]');
    await expect(scoreBanner).toBeVisible();
    await expect(scoreBanner.getByText("Score: 5 of 5 (100%)")).toBeVisible();

    // 8. Verify Retry button is available
    const retryBtn = page.locator('[data-testid="retry-quiz-button"]');
    await expect(retryBtn).toBeVisible();
    await retryBtn.click();

    // Once retried, submit button reappears
    await expect(page.locator('[data-testid="submit-quiz-button"]')).toBeVisible();
  });
});

