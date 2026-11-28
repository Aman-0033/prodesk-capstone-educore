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
  enrollments: Array<{
    id: string;
    learner_id: string;
    course_id: string;
    enrolled_at: string;
    last_viewed_lesson_id: string | null;
  }>;
  progress: Array<{
    id: string;
    learner_id: string;
    lesson_id: string;
    completed_at: string | null;
    last_position_seconds: number;
    updated_at: string;
  }>;
}

const INSTRUCTOR_ID = "test-instructor-id";
const LEARNER_ID = "test-learner-id";
const COURSE_1_ID = "c1000000-0000-0000-0000-000000000001";
const COURSE_2_ID = "c2000000-0000-0000-0000-000000000002";
const LESSON_1_ID = "l1000000-0000-0000-0000-000000000001";
const LESSON_2_ID = "l2000000-0000-0000-0000-000000000002";
const LESSON_3_ID = "l3000000-0000-0000-0000-000000000003";

function createInitialAnalyticsDB(): MockDB {
  const now = new Date();
  const twoDaysAgo = new Date(now.getTime() - 2 * 86400000).toISOString();
  const tenDaysAgo = new Date(now.getTime() - 10 * 86400000).toISOString();

  return {
    courses: [
      {
        id: COURSE_1_ID,
        instructor_id: INSTRUCTOR_ID,
        title: "Microservices with Next.js",
        slug: "microservices-nextjs",
        description: "Production architectural blueprints.",
        category: "Backend Engineering",
        level: "advanced",
        cover_image_path: null,
        estimated_duration_minutes: 120,
        status: "published",
        created_at: tenDaysAgo,
        updated_at: twoDaysAgo,
      },
      {
        id: COURSE_2_ID,
        instructor_id: INSTRUCTOR_ID,
        title: "Docker Container Patterns",
        slug: "docker-container-patterns",
        description: "Container deployment workflows.",
        category: "DevOps & Cloud",
        level: "intermediate",
        cover_image_path: null,
        estimated_duration_minutes: 60,
        status: "draft",
        created_at: tenDaysAgo,
        updated_at: twoDaysAgo,
      },
    ],
    lessons: [
      {
        id: LESSON_1_ID,
        course_id: COURSE_1_ID,
        title: "Domain Decomposition",
        description: "Breaking up monoliths.",
        section_title: "Architecture",
        position: 0,
        duration_seconds: 300,
        media_path: null,
        preview_available: true,
        created_at: tenDaysAgo,
        updated_at: twoDaysAgo,
      },
      {
        id: LESSON_2_ID,
        course_id: COURSE_1_ID,
        title: "Event Sourcing",
        description: "Event-driven state management.",
        section_title: "Architecture",
        position: 1,
        duration_seconds: 400,
        media_path: null,
        preview_available: false,
        created_at: tenDaysAgo,
        updated_at: twoDaysAgo,
      },
      {
        id: LESSON_3_ID,
        course_id: COURSE_2_ID,
        title: "Dockerfile Essentials",
        description: "Multi-stage builds.",
        section_title: "Containers",
        position: 0,
        duration_seconds: 300,
        media_path: null,
        preview_available: false,
        created_at: tenDaysAgo,
        updated_at: twoDaysAgo,
      },
    ],
    enrollments: [
      {
        id: "enr_1",
        learner_id: LEARNER_ID,
        course_id: COURSE_1_ID,
        enrolled_at: twoDaysAgo,
        last_viewed_lesson_id: LESSON_1_ID,
      },
    ],
    progress: [
      {
        id: "prg_1",
        learner_id: LEARNER_ID,
        lesson_id: LESSON_1_ID,
        completed_at: twoDaysAgo,
        last_position_seconds: 300,
        updated_at: twoDaysAgo,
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
      id: INSTRUCTOR_ID,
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
          id: INSTRUCTOR_ID,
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
      id: LEARNER_ID,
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
          id: LEARNER_ID,
          name: "Alan Turing",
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

async function setupAnalyticsMockRoutes(page: Page, db: MockDB) {
  // Auth endpoints
  await page.route("**/auth/v1/user*", async (route) => {
    const cookies = await page.context().cookies();
    const roleCookie = cookies.find((c) => c.name === "educore-test-role")?.value;
    const isInstructor = roleCookie === "instructor";
    const userId = isInstructor ? INSTRUCTOR_ID : LEARNER_ID;
    const userEmail = isInstructor ? "ada@educore.test" : "learner@educore.test";
    const userName = isInstructor ? "Dr. Ada Lovelace" : "Alan Turing";

    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        id: userId,
        aud: "authenticated",
        role: "authenticated",
        email: userEmail,
        user_metadata: { full_name: userName },
      }),
    });
  });

  // Profiles endpoint
  await page.route("**/rest/v1/profiles*", async (route) => {
    const cookies = await page.context().cookies();
    const roleCookie = cookies.find((c) => c.name === "educore-test-role")?.value || "learner";
    const isInstructor = roleCookie === "instructor";
    const userId = isInstructor ? INSTRUCTOR_ID : LEARNER_ID;

    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify([
        {
          id: userId,
          full_name: isInstructor ? "Dr. Ada Lovelace" : "Alan Turing",
          role: roleCookie,
          avatar_url: null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      ]),
    });
  });

  // Courses endpoint
  await page.route("**/rest/v1/courses*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const instructorIdFilter = url.searchParams.get("instructor_id");

    let coursesToReturn = db.courses;
    if (instructorIdFilter && instructorIdFilter.startsWith("eq.")) {
      const instId = instructorIdFilter.replace("eq.", "");
      coursesToReturn = db.courses.filter((c) => c.instructor_id === instId);
    }

    const coursesWithRelations = coursesToReturn.map((c) => {
      const courseLessons = db.lessons
        .filter((l) => l.course_id === c.id)
        .sort((a, b) => a.position - b.position);

      return {
        ...c,
        instructor: { id: c.instructor_id, full_name: "Dr. Ada Lovelace", avatar_url: null },
        lessons: courseLessons,
      };
    });

    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(coursesWithRelations),
    });
  });

  // Lessons endpoint
  await page.route("**/rest/v1/lessons*", async (route) => {
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(db.lessons),
    });
  });

  // Enrollments endpoint
  await page.route("**/rest/v1/enrollments*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const learnerIdMatch = url.searchParams.get("learner_id");

    let enrs = db.enrollments;
    if (learnerIdMatch && learnerIdMatch.startsWith("eq.")) {
      const lid = learnerIdMatch.replace("eq.", "");
      enrs = db.enrollments.filter((e) => e.learner_id === lid);
    }

    const enrsWithCourse = enrs.map((e) => {
      const course = db.courses.find((c) => c.id === e.course_id);
      const lessons = db.lessons.filter((l) => l.course_id === e.course_id);
      return {
        ...e,
        course: course ? { ...course, lessons } : null,
      };
    });

    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(enrsWithCourse),
    });
  });

  // Lesson Progress endpoint
  await page.route("**/rest/v1/lesson_progress*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const learnerIdMatch = url.searchParams.get("learner_id");

    let progressList = db.progress;
    if (learnerIdMatch && learnerIdMatch.startsWith("eq.")) {
      const lid = learnerIdMatch.replace("eq.", "");
      progressList = db.progress.filter((p) => p.learner_id === lid);
    }

    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(progressList),
    });
  });
}

