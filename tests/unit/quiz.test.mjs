import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  quizQuestionSchema,
  quizResponseSchema,
  generateQuizInputSchema,
} from "../../src/lib/validation/quiz.ts";
import {
  parseAndValidateQuizResponse,
  calculateQuizScore,
  checkCooldown,
  recordCooldown,
  clearCooldowns,
  sanitizeDiagnosticMessage,
  generatePracticeQuizForLesson,
  QUIZ_RESPONSE_JSON_SCHEMA,
} from "../../src/services/quiz.service.ts";

// Helper fixture for a valid 5-question quiz
const validQuizData = {
  questions: [
    {
      question: "What is React 19 Server Components' primary architectural advantage?",
      options: [
        "Eliminating JavaScript bundle weight for static server rendering",
        "Replacing all client state with cookies",
        "Enforcing synchronous database blocking in browser",
        "Removing CSS cascade resolution",
      ],
      correctAnswerIndex: 0,
      explanation: "Server Components execute exclusively on the server, sending zero JavaScript bundle to the client.",
    },
    {
      question: "Which hook manages server data cache and invalidation in TanStack Query v5?",
      options: [
        "useState",
        "useQueryClient",
        "useCallback",
        "useRef",
      ],
      correctAnswerIndex: 1,
      explanation: "useQueryClient provides access to the cache instance for invalidation and prefetching.",
    },
    {
      question: "How does PostgreSQL Row Level Security (RLS) isolate tenant data?",
      options: [
        "By dropping schemas dynamically per user",
        "By enforcing declarative SQL policy expressions on each SELECT, INSERT, UPDATE, and DELETE",
        "By rewriting frontend React JSX components",
        "By encrypting client session storage keys",
      ],
      correctAnswerIndex: 1,
      explanation: "RLS evaluates SQL policy expressions directly inside the PostgreSQL engine for every operation.",
    },
    {
      question: "What is the recommended official Google Gen AI SDK for Node and Next.js?",
      options: [
        "@google/generative-ai (deprecated legacy SDK)",
        "@google/genai (current official SDK)",
        "@google-cloud/aiplatform",
        "openai",
      ],
      correctAnswerIndex: 1,
      explanation: "@google/genai is the current official Google Gen AI JavaScript/TypeScript SDK.",
    },
    {
      question: "Where must the GEMINI_API_KEY execute in Next.js?",
      options: [
        "Client browser local storage",
        "Exclusively on the server in Server Actions or server services",
        "Public environment variables with NEXT_PUBLIC_ prefix",
        "Browser URL query parameters",
      ],
      correctAnswerIndex: 1,
      explanation: "API keys must execute strictly on the server to prevent credential leakage to browser bundles.",
    },
  ],
};

test("Quiz schema: quizQuestionSchema validates a correct question", () => {
  const result = quizQuestionSchema.safeParse(validQuizData.questions[0]);
  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.options.length, 4);
    assert.equal(result.data.correctAnswerIndex, 0);
  }
});

test("Quiz schema: quizQuestionSchema rejects options with less or more than 4 items", () => {
  // 3 options
  const threeOptions = {
    ...validQuizData.questions[0],
    options: ["Option 1", "Option 2", "Option 3"],
  };
  const res3 = quizQuestionSchema.safeParse(threeOptions);
  assert.equal(res3.success, false);
  assert.match(res3.error.issues[0].message, /exactly 4 options/i);

  // 5 options
  const fiveOptions = {
    ...validQuizData.questions[0],
    options: ["Option 1", "Option 2", "Option 3", "Option 4", "Option 5"],
  };
  const res5 = quizQuestionSchema.safeParse(fiveOptions);
  assert.equal(res5.success, false);
  assert.match(res5.error.issues[0].message, /exactly 4 options/i);
});

test("Quiz schema: quizQuestionSchema rejects empty question, options, or explanation", () => {
  // Empty question
  const emptyQuestion = {
    ...validQuizData.questions[0],
    question: "   ",
  };
  const resQ = quizQuestionSchema.safeParse(emptyQuestion);
  assert.equal(resQ.success, false);

  // Empty option string
  const emptyOpt = {
    ...validQuizData.questions[0],
    options: ["Valid", "  ", "Valid", "Valid"],
  };
  const resO = quizQuestionSchema.safeParse(emptyOpt);
  assert.equal(resO.success, false);

  // Empty explanation
  const emptyExp = {
    ...validQuizData.questions[0],
    explanation: "",
  };
  const resE = quizQuestionSchema.safeParse(emptyExp);
  assert.equal(resE.success, false);
});

