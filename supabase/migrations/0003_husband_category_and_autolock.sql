-- Migration 0003:
-- 1. Support 'Not updated within time window' missed reason for 30-min auto-lock
-- 2. Migrate 'DHA' category to 'Husband 🩷' and add daily morning quote tracking

ALTER TABLE public.missed_activity_reasons
  DROP CONSTRAINT IF EXISTS missed_activity_reasons_reason_category_check;

ALTER TABLE public.missed_activity_reasons
  ADD CONSTRAINT missed_activity_reasons_reason_category_check CHECK (
    reason_category IN (
      'College work took longer',
      'Unexpected interruption',
      'Health or fatigue',
      'Lack of motivation',
      'Overslept',
      'Time mismanagement',
      'Emergency',
      'Not updated within time window',
      'Other'
    )
  );

-- Track morning quote settings & daily quote dispatch log
ALTER TABLE public.notification_preferences
  ADD COLUMN IF NOT EXISTS morning_quote_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS morning_quote_time TIME NOT NULL DEFAULT '06:00:00';

-- Replace existing 'dha' category slug/name with 'Husband 🩷'
UPDATE public.categories
SET name = 'Husband 🩷',
    slug = 'husband',
    color = '#F6B6D2',
    icon = 'Heart'
WHERE slug = 'dha';

UPDATE public.activity_schedules
SET category_name_snapshot = 'Husband 🩷',
    category_color_snapshot = '#F6B6D2',
    category_icon_snapshot = 'Heart'
WHERE category_name_snapshot = 'DHA';

UPDATE public.activities
SET title = 'Time with Dhaa',
    description = 'Personal quality time with Dhaa',
    notes = 'Personal quality time with Dhaa'
WHERE title IN ('Dhaa Study', 'Dhaa(Boyfriend) Study');
