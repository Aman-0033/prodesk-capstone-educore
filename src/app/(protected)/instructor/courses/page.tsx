import { Metadata } from "next";
import { CourseListView } from "@/components/instructor/course-list-view";

export const metadata: Metadata = {
  title: "Courses — Instructor Studio — EduCore LMS",
  description: "Manage, create, and organize your authored courses",
};

export default function InstructorCoursesPage() {
  return <CourseListView />;
}
