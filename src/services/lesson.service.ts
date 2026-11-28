import { createClient } from "../lib/supabase/client";
import type { AppSupabaseClient, Lesson } from "../types/database";
import {
  createLessonSchema,
  updateLessonSchema,
  type CreateLessonInput,
  type UpdateLessonInput,
} from "../lib/validation/lesson";

function getClient(client?: AppSupabaseClient): AppSupabaseClient {
  return client || createClient();
}

export async function getLessonsByCourse(
  courseId: string,
  client?: AppSupabaseClient
): Promise<Lesson[]> {
  if (!courseId) {
    throw new Error("Course ID is required to fetch curriculum lessons");
  }

  const supabase = getClient(client);

  const { data, error } = await supabase
    .from("lessons")
    .select(
      "id, course_id, title, description, section_title, position, duration_seconds, media_path, preview_available, created_at, updated_at"
    )
    .eq("course_id", courseId)
    .order("position", { ascending: true });

  if (error) {
    throw new Error(`Failed to fetch lessons for course ${courseId}: ${error.message} (${error.code})`);
  }

  return (data || []) as Lesson[];
}

export async function getLessonById(
  lessonId: string,
  client?: AppSupabaseClient
): Promise<Lesson | null> {
  if (!lessonId) {
    throw new Error("Lesson ID is required");
  }

  const supabase = getClient(client);

  const { data, error } = await supabase
    .from("lessons")
    .select(
      "id, course_id, title, description, section_title, position, duration_seconds, media_path, preview_available, created_at, updated_at"
    )
    .eq("id", lessonId)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to fetch lesson ${lessonId}: ${error.message} (${error.code})`);
  }

  return data as Lesson | null;
}

export async function createLesson(
  input: CreateLessonInput,
  client?: AppSupabaseClient
): Promise<Lesson> {
  const validated = createLessonSchema.parse(input);
  const supabase = getClient(client);

  const { data, error } = await supabase
    .from("lessons")
    .insert({
      course_id: validated.course_id,
      title: validated.title,
      description: validated.description ?? null,
      section_title: validated.section_title,
      position: validated.position,
      duration_seconds: validated.duration_seconds,
      media_path: validated.media_path ?? null,
      preview_available: validated.preview_available,
    })
    .select(
      "id, course_id, title, description, section_title, position, duration_seconds, media_path, preview_available, created_at, updated_at"
    )
    .single();

  if (error) {
    throw new Error(`Failed to create lesson: ${error.message} (${error.code})`);
  }

  return data as Lesson;
}

export async function updateLesson(
  lessonId: string,
  input: UpdateLessonInput,
  client?: AppSupabaseClient
): Promise<Lesson> {
  if (!lessonId) {
    throw new Error("Lesson ID is required for update");
  }

  const validated = updateLessonSchema.parse(input);
  const supabase = getClient(client);

  const { data, error } = await supabase
    .from("lessons")
    .update(validated)
    .eq("id", lessonId)
    .select(
      "id, course_id, title, description, section_title, position, duration_seconds, media_path, preview_available, created_at, updated_at"
    )
    .single();

  if (error) {
    throw new Error(`Failed to update lesson ${lessonId}: ${error.message} (${error.code})`);
  }

  return data as Lesson;
}

export async function deleteLesson(
  lessonId: string,
  client?: AppSupabaseClient
): Promise<void> {
  if (!lessonId) {
    throw new Error("Lesson ID is required for deletion");
  }

  const supabase = getClient(client);

  const { error } = await supabase.from("lessons").delete().eq("id", lessonId);

  if (error) {
    throw new Error(`Failed to delete lesson ${lessonId}: ${error.message} (${error.code})`);
  }
}

export async function reorderLessons(
  courseId: string,
  updates: Array<{ id: string; position: number }>,
  client?: AppSupabaseClient
): Promise<void> {
  if (!courseId) {
    throw new Error("Course ID is required for reordering");
  }
  if (!updates.length) return;

  const supabase = getClient(client);

  for (const item of updates) {
    const { error } = await supabase
      .from("lessons")
      .update({ position: item.position })
      .eq("id", item.id)
      .eq("course_id", courseId);

    if (error) {
      throw new Error(`Failed to update position for lesson ${item.id}: ${error.message} (${error.code})`);
    }
  }
}
