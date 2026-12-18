-- DayBloom Initial Production Schema
-- Personal Routine Management, Productivity, Accountability & Analytics Platform
-- Strict Sunday Rest-Day Enforcement + Row Level Security (RLS)

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Shared updated_at trigger
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- 1. Public users mirror (synced from auth.users)
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. User profiles
CREATE TABLE IF NOT EXISTS public.user_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL DEFAULT 'Bhondhuu',
  email TEXT NOT NULL,
  avatar_url TEXT,
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  preferred_language TEXT NOT NULL DEFAULT 'en',
  preferred_reminder_channel TEXT NOT NULL DEFAULT 'whatsapp' CHECK (preferred_reminder_channel IN ('whatsapp', 'in_app', 'both')),
  whatsapp_country_code TEXT NOT NULL DEFAULT '+91',
  whatsapp_number TEXT,
  whatsapp_verified BOOLEAN NOT NULL DEFAULT FALSE,
  whatsapp_consent_at TIMESTAMPTZ,
  dha_label TEXT NOT NULL DEFAULT 'Dhaa',
  onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_user_profiles_updated_at
  BEFORE UPDATE ON public.user_profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. User settings
CREATE TABLE IF NOT EXISTS public.user_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  date_format TEXT NOT NULL DEFAULT 'DD MMM YYYY' CHECK (date_format IN ('DD MMM YYYY', 'YYYY-MM-DD', 'MM/DD/YYYY')),
  clock_format TEXT NOT NULL DEFAULT '12h' CHECK (clock_format IN ('12h', '24h')),
  theme TEXT NOT NULL DEFAULT 'light' CHECK (theme IN ('light', 'dark', 'system')),
  default_routine_mode TEXT NOT NULL DEFAULT 'timetable' CHECK (default_routine_mode IN ('timetable', 'todo')),
  use_priority_weights BOOLEAN NOT NULL DEFAULT FALSE,
  priority_weights JSONB NOT NULL DEFAULT '{"low":1,"medium":2,"high":3,"critical":4}'::jsonb,
  ai_insights_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  weekly_report_day SMALLINT NOT NULL DEFAULT 6 CHECK (weekly_report_day BETWEEN 1 AND 6),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_user_settings_updated_at
  BEFORE UPDATE ON public.user_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. Categories
CREATE TABLE IF NOT EXISTS public.categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#87CEEB',
  icon TEXT NOT NULL DEFAULT 'Sparkles',
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, slug)
);

CREATE INDEX idx_categories_user ON public.categories(user_id, sort_order);

CREATE TRIGGER trg_categories_updated_at
  BEFORE UPDATE ON public.categories
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5. Routines
CREATE TABLE IF NOT EXISTS public.routines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  mode TEXT NOT NULL DEFAULT 'timetable' CHECK (mode IN ('timetable', 'todo')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  allow_overlap_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_routines_user ON public.routines(user_id, is_active);

CREATE TRIGGER trg_routines_updated_at
  BEFORE UPDATE ON public.routines
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 6. Routine templates
CREATE TABLE IF NOT EXISTS public.routine_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  template_key TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'timetable' CHECK (mode IN ('timetable', 'todo')),
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  is_system_default BOOLEAN NOT NULL DEFAULT FALSE,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, template_key)
);

CREATE INDEX idx_routine_templates_user ON public.routine_templates(user_id);

CREATE TRIGGER trg_routine_templates_updated_at
  BEFORE UPDATE ON public.routine_templates
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 7. Routine days (Monday=1 through Saturday=6; Sunday strictly excluded)
CREATE TABLE IF NOT EXISTS public.routine_days (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  routine_id UUID NOT NULL REFERENCES public.routines(id) ON DELETE CASCADE,
  weekday SMALLINT NOT NULL CHECK (weekday BETWEEN 1 AND 6),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (routine_id, weekday)
);

