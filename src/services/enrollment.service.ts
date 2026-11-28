import { createClient } from "../lib/supabase/client";
import type { AppSupabaseClient, Course, Enrollment } from "../types/database";

export interface EnrollmentCourseItem extends Course {
  lessons?: Array<{ id: string; title: string; position: number }>;
}

export interface EnrollmentWithCourse extends Enrollment {
  course: EnrollmentCourseItem;
}

function getClient(client?: AppSupabaseClient): AppSupabaseClient {
  return client || createClient();
}

export async function getLearnerEnrollments(
  learnerId: string,
  client?: AppSupabaseClient
): Promise<EnrollmentWithCourse[]> {
  if (!learnerId) {
    throw new Error("Learner ID is required to fetch enrollments");
  }

  const supabase = getClient(client);

  const { data, error } = await supabase
    .from("enrollments")
    .select(
      `
      id,
      learner_id,
      course_id,
      enrolled_at,
      last_viewed_lesson_id,
      course:courses (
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
        lessons (
          id,
          title,
          position
        )
      )
    `
    )
    .eq("learner_id", learnerId)
    .order("enrolled_at", { ascending: false });

  if (error) {
    throw new Error(`Failed to fetch enrollments for learner ${learnerId}: ${error.message} (${error.code})`);
  }

  const rawList = (data as unknown as Array<{ course: unknown }>) || [];
  return rawList.map((item) => ({
    ...item,
    course: Array.isArray(item.course) ? item.course[0] : item.course,
  })) as EnrollmentWithCourse[];
}

export async function getEnrollmentDetail(
  learnerId: string,
  courseId: string,
  client?: AppSupabaseClient
): Promise<Enrollment | null> {
  if (!learnerId || !courseId) {
    throw new Error("Both learnerId and courseId are required");
  }

  const supabase = getClient(client);

  const { data, error } = await supabase
    .from("enrollments")
    .select("id, learner_id, course_id, enrolled_at, last_viewed_lesson_id")
    .eq("learner_id", learnerId)
    .eq("course_id", courseId)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to check enrollment: ${error.message} (${error.code})`);
  }

  return data as Enrollment | null;
}

export async function enrollInCourse(
  courseId: string,
  client?: AppSupabaseClient
): Promise<Enrollment> {
  if (!courseId) {
    throw new Error("Course ID is required to enroll");
  }

  const supabase = getClient(client);

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    throw new Error("Authentication required to enroll in a course");
  }

  const { data, error } = await supabase
    .from("enrollments")
    .insert({
      learner_id: user.id,
      course_id: courseId,
    })
    .select("id, learner_id, course_id, enrolled_at, last_viewed_lesson_id")
    .single();

  if (error) {
    throw new Error(`Failed to enroll in course ${courseId}: ${error.message} (${error.code})`);
  }

  return data as Enrollment;
}

export async function updateEnrollmentLastViewed(
  enrollmentId: string,
  lessonId: string | null,
  client?: AppSupabaseClient
): Promise<Enrollment> {
  if (!enrollmentId) {
    throw new Error("Enrollment ID is required");
  }

  const supabase = getClient(client);

  const { data, error } = await supabase
    .from("enrollments")
    .update({
      last_viewed_lesson_id: lessonId,
    })
    .eq("id", enrollmentId)
    .select("id, learner_id, course_id, enrolled_at, last_viewed_lesson_id")
    .single();

  if (error) {
    throw new Error(`Failed to update enrollment bookmark: ${error.message} (${error.code})`);
  }

  return data as Enrollment;
}

export async function cancelEnrollment(
  enrollmentId: string,
  client?: AppSupabaseClient
): Promise<void> {
  if (!enrollmentId) {
    throw new Error("Enrollment ID is required for cancellation");
  }

  const supabase = getClient(client);

  const { error } = await supabase
    .from("enrollments")
    .delete()
    .eq("id", enrollmentId);

  if (error) {
    throw new Error(`Failed to cancel enrollment ${enrollmentId}: ${error.message} (${error.code})`);
  }
}
