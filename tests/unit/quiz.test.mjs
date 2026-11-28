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
  generatePracticeQuizForLesson,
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

test("Quiz service: generatePracticeQuizForLesson handles missing API key gracefully", async () => {
  clearCooldowns();
  const originalApiKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;

  try {
    const res = await generatePracticeQuizForLesson(
      "test-user",
      "123e4567-e89b-12d3-a456-426614174000",
      "987fcdeb-51a2-43f7-9012-345678901234"
    );

    assert.equal(res.success, false);
    assert.match(res.error || "", /GEMINI_API_KEY/i);
  } finally {
    if (originalApiKey) {
      process.env.GEMINI_API_KEY = originalApiKey;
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
