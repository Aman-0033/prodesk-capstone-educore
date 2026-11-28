"use client";

import * as React from "react";
import Link from "next/link";
import { useInstructorCourses } from "@/hooks/use-courses";
import { useAuthStore } from "@/stores/auth-store";
import { CourseCard } from "./course-card";
import { CourseDeleteDialog } from "./course-delete-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Alert } from "@/components/ui/alert";
import {
  BookOpen,
  PlusCircle,
  Search,
  Filter,
  RefreshCw,
} from "lucide-react";
import type { Course } from "@/types/database";

interface CourseListViewProps {
  initialInstructorId?: string;
}

export function CourseListView({ initialInstructorId }: CourseListViewProps) {
  const storeUser = useAuthStore((state) => state.user);
  const instructorId = initialInstructorId || storeUser?.id || "";

  // Query authenticated instructor courses
  const {
    data: courses = [],
    isLoading,
    isError,
    error,
    refetch,
    isFetching,
  } = useInstructorCourses(instructorId);

  // Search and filter states
  const [searchQuery, setSearchQuery] = React.useState("");
  const [selectedCategory, setSelectedCategory] = React.useState<string>("all");
  const [selectedStatus, setSelectedStatus] = React.useState<string>("all");

  // Delete modal state
  const [courseToDelete, setCourseToDelete] = React.useState<Course | null>(null);

  // Extract unique categories from current courses
  const categories = React.useMemo(() => {
    const set = new Set<string>();
    courses.forEach((c) => {
      if (c.category) set.add(c.category);
    });
    return Array.from(set).sort();
  }, [courses]);

  // Filtered courses
  const filteredCourses = React.useMemo(() => {
    return courses.filter((course) => {
      const matchesSearch =
        searchQuery.trim() === "" ||
        course.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (course.description && course.description.toLowerCase().includes(searchQuery.toLowerCase())) ||
        course.slug.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesCategory =
        selectedCategory === "all" || course.category === selectedCategory;

      const matchesStatus =
        selectedStatus === "all" || course.status === selectedStatus;

      return matchesSearch && matchesCategory && matchesStatus;
    });
  }, [courses, searchQuery, selectedCategory, selectedStatus]);

  // 1. Loading State
  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="h-8 w-48 bg-gray-200 dark:bg-gray-800 rounded animate-pulse" />
          <div className="h-10 w-36 bg-gray-200 dark:bg-gray-800 rounded animate-pulse" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 overflow-hidden shadow-xs animate-pulse"
            >
              <div className="h-44 bg-gray-200 dark:bg-gray-800" />
              <div className="p-5 space-y-3">
                <div className="h-4 w-24 bg-gray-200 dark:bg-gray-800 rounded" />
                <div className="h-6 w-3/4 bg-gray-200 dark:bg-gray-800 rounded" />
                <div className="h-4 w-full bg-gray-200 dark:bg-gray-800 rounded" />
                <div className="h-9 w-full bg-gray-200 dark:bg-gray-800 rounded pt-3" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // 2. Error State with retry
  if (isError) {
    return (
      <div className="space-y-4">
        <Alert variant="error" title="Failed to load instructor courses">
          {error?.message || "An unexpected error occurred while communicating with Supabase."}
        </Alert>
        <Button
          variant="outline"
          size="md"
          onClick={() => refetch()}
          className="flex items-center gap-2"
        >
          <RefreshCw className="w-4 h-4" />
          <span>Retry Query</span>
        </Button>
      </div>
    );
  }

  // 3. Main View
  return (
    <div className="space-y-6">
      {/* Top Controls: Title, Refetch, Create CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-gray-900 dark:text-gray-100 flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            <span>Course Management</span>
            <span className="text-xs font-normal text-gray-500 bg-gray-100 dark:bg-gray-800 px-2 py-0.5 rounded-full ml-1">
              {courses.length} {courses.length === 1 ? "course" : "courses"}
            </span>
          </h2>
          <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-1">
            Manage your draft and published courses, edit content, and organize curriculums.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
            className="flex items-center gap-1.5"
            title="Refresh courses"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? "animate-spin" : ""}`} />
            <span className="hidden sm:inline">Refresh</span>
          </Button>

          <Button
            asChild
            variant="primary"
            size="sm"
            className="flex items-center gap-1.5"
          >
            <Link href="/instructor/courses/new">
              <PlusCircle className="w-4 h-4" />
              <span>Create Course</span>
            </Link>
          </Button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-xs dark:border-gray-800 dark:bg-gray-900">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          {/* Search Input */}
          <div className="sm:col-span-6 relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
            <Input
              type="text"
              placeholder="Search by title, description, or slug..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 text-xs sm:text-sm"
            />
          </div>

          {/* Category Filter */}
          <div className="sm:col-span-3">
            <Select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="text-xs sm:text-sm"
              aria-label="Filter by category"
            >
              <option value="all">All Categories ({categories.length})</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </Select>
          </div>

          {/* Status Filter */}
          <div className="sm:col-span-3">
            <Select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="text-xs sm:text-sm"
              aria-label="Filter by publication status"
            >
              <option value="all">All Statuses</option>
              <option value="draft">Drafts</option>
              <option value="published">Published</option>
            </Select>
          </div>
        </div>
      </div>

      {/* 4. Empty State */}
      {courses.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-gray-300 dark:border-gray-800 bg-white dark:bg-gray-900/50 p-12 text-center space-y-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400">
            <BookOpen className="h-7 w-7" />
          </div>
          <div className="max-w-md space-y-1">
            <h3 className="text-lg font-bold text-gray-900 dark:text-gray-100">
              No courses created yet
            </h3>
            <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400">
              Start building your course catalog. Create a draft course, design sections, and upload lesson materials.
            </p>
          </div>
          <Button asChild variant="primary" size="md">
            <Link href="/instructor/courses/new" className="flex items-center gap-2">
              <PlusCircle className="w-4 h-4" />
              <span>Create Your First Course</span>
            </Link>
          </Button>
        </div>
      ) : filteredCourses.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-8 text-center space-y-3">
          <Filter className="w-8 h-8 text-gray-400" />
          <h4 className="text-base font-semibold text-gray-900 dark:text-gray-100">
            No matching courses found
          </h4>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            No courses matched your current filter criteria: &quot;{searchQuery}&quot;. Try adjusting your search query or filters.
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setSearchQuery("");
              setSelectedCategory("all");
              setSelectedStatus("all");
            }}
          >
            Clear Filters
          </Button>
        </div>
      ) : (
        /* 5. Course Grid */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredCourses.map((course) => (
            <CourseCard
              key={course.id}
              course={course}
              onDeleteClick={(target) => setCourseToDelete(target)}
            />
          ))}
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <CourseDeleteDialog
        course={courseToDelete}
        isOpen={Boolean(courseToDelete)}
        onClose={() => setCourseToDelete(null)}
        onDeleted={() => setCourseToDelete(null)}
      />
    </div>
  );
}
