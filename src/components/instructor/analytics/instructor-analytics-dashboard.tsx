"use client";

import * as React from "react";
import Link from "next/link";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import { useAuthStore } from "@/stores/auth-store";
import { useInstructorAnalytics } from "@/hooks/use-analytics";
import type {
  AnalyticsDateFilter,
  CoursePerformanceMetric,
} from "@/services/analytics.service";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import {
  BarChart3,
  BookOpen,
  CheckCircle2,
  FileText,
  Users,
  GraduationCap,
  TrendingUp,
  RefreshCw,
  PlusCircle,
  Percent,
  Calendar,
} from "lucide-react";

const PIE_COLORS = ["#10b981", "#f59e0b", "#6366f1", "#3b82f6"];
const emptySubscribe = () => () => {};

export function InstructorAnalyticsDashboard() {
  const storeUser = useAuthStore((state) => state.user);
  const instructorId = storeUser?.id || "";

  const [dateFilter, setDateFilter] = React.useState<AnalyticsDateFilter>("30d");
  const isMounted = React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const {
    data: analytics,
    isLoading,
    isError,
    error,
    refetch,
    isFetching,
  } = useInstructorAnalytics(instructorId, dateFilter);

  const filterOptions: Array<{ id: AnalyticsDateFilter; label: string }> = [
    { id: "7d", label: "Last 7 Days" },
    { id: "30d", label: "Last 30 Days" },
    { id: "90d", label: "Last 90 Days" },
    { id: "all", label: "All History" },
  ];

  if (isLoading) {
    return (
      <div className="space-y-8 animate-pulse" data-testid="analytics-loading">
        <div className="h-8 w-64 bg-gray-200 dark:bg-gray-800 rounded" />
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 sm:gap-3.5">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-28 bg-gray-200 dark:bg-gray-800 rounded-xl" />
          ))}
        </div>
        <div className="h-80 bg-gray-200 dark:bg-gray-800 rounded-2xl" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="h-72 bg-gray-200 dark:bg-gray-800 rounded-2xl" />
          <div className="h-72 bg-gray-200 dark:bg-gray-800 rounded-2xl" />
        </div>
      </div>
    );
  }

  if (isError || !analytics) {
    return (
      <div className="space-y-6 max-w-2xl mx-auto py-8">
        <Alert variant="error" title="Analytics Load Failure">
          {error?.message ||
            "Unable to aggregate analytics for this instructor account under PostgreSQL Row Level Security."}
        </Alert>
        <Button
          variant="primary"
          onClick={() => refetch()}
          className="flex items-center gap-2"
        >
          <RefreshCw className="w-4 h-4" />
          <span>Retry Loading Analytics</span>
        </Button>
      </div>
    );
  }

  const hasCourses = analytics.totalCourses > 0;
  const hasEnrollments = analytics.totalEnrollments > 0;

  return (
    <div className="space-y-8" data-testid="instructor-analytics-dashboard">
      {/* Top Header & Date Filter Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-gray-200 dark:border-gray-800 pb-6">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Real-Time Performance</span>
            </span>
            {isFetching && (
              <span className="inline-flex items-center gap-1 text-[11px] text-gray-500 animate-spin">
                <RefreshCw className="w-3 h-3" />
              </span>
            )}
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-gray-900 dark:text-gray-100 flex items-center gap-2">
            <span>Course & Learner Analytics</span>
          </h1>
          <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400">
            Performance metrics derived exclusively from verified Supabase database records.
          </p>
        </div>

        {/* Date Filter Segmented Controls */}
        <div className="grid grid-cols-2 sm:flex sm:flex-nowrap items-center gap-1.5 bg-gray-100 dark:bg-gray-800/80 p-1 rounded-xl w-full sm:w-auto self-start md:self-auto border border-gray-200/80 dark:border-gray-700/60">
          <Calendar className="w-4 h-4 text-gray-400 ml-2 mr-1 hidden sm:block shrink-0" />
          {filterOptions.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setDateFilter(opt.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap text-center transition-all ${
                dateFilter === opt.id
                  ? "bg-white dark:bg-gray-700 text-blue-600 dark:text-blue-300 shadow-xs font-semibold"
                  : "text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white"
              }`}
              data-testid={`filter-${opt.id}`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Empty State when Instructor has 0 courses */}
      {!hasCourses && (
        <div className="rounded-2xl border border-dashed border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 p-12 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center mx-auto">
            <BookOpen className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-lg font-bold text-gray-900 dark:text-gray-100">
              No Courses Authored Yet
            </h3>
            <p className="text-sm text-gray-500 dark:text-gray-400 max-w-md mx-auto">
              Create your first curriculum in Instructor Studio to start tracking enrollments, completions, and learner engagement.
            </p>
          </div>
          <Button asChild variant="primary" size="md">
            <Link href="/instructor/courses/new" className="flex items-center gap-2">
              <PlusCircle className="w-4 h-4" />
              <span>Create First Course</span>
            </Link>
          </Button>
        </div>
      )}

      {hasCourses && (
        <>
          {/* Summary KPI Cards Grid (8 Metrics) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
            {/* 1. Total Courses */}
            <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-3.5 shadow-xs space-y-1">
              <div className="flex items-center justify-between text-gray-500 dark:text-gray-400">
                <span className="text-[10px] font-medium uppercase tracking-wider">Total Courses</span>
                <BookOpen className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              </div>
              <div className="text-2xl font-black text-gray-900 dark:text-gray-100" data-testid="kpi-total-courses">
                {analytics.totalCourses}
              </div>
              <p className="text-[10px] text-gray-500 dark:text-gray-400 truncate" title="Authored under your profile">
                Total authored
              </p>
            </div>

            {/* 2. Published Courses */}
            <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-3.5 shadow-xs space-y-1">
              <div className="flex items-center justify-between text-gray-500 dark:text-gray-400">
                <span className="text-[10px] font-medium uppercase tracking-wider">Published</span>
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400" data-testid="kpi-published-courses">
                {analytics.publishedCourses}
              </div>
              <p className="text-[10px] text-gray-500 dark:text-gray-400 truncate">
                Live in catalog
              </p>
            </div>

            {/* 3. Draft Courses */}
            <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-3.5 shadow-xs space-y-1">
              <div className="flex items-center justify-between text-gray-500 dark:text-gray-400">
                <span className="text-[10px] font-medium uppercase tracking-wider">Drafts</span>
                <FileText className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              </div>
              <div className="text-2xl font-black text-amber-600 dark:text-amber-400" data-testid="kpi-draft-courses">
                {analytics.draftCourses}
              </div>
              <p className="text-[10px] text-gray-500 dark:text-gray-400 truncate">
                In preparation
              </p>
            </div>

            {/* 4. Curriculum Lessons */}
            <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-3.5 shadow-xs space-y-1">
              <div className="flex items-center justify-between text-gray-500 dark:text-gray-400">
                <span className="text-[10px] font-medium uppercase tracking-wider">Lessons</span>
                <BookOpen className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
              </div>
              <div className="text-2xl font-black text-cyan-600 dark:text-cyan-400" data-testid="kpi-curriculum-lessons">
                {analytics.totalCurriculumLessons}
              </div>
              <p className="text-[10px] text-gray-500 dark:text-gray-400 truncate" title="Unique curriculum lessons across all owned courses">
                Curriculum units
              </p>
            </div>

            {/* 5. Total Enrollments */}
            <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-3.5 shadow-xs space-y-1">
              <div className="flex items-center justify-between text-gray-500 dark:text-gray-400">
                <span className="text-[10px] font-medium uppercase tracking-wider">Enrollments</span>
                <Users className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              </div>
              <div className="text-2xl font-black text-indigo-600 dark:text-indigo-400" data-testid="kpi-total-enrollments">
                {analytics.totalEnrollments}
              </div>
              <p className="text-[10px] text-gray-500 dark:text-gray-400 truncate" title="Total course-learner registrations across published courses">
                Course enrollments
              </p>
            </div>

            {/* 6. Unique Learners */}
            <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-3.5 shadow-xs space-y-1">
              <div className="flex items-center justify-between text-gray-500 dark:text-gray-400">
                <span className="text-[10px] font-medium uppercase tracking-wider">Learners</span>
                <GraduationCap className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
              </div>
              <div className="text-2xl font-black text-teal-600 dark:text-teal-400" data-testid="kpi-unique-learners">
                {analytics.totalUniqueLearners}
              </div>
              <p className="text-[10px] text-gray-500 dark:text-gray-400 truncate" title="Distinct unique learner accounts enrolled across published courses">
                Unique learners
              </p>
            </div>

            {/* 7. Total Completed Lessons */}
            <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-3.5 shadow-xs space-y-1">
              <div className="flex items-center justify-between text-gray-500 dark:text-gray-400">
                <span className="text-[10px] font-medium uppercase tracking-wider">Completions</span>
                <CheckCircle2 className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
              </div>
              <div className="text-2xl font-black text-purple-600 dark:text-purple-400" data-testid="kpi-completed-lessons">
                {analytics.totalCompletedLessons}
              </div>
              <p className="text-[10px] text-gray-500 dark:text-gray-400 truncate" title="Completed learner-lesson progress records">
                Lesson records
              </p>
            </div>

            {/* 8. Average Course Completion Rate */}
            <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-3.5 shadow-xs space-y-1">
              <div className="flex items-center justify-between text-gray-500 dark:text-gray-400">
                <span className="text-[10px] font-medium uppercase tracking-wider">Avg Course %</span>
                <Percent className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              </div>
              <div className="text-2xl font-black text-blue-600 dark:text-blue-400" data-testid="kpi-avg-completion-rate">
                {analytics.averageCompletionRate}%
              </div>
              <p
                className="text-[10px] text-gray-500 dark:text-gray-400 truncate"
                title={`Arithmetic mean across enrolled published courses (Weighted Overall: ${analytics.overallCompletionRate}%)`}
              >
                Mean course %
              </p>
            </div>
          </div>

          {/* Section 1: Enrollment Trends Over Time */}
          <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 sm:p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="space-y-0.5">
                <h2 className="text-lg font-bold tracking-tight text-gray-900 dark:text-gray-100 flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>Enrollment Velocity & Cumulative Trends</span>
                </h2>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Actual enrollment timestamps across all owned published courses ({filterOptions.find((f) => f.id === dateFilter)?.label}).
                </p>
              </div>
              <div className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                Period Total: <span className="text-blue-600 dark:text-blue-400">{analytics.enrollmentTrends.reduce((sum, p) => sum + p.count, 0)} new enrollments</span>
              </div>
            </div>

            {isMounted && analytics.enrollmentTrends.length > 0 ? (
              <div className="h-72 w-full pt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={analytics.enrollmentTrends}
                    margin={{ top: 10, right: 30, left: 0, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="enrollmentGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.4} />
                        <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.0} />
                      </linearGradient>
                      <linearGradient id="cumulativeGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#6366f1" stopOpacity={0.2} />
                        <stop offset="95%" stopColor="#6366f1" stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                    <XAxis
                      dataKey="date"
                      tickLine={false}
                      stroke="#888888"
                      fontSize={11}
                      tickFormatter={(val: string) => {
                        const parts = val.split("-");
                        return parts.length === 3 ? `${parts[1]}/${parts[2]}` : val;
                      }}
                    />
                    <YAxis
                      allowDecimals={false}
                      tickLine={false}
                      stroke="#888888"
                      fontSize={11}
                    />
                    <Tooltip
                      content={({ active, payload, label }) => {
                        if (active && payload && payload.length) {
                          const count = payload.find((p) => p.dataKey === "count")?.value || 0;
                          const cumulative = payload.find((p) => p.dataKey === "cumulative")?.value || 0;
                          return (
                            <div className="rounded-lg bg-gray-900 text-white p-3 text-xs shadow-lg space-y-1 border border-gray-700">
                              <p className="font-semibold">{label}</p>
                              <p className="text-blue-300">New Enrollments: {count}</p>
                              <p className="text-indigo-300">Cumulative Total: {cumulative}</p>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Legend
                      verticalAlign="top"
                      align="right"
                      iconType="circle"
                      wrapperStyle={{ fontSize: 12, paddingBottom: 10 }}
                    />
                    <Area
                      type="monotone"
                      dataKey="count"
                      name="Daily New Enrollments"
                      stroke="#3b82f6"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#enrollmentGrad)"
                    />
                    <Area
                      type="monotone"
                      dataKey="cumulative"
                      name="Cumulative Enrollments"
                      stroke="#6366f1"
                      strokeWidth={1.5}
                      strokeDasharray="4 4"
                      fillOpacity={1}
                      fill="url(#cumulativeGrad)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-48 flex items-center justify-center text-center text-xs text-gray-500 border border-dashed rounded-xl">
                No enrollment activity recorded in the selected date window.
              </div>
            )}

            {/* Screen-reader / Accessible Summary Table */}
            <div className="sr-only">
              <h3>Enrollment Trends Data Summary</h3>
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>New Enrollments</th>
                    <th>Cumulative Enrollments</th>
                  </tr>
                </thead>
                <tbody>
                  {analytics.enrollmentTrends.map((p) => (
                    <tr key={p.date}>
                      <td>{p.date}</td>
                      <td>{p.count}</td>
                      <td>{p.cumulative}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Section 2: Course Performance Comparison Bar Chart */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 sm:p-6 shadow-xs space-y-4">
              <div className="space-y-0.5">
                <h2 className="text-lg font-bold tracking-tight text-gray-900 dark:text-gray-100 flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span>Course Enrollment & Completion Rates</span>
                </h2>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Compares learner enrollments and completion rates across all authored courses.
                </p>
              </div>

              {isMounted && analytics.coursePerformance.length > 0 ? (
                <div className="h-72 w-full pt-4">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={analytics.coursePerformance.map((c) => ({
                        ...c,
                        shortTitle: c.title.length > 18 ? `${c.title.substring(0, 18)}...` : c.title,
                      }))}
                      margin={{ top: 10, right: 30, left: 0, bottom: 20 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                      <XAxis
                        dataKey="shortTitle"
                        tickLine={false}
                        stroke="#888888"
                        fontSize={11}
                        interval={0}
                        angle={-15}
                        textAnchor="end"
                      />
                      <YAxis
                        yAxisId="left"
                        orientation="left"
                        stroke="#3b82f6"
                        allowDecimals={false}
                        fontSize={11}
                        label={{ value: "Enrollments", angle: -90, position: "insideLeft", fontSize: 10, fill: "#3b82f6" }}
                      />
                      <YAxis
                        yAxisId="right"
                        orientation="right"
                        stroke="#10b981"
                        domain={[0, 100]}
                        fontSize={11}
                        unit="%"
                        label={{ value: "Completion Rate", angle: 90, position: "insideRight", fontSize: 10, fill: "#10b981" }}
                      />
                      <Tooltip
                        content={({ active, payload }) => {
                          if (active && payload && payload.length) {
                            const data = payload[0].payload as CoursePerformanceMetric;
                            return (
                              <div className="rounded-lg bg-gray-900 text-white p-3 text-xs shadow-lg space-y-1 border border-gray-700">
                                <p className="font-semibold text-gray-100">{data.title}</p>
                                <p className="text-gray-400">Status: <span className="capitalize text-white">{data.status}</span></p>
                                <p className="text-blue-300">Enrollments: {data.enrollmentCount}</p>
                                <p className="text-emerald-300">Completion Rate: {data.completionRate}%</p>
                                <p className="text-purple-300">Lessons: {data.lessonCount}</p>
                              </div>
                            );
                          }
                          return null;
                        }}
                      />
                      <Legend verticalAlign="top" align="right" wrapperStyle={{ fontSize: 12 }} />
                      <Bar
                        yAxisId="left"
                        dataKey="enrollmentCount"
                        name="Enrollments"
                        fill="#3b82f6"
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        yAxisId="right"
                        dataKey="completionRate"
                        name="Completion Rate (%)"
                        fill="#10b981"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-48 flex items-center justify-center text-center text-xs text-gray-500 border border-dashed rounded-xl">
                  No courses available to render performance metrics.
                </div>
              )}
            </div>

            {/* Course Status Distribution (Published vs Drafts Donut Chart) */}
            <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 sm:p-6 shadow-xs space-y-4 flex flex-col justify-between">
              <div className="space-y-0.5">
                <h2 className="text-lg font-bold tracking-tight text-gray-900 dark:text-gray-100">
                  Publication Distribution
                </h2>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Ratio of live published courses to active drafts.
                </p>
              </div>

              {isMounted && analytics.totalCourses > 0 ? (
                <div className="h-56 w-full flex items-center justify-center">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={analytics.statusDistribution}
                        cx="50%"
                        cy="50%"
                        innerRadius={50}
                        outerRadius={75}
                        paddingAngle={5}
                        dataKey="value"
                      >
                        {analytics.statusDistribution.map((_, index) => (
                          <Cell
                            key={`cell-${index}`}
                            fill={PIE_COLORS[index % PIE_COLORS.length]}
                          />
                        ))}
                      </Pie>
                      <Tooltip
                        content={({ active, payload }) => {
                          if (active && payload && payload.length) {
                            const p = payload[0];
                            return (
                              <div className="rounded-lg bg-gray-900 text-white p-2 text-xs shadow-md">
                                {p.name}: <span className="font-bold">{p.value}</span>
                              </div>
                            );
                          }
                          return null;
                        }}
                      />
                      <Legend verticalAlign="bottom" height={36} wrapperStyle={{ fontSize: 12 }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-40 flex items-center justify-center text-xs text-gray-500 border border-dashed rounded-xl">
                  No courses recorded
                </div>
              )}

              <div className="pt-2 border-t border-gray-100 dark:border-gray-800 text-[11px] text-gray-500 flex justify-between">
                <span>Published: {analytics.publishedCourses}</span>
                <span>Drafts: {analytics.draftCourses}</span>
              </div>
            </div>
          </div>

          {/* Section 3: Completion Analytics & Learner Progress Brackets */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Completed vs Incomplete Lessons (Capacity Breakdown) */}
            <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 sm:p-6 shadow-xs space-y-4">
              <div className="space-y-0.5">
                <h2 className="text-lg font-bold tracking-tight text-gray-900 dark:text-gray-100">
                  Lesson Completion Capacity
                </h2>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Completed lessons vs remaining incomplete lessons across enrolled learners.
                </p>
              </div>

              {isMounted && analytics.completionBreakdown.length > 0 ? (
                <div className="h-64 w-full pt-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={analytics.completionBreakdown}
                      margin={{ top: 10, right: 20, left: 0, bottom: 20 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                      <XAxis
                        dataKey="title"
                        tickLine={false}
                        stroke="#888888"
                        fontSize={11}
                        interval={0}
                        angle={-15}
                        textAnchor="end"
                      />
                      <YAxis allowDecimals={false} tickLine={false} stroke="#888888" fontSize={11} />
                      <Tooltip
                        content={({ active, payload, label }) => {
                          if (active && payload && payload.length) {
                            const completed = payload.find((p) => p.dataKey === "completedLessons")?.value || 0;
                            const incomplete = payload.find((p) => p.dataKey === "incompleteLessons")?.value || 0;
                            return (
                              <div className="rounded-lg bg-gray-900 text-white p-3 text-xs shadow-lg space-y-1 border border-gray-700">
                                <p className="font-semibold">{label}</p>
                                <p className="text-emerald-400">Completed: {completed}</p>
                                <p className="text-gray-400">Incomplete: {incomplete}</p>
                              </div>
                            );
                          }
                          return null;
                        }}
                      />
                      <Legend verticalAlign="top" align="right" wrapperStyle={{ fontSize: 12 }} />
                      <Bar
                        dataKey="completedLessons"
                        name="Completed Lessons"
                        stackId="capacity"
                        fill="#10b981"
                      />
                      <Bar
                        dataKey="incompleteLessons"
                        name="Incomplete Lessons"
                        stackId="capacity"
                        fill="#cbd5e1"
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-48 flex items-center justify-center text-center text-xs text-gray-500 border border-dashed rounded-xl p-4">
                  {hasEnrollments
                    ? "Enrollments found but no lessons tracked."
                    : "Analytics will appear when learners enroll in your courses."}
                </div>
              )}
            </div>

            {/* Learner Progress Distribution */}
            <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 sm:p-6 shadow-xs space-y-4">
              <div className="space-y-0.5">
                <h2 className="text-lg font-bold tracking-tight text-gray-900 dark:text-gray-100">
                  Learner Progress Distribution
                </h2>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Distribution of enrolled learners categorized by course completion percentage.
                </p>
              </div>

              {isMounted && hasEnrollments ? (
                <div className="h-64 w-full pt-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={analytics.progressDistribution}
                      margin={{ top: 10, right: 20, left: 0, bottom: 10 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                      <XAxis dataKey="bracket" tickLine={false} stroke="#888888" fontSize={11} />
                      <YAxis allowDecimals={false} tickLine={false} stroke="#888888" fontSize={11} />
                      <Tooltip
                        content={({ active, payload, label }) => {
                          if (active && payload && payload.length) {
                            return (
                              <div className="rounded-lg bg-gray-900 text-white p-2 text-xs shadow-md">
                                {label} Completion: <span className="font-bold">{payload[0].value} learners</span>
                              </div>
                            );
                          }
                          return null;
                        }}
                      />
                      <Bar
                        dataKey="count"
                        name="Learners in Bracket"
                        fill="#6366f1"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-48 flex items-center justify-center text-center text-xs text-gray-500 border border-dashed rounded-xl p-4">
                  Analytics will appear when learners enroll in your courses.
                </div>
              )}
            </div>
          </div>

          {/* Section 4: Course Performance Data Table */}
          <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 overflow-hidden shadow-xs">
            <div className="p-5 border-b border-gray-200 dark:border-gray-800 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-gray-900 dark:text-gray-100">
                  Course Performance Breakdown
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Comprehensive audit table supporting all dashboard chart visualizations.
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50 dark:bg-gray-800/50 text-gray-600 dark:text-gray-400 font-semibold border-b border-gray-200 dark:border-gray-800">
                  <tr>
                    <th className="py-3 px-4">Course Title</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-3">Category</th>
                    <th className="py-3 px-3 text-right">Lessons</th>
                    <th className="py-3 px-3 text-right">Enrollments</th>
                    <th className="py-3 px-3 text-right">Completed</th>
                    <th className="py-3 px-4 text-right">Completion Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800 text-gray-800 dark:text-gray-200">
                  {analytics.coursePerformance.map((course) => (
                    <tr key={course.courseId} className="hover:bg-gray-50/50 dark:hover:bg-gray-800/30 transition-colors">
                      <td className="py-3 px-4 font-medium">
                        <Link
                          href={`/instructor/courses/${course.courseId}/edit`}
                          className="hover:underline text-blue-600 dark:text-blue-400 font-semibold"
                        >
                          {course.title}
                        </Link>
                      </td>
                      <td className="py-3 px-3">
                        <Badge variant={course.status === "published" ? "success" : "warning"} className="text-[10px] capitalize">
                          {course.status}
                        </Badge>
                      </td>
                      <td className="py-3 px-3 text-gray-500">{course.category}</td>
                      <td className="py-3 px-3 text-right font-mono">{course.lessonCount}</td>
                      <td className="py-3 px-3 text-right font-mono font-semibold">{course.enrollmentCount}</td>
                      <td className="py-3 px-3 text-right font-mono">{course.completedLessonsCount}</td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-2 font-mono font-bold">
                          <span>{course.completionRate}%</span>
                          <div className="w-12 h-1.5 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-emerald-500 rounded-full"
                              style={{ width: `${Math.min(100, course.completionRate)}%` }}
                            />
                          </div>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
