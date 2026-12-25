"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  createCourseSchema,
  updateCourseSchema,
  type CreateCourseInput,
  type UpdateCourseInput,
} from "@/lib/validation/course";
import { useCreateCourse, useUpdateCourse } from "@/hooks/use-courses";
import { deleteCourseCover } from "@/services/storage.service";
import { CoverUploader } from "./cover-uploader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import {
  BookOpen,
  Save,
  ArrowLeft,
  AlertCircle,
  Layers,
} from "lucide-react";
import Link from "next/link";
import type { Course } from "@/types/database";

interface CourseFormProps {
  mode: "create" | "edit";
  initialData?: Course;
  lessonCount?: number;
}

const COMMON_CATEGORIES = [
  "Frontend Development",
  "Backend Engineering",
  "Full Stack Development",
  "DevOps & Cloud",
  "Database Architecture",
  "Mobile Engineering",
  "Machine Learning & AI",
  "Software Design & Architecture",
  "Cybersecurity",
];

export interface CourseFormData {
  title: string;
  slug?: string;
  description?: string;
  category: string;
  level: "beginner" | "intermediate" | "advanced";
  estimated_duration_minutes: number;
  status: "draft" | "published";
  cover_image_path?: string | null;
}

export function CourseForm({
  mode,
  initialData,
  lessonCount = 0,
}: CourseFormProps) {
  const router = useRouter();
  const createMutation = useCreateCourse();
  const updateMutation = useUpdateCourse();

  const [formError, setFormError] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(null);
  const [coverUrl, setCoverUrl] = React.useState<string | null>(
    initialData?.cover_image_path ?? null
  );

  const isEdit = mode === "edit";

  // React Hook Form initialized with corresponding Zod resolver
  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<CourseFormData>({
    resolver: zodResolver(isEdit ? updateCourseSchema : createCourseSchema) as unknown as Resolver<CourseFormData>,
    defaultValues: isEdit && initialData
      ? {
          title: initialData.title,
          slug: initialData.slug,
          description: initialData.description || "",
          category: initialData.category,
          level: initialData.level,
          estimated_duration_minutes: initialData.estimated_duration_minutes,
          status: initialData.status,
          cover_image_path: initialData.cover_image_path,
        }
      : {
          title: "",
          slug: "",
          description: "",
          category: "Frontend Development",
          level: "beginner",
          estimated_duration_minutes: 0,
          status: "draft",
          cover_image_path: null,
        },
  });

  // eslint-disable-next-line react-hooks/incompatible-library
  const currentStatus = watch("status");
  const isPending = createMutation.isPending || updateMutation.isPending || isSubmitting;

  // Handle cover image updates in edit mode
  const handleCoverChange = (newUrl: string | null) => {
    setCoverUrl(newUrl);
    setValue("cover_image_path", newUrl, { shouldDirty: true, shouldValidate: true });
  };

  const onSubmit = async (values: CourseFormData) => {
    setFormError(null);
    setSuccessMessage(null);

    // Defense-in-depth: Publication integrity check on edit
    if (isEdit && values.status === "published" && lessonCount === 0) {
      setFormError(
        "A course cannot be published with 0 lessons. PostgreSQL database trigger requires at least 1 curriculum lesson before publishing."
      );
      return;
    }

    try {
      if (isEdit && initialData) {
        // Edit course
        const updatePayload: UpdateCourseInput = {
          title: values.title,
          slug: values.slug || undefined,
          description: values.description ?? null,
          category: values.category,
          level: values.level,
          estimated_duration_minutes: Number(values.estimated_duration_minutes) || 0,
          status: values.status as "draft" | "published",
          cover_image_path: coverUrl,
        };

        const previousCoverPath = initialData.cover_image_path;

        await updateMutation.mutateAsync({
          courseId: initialData.id,
          input: updatePayload,
        });

        // Safe cover replacement sequence:
        // Only after the database record has been updated successfully, attempt cleanup of previous cover
        if (previousCoverPath && previousCoverPath !== coverUrl) {
          try {
            await deleteCourseCover({ path: previousCoverPath });
          } catch (storageErr) {
            console.warn(
              `[Storage Warning] Course ${initialData.id} updated with new cover, but previous cover cleanup failed: ${
                storageErr instanceof Error ? storageErr.message : "unknown storage error"
              }. An orphaned storage object may remain at ${previousCoverPath}.`
            );
          }
        }

        setSuccessMessage("Course details updated successfully.");
        // Refresh page state
        router.refresh();
      } else {
        // Create new course
        const createPayload: CreateCourseInput = {
          title: values.title!,
          slug: values.slug && values.slug.trim() !== "" ? values.slug : undefined,
          description: values.description ?? null,
          category: values.category!,
          level: values.level || "beginner",
          estimated_duration_minutes: Number(values.estimated_duration_minutes) || 0,
          status: "draft",
          cover_image_path: null,
        };

        const newCourse = await createMutation.mutateAsync(createPayload);
        setSuccessMessage("Course draft created successfully! Redirecting to curriculum editor...");

        // Navigate immediately to curriculum editor for the newly created course
        setTimeout(() => {
          router.push(`/instructor/courses/${newCourse.id}/curriculum`);
        }, 800);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "An error occurred during submission.";
      setFormError(msg);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Navigation & Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-gray-200 dark:border-gray-800 pb-5">
        <div className="space-y-1">
          <Link
            href="/instructor/courses"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100 transition-colors mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Courses</span>
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-gray-100 flex items-center gap-2">
            <BookOpen className="w-6 h-6 text-blue-600 dark:text-blue-400" />
            <span>{isEdit ? "Edit Course" : "Create New Course"}</span>
          </h1>
          <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400">
            {isEdit
              ? "Update course settings, difficulty level, and publication status."
              : "Scaffold a new draft course. You can add lessons and curriculum sections immediately after creation."}
          </p>
        </div>

        {isEdit && initialData && (
          <div className="flex items-center gap-2 self-start sm:self-auto">
            <Button asChild variant="outline" size="sm">
              <Link
                href={`/instructor/courses/${initialData.id}/curriculum`}
                className="flex items-center gap-1.5"
              >
                <Layers className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>Curriculum ({lessonCount})</span>
              </Link>
            </Button>
          </div>
        )}
      </div>

      {/* Notifications */}
      {formError && (
        <Alert variant="error" title="Submission Failed">
          {formError}
        </Alert>
      )}

      {successMessage && (
        <Alert variant="success" title="Success">
          {successMessage}
        </Alert>
      )}

      {/* Form Card */}
      <form
        onSubmit={handleSubmit(onSubmit)}
        className="rounded-2xl border border-gray-200 bg-white p-6 sm:p-8 shadow-xs dark:border-gray-800 dark:bg-gray-900 space-y-6"
      >
        {/* Cover Uploader (Edit mode only - RLS requires course record to exist first) */}
        {isEdit && initialData && (
          <div className="space-y-2 border-b border-gray-100 dark:border-gray-800 pb-6">
            <Label className="text-sm font-semibold">Course Cover Image</Label>
            <CoverUploader
              courseId={initialData.id}
              currentCoverUrl={coverUrl}
              onCoverChange={handleCoverChange}
              disabled={isPending}
            />
          </div>
        )}

        {/* Title */}
        <div className="space-y-1.5">
          <Label htmlFor="title" required>
            Course Title
          </Label>
          <Input
            id="title"
            placeholder="e.g. Advanced Next.js Architecture & Patterns"
            {...register("title")}
            hasError={Boolean(errors.title)}
            disabled={isPending}
          />
          {errors.title && (
            <p className="text-xs text-red-600 dark:text-red-400">
              {errors.title.message}
            </p>
          )}
        </div>

        {/* Slug */}
        <div className="space-y-1.5">
          <Label htmlFor="slug">
            Custom URL Slug <span className="text-xs font-normal text-gray-400">(Optional — auto-generated from title if blank)</span>
          </Label>
          <Input
            id="slug"
            placeholder="e.g. advanced-nextjs-architecture"
            {...register("slug")}
            hasError={Boolean(errors.slug)}
            disabled={isPending}
          />
          {errors.slug && (
            <p className="text-xs text-red-600 dark:text-red-400">
              {errors.slug.message}
            </p>
          )}
        </div>

        {/* Category & Level in grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Category */}
          <div className="space-y-1.5">
            <Label htmlFor="category" required>
              Category
            </Label>
            <Select
              id="category"
              {...register("category")}
              hasError={Boolean(errors.category)}
              disabled={isPending}
            >
              {COMMON_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </Select>
            {errors.category && (
              <p className="text-xs text-red-600 dark:text-red-400">
                {errors.category.message}
              </p>
            )}
          </div>

          {/* Level */}
          <div className="space-y-1.5">
            <Label htmlFor="level" required>
              Difficulty Level
            </Label>
            <Select
              id="level"
              {...register("level")}
              hasError={Boolean(errors.level)}
              disabled={isPending}
            >
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
            </Select>
            {errors.level && (
              <p className="text-xs text-red-600 dark:text-red-400">
                {errors.level.message}
              </p>
            )}
          </div>
        </div>

        {/* Estimated Duration */}
        <div className="space-y-1.5">
          <Label htmlFor="estimated_duration_minutes">
            Estimated Duration (Minutes)
          </Label>
          <Input
            id="estimated_duration_minutes"
            type="number"
            min="0"
            step="1"
            placeholder="120"
            {...register("estimated_duration_minutes")}
            hasError={Boolean(errors.estimated_duration_minutes)}
            disabled={isPending}
          />
          {errors.estimated_duration_minutes && (
            <p className="text-xs text-red-600 dark:text-red-400">
              {errors.estimated_duration_minutes.message}
            </p>
          )}
        </div>

        {/* Description */}
        <div className="space-y-1.5">
          <Label htmlFor="description">
            Course Description
          </Label>
          <Textarea
            id="description"
            rows={4}
            placeholder="Comprehensive overview of topics covered, prerequisites, and learning objectives..."
            {...register("description")}
            hasError={Boolean(errors.description)}
            disabled={isPending}
          />
          {errors.description && (
            <p className="text-xs text-red-600 dark:text-red-400">
              {errors.description.message}
            </p>
          )}
        </div>

        {/* Publication Status (Edit mode only) */}
        {isEdit && (
          <div className="rounded-xl border border-gray-200 dark:border-gray-800 p-4 bg-gray-50/50 dark:bg-gray-800/40 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <Label htmlFor="status" className="font-semibold text-sm">
                  Publication Status
                </Label>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  Drafts are private to you. Published courses are discoverable in the public catalog.
                </p>
              </div>
              <Badge
                variant={currentStatus === "published" ? "success" : "warning"}
              >
                {currentStatus === "published" ? "Published" : "Draft"}
              </Badge>
            </div>

            <Select
              id="status"
              {...register("status")}
              disabled={isPending}
              className="text-xs sm:text-sm"
            >
              <option value="draft">Draft (Private)</option>
              <option value="published">
                Published (Public) {lessonCount === 0 ? "— Requires ≥ 1 lesson" : ""}
              </option>
            </Select>

            {lessonCount === 0 && (
              <div className="text-xs text-amber-700 dark:text-amber-300 flex items-start gap-1.5 bg-amber-50 dark:bg-amber-950/60 p-2.5 rounded-md border border-amber-200 dark:border-amber-900">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  <strong>Note:</strong> This course currently has 0 lessons. Supabase triggers will reject setting status to &apos;published&apos; until at least one lesson has been added in the curriculum manager.
                </span>
              </div>
            )}
          </div>
        )}

        {/* Submit Actions */}
        <div className="flex flex-wrap items-center justify-end gap-3 pt-4 border-t border-gray-100 dark:border-gray-800">
          <Button
            asChild
            type="button"
            variant="outline"
            size="md"
            disabled={isPending}
          >
            <Link href="/instructor/courses">Cancel</Link>
          </Button>

          <Button
            type="submit"
            variant="primary"
            size="md"
            isLoading={isPending}
            disabled={isPending || (isEdit && !isDirty)}
            className="flex items-center gap-2"
          >
            <Save className="w-4 h-4" />
            <span>
              {isPending
                ? isEdit
                  ? "Saving changes..."
                  : "Creating course..."
                : isEdit
                ? "Save Changes"
                : "Create Draft Course"}
            </span>
          </Button>
        </div>
      </form>
    </div>
  );
}
