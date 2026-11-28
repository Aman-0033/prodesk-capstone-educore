import { GoogleGenAI } from "@google/genai";
import {
  generateQuizInputSchema,
  quizResponseSchema,
  calculateQuizScore,
  type QuizResponse,
} from "@/lib/validation/quiz";

export { calculateQuizScore };

/**
 * Lightweight server-side in-memory cooldown tracker (30 seconds per user).
 *
 * NOTE: This in-memory limiter is a best-effort defense-in-depth measure in a
 * single serverless node/instance and is NOT a distributed rate-limiting guarantee.
 */
const COOLDOWN_DURATION_MS = 30 * 1000;
const userCooldownMap = new Map<string, number>();

/**
 * Checks whether a user is currently rate-limited by the in-memory cooldown.
 */
export function checkCooldown(userId: string): { allowed: boolean; remainingSeconds: number } {
  const lastRequest = userCooldownMap.get(userId);
  if (!lastRequest) {
    return { allowed: true, remainingSeconds: 0 };
  }

  const elapsed = Date.now() - lastRequest;
  if (elapsed < COOLDOWN_DURATION_MS) {
    const remainingSeconds = Math.ceil((COOLDOWN_DURATION_MS - elapsed) / 1000);
    return { allowed: false, remainingSeconds };
  }

  return { allowed: true, remainingSeconds: 0 };
}

/**
 * Records a successful request timestamp for the user cooldown.
 */
export function recordCooldown(userId: string): void {
  userCooldownMap.set(userId, Date.now());
}

/**
 * Clears in-memory cooldowns (primarily used for unit testing).
 */
export function clearCooldowns(): void {
  userCooldownMap.clear();
}

/**
 * Pure utility to parse and validate Gemini JSON text responses.
 * Rejects non-JSON, malformed JSON, and JSON that fails the 5-question / 4-option schema.
 */
export function parseAndValidateQuizResponse(rawText: string): {
  success: boolean;
  data?: QuizResponse;
  error?: string;
} {
  if (!rawText || typeof rawText !== "string") {
    return { success: false, error: "Empty or invalid response received from AI model." };
  }

  // Sanitize potential markdown fence wrappers (e.g. ```json ... ```)
  let cleaned = rawText.trim();
  if (cleaned.startsWith("```")) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    return { success: false, error: "Failed to parse model output as valid JSON." };
  }

  const result = quizResponseSchema.safeParse(parsed);
  if (!result.success) {
    const errorDetails = result.error.issues.map((e) => e.message).join(", ");
    return {
      success: false,
      error: `Quiz schema validation failed: ${errorDetails}`,
    };
  }

  return { success: true, data: result.data };
}

export interface GenerateQuizResult {
  success: boolean;
  data?: QuizResponse;
  error?: string;
}

/**
 * Core server-side function to generate a 5-question practice quiz from lesson content.
 *
 * Security & Design:
 * - Executes exclusively on the server (never client-side).
 * - Authenticates the caller and verifies authorization (instructor ownership, enrollment, or public preview).
 * - Resolves lesson text exclusively from the database (never trusts browser-provided text).
 * - Enforces minimum and maximum text bounds (max 4000 characters).
 * - System instruction constrains questions strictly to supplied material.
 * - Enforces 30s in-memory cooldown per user.
 * - Uses @google/genai SDK with GEMINI_API_KEY.
 * - Does NOT persist quizzes or scores to database (in-memory client state only).
 */
