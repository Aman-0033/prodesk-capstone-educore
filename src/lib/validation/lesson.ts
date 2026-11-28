import { z } from "zod";

export const createLessonSchema = z.object({
  course_id: z.string().uuid("Invalid course ID"),
  title: z
    .string()
    .trim()
    .min(2, "Title must be at least 2 characters long")
    .max(150, "Title must not exceed 150 characters"),
  description: z.string().trim().max(2000, "Description is too long").nullable().optional(),
  section_title: z
    .string()
    .trim()
    .min(1, "Section title is required")
    .max(100, "Section title must not exceed 100 characters")
    .default("Overview"),
  position: z.coerce.number().int().min(0, "Position must be 0 or greater"),
  duration_seconds: z.coerce.number().int().min(0, "Duration must be positive").default(0),
  media_path: z.string().nullable().optional(),
  preview_available: z.boolean().default(false),
});

export type CreateLessonInput = z.infer<typeof createLessonSchema>;

export const updateLessonSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, "Title must be at least 2 characters long")
    .max(150, "Title must not exceed 150 characters")
    .optional(),
  description: z.string().trim().max(2000, "Description is too long").nullable().optional(),
  section_title: z
    .string()
    .trim()
    .min(1, "Section title is required")
    .max(100, "Section title must not exceed 100 characters")
    .optional(),
  position: z.coerce.number().int().min(0, "Position must be 0 or greater").optional(),
  duration_seconds: z.coerce.number().int().min(0, "Duration must be positive").optional(),
  media_path: z.string().nullable().optional(),
  preview_available: z.boolean().optional(),
});

export type UpdateLessonInput = z.infer<typeof updateLessonSchema>;
