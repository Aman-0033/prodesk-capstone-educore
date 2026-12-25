import "server-only";
import { GoogleGenAI } from "@google/genai";
import {
  generateQuizInputSchema,
  quizResponseSchema,
  calculateQuizScore,
  type QuizResponse,
} from "@/lib/validation/quiz";

export { calculateQuizScore };

export interface QuizAiClient {
  models: {
    generateContent: (params: {
      model: string;
      contents: string[];
      config?: {
        systemInstruction?: string;
        responseMimeType?: string;
        responseJsonSchema?: unknown;
      };
    }) => Promise<{ text?: string }>;
  };
}

/**
 * JSON Schema passed to Gemini structured outputs so responses conform to
 * `quizResponseSchema` instead of returning a bare array or renamed keys.
 */
export const QUIZ_RESPONSE_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["questions"],
  propertyOrdering: ["questions"],
  properties: {
    questions: {
      type: "array",
      minItems: 5,
      maxItems: 5,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["question", "options", "correctAnswerIndex", "explanation"],
        propertyOrdering: ["question", "options", "correctAnswerIndex", "explanation"],
        properties: {
          question: { type: "string" },
          options: {
            type: "array",
            minItems: 4,
            maxItems: 4,
            items: { type: "string" },
          },
          correctAnswerIndex: {
            type: "integer",
            minimum: 0,
            maximum: 3,
          },
          explanation: { type: "string" },
        },
      },
    },
  },
} as const;

/**
 * Lightweight server-side in-memory cooldown tracker (30 seconds per user).
 *
 * NOTE: This in-memory limiter is a best-effort defense-in-depth measure in a
 * single serverless node/instance and is NOT a distributed rate-limiting guarantee.
 * Cooldown is reserved immediately before the external Gemini request so both
 * successful and failed provider attempts are throttled.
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
 * Reserves a cooldown timestamp for the user immediately before an AI generation attempt.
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

const CLIENT_ERROR_MESSAGES = {
  authRequired: "Authentication required. Please sign in to generate a practice quiz.",
  missingConfig:
    "AI quiz generation is currently unavailable due to missing server configuration. Please try again later.",
  providerThrottled:
    "The AI quiz service is currently busy. Please wait a moment and try again.",
  temporaryFailure:
    "The AI quiz service is temporarily unavailable. Please try again shortly.",
  malformedOutput:
    "The AI generated an unexpected quiz format. Please try again in a moment.",
} as const;

/**
 * Scrubs potential secrets, tokens, URL query strings, and email/PII patterns
 * from diagnostic strings before writing server-side logs.
 */
export function sanitizeDiagnosticMessage(raw: string): string {
  return raw
    .replace(/AIza[0-9A-Za-z_-]{10,}/g, "[REDACTED_API_KEY]")
    .replace(/(Bearer\s+)[A-Za-z0-9\-._~+/]+=*/gi, "$1[REDACTED_TOKEN]")
    .replace(/([?&](?:key|token|sig|signature|auth|api_key|apikey|access_token)=)[^&\s]+/gi, "$1[REDACTED]")
    .replace(/(https?:\/\/[^\s?]+)\?[^\s]+/gi, "$1?[REDACTED_QUERY]")
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[REDACTED_EMAIL]")
    .slice(0, 240);
}

/**
 * Maps raw Gemini/SDK exceptions to safe client messages and redacted server diagnostics.
 */
