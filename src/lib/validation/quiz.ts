import { z } from "zod";

/**
 * Single multiple-choice quiz question schema.
 * - Exactly one question string (non-empty).
 * - Exactly four distinct answer options (non-empty).
 * - Correct answer index bounded between 0 and 3.
 * - Concise educational explanation.
 */
export const quizQuestionSchema = z
  .object({
    question: z
      .string()
      .trim()
      .min(1, "Question text cannot be empty"),
    options: z
      .array(z.string().trim().min(1, "Option text cannot be empty"))
      .length(4, "Each question must contain exactly 4 options")
      .refine(
        (opts) => {
          const normalized = opts.map((opt) => opt.trim().toLowerCase());
          return new Set(normalized).size === opts.length;
        },
        { message: "All options must be distinct" }
      ),
    correctAnswerIndex: z
      .number()
      .int("Answer index must be an integer")
      .min(0, "Answer index cannot be less than 0")
      .max(3, "Answer index cannot exceed 3"),
    explanation: z
      .string()
      .trim()
      .min(1, "Explanation text cannot be empty"),
  })
  .strict();

/**
 * Top-level structured AI response schema.
 * - Requires exactly five multiple-choice questions.
 * - Unexpected properties are rejected.
 */
export const quizResponseSchema = z
  .object({
    questions: z
      .array(quizQuestionSchema)
      .length(5, "Quiz must contain exactly 5 questions"),
  })
  .strict();

/**
 * Input parameters for quiz generation Server Action.
 * - Unexpected properties are rejected.
 */
export const generateQuizInputSchema = z
  .object({
    courseId: z.string().uuid("Invalid course UUID"),
    lessonId: z.string().uuid("Invalid lesson UUID"),
  })
  .strict();

export type QuizQuestion = z.infer<typeof quizQuestionSchema>;
export type QuizResponse = z.infer<typeof quizResponseSchema>;
export type GenerateQuizInput = z.infer<typeof generateQuizInputSchema>;

/**
 * Pure client-safe utility to calculate quiz score based on user selections vs correct answer indices.
 */
export function calculateQuizScore(
  userAnswers: (number | null | undefined)[],
  quiz: QuizResponse
): { score: number; total: number; percentage: number } {
  const total = quiz.questions.length;
  let score = 0;

  quiz.questions.forEach((q, idx) => {
    if (userAnswers[idx] === q.correctAnswerIndex) {
      score += 1;
    }
  });

  const percentage = total > 0 ? Math.round((score / total) * 100) : 0;
  return { score, total, percentage };
}
