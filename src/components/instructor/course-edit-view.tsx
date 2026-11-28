"use client";

import * as React from "react";
import { useCourseDetail } from "@/hooks/use-courses";
import { useCourseLessons } from "@/hooks/use-lessons";
import { useAuthStore } from "@/stores/auth-store";
import { CourseForm } from "./course-form";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ArrowLeft, RefreshCw } from "lucide-react";
import Link from "next/link";

interface CourseEditViewProps {
  courseId: string;
}

export function CourseEditView({ courseId }: CourseEditViewProps) {
  const storeUser = useAuthStore((state) => state.user);
  const {
    data: course,
    isLoading: isCourseLoading,
    isError: isCourseError,
    error: courseError,
    refetch: refetchCourse,
  } = useCourseDetail(courseId);

  const {
    data: lessons = [],
  } = useCourseLessons(courseId);

  if (isCourseLoading) {
    return (
      <div className="max-w-4xl mx-auto space-y-6 animate-pulse">
        <div className="h-4 w-32 bg-gray-200 dark:bg-gray-800 rounded" />
        <div className="h-8 w-64 bg-gray-200 dark:bg-gray-800 rounded" />
        <div className="h-96 rounded-2xl bg-gray-200 dark:bg-gray-800" />
      </div>
    );
  }

  if (isCourseError || !course) {
    return (
      <div className="max-w-2xl mx-auto space-y-4 py-8">
        <Alert variant="error" title="Course Not Found">
          {courseError?.message ||
            "The requested course could not be loaded, or you do not have permission to view it under PostgreSQL Row Level Security."}
        </Alert>
        <div className="flex items-center gap-3">
          <Button asChild variant="outline" size="sm">
            <Link href="/instructor/courses" className="flex items-center gap-1.5">
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Courses</span>
            </Link>
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => refetchCourse()}
            className="flex items-center gap-1.5"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Retry</span>
          </Button>
        </div>
      </div>
    );
  }

  // Cross-instructor isolation: Enforce authoring ownership
  if (storeUser && course.instructor_id !== storeUser.id) {
    return (
      <div className="max-w-2xl mx-auto space-y-4 py-8">
        <Alert variant="error" title="Unauthorized">
          You do not have permission to edit or manage this course. Course management is restricted strictly to the authoring instructor.
        </Alert>
        <Button asChild variant="outline" size="sm">
          <Link href="/instructor/courses" className="flex items-center gap-1.5">
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Courses</span>
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <CourseForm
      mode="edit"
      initialData={course}
      lessonCount={lessons.length}
    />
  );
}
