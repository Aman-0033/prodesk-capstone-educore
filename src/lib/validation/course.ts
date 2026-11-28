import { z } from "zod";

export const courseLevelSchema = z.enum(["beginner", "intermediate", "advanced"]);

export const courseSlugSchema = z
  .string()
  .trim()
  .min(3, "Slug must be at least 3 characters long")
  .max(140, "Slug must not exceed 140 characters")
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug must contain only lowercase alphanumeric characters and hyphens");

export const optionalCourseSlugSchema = z.preprocess(
  (val) => (typeof val === "string" && val.trim() === "" ? undefined : val),
  courseSlugSchema.optional()
);

export const createCourseSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, "Title must be at least 3 characters long")
    .max(120, "Title must not exceed 120 characters"),
  slug: optionalCourseSlugSchema,
  description: z.string().trim().max(2000, "Description is too long").nullable().optional(),
  category: z
    .string()
    .trim()
    .min(2, "Category must be at least 2 characters long")
    .max(60, "Category must not exceed 60 characters"),
  level: courseLevelSchema.default("beginner"),
  cover_image_path: z.string().nullable().optional(),
  estimated_duration_minutes: z.coerce.number().int().min(0).default(0),
  // Database trigger enforces courses cannot be created directly as published
  status: z.literal("draft").default("draft"),
});

export type CreateCourseInput = z.infer<typeof createCourseSchema>;

export const updateCourseSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, "Title must be at least 3 characters long")
    .max(120, "Title must not exceed 120 characters")
    .optional(),
  slug: optionalCourseSlugSchema,
  description: z.string().trim().max(2000, "Description is too long").nullable().optional(),
  category: z
    .string()
    .trim()
    .min(2, "Category must be at least 2 characters long")
    .max(60, "Category must not exceed 60 characters")
    .optional(),
  level: courseLevelSchema.optional(),
  cover_image_path: z.string().nullable().optional(),
  estimated_duration_minutes: z.coerce.number().int().min(0).optional(),
  status: z.enum(["draft", "published"]).optional(),
});

export type UpdateCourseInput = z.infer<typeof updateCourseSchema>;