test("Quiz schema: quizQuestionSchema validates correctAnswerIndex bounds (0 to 3)", () => {
  // Below 0
  const under = { ...validQuizData.questions[0], correctAnswerIndex: -1 };
  assert.equal(quizQuestionSchema.safeParse(under).success, false);

  // Above 3
  const over = { ...validQuizData.questions[0], correctAnswerIndex: 4 };
  assert.equal(quizQuestionSchema.safeParse(over).success, false);

  // Float
  const floatIdx = { ...validQuizData.questions[0], correctAnswerIndex: 1.5 };
  assert.equal(quizQuestionSchema.safeParse(floatIdx).success, false);

  // Valid 0, 1, 2, 3
  [0, 1, 2, 3].forEach((idx) => {
    const valid = { ...validQuizData.questions[0], correctAnswerIndex: idx };
    assert.equal(quizQuestionSchema.safeParse(valid).success, true);
  });
});

test("Quiz schema: quizResponseSchema enforces exactly 5 questions", () => {
  // Valid 5 questions
  const validRes = quizResponseSchema.safeParse(validQuizData);
  assert.equal(validRes.success, true);

  // 4 questions
  const fourQuestions = {
    questions: validQuizData.questions.slice(0, 4),
  };
  const res4 = quizResponseSchema.safeParse(fourQuestions);
  assert.equal(res4.success, false);
  assert.match(res4.error.issues[0].message, /exactly 5 questions/i);

  // 6 questions
  const sixQuestions = {
    questions: [...validQuizData.questions, validQuizData.questions[0]],
  };
  const res6 = quizResponseSchema.safeParse(sixQuestions);
  assert.equal(res6.success, false);
  assert.match(res6.error.issues[0].message, /exactly 5 questions/i);
});

test("Quiz schema: rejects duplicate answer options", () => {
  const duplicateOptions = {
    ...validQuizData.questions[0],
    options: [
      "Option Alpha",
      "Option Alpha",
      "Option Beta",
      "Option Gamma",
    ],
  };
  const res = quizQuestionSchema.safeParse(duplicateOptions);
  assert.equal(res.success, false);
  assert.match(res.error.issues[0].message, /distinct/i);
});

test("Quiz schema: rejects case-insensitive duplicate options", () => {
  const caseInsensitiveDup = {
    ...validQuizData.questions[0],
    options: [
      "Option Alpha",
      "  option alpha  ",
      "Option Beta",
      "Option Gamma",
    ],
  };
  const res = quizQuestionSchema.safeParse(caseInsensitiveDup);
  assert.equal(res.success, false);
  assert.match(res.error.issues[0].message, /distinct/i);
});

test("Quiz schema: rejects unexpected object properties at all schema levels (strict)", () => {
  // Unexpected property on quizQuestionSchema
  const unexpectedQuestionProp = {
    ...validQuizData.questions[0],
    extraProp: "forbidden-value",
  };
  const resQuestion = quizQuestionSchema.safeParse(unexpectedQuestionProp);
  assert.equal(resQuestion.success, false);
  assert.equal(resQuestion.error.issues[0].code, "unrecognized_keys");

  // Unexpected property on quizResponseSchema
  const unexpectedResponseProp = {
    ...validQuizData,
    unauthorizedRootProp: true,
  };
  const resResponse = quizResponseSchema.safeParse(unexpectedResponseProp);
  assert.equal(resResponse.success, false);
  assert.equal(resResponse.error.issues[0].code, "unrecognized_keys");

  // Unexpected property on generateQuizInputSchema
  const unexpectedInputProp = {
    courseId: "123e4567-e89b-12d3-a456-426614174000",
    lessonId: "987fcdeb-51a2-43f7-9012-345678901234",
    unexpectedInputProp: "malicious-injection",
  };
  const resInput = generateQuizInputSchema.safeParse(unexpectedInputProp);
  assert.equal(resInput.success, false);
  assert.equal(resInput.error.issues[0].code, "unrecognized_keys");
});