function classifyProviderError(err: unknown): {
  clientMessage: string;
  diagnosticCode: string;
  diagnosticSummary: string;
} {
  const errObj = typeof err === "object" && err !== null ? (err as Record<string, unknown>) : null;
  const rawMessage = err instanceof Error ? err.message : String(err ?? "Unknown provider error");
  const status = errObj?.status ?? errObj?.statusCode;
  const code = errObj?.code;
  const diagnosticCode = [status, code].filter((v) => v !== undefined && v !== null).join(":") || "UNKNOWN";
  const diagnosticSummary = sanitizeDiagnosticMessage(rawMessage);
  const lower = rawMessage.toLowerCase();

  if (
    diagnosticCode.includes("429") ||
    lower.includes("429") ||
    lower.includes("quota") ||
    lower.includes("rate limit") ||
    lower.includes("resource_exhausted") ||
    lower.includes("too many requests")
  ) {
    return {
      clientMessage: CLIENT_ERROR_MESSAGES.providerThrottled,
      diagnosticCode,
      diagnosticSummary,
    };
  }

  if (
    lower.includes("api key not valid") ||
    lower.includes("api_key_invalid") ||
    lower.includes("permission_denied") ||
    lower.includes("unauthenticated") ||
    diagnosticCode.includes("401") ||
    diagnosticCode.includes("403") ||
    lower.includes("403")
  ) {
    return {
      clientMessage: CLIENT_ERROR_MESSAGES.missingConfig,
      diagnosticCode,
      diagnosticSummary,
    };
  }

  if (lower.includes("json") || lower.includes("malformed")) {
    return {
      clientMessage: CLIENT_ERROR_MESSAGES.malformedOutput,
      diagnosticCode,
      diagnosticSummary,
    };
  }

  return {
    clientMessage: CLIENT_ERROR_MESSAGES.temporaryFailure,
    diagnosticCode,
    diagnosticSummary,
  };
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
 * - Executes exclusively on the server (enforced via `import "server-only"`).
 * - Authenticates the caller first and verifies authorization (instructor ownership, enrollment, or public preview).
 * - Resolves lesson text exclusively from the database (never trusts browser-provided text).
 * - Checks lesson content sufficiency before reserving cooldown or calling Gemini.
 * - Caps prompt text to 4,000 characters and constrains questions strictly to supplied material.
 * - Reserves 30s best-effort in-memory cooldown immediately before the external Gemini request
 *   so both successful and failed attempts are throttled.
 * - Sanitizes all provider and model-output errors before returning to the client.
 * - Uses @google/genai SDK with GEMINI_API_KEY.
 * - Does NOT persist quizzes or scores to database (in-memory client state only).
 */
export async function generatePracticeQuizForLesson(
  userId: string,
  courseId: string,
  lessonId: string,
  customClient?: unknown,
  customAiClient?: QuizAiClient
): Promise<GenerateQuizResult> {
  // 1. Verify authenticated caller identity first
  if (!userId || typeof userId !== "string" || userId.trim() === "") {
    return {
      success: false,
      error: CLIENT_ERROR_MESSAGES.authRequired,
    };
  }

  // 2. Validate inputs
  const inputValidation = generateQuizInputSchema.safeParse({ courseId, lessonId });
  if (!inputValidation.success) {
    return {
      success: false,
      error: "Invalid course or lesson identifier.",
    };
  }

  // 3. Resolve authenticated Supabase client & authorize user access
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

  // 4. Check lesson content sufficiency (does not consume cooldown or Gemini quota)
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

  // 5. Check Gemini API key configuration
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.trim() === "") {
    console.error("[QuizService] Missing GEMINI_API_KEY configuration.");
    return {
      success: false,
      error: CLIENT_ERROR_MESSAGES.missingConfig,
    };
  }

  // 6. Enforce server-side cooldown (best-effort in-memory limiter per serverless instance)
  const cooldown = checkCooldown(userId);
  if (!cooldown.allowed) {
    return {
      success: false,
      error: `Please wait ${cooldown.remainingSeconds} seconds before generating another practice quiz.`,
    };
  }

  // Cap prompt text length to 4,000 characters for token bounding & security
  const boundedContent = educationalContext.slice(0, 4000);

  // 7. Build prompt and system instruction
  const systemInstruction =
    'You are EduCore\'s educational quiz-generation assistant. Generate exactly five high-quality multiple-choice questions based exclusively on the supplied lesson content. Each question must have exactly four distinct non-empty answer options and exactly one correct answer. Provide a brief factual explanation. Do not introduce facts not supported by the supplied lesson material. Return only a single JSON object matching this exact structure: {"questions":[{"question":"string","options":["string","string","string","string"],"correctAnswerIndex":0,"explanation":"string"}]}. The "questions" array must contain exactly 5 items and "correctAnswerIndex" must be an integer from 0 to 3. Do not return a top-level array, Markdown, code fences, introductory text, or additional properties.';

  const prompt = `Generate a five-question practice quiz as a JSON object with a "questions" array based on the following verified lesson content:\n\n${boundedContent}`;

  const modelName = process.env.GEMINI_MODEL || "gemini-2.5-flash";

  // 8. Reserve 30-second cooldown immediately before external Gemini request
  // so repeated failed requests are also throttled.
  recordCooldown(userId);

  try {
    const ai: QuizAiClient = customAiClient ?? new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: modelName,
      contents: [prompt],
      config: {
        systemInstruction,
        responseMimeType: "application/json",
        responseJsonSchema: QUIZ_RESPONSE_JSON_SCHEMA,
      },
    });

    const rawText = response.text || "";
    const validation = parseAndValidateQuizResponse(rawText);

    if (!validation.success) {
      console.warn("[QuizService] Malformed AI quiz response", {
        courseId,
        lessonId,
        model: modelName,
        reason: sanitizeDiagnosticMessage(validation.error || "Unknown validation failure"),
      });
      return {
        success: false,
        error: CLIENT_ERROR_MESSAGES.malformedOutput,
      };
    }

    return {
      success: true,
      data: validation.data,
    };
  } catch (err: unknown) {
    const classified = classifyProviderError(err);
    console.error("[QuizService] Provider request failed", {
      courseId,
      lessonId,
      model: modelName,
      code: classified.diagnosticCode,
      summary: classified.diagnosticSummary,
    });
    return {
      success: false,
      error: classified.clientMessage,
    };
  }
}
