import { Metadata } from "next";
import { InstructorAnalyticsDashboard } from "@/components/instructor/analytics/instructor-analytics-dashboard";

export const metadata: Metadata = {
  title: "Instructor Analytics — EduCore LMS",
  description: "Course performance metrics, enrollment velocity, and learner progress analytics.",
};

export default function InstructorAnalyticsPage() {
  return <InstructorAnalyticsDashboard />;
}