test("Quiz schema: validates valid five-question output and preserves all properties", () => {
  const res = quizResponseSchema.safeParse(validQuizData);
  assert.equal(res.success, true);
  if (res.success) {
    assert.equal(res.data.questions.length, 5);
    res.data.questions.forEach((q, idx) => {
      assert.ok(q.question.trim().length > 0);
      assert.equal(q.options.length, 4);
      assert.ok(q.correctAnswerIndex >= 0 && q.correctAnswerIndex <= 3);
      assert.equal(Number.isInteger(q.correctAnswerIndex), true);
      assert.ok(q.explanation.trim().length > 0);
      // Ensure all 4 options are distinct case-insensitively
      const normalizedOpts = new Set(q.options.map((o) => o.trim().toLowerCase()));
      assert.equal(normalizedOpts.size, 4, `Question ${idx} options must be distinct`);
    });
  }
});

test("Quiz parsing: parseAndValidateQuizResponse handles valid JSON and markdown code blocks", () => {
  // Pure JSON string
  const pureJson = JSON.stringify(validQuizData);
  const resPure = parseAndValidateQuizResponse(pureJson);
  assert.equal(resPure.success, true);
  assert.equal(resPure.data?.questions.length, 5);

  // Wrapped in markdown code fence (```json ... ```)
  const markdownWrapped = `\`\`\`json\n${pureJson}\n\`\`\``;
  const resMd = parseAndValidateQuizResponse(markdownWrapped);
  assert.equal(resMd.success, true);
  assert.equal(resMd.data?.questions.length, 5);
});

test("Quiz parsing: parseAndValidateQuizResponse rejects malformed or incomplete Gemini output", () => {
  // Truncated / malformed JSON
  const brokenJson = '{"questions": [{"question": "Incomplete';
  const resBroken = parseAndValidateQuizResponse(brokenJson);
  assert.equal(resBroken.success, false);
  assert.match(resBroken.error || "", /valid JSON/i);

  // Empty string
  const emptyRes = parseAndValidateQuizResponse("");
  assert.equal(emptyRes.success, false);

  // Valid JSON but non-matching schema (missing questions array)
  const wrongShape = JSON.stringify({ title: "Sample Quiz", count: 5 });
  const resWrong = parseAndValidateQuizResponse(wrongShape);
  assert.equal(resWrong.success, false);
  assert.match(resWrong.error || "", /schema validation failed/i);
});

test("Quiz input: generateQuizInputSchema validates UUID format", () => {
  // Valid UUIDs
  const valid = generateQuizInputSchema.safeParse({
    courseId: "123e4567-e89b-12d3-a456-426614174000",
    lessonId: "987fcdeb-51a2-43f7-9012-345678901234",
  });
  assert.equal(valid.success, true);

  // Invalid non-UUID strings
  const invalid = generateQuizInputSchema.safeParse({
    courseId: "course-123",
    lessonId: "not-a-uuid",
  });
  assert.equal(invalid.success, false);
});

test("Quiz cooldown: checkCooldown enforces 30-second throttle per user", () => {
  clearCooldowns();
  const testUserId = "user-cooldown-test-123";

  // First request: allowed
  const first = checkCooldown(testUserId);
  assert.equal(first.allowed, true);
  assert.equal(first.remainingSeconds, 0);

  // Record timestamp
  recordCooldown(testUserId);

  // Immediate subsequent request: blocked
  const second = checkCooldown(testUserId);
  assert.equal(second.allowed, false);
  assert.ok(second.remainingSeconds > 0 && second.remainingSeconds <= 30);

  // Other user is not blocked (user isolation)
  const otherUser = checkCooldown("other-user-456");
  assert.equal(otherUser.allowed, true);

  clearCooldowns();
});

