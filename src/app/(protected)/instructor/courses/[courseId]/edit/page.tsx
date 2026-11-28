import { Metadata } from "next";
import { CourseEditView } from "@/components/instructor/course-edit-view";

interface EditCoursePageProps {
  params: Promise<{ courseId: string }>;
}

export const metadata: Metadata = {
  title: "Edit Course — Instructor Studio — EduCore LMS",
  description: "Update course details and publication settings",
};

export default async function EditCoursePage({ params }: EditCoursePageProps) {
  const { courseId } = await params;
  return <CourseEditView courseId={courseId} />;
}