CREATE INDEX idx_routine_days_user ON public.routine_days(user_id, routine_id);

CREATE TRIGGER trg_routine_days_updated_at
  BEFORE UPDATE ON public.routine_days
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 8. Activities (Master routine items & to-do templates)
CREATE TABLE IF NOT EXISTS public.activities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  routine_id UUID REFERENCES public.routines(id) ON DELETE CASCADE,
  category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  mode TEXT NOT NULL DEFAULT 'timetable' CHECK (mode IN ('timetable', 'todo')),
  start_time TIME,
  end_time TIME,
  is_milestone BOOLEAN NOT NULL DEFAULT FALSE,
  crosses_midnight BOOLEAN NOT NULL DEFAULT FALSE,
  duration_minutes INTEGER NOT NULL DEFAULT 0 CHECK (duration_minutes >= 0),
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'critical')),
  repeat_days SMALLINT[] NOT NULL DEFAULT ARRAY[1,2,3,4,5,6]::SMALLINT[],
  repeat_frequency TEXT NOT NULL DEFAULT 'weekly' CHECK (repeat_frequency IN ('none', 'daily_mon_sat', 'weekly', 'custom')),
  due_date DATE,
  estimated_minutes INTEGER CHECK (estimated_minutes IS NULL OR estimated_minutes >= 0),
  is_mandatory BOOLEAN NOT NULL DEFAULT TRUE,
  allow_overlap BOOLEAN NOT NULL DEFAULT FALSE,
  reminder_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  reminder_offsets_min INTEGER[] NOT NULL DEFAULT ARRAY[15]::INTEGER[],
  notes TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- Sunday (0 or 7) is never allowed in repeat_days
  CONSTRAINT chk_activities_no_sunday_repeat CHECK (
    NOT (0 = ANY(repeat_days)) AND NOT (7 = ANY(repeat_days))
  ),
  CONSTRAINT chk_activities_no_sunday_due CHECK (
    due_date IS NULL OR EXTRACT(ISODOW FROM due_date) <> 7
  )
);

CREATE INDEX idx_activities_user_mode ON public.activities(user_id, mode, is_archived, sort_order);

CREATE TRIGGER trg_activities_updated_at
  BEFORE UPDATE ON public.activities
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 9. Activity schedules (Dated immutable/versioned instances preserving historical accuracy)
CREATE TABLE IF NOT EXISTS public.activity_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  activity_id UUID REFERENCES public.activities(id) ON DELETE SET NULL,
  category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
  scheduled_date DATE NOT NULL,
  title_snapshot TEXT NOT NULL,
  description_snapshot TEXT,
  category_name_snapshot TEXT NOT NULL DEFAULT 'Personal Tasks',
  category_color_snapshot TEXT NOT NULL DEFAULT '#87CEEB',
  category_icon_snapshot TEXT NOT NULL DEFAULT 'Sparkles',
  mode TEXT NOT NULL DEFAULT 'timetable' CHECK (mode IN ('timetable', 'todo')),
  start_time TIME,
  end_time TIME,
  is_milestone BOOLEAN NOT NULL DEFAULT FALSE,
  crosses_midnight BOOLEAN NOT NULL DEFAULT FALSE,
  duration_minutes INTEGER NOT NULL DEFAULT 0 CHECK (duration_minutes >= 0),
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'critical')),
  is_mandatory BOOLEAN NOT NULL DEFAULT TRUE,
  is_excluded BOOLEAN NOT NULL DEFAULT FALSE,
  reminder_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  reminder_offsets_min INTEGER[] NOT NULL DEFAULT ARRAY[15]::INTEGER[],
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'partially_completed', 'missed', 'cancelled')),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_schedule_not_sunday CHECK (EXTRACT(ISODOW FROM scheduled_date) <> 7)
);

CREATE INDEX idx_schedules_user_date ON public.activity_schedules(user_id, scheduled_date, sort_order);
CREATE INDEX idx_schedules_activity ON public.activity_schedules(activity_id, scheduled_date);

