import type { PriorityLevel, RoutineMode, RoutineTemplateItem } from "@/types/daybloom";
import { calculateDurationMinutes } from "./schedule";

export interface SeedCategory {
  name: string;
  slug: string;
  color: string;
  icon: string;
  sortOrder: number;
}

export const INITIAL_CATEGORIES: SeedCategory[] = [
  { name: "Morning Routine", slug: "morning-routine", color: "#B9E5FA", icon: "Sunrise", sortOrder: 1 },
  { name: "Health & Fitness", slug: "health-fitness", color: "#B8E6C1", icon: "Footprints", sortOrder: 2 },
  { name: "Personal Care", slug: "personal-care", color: "#FCE4EF", icon: "Sparkles", sortOrder: 3 },
  { name: "Breakfast & Meals", slug: "breakfast-meals", color: "#F8D98A", icon: "Coffee", sortOrder: 4 },
  { name: "Classes", slug: "classes", color: "#87CEEB", icon: "GraduationCap", sortOrder: 5 },
  { name: "Clinical Postings", slug: "clinical-postings", color: "#A8DDF5", icon: "Stethoscope", sortOrder: 6 },
  { name: "DHA", slug: "dha", color: "#F6B6D2", icon: "HeartHandshake", sortOrder: 7 },
  { name: "Subject 1", slug: "subject-1", color: "#9CD8F7", icon: "BookOpen", sortOrder: 8 },
  { name: "Subject 2", slug: "subject-2", color: "#C5B4E3", icon: "NotebookPen", sortOrder: 9 },
  { name: "Study", slug: "study", color: "#7EC8E3", icon: "Brain", sortOrder: 10 },
  { name: "Rest", slug: "rest", color: "#E7DDF9", icon: "Moon", sortOrder: 11 },
  { name: "Personal Tasks", slug: "personal-tasks", color: "#FAD4E4", icon: "CheckCircle2", sortOrder: 12 },
];

export interface SeedActivitySpec {
  title: string;
  categorySlug: string;
  startTime: string;
  endTime: string;
  isMilestone: boolean;
  priority: PriorityLevel;
  isMandatory: boolean;
  repeatDays: number[];
  notes?: string;
}

const MON_TO_SAT = [1, 2, 3, 4, 5, 6];

/**
 * Exact editable initial routine preloaded for Monday through Saturday.
 * Sunday remains completely free. Gaps between blocks are intentionally preserved.
 */
export const INITIAL_PRELOADED_ACTIVITIES: SeedActivitySpec[] = [
  {
    title: "Wake Up",
    categorySlug: "morning-routine",
    startTime: "05:30:00",
    endTime: "05:30:00",
    isMilestone: true,
    priority: "high",
    isMandatory: true,
    repeatDays: MON_TO_SAT,
    notes: "Fresh morning start milestone",
  },
  {
    title: "Morning Walk",
    categorySlug: "health-fitness",
    startTime: "05:50:00",
    endTime: "06:40:00",
    isMilestone: false,
    priority: "high",
    isMandatory: true,
    repeatDays: MON_TO_SAT,
    notes: "50-minute refreshing morning walk",
  },
  {
    title: "Get Ready",
    categorySlug: "personal-care",
    startTime: "06:40:00",
    endTime: "07:20:00",
    isMilestone: false,
    priority: "medium",
    isMandatory: true,
    repeatDays: MON_TO_SAT,
  },
  {
    title: "Breakfast",
    categorySlug: "breakfast-meals",
    startTime: "07:20:00",
    endTime: "08:00:00",
    isMilestone: false,
    priority: "medium",
    isMandatory: true,
    repeatDays: MON_TO_SAT,
  },
  {
    title: "Class 1",
    categorySlug: "classes",
    startTime: "08:00:00",
    endTime: "09:00:00",
    isMilestone: false,
    priority: "high",
    isMandatory: true,
    repeatDays: MON_TO_SAT,
  },
  {
    title: "Class 2",
    categorySlug: "classes",
    startTime: "09:00:00",
    endTime: "10:00:00",
    isMilestone: false,
    priority: "high",
    isMandatory: true,
    repeatDays: MON_TO_SAT,
  },
  {
    title: "Clinical Postings",
    categorySlug: "clinical-postings",
    startTime: "10:00:00",
    endTime: "13:00:00",
    isMilestone: false,
    priority: "high",
    isMandatory: true,
    repeatDays: MON_TO_SAT,
  },
  {
    title: "Dhaa + Rest",
    categorySlug: "dha",
    startTime: "13:00:00",
    endTime: "15:00:00",
    isMilestone: false,
    priority: "medium",
    isMandatory: false,
    repeatDays: MON_TO_SAT,
    notes: "Combined break block — can be split into separate Dhaa and Rest blocks anytime.",
  },
  {
    title: "Class 3",
    categorySlug: "classes",
    startTime: "15:00:00",
    endTime: "17:00:00",
    isMilestone: false,
    priority: "high",
    isMandatory: true,
    repeatDays: MON_TO_SAT,
  },
  {
    title: "Subject 1 Study",
    categorySlug: "subject-1",
    startTime: "17:30:00",
    endTime: "19:30:00",
    isMilestone: false,
    priority: "high",
    isMandatory: true,
    repeatDays: MON_TO_SAT,
  },
  {
    title: "Subject 2 Study",
    categorySlug: "subject-2",
    startTime: "20:00:00",
    endTime: "21:00:00",
    isMilestone: false,
    priority: "high",
    isMandatory: true,
    repeatDays: MON_TO_SAT,
  },
  {
    title: "Dhaa Study",
    categorySlug: "dha",
    startTime: "21:00:00",
    endTime: "00:00:00",
    isMilestone: false,
    priority: "medium",
    isMandatory: false,
    repeatDays: MON_TO_SAT,
    notes: "Evening study & accountability block (configurable).",
  },
  {
    title: "Sleep",
    categorySlug: "rest",
    startTime: "00:00:00",
    endTime: "00:00:00",
    isMilestone: true,
    priority: "high",
    isMandatory: false,
    repeatDays: MON_TO_SAT,
    notes: "Bedtime milestone",
  },
];