test.describe("Sprint 15 Stage 4 — Analytics and Reporting E2E Workflows", () => {
  test("Feature 1: Anonymous visitor navigating to /instructor/analytics is redirected to /login", async ({ page }) => {
    await page.goto("/instructor/analytics");
    await expect(page).toHaveURL(/\/login\?redirectTo=%2Finstructor%2Fanalytics/);
  });

  test("Feature 2: Authenticated learner navigating to /instructor/analytics is redirected to /dashboard", async ({ page }) => {
    const db = createInitialAnalyticsDB();
    await authenticateLearner(page);
    await setupAnalyticsMockRoutes(page, db);

    await page.goto("/instructor/analytics");
    await expect(page).toHaveURL(/\/dashboard/);
  });

  test("Feature 3: Authenticated instructor sees summary KPI cards and performance table", async ({ page }) => {
    const db = createInitialAnalyticsDB();
    await authenticateInstructor(page);
    await setupAnalyticsMockRoutes(page, db);

    await page.goto("/instructor/analytics");

    // Check header and title
    await expect(page.getByRole("heading", { name: "Course & Learner Analytics" })).toBeVisible();

    // Summary cards
    await expect(page.getByTestId("kpi-total-courses")).toHaveText("2");
    await expect(page.getByTestId("kpi-published-courses")).toHaveText("1");
    await expect(page.getByTestId("kpi-draft-courses")).toHaveText("1");
    await expect(page.getByTestId("kpi-total-enrollments")).toHaveText("1");
    await expect(page.getByTestId("kpi-completed-lessons")).toHaveText("1");

    // Performance breakdown table
    await expect(page.getByText("Microservices with Next.js")).toBeVisible();
    await expect(page.getByText("Docker Container Patterns")).toBeVisible();
  });

  test("Feature 4: Instructor can switch date filters (7d, 30d, 90d, all)", async ({ page }) => {
    const db = createInitialAnalyticsDB();
    await authenticateInstructor(page);
    await setupAnalyticsMockRoutes(page, db);

    await page.goto("/instructor/analytics");

    // Click Last 7 Days filter
    await page.getByTestId("filter-7d").click();
    await expect(page.getByTestId("filter-7d")).toHaveClass(/bg-white|dark:bg-gray-700/);

    // Click Last 90 Days filter
    await page.getByTestId("filter-90d").click();
    await expect(page.getByTestId("filter-90d")).toHaveClass(/bg-white|dark:bg-gray-700/);

    // Click All History filter
    await page.getByTestId("filter-all").click();
    await expect(page.getByTestId("filter-all")).toHaveClass(/bg-white|dark:bg-gray-700/);
  });

  test("Feature 5: Instructor with zero courses sees empty analytics state with create CTA", async ({ page }) => {
    const emptyDB: MockDB = {
      courses: [],
      lessons: [],
      enrollments: [],
      progress: [],
    };
    await authenticateInstructor(page);
    await setupAnalyticsMockRoutes(page, emptyDB);

    await page.goto("/instructor/analytics");

    await expect(page.getByText("No Courses Authored Yet")).toBeVisible();
    await expect(page.getByRole("link", { name: /create first course/i })).toBeVisible();
  });

  test("Feature 6: Learner Dashboard renders Progress Analytics section with real metrics and activity", async ({ page }) => {
    const db = createInitialAnalyticsDB();
    await authenticateLearner(page);
    await setupAnalyticsMockRoutes(page, db);

    await page.goto("/dashboard");

    // Check that the Progress Analytics section is rendered
    const analyticsSection = page.getByTestId("learner-progress-analytics-section");
    await expect(analyticsSection).toBeVisible();

    // Check learner KPI cards
    await expect(page.getByTestId("learner-kpi-enrolled")).toHaveText("1");
    await expect(page.getByTestId("learner-kpi-completed-lessons")).toHaveText("1");
    await expect(page.getByTestId("learner-kpi-remaining-lessons")).toHaveText("1");
    await expect(page.getByTestId("learner-kpi-overall-percentage")).toHaveText("50%");

    // Check recent activity item
    await expect(page.getByText("Domain Decomposition")).toBeVisible();
  });
});