CREATE TRIGGER trg_activity_schedules_updated_at
  BEFORE UPDATE ON public.activity_schedules
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 10. Activity completions
CREATE TABLE IF NOT EXISTS public.activity_completions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  schedule_id UUID NOT NULL UNIQUE REFERENCES public.activity_schedules(id) ON DELETE CASCADE,
  activity_id UUID REFERENCES public.activities(id) ON DELETE SET NULL,
  scheduled_date DATE NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'completed', 'partially_completed', 'missed')),
  completion_pct NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (completion_pct >= 0 AND completion_pct <= 100),
  completed_portion TEXT,
  remaining_portion TEXT,
  notes TEXT,
  actual_duration_minutes INTEGER CHECK (actual_duration_minutes IS NULL OR actual_duration_minutes >= 0),
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_completions_not_sunday CHECK (EXTRACT(ISODOW FROM scheduled_date) <> 7)
);

CREATE INDEX idx_completions_user_date ON public.activity_completions(user_id, scheduled_date);

CREATE TRIGGER trg_activity_completions_updated_at
  BEFORE UPDATE ON public.activity_completions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 11. Missed activity reasons (Mandatory whenever status = 'missed')
CREATE TABLE IF NOT EXISTS public.missed_activity_reasons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  schedule_id UUID NOT NULL UNIQUE REFERENCES public.activity_schedules(id) ON DELETE CASCADE,
  completion_id UUID REFERENCES public.activity_completions(id) ON DELETE CASCADE,
  activity_id UUID REFERENCES public.activities(id) ON DELETE SET NULL,
  scheduled_date DATE NOT NULL,
  scheduled_start TIME,
  scheduled_end TIME,
  reason_category TEXT NOT NULL CHECK (reason_category IN (
    'College work took longer',
    'Unexpected interruption',
    'Health or fatigue',
    'Lack of motivation',
    'Overslept',
    'Time mismanagement',
    'Emergency',
    'Other'
  )),
  written_explanation TEXT NOT NULL CHECK (char_length(trim(written_explanation)) >= 3),
  rescheduled BOOLEAN NOT NULL DEFAULT FALSE,
  rescheduled_to_date DATE,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_missed_not_sunday CHECK (EXTRACT(ISODOW FROM scheduled_date) <> 7),
  CONSTRAINT chk_rescheduled_not_sunday CHECK (
    rescheduled_to_date IS NULL OR EXTRACT(ISODOW FROM rescheduled_to_date) <> 7
  )
);

CREATE INDEX idx_missed_reasons_user_date ON public.missed_activity_reasons(user_id, scheduled_date DESC);
CREATE INDEX idx_missed_reasons_category ON public.missed_activity_reasons(user_id, reason_category);

CREATE TRIGGER trg_missed_reasons_updated_at
  BEFORE UPDATE ON public.missed_activity_reasons
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 12. Activity history (Audit trail for status changes, undos, and reason corrections)
CREATE TABLE IF NOT EXISTS public.activity_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  schedule_id UUID REFERENCES public.activity_schedules(id) ON DELETE CASCADE,
  activity_id UUID REFERENCES public.activities(id) ON DELETE SET NULL,
  scheduled_date DATE NOT NULL,
  action TEXT NOT NULL,
  previous_status TEXT,
  new_status TEXT,
  previous_payload JSONB,
  new_payload JSONB,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_activity_history_user_date ON public.activity_history(user_id, scheduled_date DESC, created_at DESC);

