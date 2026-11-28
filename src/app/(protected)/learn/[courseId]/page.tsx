import { redirect } from "next/navigation";
import { requireAuthUser } from "@/lib/auth/server-auth";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

interface LearnCourseRedirectProps {
  params: Promise<{ courseId: string }>;
}

export default async function LearnCourseRedirectPage({ params }: LearnCourseRedirectProps) {
  const { courseId } = await params;
  const user = await requireAuthUser("/login");

  const supabase = await createClient();

  // 1. Check for last viewed lesson bookmark in enrollment
  const { data: enrollment } = await supabase
    .from("enrollments")
    .select("last_viewed_lesson_id")
    .eq("learner_id", user.id)
    .eq("course_id", courseId)
    .maybeSingle();

  if (enrollment?.last_viewed_lesson_id) {
    redirect(`/learn/${courseId}/${enrollment.last_viewed_lesson_id}`);
  }

  // 2. Fall back to the first lesson of the course
  const { data: lessons } = await supabase
    .from("lessons")
    .select("id")
    .eq("course_id", courseId)
    .order("position", { ascending: true })
    .limit(1);

  if (lessons && lessons.length > 0) {
    redirect(`/learn/${courseId}/${lessons[0].id}`);
  }

  // 3. Fall back to dashboard if course has no lessons
  redirect("/dashboard");
}
