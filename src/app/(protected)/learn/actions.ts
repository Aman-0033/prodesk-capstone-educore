"use server";

import { getVerifiedUser } from "@/lib/auth/server-auth";
import {
  generatePracticeQuizForLesson,
  type GenerateQuizResult,
} from "@/services/quiz.service";

/**
 * Server Action to generate an AI practice quiz for an authorized lesson.
 *
 * Security:
 * - Runs exclusively on the server.
 * - Authenticates the session using verified Supabase server tokens.
 * - Never trusts client-supplied user identity or educational text.
 * - Does not save quizzes or scores to the database (pure client memory).
 */
export async function generatePracticeQuizAction(
  courseId: string,
  lessonId: string
): Promise<GenerateQuizResult> {
  const user = await getVerifiedUser();

  if (!user) {
    return {
      success: false,
      error: "Authentication required. Please sign in to generate a practice quiz.",
    };
  }

  return await generatePracticeQuizForLesson(user.id, courseId, lessonId);
}
