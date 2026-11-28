import { Metadata } from "next";
import { CourseForm } from "@/components/instructor/course-form";

export const metadata: Metadata = {
  title: "New Course — Instructor Studio — EduCore LMS",
  description: "Create a new course draft",
};

export default function NewCoursePage() {
  return <CourseForm mode="create" />;
}