-- 13. Daily productivity snapshots
CREATE TABLE IF NOT EXISTS public.daily_productivity (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  productivity_date DATE NOT NULL,
  current_pct NUMERIC(5,2) NOT NULL DEFAULT 0,
  final_pct NUMERIC(5,2) NOT NULL DEFAULT 0,
  completed_count INTEGER NOT NULL DEFAULT 0,
  partial_count INTEGER NOT NULL DEFAULT 0,
  missed_count INTEGER NOT NULL DEFAULT 0,
  pending_count INTEGER NOT NULL DEFAULT 0,
  total_eligible_count INTEGER NOT NULL DEFAULT 0,
  earned_weight NUMERIC(8,2) NOT NULL DEFAULT 0,
  total_weight NUMERIC(8,2) NOT NULL DEFAULT 0,
  planned_minutes INTEGER NOT NULL DEFAULT 0,
  actual_minutes INTEGER NOT NULL DEFAULT 0,
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, productivity_date),
  CONSTRAINT chk_daily_prod_not_sunday CHECK (EXTRACT(ISODOW FROM productivity_date) <> 7)
);

CREATE INDEX idx_daily_prod_user_date ON public.daily_productivity(user_id, productivity_date DESC);

CREATE TRIGGER trg_daily_productivity_updated_at
  BEFORE UPDATE ON public.daily_productivity
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 14. Weekly analytics snapshots
CREATE TABLE IF NOT EXISTS public.weekly_analytics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  week_start_date DATE NOT NULL,
  week_end_date DATE NOT NULL,
  average_pct NUMERIC(5,2) NOT NULL DEFAULT 0,
  completed_count INTEGER NOT NULL DEFAULT 0,
  missed_count INTEGER NOT NULL DEFAULT 0,
  partial_count INTEGER NOT NULL DEFAULT 0,
  planned_minutes INTEGER NOT NULL DEFAULT 0,
  actual_minutes INTEGER NOT NULL DEFAULT 0,
  report_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, week_start_date)
);

CREATE TRIGGER trg_weekly_analytics_updated_at
  BEFORE UPDATE ON public.weekly_analytics
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 15. Monthly analytics snapshots
CREATE TABLE IF NOT EXISTS public.monthly_analytics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  month_key TEXT NOT NULL,
  average_pct NUMERIC(5,2) NOT NULL DEFAULT 0,
  completed_count INTEGER NOT NULL DEFAULT 0,
  missed_count INTEGER NOT NULL DEFAULT 0,
  partial_count INTEGER NOT NULL DEFAULT 0,
  study_minutes INTEGER NOT NULL DEFAULT 0,
  exercise_minutes INTEGER NOT NULL DEFAULT 0,
  report_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, month_key)
);

CREATE TRIGGER trg_monthly_analytics_updated_at
  BEFORE UPDATE ON public.monthly_analytics
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 16. Notification preferences
CREATE TABLE IF NOT EXISTS public.notification_preferences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  whatsapp_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  in_app_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  browser_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  default_offsets_min INTEGER[] NOT NULL DEFAULT ARRAY[15, 5]::INTEGER[],
  quiet_hours_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  quiet_hours_start TIME NOT NULL DEFAULT '22:30:00',
  quiet_hours_end TIME NOT NULL DEFAULT '05:15:00',
  overdue_nudge_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  daily_summary_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  daily_summary_time TIME NOT NULL DEFAULT '21:30:00',
  whatsapp_template_name TEXT NOT NULL DEFAULT 'daybloom_activity_reminder',
  whatsapp_template_language TEXT NOT NULL DEFAULT 'en',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_notification_prefs_updated_at
  BEFORE UPDATE ON public.notification_preferences
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 17. Notification jobs (Idempotent backend scheduler queue)
CREATE TABLE IF NOT EXISTS public.notification_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  schedule_id UUID REFERENCES public.activity_schedules(id) ON DELETE CASCADE,
  scheduled_date DATE NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('whatsapp', 'in_app', 'browser')),
  offset_minutes INTEGER NOT NULL DEFAULT 15,
  fire_at TIMESTAMPTZ NOT NULL,
  dedupe_key TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'sent', 'failed', 'cancelled', 'skipped')),
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 3,
  next_retry_at TIMESTAMPTZ,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_notif_jobs_not_sunday CHECK (EXTRACT(ISODOW FROM scheduled_date) <> 7)
);

