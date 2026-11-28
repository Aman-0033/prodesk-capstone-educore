import { createClient } from "../lib/supabase/client";
import type { AppSupabaseClient } from "../types/database";

export const MAX_COVER_FILE_SIZE = 5 * 1024 * 1024; // 5 MB
export const ALLOWED_COVER_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export type AllowedCoverMimeType = (typeof ALLOWED_COVER_MIME_TYPES)[number];

function getClient(client?: AppSupabaseClient): AppSupabaseClient {
  return client || createClient();
}

/**
 * Validates course cover image file size and MIME type.
 * Enforces production bucket constraints: max 5MB, JPEG/PNG/WebP only.
 */
export function validateCourseCoverFile(file: File): { valid: boolean; error?: string } {
  if (!file) {
    return { valid: false, error: "No file selected." };
  }

  if (!ALLOWED_COVER_MIME_TYPES.includes(file.type as AllowedCoverMimeType)) {
    return {
      valid: false,
      error: `Invalid file type "${file.type || "unknown"}". Only JPEG, PNG, and WebP are allowed.`,
    };
  }

  if (file.size > MAX_COVER_FILE_SIZE) {
    const sizeInMb = (file.size / (1024 * 1024)).toFixed(2);
    return {
      valid: false,
      error: `File size (${sizeInMb} MB) exceeds the maximum allowed limit of 5 MB.`,
    };
  }

  return { valid: true };
}

/**
 * Uploads a course cover to the 'course-covers' public bucket.
 * Enforces storage path RLS structure: {instructor_uid}/{course_id}/{filename}
 */
export async function uploadCourseCover({
  courseId,
  file,
  client,
}: {
  courseId: string;
  file: File;
  client?: AppSupabaseClient;
}): Promise<{ path: string; publicUrl: string }> {
  const validation = validateCourseCoverFile(file);
  if (!validation.valid) {
    throw new Error(validation.error || "Invalid course cover file");
  }

  const supabase = getClient(client);

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    throw new Error("Authentication required to upload course cover");
  }

  // Sanitize filename to alphanumeric and hyphens/underscores
  const extension = file.name.split(".").pop()?.toLowerCase() || "jpg";
  const sanitizedName = file.name
    .replace(/\.[^/.]+$/, "")
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .substring(0, 40);
  const timestamp = Date.now();
  const fileName = `${timestamp}-${sanitizedName}.${extension}`;

  // Storage path strictly matching RLS: {instructor_uid}/{course_id}/{filename}
  const storagePath = `${user.id}/${courseId}/${fileName}`;

  const { error: uploadError } = await supabase.storage
    .from("course-covers")
    .upload(storagePath, file, {
      cacheControl: "3600",
      upsert: false,
      contentType: file.type,
    });

  if (uploadError) {
    throw new Error(`Failed to upload course cover: ${uploadError.message}`);
  }

  const { data: publicUrlData } = supabase.storage
    .from("course-covers")
    .getPublicUrl(storagePath);

  return {
    path: storagePath,
    publicUrl: publicUrlData.publicUrl,
  };
}

/**
 * Deletes a course cover file from the 'course-covers' bucket.
 * Prevents orphaned storage files when covers are updated or removed.
 */
export async function deleteCourseCover({
  path,
  client,
}: {
  path: string;
  client?: AppSupabaseClient;
}): Promise<void> {
  if (!path) return;

  const supabase = getClient(client);

  // If path is a full public URL, extract the relative storage path inside bucket
  let relativePath = path;
  const bucketMarker = "/course-covers/";
  if (path.includes(bucketMarker)) {
    relativePath = path.split(bucketMarker)[1];
  }

  const { error } = await supabase.storage
    .from("course-covers")
    .remove([relativePath]);

  if (error) {
    throw new Error(`Failed to delete course cover: ${error.message}`);
  }
}

/**
 * Resolves a course cover image URL.
 * Handles both public URLs and storage paths in the 'course-covers' bucket.
 */
export function getCourseCoverUrl(
  path: string | null | undefined,
  client?: AppSupabaseClient
): string | null {
  if (!path) return null;

  if (path.startsWith("http://") || path.startsWith("https://") || path.startsWith("/")) {
    return path;
  }

  const supabase = getClient(client);
  const { data } = supabase.storage.from("course-covers").getPublicUrl(path);
  return data?.publicUrl || null;
}

/**
 * Obtains an authorized, short-lived signed URL for accessing private lesson media.
 * Enforces path structure verification: path must strictly belong to {courseId}/{lessonId}/*.
 * Never trusts raw unverified paths from client input.
 */
export async function getLessonMediaSignedUrl({
  courseId,
  lessonId,
  mediaPath,
  expiresInSeconds = 3600,
  client,
}: {
  courseId: string;
  lessonId: string;
  mediaPath: string;
  expiresInSeconds?: number;
  client?: AppSupabaseClient;
}): Promise<string | null> {
  if (!courseId || !lessonId || !mediaPath) {
    return null;
  }

  // If already an absolute external web URL (e.g. mock or external video host), return safely
  if (mediaPath.startsWith("http://") || mediaPath.startsWith("https://")) {
    return mediaPath;
  }

  // Extract relative storage path inside bucket if full bucket marker is included
  let cleanPath = mediaPath;
  const bucketMarker = "/lesson-media/";
  if (cleanPath.includes(bucketMarker)) {
    cleanPath = cleanPath.split(bucketMarker)[1];
  }

  // Prevent path traversal sequences and backslash directory escaping
  if (cleanPath.includes("..") || cleanPath.includes("\\")) {
    throw new Error(
      "Access Denied: Path traversal sequences are strictly prohibited."
    );
  }

  // Security check: cleanPath must strictly start with "{courseId}/{lessonId}/"
  const expectedPrefix = `${courseId}/${lessonId}/`;
  if (!cleanPath.startsWith(expectedPrefix)) {
    throw new Error(
      `Access Denied: Requested media path does not match the active course and lesson security context.`
    );
  }

  const supabase = getClient(client);

  const { data, error } = await supabase.storage
    .from("lesson-media")
    .createSignedUrl(cleanPath, expiresInSeconds);

  if (error) {
    throw new Error(`Failed to generate signed URL for lesson media: ${error.message}`);
  }

  return data?.signedUrl || null;
}
