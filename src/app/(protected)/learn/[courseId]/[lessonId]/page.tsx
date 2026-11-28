import { Metadata } from "next";
import { requireAuthUser } from "@/lib/auth/server-auth";
import { AuthSync } from "@/components/auth/auth-sync";
import { LearningWorkspace } from "@/components/learning/learning-workspace";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Learning Workspace — EduCore LMS",
  description: "Enterprise course curriculum, video player, and interactive learning workspace.",
};

interface LearningWorkspacePageProps {
  params: Promise<{
    courseId: string;
    lessonId: string;
  }>;
}

export default async function LearningWorkspacePage({
  params,
}: LearningWorkspacePageProps) {
  const { courseId, lessonId } = await params;
  const user = await requireAuthUser("/login");

  return (
    <>
      <AuthSync initialUser={user} />
      <LearningWorkspace
        courseId={courseId}
        lessonId={lessonId}
        serverUser={user}
      />
    </>
  );
}
