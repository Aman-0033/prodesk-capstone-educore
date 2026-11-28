import { Metadata } from "next";
import { CurriculumEditor } from "@/components/instructor/curriculum-editor";

interface CourseCurriculumPageProps {
  params: Promise<{ courseId: string }>;
}

export const metadata: Metadata = {
  title: "Curriculum Manager — Instructor Studio — EduCore LMS",
  description: "Organize sections, topics, and lesson order",
};

export default async function CourseCurriculumPage({ params }: CourseCurriculumPageProps) {
  const { courseId } = await params;
  return <CurriculumEditor courseId={courseId} />;
}
