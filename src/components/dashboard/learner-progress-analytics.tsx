"use client";

import * as React from "react";
import Link from "next/link";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import { useAuthStore, type SafeUser } from "@/stores/auth-store";
import { useLearnerAnalytics } from "@/hooks/use-analytics";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  BookOpen,
  CheckCircle2,
  TrendingUp,
  Award,
  Layers,
  ArrowRight,
  ListTodo,
  History,
  PlayCircle,
} from "lucide-react";

interface LearnerProgressAnalyticsProps {
  serverUser?: SafeUser;
}

const emptySubscribe = () => () => {};

export function LearnerProgressAnalytics({ serverUser }: LearnerProgressAnalyticsProps) {
  const zustandUser = useAuthStore((state) => state.user);
  const activeUser = zustandUser || serverUser;
  const learnerId = activeUser?.id || "";

  const isMounted = React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const { data: analytics, isLoading, isError, error, refetch } = useLearnerAnalytics(learnerId);

  if (isLoading) {
    return (
      <div className="space-y-6 pt-4 animate-pulse" data-testid="learner-analytics-loading">
        <div className="h-6 w-48 bg-gray-200 dark:bg-gray-800 rounded" />
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-24 bg-gray-200 dark:bg-gray-800 rounded-xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-72 bg-gray-200 dark:bg-gray-800 rounded-2xl" />
          <div className="h-72 bg-gray-200 dark:bg-gray-800 rounded-2xl" />
        </div>
      </div>
    );
  }

  if (isError || !analytics) {
    return (
      <div className="rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50/50 dark:bg-red-950/20 p-6 text-center space-y-3">
        <p className="text-sm font-semibold text-red-600 dark:text-red-400">
          {error?.message || "Failed to load learner progress analytics."}
        </p>
        <Button size="sm" variant="outline" onClick={() => refetch()}>
          Retry Analytics
        </Button>
      </div>
    );
  }

  const hasEnrollments = analytics.totalEnrolledCourses > 0;
  const hasTrends = analytics.progressTrends.length > 0;
  const hasActivity = analytics.recentActivity.length > 0;

  return (
    <div className="space-y-8 pt-4" data-testid="learner-progress-analytics-section">
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-200 dark:border-gray-800 pb-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-gray-900 dark:text-gray-100 flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            <span>Progress Analytics & Performance Insights</span>
          </h2>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Personalized course-by-course metrics and historical completion velocity.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="text-xs font-mono">
            Overall: {analytics.overallCompletionPercentage}% complete
          </Badge>
        </div>
      </div>

      {/* 5 KPI Metric Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
        {/* Total Enrolled Courses */}
        <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 shadow-xs space-y-1">
          <span className="text-[11px] font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            Enrolled
          </span>
          <div className="text-2xl font-black text-gray-900 dark:text-gray-100" data-testid="learner-kpi-enrolled">
            {analytics.totalEnrolledCourses}
          </div>
          <p className="text-[10px] text-gray-500">Active enrollments</p>
        </div>

        {/* Completed Courses */}
        <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 shadow-xs space-y-1">
          <span className="text-[11px] font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider flex items-center gap-1.5">
            <Award className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            Finished
          </span>
          <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400" data-testid="learner-kpi-completed-courses">
            {analytics.completedCourses}
          </div>
          <p className="text-[10px] text-gray-500">100% completed</p>
        </div>

        {/* Completed Lessons */}
        <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 shadow-xs space-y-1">
          <span className="text-[11px] font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            Done Lessons
          </span>
          <div className="text-2xl font-black text-indigo-600 dark:text-indigo-400" data-testid="learner-kpi-completed-lessons">
            {analytics.completedLessons}
          </div>
          <p className="text-[10px] text-gray-500">Completed lessons</p>
        </div>

        {/* Remaining Lessons */}
        <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 shadow-xs space-y-1">
          <span className="text-[11px] font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider flex items-center gap-1.5">
            <ListTodo className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            Remaining
          </span>
          <div className="text-2xl font-black text-amber-600 dark:text-amber-400" data-testid="learner-kpi-remaining-lessons">
            {analytics.remainingLessons}
          </div>
          <p className="text-[10px] text-gray-500">Lessons to finish</p>
        </div>

        {/* Overall Completion Percentage */}
        <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 shadow-xs space-y-1">
          <span className="text-[11px] font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
            Overall %
          </span>
          <div className="text-2xl font-black text-purple-600 dark:text-purple-400" data-testid="learner-kpi-overall-percentage">
            {analytics.overallCompletionPercentage}%
          </div>
          <p className="text-[10px] text-gray-500">Across all curriculum</p>
        </div>
      </div>

      {/* Visualizations Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Course-by-Course Progress Comparison (Horizontal Bar Chart) */}
        <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 sm:p-6 shadow-xs space-y-4">
          <div className="space-y-0.5">
            <h3 className="text-base font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
              <Layers className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>Course-by-Course Progress</span>
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Comparative completion rate across your active enrollments.
            </p>
          </div>

          {isMounted && hasEnrollments ? (
            <div className="h-64 w-full pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  layout="vertical"
                  data={analytics.courseProgressList.map((c) => ({
                    ...c,
                    shortTitle: c.title.length > 14 ? `${c.title.substring(0, 14)}...` : c.title,
                  }))}
                  margin={{ top: 10, right: 15, left: 0, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" opacity={0.15} horizontal={false} />
                  <XAxis
                    type="number"
                    domain={[0, 100]}
                    unit="%"
                    tickLine={false}
                    stroke="#888888"
                    fontSize={10}
                  />
                  <YAxis
                    type="category"
                    dataKey="shortTitle"
                    tickLine={false}
                    stroke="#888888"
                    fontSize={10}
                    width={80}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (active && payload && payload.length) {
                        const item = payload[0].payload as typeof analytics.courseProgressList[0];
                        return (
                          <div className="rounded-lg bg-gray-900 text-white p-3 text-xs shadow-lg space-y-1 border border-gray-700">
                            <p className="font-semibold text-gray-100">{item.title}</p>
                            <p className="text-gray-300">Category: {item.category}</p>
                            <p className="text-blue-300">
                              Completed: {item.completedLessons} of {item.totalLessons} lessons
                            </p>
                            <p className="text-emerald-300 font-bold">Progress: {item.progressPercentage}%</p>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                  <Bar
                    dataKey="progressPercentage"
                    name="Progress (%)"
                    fill="#3b82f6"
                    radius={[0, 4, 4, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-48 flex items-center justify-center text-center text-xs text-gray-500 border border-dashed rounded-xl p-4">
              Your learning progress will appear here as you complete lessons.
            </div>
          )}
        </div>

        {/* Progress Over Time Chart (Completions Velocity) */}
        <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 sm:p-6 shadow-xs space-y-4">
          <div className="space-y-0.5">
            <h3 className="text-base font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>Completion Velocity Over Time</span>
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Actual completed lesson timestamps recorded in your learning history.
            </p>
          </div>

          {isMounted && hasTrends ? (
            <div className="h-64 w-full pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={analytics.progressTrends}
                  margin={{ top: 10, right: 30, left: 0, bottom: 5 }}
                >
                  <defs>
                    <linearGradient id="learnerGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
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
                        const count = payload.find((p) => p.dataKey === "completedCount")?.value || 0;
                        const cumulative = payload.find((p) => p.dataKey === "cumulative")?.value || 0;
                        return (
                          <div className="rounded-lg bg-gray-900 text-white p-3 text-xs shadow-lg space-y-1 border border-gray-700">
                            <p className="font-semibold">{label}</p>
                            <p className="text-emerald-300">Lessons Finished: {count}</p>
                            <p className="text-gray-300">Cumulative Completed: {cumulative}</p>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                  <Legend verticalAlign="top" align="right" wrapperStyle={{ fontSize: 12 }} />
                  <Area
                    type="monotone"
                    dataKey="completedCount"
                    name="Lessons Completed"
                    stroke="#10b981"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#learnerGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-48 flex items-center justify-center text-center text-xs text-gray-500 border border-dashed rounded-xl p-4">
              Your learning progress will appear here as you complete lessons.
            </div>
          )}
        </div>
      </div>

      {/* Recent Learning Activity Feed */}
      <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-4 sm:p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div className="space-y-0.5">
            <h3 className="text-base font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
              <History className="w-4 h-4 text-purple-600 dark:text-purple-400" />
              <span>Recent Learning Activity</span>
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Your most recent lesson views, checkpoints, and completed milestones.
            </p>
          </div>
          <span className="text-xs text-gray-500">
            {analytics.recentActivity.length} recent sessions
          </span>
        </div>

        {hasActivity ? (
          <div className="divide-y divide-gray-100 dark:divide-gray-800">
            {analytics.recentActivity.map((activity) => {
              const isDone = Boolean(activity.completedAt);
              const updatedDate = new Date(activity.updatedAt).toLocaleDateString(undefined, {
                month: "short",
                day: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              });

              return (
                <div
                  key={activity.lessonId}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-gray-50/50 dark:hover:bg-gray-800/30 px-2 rounded-lg transition-colors"
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                        isDone
                          ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400"
                          : "bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-400"
                      }`}
                    >
                      {isDone ? <CheckCircle2 className="w-4 h-4" /> : <PlayCircle className="w-4 h-4" />}
                    </div>
                    <div className="space-y-0.5">
                      <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                        {activity.lessonTitle}
                      </p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        {activity.courseTitle}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 self-end sm:self-center">
                    <div className="text-right text-[11px] text-gray-500 dark:text-gray-400">
                      <div>{updatedDate}</div>
                      {isDone ? (
                        <span className="text-emerald-600 dark:text-emerald-400 font-medium">Completed</span>
                      ) : (
                        <span>Checkpoint: {Math.floor(activity.lastPositionSeconds)}s</span>
                      )}
                    </div>
                    <Link href={`/learn/${activity.courseId}/${activity.lessonId}`}>
                      <Button variant="outline" size="sm" className="text-xs flex items-center gap-1.5 h-8">
                        <span>Continue</span>
                        <ArrowRight className="w-3 h-3" />
                      </Button>
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="py-8 text-center text-xs text-gray-500 border border-dashed rounded-xl">
            No learning activity recorded yet. Start viewing lessons to build your activity feed.
          </div>
        )}
      </div>
    </div>
  );
}
