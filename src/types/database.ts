import type { SupabaseClient } from "@supabase/supabase-js";

export type UserRole = "learner" | "instructor";
export type CourseLevel = "beginner" | "intermediate" | "advanced";
export type CourseStatus = "draft" | "published";

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: Profile;
        Insert: ProfileInsert;
        Update: ProfileUpdate;
        Relationships: [];
      };
      courses: {
        Row: Course;
        Insert: CourseInsert;
        Update: CourseUpdate;
        Relationships: [
          {
            foreignKeyName: "courses_instructor_id_fkey";
            columns: ["instructor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          }
        ];
      };
      lessons: {
        Row: Lesson;
        Insert: LessonInsert;
        Update: LessonUpdate;
        Relationships: [
          {
            foreignKeyName: "lessons_course_id_fkey";
            columns: ["course_id"];
            isOneToOne: false;
            referencedRelation: "courses";
            referencedColumns: ["id"];
          }
        ];
      };
      enrollments: {
        Row: Enrollment;
        Insert: EnrollmentInsert;
        Update: EnrollmentUpdate;
        Relationships: [
          {
            foreignKeyName: "enrollments_course_id_fkey";
            columns: ["course_id"];
            isOneToOne: false;
            referencedRelation: "courses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "enrollments_learner_id_fkey";
            columns: ["learner_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "fk_enrollments_last_viewed_lesson";
            columns: ["last_viewed_lesson_id", "course_id"];
            isOneToOne: false;
            referencedRelation: "lessons";
            referencedColumns: ["id", "course_id"];
          }
        ];
      };
      lesson_progress: {
        Row: LessonProgress;
        Insert: LessonProgressInsert;
        Update: LessonProgressUpdate;
        Relationships: [
          {
            foreignKeyName: "lesson_progress_learner_id_fkey";
            columns: ["learner_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "lesson_progress_lesson_id_fkey";
            columns: ["lesson_id"];
            isOneToOne: false;
            referencedRelation: "lessons";
            referencedColumns: ["id"];
          }
        ];
      };
    };
    Views: Record<string, never>;
    Functions: {
      handle_new_user: {
        Args: Record<string, never>;
        Returns: unknown;
      };
      prevent_self_role_escalation: {
        Args: Record<string, never>;
        Returns: unknown;
      };
    };
  };
};

export type AppSupabaseClient = SupabaseClient<Database>;

// -----------------------------------------------------------------------------
// 1. Profiles
// -----------------------------------------------------------------------------
export type Profile = {
  id: string; // references auth.users(id)
  full_name: string;
  role: UserRole;
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
};

export type ProfileInsert = {
  id: string;
  full_name: string;
  role?: UserRole;
  avatar_url?: string | null;
  created_at?: string;
  updated_at?: string;
};

export type ProfileUpdate = {
  full_name?: string;
  avatar_url?: string | null;
  updated_at?: string;
  // Note: 'role' cannot be updated by normal authenticated users (protected by DB trigger)
};

// -----------------------------------------------------------------------------
// 2. Courses
// -----------------------------------------------------------------------------
export type Course = {
  id: string;
  instructor_id: string;
  title: string;
  slug: string;
  description: string | null;
  category: string;
  level: CourseLevel;
  cover_image_path: string | null;
  estimated_duration_minutes: number;
  status: CourseStatus;
  created_at: string;
  updated_at: string;
};

export type CourseInsert = {
  id?: string;
  instructor_id: string;
  title: string;
  slug: string;
  description?: string | null;
  category: string;
  level?: CourseLevel;
  cover_image_path?: string | null;
  estimated_duration_minutes?: number;
  status?: CourseStatus;
  created_at?: string;
  updated_at?: string;
};

export type CourseUpdate = {
  title?: string;
  slug?: string;
  description?: string | null;
  category?: string;
  level?: CourseLevel;
  cover_image_path?: string | null;
  estimated_duration_minutes?: number;
  status?: CourseStatus;
  updated_at?: string;
};

// -----------------------------------------------------------------------------
// 3. Lessons
// -----------------------------------------------------------------------------
export type Lesson = {
  id: string;
  course_id: string;
  title: string;
  description: string | null;
  section_title: string;
  position: number;
  duration_seconds: number;
  media_path: string | null;
  preview_available: boolean;
  created_at: string;
  updated_at: string;
};

export type LessonInsert = {
  id?: string;
  course_id: string;
  title: string;
  description?: string | null;
  section_title?: string;
  position: number;
  duration_seconds?: number;
  media_path?: string | null;
  preview_available?: boolean;
  created_at?: string;
  updated_at?: string;
};

export type LessonUpdate = {
  title?: string;
  description?: string | null;
  section_title?: string;
  position?: number;
  duration_seconds?: number;
  media_path?: string | null;
  preview_available?: boolean;
  updated_at?: string;
};

// -----------------------------------------------------------------------------
// 4. Enrollments
// -----------------------------------------------------------------------------
export type Enrollment = {
  id: string;
  learner_id: string;
  course_id: string;
  enrolled_at: string;
  last_viewed_lesson_id: string | null;
};

export type EnrollmentInsert = {
  id?: string;
  learner_id: string;
  course_id: string;
  enrolled_at?: string;
  last_viewed_lesson_id?: string | null;
};

export type EnrollmentUpdate = {
  last_viewed_lesson_id?: string | null;
};

// -----------------------------------------------------------------------------
// 5. Lesson Progress
// -----------------------------------------------------------------------------
export type LessonProgress = {
  id: string;
  learner_id: string;
  lesson_id: string;
  completed_at: string | null;
  last_position_seconds: number;
  updated_at: string;
};

export type LessonProgressInsert = {
  id?: string;
  learner_id: string;
  lesson_id: string;
  completed_at?: string | null;
  last_position_seconds?: number;
  updated_at?: string;
};

export type LessonProgressUpdate = {
  completed_at?: string | null;
  last_position_seconds?: number;
  updated_at?: string;
};

// -----------------------------------------------------------------------------
// Composite & Joined Shapes (DTOs)
// -----------------------------------------------------------------------------
export interface CourseWithInstructor extends Course {
  instructor: Pick<Profile, "id" | "full_name" | "avatar_url">;
}

export interface CourseCurriculumSection {
  section_title: string;
  lessons: Lesson[];
}

export interface CourseDetailView extends CourseWithInstructor {
  lessons: Lesson[];
  enrollment_count?: number;
  is_enrolled?: boolean;
}

export interface EnrolledCourseSummary {
  enrollment_id: string;
  enrolled_at: string;
  last_viewed_lesson_id: string | null;
  course: Course & { lessons?: Array<{ id: string; title: string; position: number }> };
  total_lessons: number;
  completed_lessons: number;
  progress_percentage: number;
}

export interface LessonWithProgress extends Lesson {
  progress?: Pick<LessonProgress, "completed_at" | "last_position_seconds"> | null;
}
