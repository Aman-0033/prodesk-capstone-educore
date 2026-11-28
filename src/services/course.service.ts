import { createClient } from "../lib/supabase/client";
import type {
  AppSupabaseClient,
  Course,
  CourseDetailView,
  CourseWithInstructor,
} from "../types/database";
import type { CourseCatalogFilters } from "../lib/query-keys";
import {
  createCourseSchema,
  updateCourseSchema,
  type CreateCourseInput,
  type UpdateCourseInput,
} from "../lib/validation/course";
import { deleteCourseCover } from "./storage.service";

function getClient(client?: AppSupabaseClient): AppSupabaseClient {
  return client || createClient();
}

function slugifyTitle(title: string): string {
  const base = title
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const suffix = Math.random().toString(36).substring(2, 7);
  return `${base || "course"}-${suffix}`;
}

export async function getCatalogCourses(
  filters?: CourseCatalogFilters,
  client?: AppSupabaseClient
): Promise<CourseWithInstructor[]> {
  const supabase = getClient(client);

  let query = supabase
    .from("courses")
    .select(
      `
      id,
      instructor_id,
      title,
      slug,
      description,
      category,
      level,
      cover_image_path,
      estimated_duration_minutes,
      status,
      created_at,
      updated_at,
      instructor:profiles!courses_instructor_id_fkey (
        id,
        full_name,
        avatar_url
      )
    `
    )
    .eq("status", "published");

  if (filters?.category) {
    query = query.eq("category", filters.category);
  }

  if (filters?.level) {
    query = query.eq("level", filters.level);
  }

  if (filters?.search) {
    query = query.ilike("title", `%${filters.search}%`);
  }

  query = query.order("created_at", { ascending: false });

  const { data, error } = await query;

  if (error) {
    throw new Error(`Failed to fetch catalog courses: ${error.message} (${error.code})`);
  }

  const rawList = (data as unknown as Array<{ instructor: unknown }>) || [];
  return rawList.map((item) => ({
    ...item,
    instructor: Array.isArray(item.instructor) ? item.instructor[0] : item.instructor,
  })) as CourseWithInstructor[];
}

export async function getCourseDetail(
  slugOrId: string,
  client?: AppSupabaseClient
): Promise<CourseDetailView | null> {
  if (!slugOrId) {
    throw new Error("Course slug or ID is required");
  }

  const supabase = getClient(client);
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(slugOrId);

  let query = supabase
    .from("courses")
    .select(
      `
      id,
      instructor_id,
      title,
      slug,
      description,
      category,
      level,
      cover_image_path,
      estimated_duration_minutes,
      status,
      created_at,
      updated_at,
      instructor:profiles!courses_instructor_id_fkey (
        id,
        full_name,
        avatar_url
      ),
      lessons (
        id,
        course_id,
        title,
        description,
        section_title,
        position,
        duration_seconds,
        media_path,
        preview_available,
        created_at,
        updated_at
      )
    `
    );

  if (isUuid) {
    query = query.eq("id", slugOrId);
  } else {
    query = query.eq("slug", slugOrId);
  }

  const { data, error } = await query.maybeSingle();

  if (error) {
    throw new Error(`Failed to fetch course detail: ${error.message} (${error.code})`);
  }

  if (!data) return null;

  const rawItem = data as unknown as {
    instructor: unknown;
    lessons?: Array<{ position: number }>;
  };

  const lessons = (rawItem.lessons || []).sort(
    (a, b) => a.position - b.position
  );

  return {
    ...rawItem,
    instructor: Array.isArray(rawItem.instructor) ? rawItem.instructor[0] : rawItem.instructor,
    lessons,
  } as unknown as CourseDetailView;
}

export async function getInstructorCourses(
  instructorId: string,
  client?: AppSupabaseClient
): Promise<Course[]> {
  if (!instructorId) {
    throw new Error("Instructor ID is required to fetch instructor courses");
  }

  const supabase = getClient(client);

  const { data, error } = await supabase
    .from("courses")
    .select(
      "id, instructor_id, title, slug, description, category, level, cover_image_path, estimated_duration_minutes, status, created_at, updated_at"
    )
    .eq("instructor_id", instructorId)
    .order("updated_at", { ascending: false });

  if (error) {
    throw new Error(`Failed to fetch instructor courses: ${error.message} (${error.code})`);
  }

  return (data || []) as Course[];
}

