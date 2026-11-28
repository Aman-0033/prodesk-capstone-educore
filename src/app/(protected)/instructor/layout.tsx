import { Metadata } from "next";
import { requireInstructorUser } from "@/lib/auth/server-auth";
import { AuthSync } from "@/components/auth/auth-sync";
import { InstructorHeader } from "@/components/instructor/instructor-header";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Instructor Studio — EduCore LMS",
  description: "Enterprise course and curriculum authoring workspace",
};

export default async function InstructorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireInstructorUser("/login", "/dashboard");

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-gray-950 text-gray-900 dark:text-gray-100">
      <AuthSync initialUser={user} />
      <InstructorHeader serverUser={user} />
      <div className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {children}
      </div>
    </div>
  );
}