test("Quiz scoring: calculateQuizScore accurately computes score and percentage", () => {
  // 5 out of 5
  const perfectAnswers = validQuizData.questions.map((q) => q.correctAnswerIndex);
  const perfectResult = calculateQuizScore(perfectAnswers, validQuizData);
  assert.equal(perfectResult.score, 5);
  assert.equal(perfectResult.percentage, 100);

  // 3 out of 5
  const threeAnswers = [
    validQuizData.questions[0].correctAnswerIndex,
    validQuizData.questions[1].correctAnswerIndex,
    validQuizData.questions[2].correctAnswerIndex,
    (validQuizData.questions[3].correctAnswerIndex + 1) % 4, // wrong
    (validQuizData.questions[4].correctAnswerIndex + 1) % 4, // wrong
  ];
  const threeResult = calculateQuizScore(threeAnswers, validQuizData);
  assert.equal(threeResult.score, 3);
  assert.equal(threeResult.percentage, 60);

  // Incomplete / unselected answers
  const incompleteAnswers = [null, undefined, 0, null, 1];
  const partialResult = calculateQuizScore(incompleteAnswers, validQuizData);
  assert.ok(partialResult.score >= 0 && partialResult.score <= 5);
});

const TEST_COURSE_ID = "123e4567-e89b-12d3-a456-426614174000";
const TEST_LESSON_ID = "987fcdeb-51a2-43f7-9012-345678901234";

function createMockSupabaseClient({
  instructorId = "instructor-1",
  courseStatus = "published",
  previewAvailable = false,
  enrolled = true,
  description = "Detailed TypeScript type system notes explaining union types, discriminated unions, and type narrowing in production apps.",
} = {}) {
  return {
    from(table) {
      if (table === "courses") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  id: TEST_COURSE_ID,
                  title: "TypeScript Architecture",
                  status: courseStatus,
                  instructor_id: instructorId,
                },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === "lessons") {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: {
                    id: TEST_LESSON_ID,
                    course_id: TEST_COURSE_ID,
                    title: "Discriminated Unions",
                    section_title: "Type Safety",
                    description,
                    preview_available: previewAvailable,
                  },
                  error: null,
                }),
              }),
            }),
          }),
        };
      }
      if (table === "enrollments") {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: enrolled ? { id: "enr-1" } : null,
                  error: null,
                }),
              }),
            }),
          }),
        };
      }
      throw new Error(`Unexpected table query: ${table}`);
    },
  };
}

test("Quiz service: generatePracticeQuizForLesson handles missing API key gracefully with sanitized message", async () => {
  clearCooldowns();
  const originalApiKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;

  try {
    const res = await generatePracticeQuizForLesson(
      "test-user",
      TEST_COURSE_ID,
      TEST_LESSON_ID,
      createMockSupabaseClient({ enrolled: true })
    );

    assert.equal(res.success, false);
    assert.match(res.error || "", /unavailable.*configuration/i);
    assert.equal(/GEMINI_API_KEY/i.test(res.error || ""), false);
  } finally {
    if (originalApiKey !== undefined) {
      process.env.GEMINI_API_KEY = originalApiKey;
    }
  }
});

test("Quiz security: authentication and authorization are checked before cooldown or Gemini invocation", async () => {
  clearCooldowns();
  const originalApiKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "test-placeholder-key";
  let geminiCallCount = 0;

  const mockAi = {
    models: {
      generateContent: async () => {
        geminiCallCount += 1;
        return { text: JSON.stringify(validQuizData) };
      },
    },
  };

  try {
    // Missing userId fails authentication immediately without reserving cooldown or calling Gemini
    const unauthRes = await generatePracticeQuizForLesson(
      "",
      TEST_COURSE_ID,
      TEST_LESSON_ID,
      createMockSupabaseClient(),
      mockAi
    );
    assert.equal(unauthRes.success, false);
    assert.match(unauthRes.error || "", /authentication required/i);
    assert.equal(geminiCallCount, 0);

    // Unauthorized user (not instructor, not preview, not enrolled) does not reserve cooldown or call Gemini
    const unauthorizedUserId = "unauthorized-user-1";
    const unauthzRes = await generatePracticeQuizForLesson(
      unauthorizedUserId,
      TEST_COURSE_ID,
      TEST_LESSON_ID,
      createMockSupabaseClient({ instructorId: "other-instructor", previewAvailable: false, enrolled: false }),
      mockAi
    );
    assert.equal(unauthzRes.success, false);
    assert.match(unauthzRes.error || "", /unauthorized/i);
    assert.equal(geminiCallCount, 0);
    assert.equal(checkCooldown(unauthorizedUserId).allowed, true);
  } finally {
    clearCooldowns();
    if (originalApiKey === undefined) {
      delete process.env.GEMINI_API_KEY;
    } else {
      process.env.GEMINI_API_KEY = originalApiKey;
    }
  }
});

