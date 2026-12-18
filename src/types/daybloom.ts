export type RoutineMode = "timetable" | "todo";
export type PriorityLevel = "low" | "medium" | "high" | "critical";
export type ActivityStatus =
  | "pending"
  | "completed"
  | "partially_completed"
  | "missed"
  | "cancelled";

export type MissedReasonCategory =
  | "College work took longer"
  | "Unexpected interruption"
  | "Health or fatigue"
  | "Lack of motivation"
  | "Overslept"
  | "Time mismanagement"
  | "Emergency"
  | "Not updated within time window"
  | "Other";

export const MISSED_REASON_CATEGORIES: MissedReasonCategory[] = [
  "College work took longer",
  "Unexpected interruption",
  "Health or fatigue",
  "Lack of motivation",
  "Overslept",
  "Time mismanagement",
  "Emergency",
  "Not updated within time window",
  "Other",
];

export type PriorityWeights = Record<PriorityLevel, number>;

export interface UserProfile {
  id: string;
  user_id: string;
  full_name: string;
  email: string;
  avatar_url: string | null;
  timezone: string;
  preferred_language: string;
  preferred_reminder_channel: "whatsapp" | "in_app" | "both";
  whatsapp_country_code: string;
  whatsapp_number: string | null;
  whatsapp_verified: boolean;
  whatsapp_consent_at: string | null;
  dha_label: string;
  onboarding_completed: boolean;
  created_at: string;
  updated_at: string;
}

export interface UserSettings {
  id: string;
  user_id: string;
  date_format: "DD MMM YYYY" | "YYYY-MM-DD" | "MM/DD/YYYY";
  clock_format: "12h" | "24h";
  theme: "light" | "dark" | "system";
  default_routine_mode: RoutineMode;
  use_priority_weights: boolean;
  priority_weights: PriorityWeights;
  ai_insights_enabled: boolean;
  weekly_report_day: number;
  created_at: string;
  updated_at: string;
}

export interface Category {
  id: string;
  user_id: string;
  name: string;
  slug: string;
  color: string;
  icon: string;
  is_default: boolean;
  sort_order: number;
}

export interface Routine {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  mode: RoutineMode;
  is_active: boolean;
  allow_overlap_default: boolean;
}

export interface RoutineTemplateItem {
  title: string;
  description?: string;
  categorySlug: string;
  mode: RoutineMode;
  startTime: string | null;
  endTime: string | null;
  isMilestone?: boolean;
  priority: PriorityLevel;
  repeatDays: number[];
  isMandatory: boolean;
  reminderOffsetsMin: number[];
  notes?: string;
}

export interface RoutineTemplate {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  template_key: string;
  mode: RoutineMode;
  is_active: boolean;
  is_system_default: boolean;
  items: RoutineTemplateItem[];
}

export interface Activity {
  id: string;
  user_id: string;
  routine_id: string | null;
  category_id: string | null;
  title: string;
  description: string | null;
  mode: RoutineMode;
  start_time: string | null;
  end_time: string | null;
  is_milestone: boolean;
  crosses_midnight: boolean;
  duration_minutes: number;
  priority: PriorityLevel;
  repeat_days: number[];
  repeat_frequency: "none" | "daily_mon_sat" | "weekly" | "custom";
  due_date: string | null;
  estimated_minutes: number | null;
  is_mandatory: boolean;
  allow_overlap: boolean;
  reminder_enabled: boolean;
  reminder_offsets_min: number[];
  notes: string | null;
  sort_order: number;
  is_archived: boolean;
  version: number;
}

export interface ActivitySchedule {
  id: string;
  user_id: string;
  activity_id: string | null;
  category_id: string | null;
  scheduled_date: string;
  title_snapshot: string;
  description_snapshot: string | null;
  category_name_snapshot: string;
  category_color_snapshot: string;
  category_icon_snapshot: string;
  mode: RoutineMode;
  start_time: string | null;
  end_time: string | null;
  is_milestone: boolean;
  crosses_midnight: boolean;
  duration_minutes: number;
  priority: PriorityLevel;
  is_mandatory: boolean;
  is_excluded: boolean;
  reminder_enabled: boolean;
  reminder_offsets_min: number[];
  notes: string | null;
  status: ActivityStatus;
  sort_order: number;
  completion?: ActivityCompletion | null;
  missed_reason?: MissedActivityReason | null;
}

export interface ActivityCompletion {
  id: string;
  user_id: string;
  schedule_id: string;
  activity_id: string | null;
  scheduled_date: string;
  status: Exclude<ActivityStatus, "cancelled">;
  completion_pct: number;
  completed_portion: string | null;
  remaining_portion: string | null;
  notes: string | null;
  actual_duration_minutes: number | null;
  completed_at: string | null;
}

export interface MissedActivityReason {
  id: string;
  user_id: string;
  schedule_id: string;
  completion_id: string | null;
  activity_id: string | null;
  scheduled_date: string;
  scheduled_start: string | null;
  scheduled_end: string | null;
  reason_category: MissedReasonCategory;
  written_explanation: string;
  rescheduled: boolean;
  rescheduled_to_date: string | null;
  recorded_at: string;
}

export interface ActivityHistoryEntry {
  id: string;
  user_id: string;
  schedule_id: string | null;
  activity_id: string | null;
  scheduled_date: string;
  action: string;
  previous_status: string | null;
  new_status: string | null;
  previous_payload: Record<string, unknown> | null;
  new_payload: Record<string, unknown> | null;
  note: string | null;
  created_at: string;
}

export interface DailyProductivitySnapshot {
  id?: string;
  user_id?: string;
  productivity_date: string;
  current_pct: number;
  final_pct: number;
  completed_count: number;
  partial_count: number;
  missed_count: number;
  pending_count: number;
  total_eligible_count: number;
  earned_weight: number;
  total_weight: number;
  planned_minutes: number;
  actual_minutes: number;
  timezone: string;
}

export interface NotificationPreferences {
  id: string;
  user_id: string;
  whatsapp_enabled: boolean;
  in_app_enabled: boolean;
  browser_enabled: boolean;
  default_offsets_min: number[];
  quiet_hours_enabled: boolean;
  quiet_hours_start: string;
  quiet_hours_end: string;
  overdue_nudge_enabled: boolean;
  daily_summary_enabled: boolean;
  daily_summary_time: string;
  morning_quote_enabled?: boolean;
  morning_quote_time?: string;
  whatsapp_template_name: string;
  whatsapp_template_language: string;
}

export interface NotificationLog {
  id: string;
  user_id: string;
  job_id: string | null;
  channel: "whatsapp" | "in_app" | "browser";
  recipient: string | null;
  template_name: string | null;
  status: "queued" | "sent" | "delivered" | "read" | "failed" | "skipped";
  provider_message_id: string | null;
  provider_response: Record<string, unknown> | null;
  error_message: string | null;
  sent_at: string;
  delivered_at: string | null;
}

export interface InAppNotification {
  id: string;
  user_id: string;
  type:
    | "upcoming_activity"
    | "activity_starting"
    | "missed_attention"
    | "daily_summary"
    | "weekly_report"
    | "monthly_report"
    | "system";
  title: string;
  body: string;
  action_url: string | null;
  dedupe_key: string | null;
  is_read: boolean;
  read_at: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}
