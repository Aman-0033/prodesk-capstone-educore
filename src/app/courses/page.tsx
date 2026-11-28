import { Metadata } from "next";
import { getVerifiedUser } from "@/lib/auth/server-auth";
import { AuthSync } from "@/components/auth/auth-sync";
import { MainHeader } from "@/components/navigation/main-header";
import { CourseCatalogView } from "@/components/catalog/course-catalog-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Course Catalog — EduCore LMS",
  description: "Browse published courses in engineering, DevOps, architecture, and frontend systems.",
};

export default async function CourseCatalogPage() {
  const user = await getVerifiedUser();

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-gray-950 text-gray-900 dark:text-gray-100">
      {user && <AuthSync initialUser={user} />}
      <MainHeader serverUser={user} />
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <CourseCatalogView />
      </main>
    </div>
  );
}
