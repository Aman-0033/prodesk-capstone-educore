import { Metadata } from "next";
import { StudioOverview } from "@/components/instructor/studio-overview";

export const metadata: Metadata = {
  title: "Instructor Overview — EduCore LMS",
  description: "Course metrics and curriculum authoring workspace",
};

export default function InstructorOverviewPage() {
  return <StudioOverview />;
}
