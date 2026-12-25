"use client";

import * as React from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  BookOpen,
  Clock,
  Edit,
  Trash2,
  Calendar,
  Layers,
} from "lucide-react";
import type { Course } from "@/types/database";

interface CourseCardProps {
  course: Course;
  onDeleteClick: (course: Course) => void;
}

export function CourseCard({ course, onDeleteClick }: CourseCardProps) {
  const isPublished = course.status === "published";
  const formattedDate = new Date(course.updated_at || course.created_at).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  return (
    <div className="group flex flex-col rounded-xl border border-gray-200 bg-white shadow-xs hover:shadow-md transition-all duration-200 overflow-hidden dark:border-gray-800 dark:bg-gray-900">
      {/* Cover Image / Thumbnail Area */}
      <div className="relative h-44 w-full bg-linear-to-br from-blue-700 to-indigo-900 flex items-center justify-center overflow-hidden">
        {course.cover_image_path ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={course.cover_image_path}
            alt={course.title}
            className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
            onError={(e) => {
              // Graceful fallback if image fails to load
              (e.target as HTMLElement).style.display = "none";
            }}
          />
        ) : (
          <div className="flex flex-col items-center justify-center text-white/80 p-4 text-center">
            <BookOpen className="w-10 h-10 mb-2 opacity-60" />
            <span className="text-xs font-medium tracking-wide uppercase opacity-75">
              {course.category}
            </span>
          </div>
        )}

        {/* Status Badge overlay */}
        <div className="absolute top-3 right-3 z-10">
          <Badge
            variant={isPublished ? "success" : "warning"}
            className="font-medium shadow-xs text-xs"
          >
            {isPublished ? (
              <span className="flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Published
              </span>
            ) : (
              <span className="flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                Draft
              </span>
            )}
          </Badge>
        </div>

        {/* Level badge overlay */}
        <div className="absolute bottom-3 left-3 z-10">
          <Badge variant="secondary" className="bg-black/60 text-white backdrop-blur-xs text-xs capitalize border-transparent">
            {course.level}
          </Badge>
        </div>
      </div>

      {/* Card Body */}
      <div className="flex flex-1 flex-col p-5 space-y-3">
        {/* Category & Duration meta */}
        <div className="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400">
          <span className="font-semibold text-blue-600 dark:text-blue-400 uppercase tracking-wider text-[11px]">
            {course.category}
          </span>
          <span className="flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" />
            {course.estimated_duration_minutes} min
          </span>
        </div>

        {/* Course Title */}
        <h3 className="text-base font-bold text-gray-900 dark:text-gray-100 line-clamp-1 group-hover:text-blue-600 transition-colors">
          <Link href={`/instructor/courses/${course.id}/edit`}>
            {course.title}
          </Link>
        </h3>

        {/* Description */}
        <p className="text-xs text-gray-600 dark:text-gray-400 line-clamp-2 leading-relaxed flex-1">
          {course.description || "No description provided for this course."}
        </p>

        {/* Timestamp & slug */}
        <div className="flex items-center justify-between text-[11px] text-gray-400 dark:text-gray-500 border-t border-gray-100 dark:border-gray-800 pt-3">
          <span className="flex items-center gap-1">
            <Calendar className="w-3 h-3" />
            Updated {formattedDate}
          </span>
          <span className="font-mono truncate max-w-[120px]" title={course.slug}>
            /{course.slug}
          </span>
        </div>

        {/* Actions bar */}
        <div className="flex flex-wrap items-center gap-2 pt-2">
          <Button
            asChild
            variant="outline"
            size="sm"
            className="flex-1 text-xs flex items-center justify-center gap-1.5"
          >
            <Link href={`/instructor/courses/${course.id}/curriculum`}>
              <Layers className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>Curriculum</span>
            </Link>
          </Button>

          <Button
            asChild
            variant="outline"
            size="sm"
            className="flex-1 text-xs flex items-center justify-center gap-1.5"
          >
            <Link href={`/instructor/courses/${course.id}/edit`}>
              <Edit className="w-3.5 h-3.5" />
              <span>Edit</span>
            </Link>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => onDeleteClick(course)}
            aria-label={`Delete ${course.title}`}
            className="px-2.5 text-gray-400 hover:text-red-600 hover:border-red-300 dark:hover:text-red-400 dark:hover:border-red-800 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>
    </div>
  );
}
