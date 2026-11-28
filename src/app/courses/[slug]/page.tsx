import { Metadata } from "next";
import { getVerifiedUser } from "@/lib/auth/server-auth";
import { AuthSync } from "@/components/auth/auth-sync";
import { MainHeader } from "@/components/navigation/main-header";
import { CourseDetailView } from "@/components/courses/course-detail-view";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  return {
    title: `Course: ${slug} — EduCore LMS`,
    description: "Detailed course curriculum, enrollment, and lessons.",
  };
}

export default async function CourseDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const user = await getVerifiedUser();

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-gray-950 text-gray-900 dark:text-gray-100">
      {user && <AuthSync initialUser={user} />}
      <MainHeader serverUser={user} />
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <CourseDetailView slug={slug} serverUser={user} />
      </main>
    </div>
  );
}
