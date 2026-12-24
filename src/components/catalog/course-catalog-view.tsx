"use client";

import * as React from "react";
import Link from "next/link";
import { useCatalogCourses } from "@/hooks/use-courses";
import type { CourseLevel, CourseWithInstructor } from "@/types/database";
import { getCourseCoverUrl } from "@/services/storage.service";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Alert } from "@/components/ui/alert";
import {
  Search,
  BookOpen,
  Clock,
  User,
  RotateCcw,
  Sparkles,
} from "lucide-react";

type SortOption = "newest" | "title-asc" | "duration-asc" | "duration-desc";

export function CourseCatalogView() {
  const [searchTerm, setSearchTerm] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [selectedCategory, setSelectedCategory] = React.useState<string>("all");
  const [selectedLevel, setSelectedLevel] = React.useState<CourseLevel | "all">("all");
  const [sortBy, setSortBy] = React.useState<SortOption>("newest");

  // Debounce search input to avoid excessive refetches while typing
  React.useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchTerm.trim());
    }, 300);
    return () => clearTimeout(handler);
  }, [searchTerm]);

  const queryFilters = React.useMemo(() => {
    const filters: {
      search?: string;
      category?: string;
      level?: CourseLevel;
    } = {};

    if (debouncedSearch) {
      filters.search = debouncedSearch;
    }
    if (selectedCategory && selectedCategory !== "all") {
      filters.category = selectedCategory;
    }
    if (selectedLevel && selectedLevel !== "all") {
      filters.level = selectedLevel;
    }

    return filters;
  }, [debouncedSearch, selectedCategory, selectedLevel]);

  const {
    data: courses,
    isLoading,
    error,
    refetch,
    isFetching,
  } = useCatalogCourses(queryFilters);

  // Extract unique categories from catalog results
  const availableCategories = React.useMemo(() => {
    const categoriesSet = new Set<string>();
    courses?.forEach((course) => {
      if (course.category) categoriesSet.add(course.category);
    });
    return Array.from(categoriesSet).sort();
  }, [courses]);

  // Client-side sort
  const sortedCourses = React.useMemo(() => {
    if (!courses) return [];
    const list = [...courses];

    switch (sortBy) {
      case "newest":
        return list.sort(
          (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );
      case "title-asc":
        return list.sort((a, b) => a.title.localeCompare(b.title));
      case "duration-asc":
        return list.sort((a, b) => a.estimated_duration_minutes - b.estimated_duration_minutes);
      case "duration-desc":
        return list.sort((a, b) => b.estimated_duration_minutes - a.estimated_duration_minutes);
      default:
        return list;
    }
  }, [courses, sortBy]);

  const hasActiveFilters =
    Boolean(debouncedSearch) || selectedCategory !== "all" || selectedLevel !== "all";

  const handleResetFilters = () => {
    setSearchTerm("");
    setDebouncedSearch("");
    setSelectedCategory("all");
    setSelectedLevel("all");
    setSortBy("newest");
  };

  const formatDuration = (minutes: number) => {
    if (!minutes || minutes <= 0) return "Self-paced";
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    if (hours === 0) return `${mins}m`;
    if (mins === 0) return `${hours}h`;
    return `${hours}h ${mins}m`;
  };

  return (
    <div className="space-y-8">
      {/* Catalog Hero Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-linear-to-r from-blue-900 via-indigo-900 to-slate-900 text-white p-6 sm:p-8 md:p-12 shadow-md">
        <div className="relative z-10 max-w-3xl space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/20 text-blue-200 border border-blue-400/30 text-xs font-semibold uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5" />
            <span>EduCore Public Course Catalog</span>
          </div>
          <h1 className="text-2xl sm:text-3xl md:text-5xl font-black tracking-tight text-white">
            Learn with Direction. Advance Your Career.
          </h1>
          <p className="text-base md:text-lg text-blue-100/90 leading-relaxed max-w-2xl">
            Explore peer-reviewed curriculum developed by senior industry instructors.
            Enroll directly and track your progress through our unified enterprise learning workspace.
          </p>
        </div>
        <div className="absolute -right-10 -bottom-10 w-96 h-96 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />
      </div>

      {/* Search, Filter, and Sort Controls */}
      <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-4 sm:p-5 shadow-xs space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          {/* Keyword Search */}
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
            <Input
              type="text"
              placeholder="Search published courses by title..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 text-sm"
              aria-label="Search courses"
            />
          </div>

          {/* Category Dropdown */}
          <div className="md:col-span-3">
            <Select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              aria-label="Filter by category"
            >
              <option value="all">All Categories</option>
              {availableCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </Select>
          </div>

          {/* Level Dropdown */}
          <div className="md:col-span-2">
            <Select
              value={selectedLevel}
              onChange={(e) => setSelectedLevel(e.target.value as CourseLevel | "all")}
              aria-label="Filter by difficulty level"
            >
              <option value="all">All Levels</option>
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
            </Select>
          </div>

          {/* Sort By Dropdown */}
          <div className="md:col-span-2">
            <Select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              aria-label="Sort courses"
            >
              <option value="newest">Newest First</option>
              <option value="title-asc">Title: A to Z</option>
              <option value="duration-asc">Duration: Shortest</option>
              <option value="duration-desc">Duration: Longest</option>
            </Select>
          </div>
        </div>

        {/* Active Filter Indicators & Reset Action */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-100 dark:border-gray-800 text-xs text-gray-500">
          <div className="flex items-center gap-2">
            <span className="font-medium text-gray-700 dark:text-gray-300">
              {isLoading
                ? "Searching catalog..."
                : `${sortedCourses.length} published ${sortedCourses.length === 1 ? "course" : "courses"} found`}
            </span>
            {isFetching && !isLoading && (
              <span className="text-blue-600 dark:text-blue-400 animate-pulse font-medium">
                (updating...)
              </span>
            )}
          </div>

          {hasActiveFilters && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleResetFilters}
              className="h-7 text-xs flex items-center gap-1.5"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset Filters</span>
            </Button>
          )}
        </div>
      </div>

      {/* Error Boundary with Retry */}
      {error && (
        <Alert variant="error" title="Failed to load course catalog">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mt-2">
            <span>{error.message}</span>
            <Button size="sm" variant="outline" onClick={() => refetch()} className="self-start">
              Retry
            </Button>
          </div>
        </Alert>
      )}

      {/* Loading Skeletons */}
      {isLoading && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="animate-pulse rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 overflow-hidden"
            >
              <div className="h-44 bg-gray-200 dark:bg-gray-800" />
              <div className="p-5 space-y-3">
                <div className="flex gap-2">
                  <div className="h-5 w-16 bg-gray-200 dark:bg-gray-800 rounded" />
                  <div className="h-5 w-20 bg-gray-200 dark:bg-gray-800 rounded" />
                </div>
                <div className="h-6 w-3/4 bg-gray-200 dark:bg-gray-800 rounded" />
                <div className="h-4 w-full bg-gray-200 dark:bg-gray-800 rounded" />
                <div className="h-4 w-2/3 bg-gray-200 dark:bg-gray-800 rounded" />
                <div className="pt-4 border-t border-gray-100 dark:border-gray-800 flex justify-between items-center">
                  <div className="h-4 w-24 bg-gray-200 dark:bg-gray-800 rounded" />
                  <div className="h-4 w-16 bg-gray-200 dark:bg-gray-800 rounded" />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Empty State */}
      {!isLoading && !error && sortedCourses.length === 0 && (
        <div className="rounded-xl border border-dashed border-gray-300 dark:border-gray-800 bg-white dark:bg-gray-900/50 p-8 sm:p-12 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 mx-auto flex items-center justify-center">
            <BookOpen className="w-6 h-6" />
          </div>
          <div className="max-w-md mx-auto space-y-1">
            <h3 className="text-lg font-bold text-gray-900 dark:text-gray-100">
              No published courses found
            </h3>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              {hasActiveFilters
                ? "No courses match your search. Try adjusting your filters."
                : "There are currently no published courses available in the catalog. Check back soon!"}
            </p>
          </div>
          {hasActiveFilters && (
            <Button variant="outline" size="sm" onClick={handleResetFilters}>
              Reset Filters
            </Button>
          )}
        </div>
      )}

      {/* Course Cards Grid */}
      {!isLoading && !error && sortedCourses.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6" data-testid="course-catalog-grid">
          {sortedCourses.map((course) => (
            <CourseCatalogCard key={course.id} course={course} formatDuration={formatDuration} />
          ))}
        </div>
      )}
    </div>
  );
}