export async function generatePracticeQuizForLesson(
  userId: string,
  courseId: string,
  lessonId: string,
  customClient?: unknown
): Promise<GenerateQuizResult> {
  // 1. Validate inputs
  const inputValidation = generateQuizInputSchema.safeParse({ courseId, lessonId });
  if (!inputValidation.success) {
    return {
      success: false,
      error: "Invalid course or lesson identifier.",
    };
  }

  // 2. Enforce server-side cooldown
  const cooldown = checkCooldown(userId);
  if (!cooldown.allowed) {
    return {
      success: false,
      error: `Please wait ${cooldown.remainingSeconds} seconds before generating another practice quiz.`,
    };
  }

  // 3. Check Gemini API key configuration
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.trim() === "") {
    return {
      success: false,
      error: "Gemini API key is not configured on the server. Please set GEMINI_API_KEY in your environment variables.",
    };
  }

  // 4. Resolve authenticated Supabase client & authorize user access
  // Supports optional customClient for isolated unit testing
  const supabase =
    (customClient as ReturnType<typeof import("@/lib/supabase/client")["createClient"]>) ||
    (await (await import("@/lib/supabase/server")).createClient());

  // Fetch course details
  const { data: course, error: courseError } = await supabase
    .from("courses")
    .select("id, title, status, instructor_id")
    .eq("id", courseId)
    .maybeSingle();

  if (courseError || !course) {
    return {
      success: false,
      error: "Course not found or access denied.",
    };
  }

  // Fetch lesson details (strictly textual fields)
  const { data: lesson, error: lessonError } = await supabase
    .from("lessons")
    .select("id, course_id, title, section_title, description, preview_available")
    .eq("id", lessonId)
    .eq("course_id", courseId)
    .maybeSingle();

  if (lessonError || !lesson) {
    return {
      success: false,
      error: "Lesson not found in the specified course.",
    };
  }

  // Verify authorization:
  // - User is the course instructor, OR
  // - User has an active enrollment, OR
  // - Lesson is configured as a public preview on a published course
  const isInstructor = course.instructor_id === userId;
  const isPublicPreview = lesson.preview_available && course.status === "published";

  if (!isInstructor && !isPublicPreview) {
    const { data: enrollment, error: enrollmentError } = await supabase
      .from("enrollments")
      .select("id")
      .eq("course_id", courseId)
      .eq("learner_id", userId)
      .maybeSingle();

    if (enrollmentError || !enrollment) {
      return {
        success: false,
        error: "Unauthorized: You must be enrolled in this course to generate a practice quiz.",
      };
    }
  }

  // 5. Check lesson content sufficiency
  const courseTitle = course.title?.trim() || "";
  const sectionTitle = lesson.section_title?.trim() || "";
  const lessonTitle = lesson.title?.trim() || "";
  const description = lesson.description?.trim() || "";

  const educationalContext = [
    `Course: ${courseTitle}`,
    `Section: ${sectionTitle}`,
    `Lesson Title: ${lessonTitle}`,
    description ? `Lesson Material & Notes:\n${description}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  // If text is trivially short (e.g., less than 30 characters), reject without wasting API quota
  if (educationalContext.length < 30 || (!description && educationalContext.length < 50)) {
    return {
      success: false,
      error: "Insufficient lesson content to generate a practice quiz. The lesson requires more textual guidance or notes.",
    };
  }

  // Cap prompt text length to 4,000 characters for token bounding & security
  const boundedContent = educationalContext.slice(0, 4000);

  // 6. Build prompt and system instruction
  const systemInstruction =
    "You are EduCore's educational quiz-generation assistant. Generate exactly five high-quality multiple-choice questions based exclusively on the supplied lesson content. Each question must have exactly four distinct answer options and exactly one correct answer. Provide a brief factual explanation. Do not introduce facts not supported by the supplied lesson material. Return only valid JSON matching the required schema. Do not include Markdown, code fences, introductory text, or additional properties.";

  const prompt = `Generate a five-question practice quiz in JSON format based on the following verified lesson content:\n\n${boundedContent}`;

  const modelName = process.env.GEMINI_MODEL || "gemini-2.5-flash";

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: modelName,
      contents: [prompt],
      config: {
        systemInstruction,
        responseMimeType: "application/json",
      },
    });

    const rawText = response.text || "";
    const validation = parseAndValidateQuizResponse(rawText);

    if (!validation.success) {
      return {
        success: false,
        error: validation.error || "Generated quiz failed validation.",
      };
    }

    // Record cooldown timestamp only upon successful generation
    recordCooldown(userId);

    return {
      success: true,
      data: validation.data,
    };
  } catch (err: unknown) {
    const errorMessage = err instanceof Error ? err.message : String(err);

    // Provide friendly error messages for common Gemini API error patterns
    if (errorMessage.includes("429") || errorMessage.toLowerCase().includes("quota") || errorMessage.toLowerCase().includes("rate limit")) {
      return {
        success: false,
        error: "AI rate limit reached. Please wait a moment before trying again.",
      };
    }

    if (errorMessage.includes("API key not valid") || errorMessage.includes("403") || errorMessage.includes("INVALID_ARGUMENT")) {
      return {
        success: false,
        error: "Invalid or unauthorized Gemini API key configuration.",
      };
    }

    return {
      success: false,
      error: `AI quiz generation error: ${errorMessage}`,
    };
  }
}