test("Quiz cooldown: insufficient lesson content does not consume cooldown or Gemini quota", async () => {
  clearCooldowns();
  const originalApiKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "test-placeholder-key";
  let geminiCallCount = 0;

  const mockAi = {
    models: {
      generateContent: async () => {
        geminiCallCount += 1;
        return { text: JSON.stringify(validQuizData) };
      },
    },
  };

  const shortContentClient = {
    from(table) {
      if (table === "courses") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  id: TEST_COURSE_ID,
                  title: "A",
                  status: "published",
                  instructor_id: "inst-1",
                },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === "lessons") {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: {
                    id: TEST_LESSON_ID,
                    course_id: TEST_COURSE_ID,
                    title: "B",
                    section_title: "",
                    description: "",
                    preview_available: true,
                  },
                  error: null,
                }),
              }),
            }),
          }),
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    },
  };

  try {
    const userId = "short-content-user";
    const res = await generatePracticeQuizForLesson(
      userId,
      TEST_COURSE_ID,
      TEST_LESSON_ID,
      shortContentClient,
      mockAi
    );

    assert.equal(res.success, false);
    assert.match(res.error || "", /insufficient lesson content/i);
    assert.equal(geminiCallCount, 0);
    assert.equal(checkCooldown(userId).allowed, true);
  } finally {
    clearCooldowns();
    if (originalApiKey === undefined) {
      delete process.env.GEMINI_API_KEY;
    } else {
      process.env.GEMINI_API_KEY = originalApiKey;
    }
  }
});

test("Quiz cooldown: failed Gemini provider requests reserve cooldown and throttle immediate retries", async () => {
  clearCooldowns();
  const originalApiKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "test-placeholder-key";
  let callCount = 0;

  const failingAi = {
    models: {
      generateContent: async () => {
        callCount += 1;
        throw new Error("503 Service Unavailable from upstream");
      },
    },
  };

  try {
    const userId = "failed-cooldown-user";
    const first = await generatePracticeQuizForLesson(
      userId,
      TEST_COURSE_ID,
      TEST_LESSON_ID,
      createMockSupabaseClient(),
      failingAi
    );

    assert.equal(first.success, false);
    assert.match(first.error || "", /temporarily unavailable/i);
    assert.equal(callCount, 1);
    assert.equal(checkCooldown(userId).allowed, false);

    // Immediate retry must be throttled without calling Gemini a second time
    const second = await generatePracticeQuizForLesson(
      userId,
      TEST_COURSE_ID,
      TEST_LESSON_ID,
      createMockSupabaseClient(),
      failingAi
    );

    assert.equal(second.success, false);
    assert.match(second.error || "", /please wait \d+ seconds/i);
    assert.equal(callCount, 1);
  } finally {
    clearCooldowns();
    if (originalApiKey === undefined) {
      delete process.env.GEMINI_API_KEY;
    } else {
      process.env.GEMINI_API_KEY = originalApiKey;
    }
  }
});

test("Quiz cooldown: malformed model output also reserves cooldown and throttles immediate retries", async () => {
  clearCooldowns();
  const originalApiKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "test-placeholder-key";
  let callCount = 0;

  const malformedAi = {
    models: {
      generateContent: async () => {
        callCount += 1;
        return { text: "{invalid-json" };
      },
    },
  };

  try {
    const userId = "malformed-cooldown-user";
    const first = await generatePracticeQuizForLesson(
      userId,
      TEST_COURSE_ID,
      TEST_LESSON_ID,
      createMockSupabaseClient(),
      malformedAi
    );

    assert.equal(first.success, false);
    assert.match(first.error || "", /unexpected quiz format/i);
    assert.equal(callCount, 1);

    const second = await generatePracticeQuizForLesson(
      userId,
      TEST_COURSE_ID,
      TEST_LESSON_ID,
      createMockSupabaseClient(),
      malformedAi
    );

    assert.equal(second.success, false);
    assert.match(second.error || "", /please wait \d+ seconds/i);
    assert.equal(callCount, 1);
  } finally {
    clearCooldowns();
    if (originalApiKey === undefined) {
      delete process.env.GEMINI_API_KEY;
    } else {
      process.env.GEMINI_API_KEY = originalApiKey;
    }
  }
});

