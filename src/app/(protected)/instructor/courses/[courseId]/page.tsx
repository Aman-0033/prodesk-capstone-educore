import { Metadata } from "next";
import { CourseEditView } from "@/components/instructor/course-edit-view";

interface CourseDetailPageProps {
  params: Promise<{ courseId: string }>;
}

export const metadata: Metadata = {
  title: "Course Details — Instructor Studio — EduCore LMS",
  description: "View and edit course settings",
};

export default async function CourseDetailPage({ params }: CourseDetailPageProps) {
  const { courseId } = await params;
  return <CourseEditView courseId={courseId} />;
}
