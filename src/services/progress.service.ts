import { createClient } from "../lib/supabase/client";
import type {
  AppSupabaseClient,
  LessonProgress,
  LessonProgressInsert,
} from "../types/database";

function getClient(client?: AppSupabaseClient): AppSupabaseClient {
  return client || createClient();
}

export interface UpsertLessonProgressInput {
  lessonId: string;
  completed?: boolean;
  lastPositionSeconds?: number;
}

export async function getLearnerProgress(
  learnerId: string,
  client?: AppSupabaseClient
): Promise<LessonProgress[]> {
  if (!learnerId) {
    throw new Error("Learner ID is required to fetch progress");
  }

  const supabase = getClient(client);

  const { data, error } = await supabase
    .from("lesson_progress")
    .select("id, learner_id, lesson_id, completed_at, last_position_seconds, updated_at")
    .eq("learner_id", learnerId);

  if (error) {
    throw new Error(`Failed to fetch progress for learner ${learnerId}: ${error.message} (${error.code})`);
  }

  return (data || []) as LessonProgress[];
}

export async function getCourseLessonProgress(
  learnerId: string,
  courseId: string,
  client?: AppSupabaseClient
): Promise<LessonProgress[]> {
  if (!learnerId || !courseId) {
    throw new Error("Both learnerId and courseId are required");
  }

  const supabase = getClient(client);

  const { data: lessons, error: lessonError } = await supabase
    .from("lessons")
    .select("id")
    .eq("course_id", courseId);

  if (lessonError) {
    throw new Error(`Failed to fetch course lessons for progress check: ${lessonError.message}`);
  }

  const lessonList = (lessons || []) as Array<{ id: string }>;
  if (lessonList.length === 0) {
    return [];
  }

  const lessonIds = lessonList.map((l) => l.id);

  const { data, error } = await supabase
    .from("lesson_progress")
    .select("id, learner_id, lesson_id, completed_at, last_position_seconds, updated_at")
    .eq("learner_id", learnerId)
    .in("lesson_id", lessonIds);

  if (error) {
    throw new Error(`Failed to fetch course progress: ${error.message} (${error.code})`);
  }

  return (data || []) as LessonProgress[];
}

export async function getLessonProgress(
  learnerId: string,
  lessonId: string,
  client?: AppSupabaseClient
): Promise<LessonProgress | null> {
  if (!learnerId || !lessonId) {
    throw new Error("Both learnerId and lessonId are required");
  }

  const supabase = getClient(client);

  const { data, error } = await supabase
    .from("lesson_progress")
    .select("id, learner_id, lesson_id, completed_at, last_position_seconds, updated_at")
    .eq("learner_id", learnerId)
    .eq("lesson_id", lessonId)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to fetch lesson progress: ${error.message} (${error.code})`);
  }

  return data as LessonProgress | null;
}

export async function upsertLessonProgress(
  input: UpsertLessonProgressInput,
  client?: AppSupabaseClient
): Promise<LessonProgress> {
  if (!input.lessonId) {
    throw new Error("Lesson ID is required to record progress");
  }

  const supabase = getClient(client);

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    throw new Error("Authentication required to record lesson progress");
  }

  const completedAt =
    input.completed === true
      ? new Date().toISOString()
      : input.completed === false
      ? null
      : undefined;

  const payload: LessonProgressInsert = {
    learner_id: user.id,
    lesson_id: input.lessonId,
  };

  if (input.lastPositionSeconds !== undefined) {
    payload.last_position_seconds = Math.max(0, Math.floor(input.lastPositionSeconds));
  }

  if (completedAt !== undefined) {
    payload.completed_at = completedAt;
  }

  const { data, error } = await supabase
    .from("lesson_progress")
    .upsert(payload, { onConflict: "learner_id,lesson_id" })
    .select("id, learner_id, lesson_id, completed_at, last_position_seconds, updated_at")
    .single();

  if (error) {
    throw new Error(`Failed to update lesson progress: ${error.message} (${error.code})`);
  }

  return data as LessonProgress;
}