test("Quiz error sanitization: maps provider exceptions to friendly messages without leaking secrets", async () => {
  const originalApiKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "test-placeholder-key";

  const scenarios = [
    {
      name: "throttling 429",
      error: new Error("429 RESOURCE_EXHAUSTED quota exceeded for key AIzaSyFakeSecretKey12345"),
      expectedPattern: /currently busy/i,
    },
    {
      name: "invalid configuration 403",
      error: new Error("403 PERMISSION_DENIED: API key not valid for Bearer supersecrettoken"),
      expectedPattern: /unavailable.*configuration/i,
    },
    {
      name: "temporary provider failure with sensitive payload",
      error: new Error(
        "502 Bad Gateway at https://storage.example.com/lesson.mp4?token=signed-secret-token for user@example.com with key AIzaSyFakeSecret999"
      ),
      expectedPattern: /temporarily unavailable/i,
    },
  ];

  try {
    for (const scenario of scenarios) {
      clearCooldowns();
      const res = await generatePracticeQuizForLesson(
        `user-${scenario.name}`,
        TEST_COURSE_ID,
        TEST_LESSON_ID,
        createMockSupabaseClient(),
        {
          models: {
            generateContent: async () => {
              throw scenario.error;
            },
          },
        }
      );

      assert.equal(res.success, false);
      assert.match(res.error || "", scenario.expectedPattern, `Failed scenario: ${scenario.name}`);
      // Ensure no raw exception details, keys, tokens, URLs, or emails leak to client
      assert.equal(/AIzaSy|Bearer|signed-secret-token|user@example\.com|https:\/\/|Bad Gateway|RESOURCE_EXHAUSTED/i.test(res.error || ""), false);
    }
  } finally {
    clearCooldowns();
    if (originalApiKey === undefined) {
      delete process.env.GEMINI_API_KEY;
    } else {
      process.env.GEMINI_API_KEY = originalApiKey;
    }
  }
});

test("Quiz diagnostics: sanitizeDiagnosticMessage redacts keys, tokens, signed URLs, and PII", () => {
  const raw =
    "Request to https://cdn.example.com/video.mp4?token=secret123&sig=abc failed for student@educore.edu with AIzaSyDummyKeyValue99 and Bearer eyJhbGciOiDummyToken";
  const cleaned = sanitizeDiagnosticMessage(raw);

  assert.equal(cleaned.includes("secret123"), false);
  assert.equal(cleaned.includes("student@educore.edu"), false);
  assert.equal(cleaned.includes("AIzaSyDummyKeyValue99"), false);
  assert.equal(cleaned.includes("eyJhbGciOiDummyToken"), false);
  assert.match(cleaned, /\[REDACTED_API_KEY\]/);
  assert.match(cleaned, /\[REDACTED_EMAIL\]/);
  assert.match(cleaned, /\[REDACTED_QUERY\]/);
  assert.match(cleaned, /\[REDACTED_TOKEN\]/);
});

