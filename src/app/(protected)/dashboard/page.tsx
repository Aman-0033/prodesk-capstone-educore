import { Metadata } from "next";
import { requireAuthUser } from "@/lib/auth/server-auth";
import { AuthSync } from "@/components/auth/auth-sync";
import { MainHeader } from "@/components/navigation/main-header";
import { LearnerDashboard } from "@/components/dashboard/learner-dashboard";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Learner Dashboard — EduCore LMS",
  description: "Track your enrolled courses, lesson progress, and continue learning.",
};

export default async function DashboardPage() {
  // Independent server-side authentication verification.
  // Never trusts client cookies or getSession() alone for authorization decisions.
  const user = await requireAuthUser("/login");

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-gray-950 text-gray-900 dark:text-gray-100">
      {/* Hydrate safe display identity into Zustand store on the client */}
      <AuthSync initialUser={user} />
      <MainHeader serverUser={user} />
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <LearnerDashboard serverUser={user} />
      </main>
    </div>
  );
}
