export interface User { id: number; email: string; name: string; role: string; language: string; theme: string; timezone: string; }
export interface Topic { id: number; subject_id: number; parent_id: number|null; name: string; description: string; reference: string; estimated_minutes: number; priority: number; order: number; status: string; completion_percent: number; }
export interface Subject { id: number; syllabus_id: number; name: string; marks: number; category: string; order: number; topics: Topic[]; completion_percent: number; }
export interface Syllabus { id: number; name: string; slug: string; description: string; source: string; subjects: Subject[]; completion_percent: number; }
export interface TargetExam {
  id: number; name: string; slug: string; category: string; grade: string; organization: string;
  description: string; exam_date: string|null; source: string; is_active: boolean;
  syllabus_id: number|null; syllabus_name: string|null;
  subject_count: number; topic_count: number; completion_percent?: number; selected?: boolean;
}
export interface Roadmap {
  selected_exams: any[]; common_subjects: any[]; common_topics: any[]; priority_topics: any[];
  syllabus_progress: any[]; weak_areas: any[]; weekly_plan: any[]; monthly_phases: any[];
  next_up: any[]; daily_hours: number; summary: string;
}
export interface Session { id: number; plan_day_id: number; topic_id: number|null; title: string; session_type: string; start_time: string; end_time: string; planned_minutes: number; actual_minutes: number; status: string; notes: string; order: number; }
export interface PlanTopic { id: number|null; name: string; subject: string; syllabus: string; exam_count?: number; priority?: number; estimated_minutes?: number; }
export interface PlanDay { id: number; day_number: number; plan_date: string|null; title: string; focus: string; status: string; notes: string; phase?: string; week?: number; shared?: boolean; target_exam_ids?: number[]; topics?: PlanTopic[]; sessions: Session[]; completion_percent: number; }
export interface Question { id: number; exam_id: number; topic_id: number|null; subject_name: string; question_type: string; difficulty: string; question_text: string; options: string[]; marks: number; negative_mark: number; order: number; correct_answer?: string; explanation?: string; user_answer?: string; selected_option?: string; is_correct?: boolean; marks_awarded?: number; ai_feedback?: string; }
export interface Exam { id: number; exam_type: string; title: string; exam_date: string|null; scheduled_at: string|null; duration_minutes: number; total_marks: number; negative_marking: number; status: string; started_at: string|null; submitted_at: string|null; model_test_number: number|null; questions?: Question[]; obtained_marks?: number; }
export interface ExamResult { id: number; exam_id: number; total_marks: number; obtained_marks: number; correct_count: number; incorrect_count: number; unanswered_count: number; accuracy: number; time_taken_seconds: number; subject_breakdown: any; weak_topics: any[]; recommendations: string; created_at: string; }
export interface JobCircular { id: number; source: string; source_url: string; organization: string; title: string; category: string; job_type: string; location: string; qualification: string; experience: string; salary: string; deadline: string|null; published_date: string|null; description: string; is_active: boolean; }
export interface JobApplication { id: number; organization: string; position: string; circular_url: string; application_date: string|null; deadline: string|null; tracking_id: string; exam_date: string|null; admit_card_status: string; status: string; notes: string; documents: any[]; }
export interface NotificationItem { id: number; title: string; message: string; type: string; is_read: boolean; link: string; created_at: string; }
