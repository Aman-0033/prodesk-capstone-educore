"use client";

import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import {
  uploadCourseCover,
  validateCourseCoverFile,
} from "@/services/storage.service";
import { UploadCloud, Image as ImageIcon, Trash2, CheckCircle2 } from "lucide-react";

interface CoverUploaderProps {
  courseId: string;
  currentCoverUrl?: string | null;
  onCoverChange: (publicUrl: string | null) => void;
  disabled?: boolean;
}

export function CoverUploader({
  courseId,
  currentCoverUrl,
  onCoverChange,
  disabled = false,
}: CoverUploaderProps) {
  const [isUploading, setIsUploading] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setErrorMessage(null);
    setSuccessMessage(null);

    // 1. Client-side validation before network request
    const validation = validateCourseCoverFile(file);
    if (!validation.valid) {
      const msg = validation.error || "Invalid image file";
      setErrorMessage(msg);
      toast.error(msg);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    setIsUploading(true);

    try {
      // 2. Upload to Supabase Storage bucket 'course-covers'
      const { publicUrl } = await uploadCourseCover({
        courseId,
        file,
      });

      // 3. Staged replacement: do NOT delete previous cover from storage yet.
      // The previous cover is only cleaned up after the database record has successfully updated.
      onCoverChange(publicUrl);
      setSuccessMessage("Cover image uploaded. Save course to apply changes.");
      toast.success("Cover image uploaded successfully");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to upload image";
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleRemoveCover = () => {
    if (!currentCoverUrl) return;

    setErrorMessage(null);
    setSuccessMessage(null);

    // Staged removal: do NOT delete immediately from storage before form save.
    // The previous cover reference will be cleared upon successful database update.
    onCoverChange(null);
    setSuccessMessage("Cover image removed from draft. Save course to apply changes.");
    toast.info("Cover image removed from draft");
  };

  return (
    <div className="space-y-3">
      {errorMessage && (
        <Alert variant="error" title="Upload Error">
          {errorMessage}
        </Alert>
      )}

      {successMessage && (
        <Alert variant="success" title="Success">
          {successMessage}
        </Alert>
      )}

      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleFileSelect}
        className="hidden"
        disabled={disabled || isUploading}
        aria-label="Upload course cover file"
      />

      {/* Preview and Upload Box */}
      <div className="rounded-xl border border-dashed border-gray-300 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/30 p-4 transition-all">
        {currentCoverUrl ? (
          <div className="space-y-3">
            <div className="relative h-48 w-full rounded-lg overflow-hidden bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={currentCoverUrl}
                alt="Course cover preview"
                className="h-full w-full object-cover"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="w-4 h-4" />
                <span>Cover image active</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={disabled || isUploading}
                  className="text-xs flex items-center gap-1.5"
                >
                  <UploadCloud className="w-3.5 h-3.5" />
                  <span>Replace Image</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleRemoveCover}
                  disabled={disabled || isUploading}
                  className="text-xs text-red-600 hover:text-red-700 hover:border-red-300 flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove</span>
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-6 text-center space-y-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
              <ImageIcon className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-gray-800 dark:text-gray-200">
                Course Cover Image
              </p>
              <p className="text-xs text-gray-500 dark:text-gray-400 max-w-xs">
                Supports JPEG, PNG, and WebP (up to 5 MB). Displayed on the course card and catalog.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              disabled={disabled || isUploading}
              isLoading={isUploading}
              className="flex items-center gap-2 text-xs"
            >
              <UploadCloud className="w-4 h-4" />
              <span>{isUploading ? "Uploading to storage..." : "Choose Cover File"}</span>
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