CREATE INDEX idx_notif_jobs_dispatch ON public.notification_jobs(status, fire_at) WHERE status IN ('pending', 'failed');
CREATE INDEX idx_notif_jobs_user ON public.notification_jobs(user_id, scheduled_date);

CREATE TRIGGER trg_notification_jobs_updated_at
  BEFORE UPDATE ON public.notification_jobs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 18. Notification logs
CREATE TABLE IF NOT EXISTS public.notification_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  job_id UUID REFERENCES public.notification_jobs(id) ON DELETE SET NULL,
  channel TEXT NOT NULL CHECK (channel IN ('whatsapp', 'in_app', 'browser')),
  recipient TEXT,
  template_name TEXT,
  status TEXT NOT NULL CHECK (status IN ('queued', 'sent', 'delivered', 'read', 'failed', 'skipped')),
  provider_message_id TEXT,
  provider_response JSONB,
  error_message TEXT,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  delivered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_notif_logs_user ON public.notification_logs(user_id, created_at DESC);
CREATE INDEX idx_notif_logs_provider_id ON public.notification_logs(provider_message_id);

-- 19. In-app notifications
CREATE TABLE IF NOT EXISTS public.in_app_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN (
    'upcoming_activity',
    'activity_starting',
    'missed_attention',
    'daily_summary',
    'weekly_report',
    'monthly_report',
    'system'
  )),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  action_url TEXT,
  dedupe_key TEXT UNIQUE,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  read_at TIMESTAMPTZ,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_in_app_notif_user ON public.in_app_notifications(user_id, is_read, created_at DESC);

-- Auto-create public.users mirror on auth.users insert
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.users (id, email)
  VALUES (NEW.id, COALESCE(NEW.email, ''))
  ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- Enable Row Level Security on ALL tables
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.routines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.routine_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.routine_days ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_completions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.missed_activity_reasons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_productivity ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.weekly_analytics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.monthly_analytics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.in_app_notifications ENABLE ROW LEVEL SECURITY;

-- Policies: Users can only access their own records
CREATE POLICY "users_self_select" ON public.users FOR SELECT USING (auth.uid() = id);
CREATE POLICY "users_self_update" ON public.users FOR UPDATE USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

CREATE POLICY "user_profiles_own" ON public.user_profiles FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "user_settings_own" ON public.user_settings FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "categories_own" ON public.categories FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "routines_own" ON public.routines FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "routine_templates_own" ON public.routine_templates FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "routine_days_own" ON public.routine_days FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "activities_own" ON public.activities FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "activity_schedules_own" ON public.activity_schedules FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "activity_completions_own" ON public.activity_completions FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "missed_activity_reasons_own" ON public.missed_activity_reasons FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "activity_history_own" ON public.activity_history FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "daily_productivity_own" ON public.daily_productivity FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "weekly_analytics_own" ON public.weekly_analytics FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "monthly_analytics_own" ON public.monthly_analytics FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "notification_preferences_own" ON public.notification_preferences FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "notification_jobs_own" ON public.notification_jobs FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "notification_logs_own" ON public.notification_logs FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "in_app_notifications_own" ON public.in_app_notifications FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Realtime publications (ignore errors if tables already added)
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.activity_schedules;
  ALTER PUBLICATION supabase_realtime ADD TABLE public.activity_completions;
  ALTER PUBLICATION supabase_realtime ADD TABLE public.daily_productivity;
  ALTER PUBLICATION supabase_realtime ADD TABLE public.in_app_notifications;
EXCEPTION
  WHEN duplicate_object THEN NULL;
  WHEN undefined_object THEN NULL;
END $$;

-- Schema privileges for Supabase roles (RLS enforces per-user isolation)
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO authenticated, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO authenticated, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO anon, authenticated, service_role;