interface CourseCatalogCardProps {
  course: CourseWithInstructor;
  formatDuration: (minutes: number) => string;
}

function CourseCatalogCard({ course, formatDuration }: CourseCatalogCardProps) {
  const coverUrl = getCourseCoverUrl(course.cover_image_path);

  return (
    <Link
      href={`/courses/${course.slug}`}
      className="group flex flex-col rounded-xl border border-gray-200 bg-white shadow-xs hover:shadow-md transition-all duration-200 overflow-hidden dark:border-gray-800 dark:bg-gray-900 focus:outline-hidden focus:ring-2 focus:ring-blue-500"
      data-testid={`catalog-course-card-${course.slug}`}
    >
      {/* Course Cover Image or Fallback */}
      <div className="relative h-44 w-full bg-linear-to-br from-blue-700 via-indigo-800 to-slate-900 flex items-center justify-center overflow-hidden">
        {coverUrl ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={coverUrl}
            alt={course.title}
            className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
            onError={(e) => {
              (e.target as HTMLElement).style.display = "none";
            }}
          />
        ) : (
          <div className="flex flex-col items-center justify-center text-white/80 p-4 text-center">
            <BookOpen className="w-10 h-10 mb-2 opacity-60" />
            <span className="text-xs font-semibold tracking-wider uppercase opacity-80">
              {course.category}
            </span>
          </div>
        )}

        {/* Level Badge Overlay */}
        <div className="absolute top-3 right-3 z-10">
          <Badge
            variant={
              course.level === "advanced"
                ? "danger"
                : course.level === "intermediate"
                  ? "warning"
                  : "default"
            }
            className="capitalize text-xs font-medium shadow-xs"
          >
            {course.level}
          </Badge>
        </div>
      </div>

      {/* Course Content */}
      <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-blue-600 dark:text-blue-400 uppercase tracking-wide">
              {course.category}
            </span>
          </div>
          <h2 className="text-lg font-bold text-gray-900 dark:text-gray-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors line-clamp-2">
            {course.title}
          </h2>
          <p className="text-sm text-gray-600 dark:text-gray-400 line-clamp-2 leading-relaxed">
            {course.description || "Comprehensive hands-on curriculum with guided lessons and resources."}
          </p>
        </div>

        {/* Metadata Footer */}
        <div className="pt-4 border-t border-gray-100 dark:border-gray-800 flex items-center justify-between text-xs text-gray-500 dark:text-gray-400">
          {/* Instructor Profile */}
          <div className="flex items-center gap-2 truncate max-w-[180px]">
            {course.instructor?.avatar_url ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={course.instructor.avatar_url}
                alt={course.instructor.full_name || "Instructor"}
                className="w-5 h-5 rounded-full object-cover shrink-0"
              />
            ) : (
              <div className="w-5 h-5 rounded-full bg-blue-100 dark:bg-blue-950 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                <User className="w-3 h-3" />
              </div>
            )}
            <span className="font-medium text-gray-700 dark:text-gray-300 truncate">
              {course.instructor?.full_name || "Instructor"}
            </span>
          </div>

          {/* Duration */}
          <div className="flex items-center gap-1 font-medium text-gray-600 dark:text-gray-400 shrink-0">
            <Clock className="w-3.5 h-3.5 text-gray-400" />
            <span>{formatDuration(course.estimated_duration_minutes)}</span>
          </div>
        </div>
      </div>
    </Link>
  );
}