export async function createCourse(
  input: CreateCourseInput,
  client?: AppSupabaseClient
): Promise<Course> {
  const validated = createCourseSchema.parse(input);
  const supabase = getClient(client);

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    throw new Error("Authentication required to create a course");
  }

  const slug = validated.slug || slugifyTitle(validated.title);

  const { data, error } = await supabase
    .from("courses")
    .insert({
      instructor_id: user.id,
      title: validated.title,
      slug,
      description: validated.description ?? null,
      category: validated.category,
      level: validated.level,
      cover_image_path: validated.cover_image_path ?? null,
      estimated_duration_minutes: validated.estimated_duration_minutes,
      status: "draft",
    })
    .select(
      "id, instructor_id, title, slug, description, category, level, cover_image_path, estimated_duration_minutes, status, created_at, updated_at"
    )
    .single();

  if (error) {
    throw new Error(`Failed to create course: ${error.message} (${error.code})`);
  }

  return data as Course;
}

export async function updateCourse(
  courseId: string,
  input: UpdateCourseInput,
  client?: AppSupabaseClient
): Promise<Course> {
  if (!courseId) {
    throw new Error("Course ID is required for update");
  }

  const validated = updateCourseSchema.parse(input);
  const supabase = getClient(client);

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    throw new Error("Authentication required to update course");
  }

  // 1. If cover image is being updated or removed, fetch existing cover path first
  let previousCoverPath: string | null = null;
  if (validated.cover_image_path !== undefined) {
    try {
      const { data: existing } = await supabase
        .from("courses")
        .select("cover_image_path")
        .eq("id", courseId)
        .maybeSingle();
      previousCoverPath = existing?.cover_image_path ?? null;
    } catch {
      // Non-blocking lookup
    }
  }

  // 2. Execute database update first (database-first integrity)
  const { data, error } = await supabase
    .from("courses")
    .update(validated)
    .eq("id", courseId)
    .select(
      "id, instructor_id, title, slug, description, category, level, cover_image_path, estimated_duration_minutes, status, created_at, updated_at"
    )
    .single();

  if (error) {
    throw new Error(`Failed to update course ${courseId}: ${error.message} (${error.code})`);
  }

  // 3. Clean up old cover from storage only AFTER database update succeeds.
  // If storage cleanup fails, log a warning without failing the successful course update.
  if (
    previousCoverPath &&
    validated.cover_image_path !== undefined &&
    previousCoverPath !== validated.cover_image_path
  ) {
    try {
      await deleteCourseCover({ path: previousCoverPath, client: supabase });
    } catch (storageErr) {
      console.warn(
        `[Storage Warning] Course ${courseId} database record updated successfully, but previous cover cleanup failed: ${
          storageErr instanceof Error ? storageErr.message : "unknown storage error"
        }. An orphaned storage object may remain at ${previousCoverPath}.`
      );
    }
  }

  return data as Course;
}

export async function deleteCourse(
  courseId: string,
  client?: AppSupabaseClient
): Promise<void> {
  if (!courseId) {
    throw new Error("Course ID is required for deletion");
  }

  const supabase = getClient(client);

  // 1. Fetch cover image path before deletion so we retain the reference if database deletion succeeds
  let coverImagePath: string | null = null;
  try {
    const { data: course } = await supabase
      .from("courses")
      .select("cover_image_path")
      .eq("id", courseId)
      .maybeSingle();

    coverImagePath = course?.cover_image_path ?? null;
  } catch {
    // Non-blocking lookup error; proceed to database deletion
  }

  // 2. Attempt the authorized database deletion first.
  // Never delete storage objects before database row deletion to prevent leaving broken cover references
  // if the database deletion fails.
  const { error } = await supabase.from("courses").delete().eq("id", courseId);

  if (error) {
    throw new Error(`Failed to delete course ${courseId}: ${error.message} (${error.code})`);
  }

  // 3. Only after successful database deletion, attempt cover cleanup.
  // If storage cleanup fails (e.g. Storage RLS requiring course row or network failure),
  // preserve the successful database result and log that an orphaned storage object may remain.
  if (coverImagePath) {
    try {
      await deleteCourseCover({ path: coverImagePath, client: supabase });
    } catch (storageErr) {
      console.warn(
        `[Storage Warning] Course ${courseId} database record deleted successfully, but cover cleanup failed: ${
          storageErr instanceof Error ? storageErr.message : "unknown storage error"
        }. An orphaned storage object may remain at ${coverImagePath}.`
      );
    }
  }
}