function toTemplateItems(specs: SeedActivitySpec[]): RoutineTemplateItem[] {
  return specs.map((s) => ({
    title: s.title,
    categorySlug: s.categorySlug,
    mode: "timetable" as RoutineMode,
    startTime: s.startTime,
    endTime: s.endTime,
    isMilestone: s.isMilestone,
    priority: s.priority,
    repeatDays: s.repeatDays,
    isMandatory: s.isMandatory,
    reminderOffsetsMin: [15],
    notes: s.notes,
  }));
}

export interface SeedTemplate {
  name: string;
  description: string;
  templateKey: string;
  mode: RoutineMode;
  isActive: boolean;
  items: RoutineTemplateItem[];
}

export const INITIAL_ROUTINE_TEMPLATES: SeedTemplate[] = [
  {
    name: "College Day",
    description: "Standard academic day with morning walk, classes, clinical postings, and evening study.",
    templateKey: "college-day",
    mode: "timetable",
    isActive: true,
    items: toTemplateItems(INITIAL_PRELOADED_ACTIVITIES),
  },
  {
    name: "Examination Preparation Day",
    description: "Focused deep-study blocks for Subject 1, Subject 2, and revision sprints.",
    templateKey: "exam-prep-day",
    mode: "timetable",
    isActive: false,
    items: [
      { title: "Wake Up", categorySlug: "morning-routine", mode: "timetable", startTime: "05:30:00", endTime: "05:30:00", isMilestone: true, priority: "high", repeatDays: MON_TO_SAT, isMandatory: true, reminderOffsetsMin: [10] },
      { title: "Morning Walk", categorySlug: "health-fitness", mode: "timetable", startTime: "05:50:00", endTime: "06:30:00", priority: "high", repeatDays: MON_TO_SAT, isMandatory: true, reminderOffsetsMin: [15] },
      { title: "Subject 1 Deep Revision", categorySlug: "subject-1", mode: "timetable", startTime: "08:00:00", endTime: "11:00:00", priority: "critical", repeatDays: MON_TO_SAT, isMandatory: true, reminderOffsetsMin: [15] },
      { title: "Subject 2 Mock Papers", categorySlug: "subject-2", mode: "timetable", startTime: "11:30:00", endTime: "13:30:00", priority: "critical", repeatDays: MON_TO_SAT, isMandatory: true, reminderOffsetsMin: [15] },
      { title: "Dhaa + Lunch Rest", categorySlug: "dha", mode: "timetable", startTime: "13:30:00", endTime: "15:00:00", priority: "medium", repeatDays: MON_TO_SAT, isMandatory: false, reminderOffsetsMin: [10] },
      { title: "High-Yield Review", categorySlug: "study", mode: "timetable", startTime: "16:00:00", endTime: "19:00:00", priority: "high", repeatDays: MON_TO_SAT, isMandatory: true, reminderOffsetsMin: [15] },
      { title: "Evening Recap & Flashcards", categorySlug: "study", mode: "timetable", startTime: "20:00:00", endTime: "22:00:00", priority: "high", repeatDays: MON_TO_SAT, isMandatory: true, reminderOffsetsMin: [15] },
      { title: "Sleep", categorySlug: "rest", mode: "timetable", startTime: "22:30:00", endTime: "22:30:00", isMilestone: true, priority: "high", repeatDays: MON_TO_SAT, isMandatory: false, reminderOffsetsMin: [15] },
    ],
  },
  {
    name: "Clinical Posting Day",
    description: "Extended clinical posting focus with concise evening review.",
    templateKey: "clinical-posting-day",
    mode: "timetable",
    isActive: false,
    items: [
      { title: "Wake Up", categorySlug: "morning-routine", mode: "timetable", startTime: "05:30:00", endTime: "05:30:00", isMilestone: true, priority: "high", repeatDays: MON_TO_SAT, isMandatory: true, reminderOffsetsMin: [10] },
      { title: "Get Ready & Breakfast", categorySlug: "personal-care", mode: "timetable", startTime: "06:15:00", endTime: "07:30:00", priority: "medium", repeatDays: MON_TO_SAT, isMandatory: true, reminderOffsetsMin: [15] },
      { title: "Extended Clinical Postings", categorySlug: "clinical-postings", mode: "timetable", startTime: "08:00:00", endTime: "14:00:00", priority: "critical", repeatDays: MON_TO_SAT, isMandatory: true, reminderOffsetsMin: [15] },
      { title: "Lunch & Rest", categorySlug: "rest", mode: "timetable", startTime: "14:00:00", endTime: "16:00:00", priority: "medium", repeatDays: MON_TO_SAT, isMandatory: false, reminderOffsetsMin: [10] },
      { title: "Case Logbook & Study", categorySlug: "study", mode: "timetable", startTime: "17:00:00", endTime: "19:30:00", priority: "high", repeatDays: MON_TO_SAT, isMandatory: true, reminderOffsetsMin: [15] },
      { title: "Sleep", categorySlug: "rest", mode: "timetable", startTime: "22:30:00", endTime: "22:30:00", isMilestone: true, priority: "high", repeatDays: MON_TO_SAT, isMandatory: false, reminderOffsetsMin: [15] },
    ],
  },
  {
    name: "Light Study Day",
    description: "Gentle pace for lighter lecture days or post-exam breathers.",
    templateKey: "light-study-day",
    mode: "timetable",
    isActive: false,
    items: [
      { title: "Wake Up", categorySlug: "morning-routine", mode: "timetable", startTime: "06:30:00", endTime: "06:30:00", isMilestone: true, priority: "medium", repeatDays: MON_TO_SAT, isMandatory: false, reminderOffsetsMin: [10] },
      { title: "Morning Walk", categorySlug: "health-fitness", mode: "timetable", startTime: "07:00:00", endTime: "07:45:00", priority: "high", repeatDays: MON_TO_SAT, isMandatory: true, reminderOffsetsMin: [15] },
      { title: "Subject 1 Light Reading", categorySlug: "subject-1", mode: "timetable", startTime: "10:00:00", endTime: "12:00:00", priority: "medium", repeatDays: MON_TO_SAT, isMandatory: true, reminderOffsetsMin: [15] },
      { title: "Dhaa + Rest", categorySlug: "dha", mode: "timetable", startTime: "13:00:00", endTime: "15:30:00", priority: "medium", repeatDays: MON_TO_SAT, isMandatory: false, reminderOffsetsMin: [10] },
      { title: "Evening Revision", categorySlug: "study", mode: "timetable", startTime: "18:00:00", endTime: "19:30:00", priority: "medium", repeatDays: MON_TO_SAT, isMandatory: true, reminderOffsetsMin: [15] },
    ],
  },
  {
    name: "Recovery Day",
    description: "Low-pressure self-care and catch-up checklist when feeling fatigued.",
    templateKey: "recovery-day",
    mode: "todo",
    isActive: false,
    items: [
      { title: "Gentle Morning Stretch or Walk", categorySlug: "health-fitness", mode: "todo", startTime: null, endTime: null, priority: "medium", repeatDays: MON_TO_SAT, isMandatory: false, reminderOffsetsMin: [15] },
      { title: "Hydration & Nutritious Meals", categorySlug: "breakfast-meals", mode: "todo", startTime: null, endTime: null, priority: "medium", repeatDays: MON_TO_SAT, isMandatory: true, reminderOffsetsMin: [15] },
      { title: "Light Notes Review (45 mins)", categorySlug: "study", mode: "todo", startTime: null, endTime: null, priority: "low", repeatDays: MON_TO_SAT, isMandatory: false, reminderOffsetsMin: [15] },
      { title: "Early Bedtime Reset", categorySlug: "rest", mode: "todo", startTime: null, endTime: null, priority: "high", repeatDays: MON_TO_SAT, isMandatory: false, reminderOffsetsMin: [15] },
    ],
  },
];

export function buildSeedActivityRows(
  userId: string,
  routineId: string,
  categoryMap: Map<string, string>
) {
  return INITIAL_PRELOADED_ACTIVITIES.map((spec, index) => {
    const { durationMinutes, crossesMidnight } = calculateDurationMinutes(
      spec.startTime,
      spec.endTime,
      spec.isMilestone
    );
    return {
      user_id: userId,
      routine_id: routineId,
      category_id: categoryMap.get(spec.categorySlug) ?? null,
      title: spec.title,
      description: spec.notes ?? null,
      mode: "timetable" as const,
      start_time: spec.startTime,
      end_time: spec.endTime,
      is_milestone: spec.isMilestone,
      crosses_midnight: crossesMidnight,
      duration_minutes: durationMinutes,
      priority: spec.priority,
      repeat_days: spec.repeatDays,
      repeat_frequency: "weekly" as const,
      due_date: null,
      estimated_minutes: durationMinutes,
      is_mandatory: spec.isMandatory,
      allow_overlap: false,
      reminder_enabled: true,
      reminder_offsets_min: [15],
      notes: spec.notes ?? null,
      sort_order: index + 1,
      is_archived: false,
      version: 1,
    };
  });
}