test("Security check: server-only protection and client import boundaries", () => {
  const quizServiceContent = fs.readFileSync(
    path.resolve("src/services/quiz.service.ts"),
    "utf8"
  );
  assert.match(
    quizServiceContent,
    /^import\s+["']server-only["'];/m,
    "quiz.service.ts must enforce Next.js server-only protection"
  );

  const quizClientContent = fs.readFileSync(
    path.resolve("src/components/learning/ai-practice-quiz.tsx"),
    "utf8"
  );
  assert.equal(
    /quiz\.service|@google\/genai/i.test(quizClientContent),
    false,
    "Client quiz component must not import quiz.service or @google/genai"
  );

  function scanDir(dir) {
    const files = fs.readdirSync(dir);
    let all = [];
    for (const f of files) {
      const full = path.join(dir, f);
      if (fs.statSync(full).isDirectory()) {
        if (f !== "node_modules" && f !== ".next" && f !== ".git") {
          all = all.concat(scanDir(full));
        }
      } else if (f.endsWith(".ts") || f.endsWith(".tsx") || f.endsWith(".js") || f.endsWith(".mjs")) {
        all.push(full);
      }
    }
    return all;
  }

  const srcFiles = scanDir(path.resolve("src"));
  for (const file of srcFiles) {
    const content = fs.readFileSync(file, "utf8");
    const isClientComponent = /^\s*["']use client["'];/m.test(content);
    if (isClientComponent) {
      assert.equal(
        /quiz\.service|@google\/genai/i.test(content),
        false,
        `Client component ${file} must never import server-only quiz service or @google/genai`
      );
    }
  }
});

test("Security check: GEMINI_API_KEY is absent from browser/client bundles and never uses NEXT_PUBLIC_", () => {
  function scanDir(dir) {
    const files = fs.readdirSync(dir);
    let all = [];
    for (const f of files) {
      const full = path.join(dir, f);
      if (fs.statSync(full).isDirectory()) {
        if (f !== "node_modules" && f !== ".next" && f !== ".git") {
          all = all.concat(scanDir(full));
        }
      } else if (f.endsWith(".ts") || f.endsWith(".tsx") || f.endsWith(".js") || f.endsWith(".mjs")) {
        all.push(full);
      }
    }
    return all;
  }

  const srcFiles = scanDir(path.resolve("src"));

  for (const file of srcFiles) {
    const content = fs.readFileSync(file, "utf8");
    // Assert NEXT_PUBLIC_GEMINI_API_KEY is NEVER used anywhere
    assert.equal(
      /NEXT_PUBLIC_GEMINI_API_KEY/i.test(content),
      false,
      `Forbidden NEXT_PUBLIC_GEMINI_API_KEY found in ${file}`
    );
  }

  // Check .env.example
  const envExample = fs.readFileSync(path.resolve(".env.example"), "utf8");
  assert.equal(/NEXT_PUBLIC_GEMINI/i.test(envExample), false);
  assert.match(envExample, /GEMINI_API_KEY=/);
});

test("Architecture check: Quiz state is ephemeral and never introduces Supabase database writes", () => {
  const quizServiceContent = fs.readFileSync(
    path.resolve("src/services/quiz.service.ts"),
    "utf8"
  );

  // Ensure no INSERT, UPDATE, or DELETE on quizzes table
  assert.equal(
    /\.from\(["']quizzes["']\)/i.test(quizServiceContent),
    false,
    "quiz.service.ts must not reference any database table named 'quizzes'"
  );
  assert.equal(
    /\.from\(["']quiz_scores["']\)/i.test(quizServiceContent),
    false,
    "quiz.service.ts must not persist quiz scores to Supabase"
  );
});

test("Quiz service: passes structured responseJsonSchema and explicit object shape to Gemini", async () => {
  clearCooldowns();
  const originalApiKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "test-placeholder-key";
  let capturedParams = null;

  const mockAi = {
    models: {
      generateContent: async (params) => {
        capturedParams = params;
        return { text: JSON.stringify(validQuizData) };
      },
    },
  };

  try {
    const res = await generatePracticeQuizForLesson(
      "schema-check-user",
      TEST_COURSE_ID,
      TEST_LESSON_ID,
      createMockSupabaseClient(),
      mockAi
    );

    assert.equal(res.success, true);
    assert.ok(capturedParams);
    assert.equal(capturedParams.config?.responseMimeType, "application/json");
    assert.deepEqual(capturedParams.config?.responseJsonSchema, QUIZ_RESPONSE_JSON_SCHEMA);
    assert.equal(QUIZ_RESPONSE_JSON_SCHEMA.type, "object");
    assert.deepEqual(QUIZ_RESPONSE_JSON_SCHEMA.required, ["questions"]);
    assert.equal(QUIZ_RESPONSE_JSON_SCHEMA.properties.questions.minItems, 5);
    assert.equal(QUIZ_RESPONSE_JSON_SCHEMA.properties.questions.maxItems, 5);
    assert.equal(QUIZ_RESPONSE_JSON_SCHEMA.properties.questions.items.properties.options.minItems, 4);
    assert.equal(QUIZ_RESPONSE_JSON_SCHEMA.properties.questions.items.properties.options.maxItems, 4);
    assert.match(capturedParams.config?.systemInstruction || "", /"questions"/);
    assert.match(capturedParams.config?.systemInstruction || "", /correctAnswerIndex/);
  } finally {
    clearCooldowns();
    if (originalApiKey === undefined) {
      delete process.env.GEMINI_API_KEY;
    } else {
      process.env.GEMINI_API_KEY = originalApiKey;
    }
  }
});
