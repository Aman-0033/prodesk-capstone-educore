"use client";

import * as React from "react";
import { toast } from "sonner";
import { generatePracticeQuizAction } from "@/app/(protected)/learn/actions";
import { calculateQuizScore, type QuizResponse } from "@/lib/validation/quiz";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  CheckCircle2,
  X,
  Sparkles,
  HelpCircle,
  RotateCcw,
  AlertCircle,
  Trophy,
  ChevronRight,
} from "lucide-react";

interface AiPracticeQuizProps {
  courseId: string;
  lessonId: string;
  lessonTitle: string;
}

export function AiPracticeQuiz({
  courseId,
  lessonId,
  lessonTitle,
}: AiPracticeQuizProps) {
  const [isGeneratingQuiz, setIsGeneratingQuiz] = React.useState(false);
  const [quizData, setQuizData] = React.useState<QuizResponse | null>(null);
  const [quizError, setQuizError] = React.useState<string | null>(null);
  const [selectedAnswers, setSelectedAnswers] = React.useState<Record<number, number>>({});
  const [isSubmitted, setIsSubmitted] = React.useState(false);

  const handleGenerateQuiz = async () => {
    if (isGeneratingQuiz) return;
    setIsGeneratingQuiz(true);
    setQuizError(null);
    setSelectedAnswers({});
    setIsSubmitted(false);

    try {
      const res = await generatePracticeQuizAction(courseId, lessonId);

      if (res.success && res.data) {
        setQuizData(res.data);
        toast.success("AI Practice Quiz generated successfully!");
      } else {
        const errorMsg = res.error || "Failed to generate practice quiz.";
        setQuizError(errorMsg);
        toast.error(errorMsg);
      }
    } catch {
      const fallbackMsg = "An unexpected error occurred while communicating with the AI service.";
      setQuizError(fallbackMsg);
      toast.error(fallbackMsg);
    } finally {
      setIsGeneratingQuiz(false);
    }
  };

  const handleSelectAnswer = (questionIndex: number, optionIndex: number) => {
    if (isSubmitted) return;
    setSelectedAnswers((prev) => ({
      ...prev,
      [questionIndex]: optionIndex,
    }));
  };

  const handleSubmitQuiz = () => {
    if (!quizData) return;
    setIsSubmitted(true);
    const scoreResult = calculateQuizScore(
      quizData.questions.map((_, i) => selectedAnswers[i]),
      quizData
    );
    if (scoreResult.percentage >= 80) {
      toast.success(`Great job! You scored ${scoreResult.score}/5 (${scoreResult.percentage}%)`);
    } else {
      toast.info(`You scored ${scoreResult.score}/5 (${scoreResult.percentage}%). Review explanations below.`);
    }
  };

  const handleRetryQuiz = () => {
    setSelectedAnswers({});
    setIsSubmitted(false);
  };

  const scoreData = quizData
    ? calculateQuizScore(
        quizData.questions.map((_, i) => selectedAnswers[i]),
        quizData
      )
    : null;

  return (
    <div
      className="rounded-2xl border border-gray-800 bg-gray-900/90 p-4 sm:p-6 shadow-md space-y-6"
      data-testid="ai-practice-quiz-panel"
      id="ai-practice-quiz"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-800 pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-500/20 text-blue-300 border border-blue-500/30">
              <Sparkles className="w-3 h-3 text-blue-400" />
              <span>EduCore AI Practice Quiz</span>
            </span>
            {quizData && (
              <Badge variant="secondary" className="text-[10px] font-mono">
                5 Questions
              </Badge>
            )}
          </div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <span>Interactive Practice Quiz</span>
          </h2>
          <p className="text-xs text-gray-400">
            Reinforce your knowledge with an AI-generated quiz tailored strictly to &ldquo;{lessonTitle}&rdquo;.
          </p>
        </div>

        {!quizData && !isGeneratingQuiz && (
          <Button
            variant="primary"
            size="sm"
            onClick={handleGenerateQuiz}
            className="flex items-center gap-1.5 shrink-0 self-start sm:self-auto shadow-xs"
            data-testid="generate-quiz-button"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Generate Practice Quiz</span>
          </Button>
        )}
      </div>

      {/* State A: Idle / Empty State */}
      {!quizData && !isGeneratingQuiz && !quizError && (
        <div
          className="py-10 text-center space-y-3 rounded-xl border border-dashed border-gray-800 bg-gray-950/40 p-6"
          data-testid="quiz-empty-state"
        >
          <div className="w-12 h-12 rounded-full bg-blue-500/10 text-blue-400 mx-auto flex items-center justify-center">
            <HelpCircle className="w-6 h-6" />
          </div>
          <div className="max-w-md mx-auto space-y-1">
            <h3 className="text-sm font-semibold text-gray-200">
              Ready to test your comprehension?
            </h3>
            <p className="text-xs text-gray-400">
              Generate a practice quiz to test your understanding of this lesson.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={handleGenerateQuiz}
            className="mt-2 border-gray-700 bg-gray-900/60 text-gray-100 hover:bg-gray-800 hover:text-white"
          >
            Generate Practice Quiz
          </Button>
        </div>
      )}

      {/* State B: Loading State (Spinner + Layout-Preserving Skeletons) */}
      {isGeneratingQuiz && (
        <div
          className="space-y-4 rounded-xl border border-gray-800 bg-gray-950/50 p-4 sm:p-6"
          data-testid="quiz-loading-state"
          aria-live="polite"
          aria-busy="true"
        >
          <div className="flex flex-col items-center text-center space-y-2 pb-2">
            <div className="w-9 h-9 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-white">
                Generating your quiz...
              </h3>
              <p className="text-xs text-gray-400">
                Analyzing lesson objectives and structuring five high-yield questions with Gemini AI.
              </p>
            </div>
          </div>
          <div className="space-y-3 animate-pulse" aria-hidden="true">
            {[0, 1].map((idx) => (
              <div
                key={idx}
                className="rounded-xl border border-gray-800/80 bg-gray-900/50 p-4 space-y-3"
              >
                <div className="h-3 w-24 bg-gray-800 rounded" />
                <div className="h-4 w-3/4 bg-gray-800 rounded" />
                <div className="space-y-2 pt-1">
                  <div className="h-9 w-full bg-gray-800/70 rounded-lg" />
                  <div className="h-9 w-full bg-gray-800/70 rounded-lg" />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* State C: Error State with Retry */}
      {quizError && !isGeneratingQuiz && (
        <div
          className="rounded-xl border border-red-900/50 bg-red-950/20 p-5 space-y-3"
          data-testid="quiz-error-state"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
            <div className="space-y-1 flex-1">
              <h4 className="text-sm font-semibold text-red-200">
                Quiz Generation Notice
              </h4>
              <p className="text-xs text-red-300 leading-relaxed">
                {quizError}
              </p>
            </div>
          </div>
          <div className="pt-2 flex justify-end">
            <Button
              variant="outline"
              size="sm"
              onClick={handleGenerateQuiz}
              className="flex items-center gap-1.5 text-xs border-red-800/60 text-red-200 hover:bg-red-900/30"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Try Again</span>
            </Button>
          </div>
        </div>
      )}

      {/* State D: Success State - Interactive Quiz Render */}
      {quizData && !isGeneratingQuiz && (
        <div className="space-y-6" data-testid="quiz-interactive-container">
          {/* Score Banner when Submitted */}
          {isSubmitted && scoreData && (
            <div
              className="rounded-xl border border-blue-500/30 bg-blue-950/40 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              data-testid="quiz-score-banner"
            >
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-full bg-blue-500/20 text-blue-400 flex items-center justify-center font-bold shrink-0">
                  <Trophy className="w-6 h-6" />
                </div>
                <div>
                  <span className="text-xs font-semibold text-blue-400 uppercase tracking-wider block">
                    Quiz Results
                  </span>
                  <h3 className="text-lg font-bold text-white">
                    Score: {scoreData.score} of {scoreData.total} ({scoreData.percentage}%)
                  </h3>
                  <p className="text-xs text-gray-400">
                    {scoreData.percentage >= 80
                      ? "Excellent mastery of the lesson concepts!"
                      : "Good effort! Review the explanations below to reinforce your understanding."}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleRetryQuiz}
                  className="flex items-center gap-1.5 text-xs border-gray-700 bg-gray-900/60 text-gray-100 hover:bg-gray-800 hover:text-white"
                  data-testid="retry-quiz-button"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Retry Answers</span>
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleGenerateQuiz}
                  className="flex items-center gap-1.5 text-xs"
                  data-testid="generate-another-quiz-button"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Generate New Quiz</span>
                </Button>
              </div>
            </div>
          )}

          {/* 5 Questions List */}
          <div className="space-y-6">
            {quizData.questions.map((q, qIdx) => {
              const selectedOption = selectedAnswers[qIdx];
              const hasSelected = selectedOption !== undefined;
              const isCorrect = hasSelected && selectedOption === q.correctAnswerIndex;

              return (
                <div
                  key={qIdx}
                  className="rounded-xl border border-gray-800 bg-gray-950/40 p-4 sm:p-5 space-y-4"
                  data-testid={`quiz-question-${qIdx}`}
                >
                  {/* Question Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <span className="text-[11px] font-mono text-blue-400 font-semibold uppercase tracking-wider">
                        Question {qIdx + 1} of 5
                      </span>
                      <h4 className="text-sm sm:text-base font-semibold text-white leading-relaxed">
                        {q.question}
                      </h4>
                    </div>

                    {isSubmitted && (
                      <div className="shrink-0">
                        {isCorrect ? (
                          <Badge variant="success" className="text-xs flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Correct</span>
                          </Badge>
                        ) : !hasSelected ? (
                          <Badge variant="warning" className="text-xs flex items-center gap-1">
                            <AlertCircle className="w-3 h-3" />
                            <span>Unanswered</span>
                          </Badge>
                        ) : (
                          <Badge variant="danger" className="text-xs flex items-center gap-1">
                            <X className="w-3 h-3" />
                            <span>Incorrect</span>
                          </Badge>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Options List */}
                  <div className="space-y-2" role="radiogroup" aria-label={`Question ${qIdx + 1}`}>
                    {q.options.map((option, optIdx) => {
                      const isThisSelected = selectedOption === optIdx;
                      const isThisCorrect = q.correctAnswerIndex === optIdx;

                      let optionStyle =
                        "border-gray-800 bg-gray-900/60 hover:bg-gray-800 text-gray-300";

                      if (isSubmitted) {
                        if (isThisCorrect) {
                          optionStyle =
                            "border-emerald-500/60 bg-emerald-950/40 text-emerald-200 font-semibold";
                        } else if (isThisSelected && !isThisCorrect) {
                          optionStyle =
                            "border-red-500/60 bg-red-950/40 text-red-200";
                        } else {
                          optionStyle = "border-gray-800/60 opacity-60 text-gray-400";
                        }
                      } else if (isThisSelected) {
                        optionStyle =
                          "border-blue-500 bg-blue-950/60 text-blue-200 ring-1 ring-blue-500";
                      }

                      return (
                        <button
                          key={optIdx}
                          type="button"
                          onClick={() => handleSelectAnswer(qIdx, optIdx)}
                          disabled={isSubmitted}
                          role="radio"
                          aria-checked={isThisSelected}
                          className={`w-full text-left p-3 rounded-lg border text-xs sm:text-sm transition-all flex items-center justify-between gap-3 ${optionStyle}`}
                          data-testid={`question-${qIdx}-option-${optIdx}`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`w-5 h-5 rounded-full border flex items-center justify-center text-[10px] font-bold shrink-0 ${
                                isThisSelected
                                  ? "border-blue-400 bg-blue-500 text-white"
                                  : "border-gray-700 bg-gray-800 text-gray-400"
                              }`}
                            >
                              {String.fromCharCode(65 + optIdx)}
                            </span>
                            <span className="break-words leading-relaxed">{option}</span>
                          </div>

                          {isSubmitted && isThisCorrect && (
                            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Explanation Box (Visible post-submission) */}
                  {isSubmitted && (
                    <div className="p-3.5 rounded-lg bg-gray-900 border border-gray-800 text-xs text-gray-300 space-y-1">
                      <span className="font-semibold text-blue-400 block">
                        Explanation:
                      </span>
                      <p className="leading-relaxed">{q.explanation}</p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Submit Quiz Action Button */}
          {!isSubmitted && (
            <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-gray-800">
              <span className="text-xs text-gray-400">
                Answered {Object.keys(selectedAnswers).length} of 5 questions
              </span>
              <Button
                variant="primary"
                onClick={handleSubmitQuiz}
                disabled={Object.keys(selectedAnswers).length === 0}
                className="flex items-center justify-center gap-2"
                data-testid="submit-quiz-button"
              >
                <span>Submit Quiz</span>
                <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
