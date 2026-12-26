/*
# Prayer Times persistence: 30-day schedule table

1. New Tables
- `prayer_schedule_days` — one row per calendar date in a saved 30-day schedule.
  - `id` (uuid, primary key, auto-generated)
  - `masjid_id` (uuid, not null) — links to the masjid
  - `date` (date, not null) — the calendar date this row applies to (YYYY-MM-DD)
  - `fajr_adhan`, `fajr_iqamah` (text) — Fajr timings
  - `dhuhr_adhan`, `dhuhr_iqamah` (text) — Dhuhr timings (non-Friday)
  - `jumah_adhan`, `jumah_iqamah` (text) — Jumu'ah timings (Friday)
  - `asr_adhan`, `asr_iqamah` (text) — Asr timings
  - `maghrib_adhan`, `maghrib_iqamah` (text) — Maghrib timings
  - `isha_adhan`, `isha_iqamah` (text) — Isha timings
  - `sunrise` (text) — sunrise time
  - `created_at` (timestamptz)

2. Security
- Enable RLS on `prayer_schedule_days`.
- Grant SELECT, INSERT, UPDATE, DELETE to `anon`, `authenticated`, `service_role`
  (single-tenant app, no Supabase auth — consistent with all other tables).
- Four separate permissive policies (select / insert / update / delete), scoped
  `TO anon, authenticated`, using `(true)` because this app is intentionally
  single-tenant and public within the project, matching existing tables.

3. Notes
- Values are stored as text so the app's "HH:MM" 24h time strings round-trip
  unchanged, including intentionally blank values.
- Unique index on (masjid_id, date) makes save idempotent (upsert on conflict).
*/
CREATE TABLE IF NOT EXISTS public.prayer_schedule_days (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  masjid_id uuid NOT NULL,
  date date NOT NULL,
  fajr_adhan text NOT NULL DEFAULT '',
  fajr_iqamah text NOT NULL DEFAULT '',
  dhuhr_adhan text NOT NULL DEFAULT '',
  dhuhr_iqamah text NOT NULL DEFAULT '',
  jumah_adhan text NOT NULL DEFAULT '',
  jumah_iqamah text NOT NULL DEFAULT '',
  asr_adhan text NOT NULL DEFAULT '',
  asr_iqamah text NOT NULL DEFAULT '',
  maghrib_adhan text NOT NULL DEFAULT '',
  maghrib_iqamah text NOT NULL DEFAULT '',
  isha_adhan text NOT NULL DEFAULT '',
  isha_iqamah text NOT NULL DEFAULT '',
  sunrise text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS prayer_schedule_days_masjid_date_idx
  ON public.prayer_schedule_days (masjid_id, date);

ALTER TABLE public.prayer_schedule_days ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.prayer_schedule_days TO anon, authenticated, service_role;

DROP POLICY IF EXISTS "prayer_schedule_days_select" ON public.prayer_schedule_days;
CREATE POLICY "prayer_schedule_days_select"
ON public.prayer_schedule_days FOR SELECT
TO anon, authenticated
USING (true);

DROP POLICY IF EXISTS "prayer_schedule_days_insert" ON public.prayer_schedule_days;
CREATE POLICY "prayer_schedule_days_insert"
ON public.prayer_schedule_days FOR INSERT
TO anon, authenticated
WITH CHECK (true);

DROP POLICY IF EXISTS "prayer_schedule_days_update" ON public.prayer_schedule_days;
CREATE POLICY "prayer_schedule_days_update"
ON public.prayer_schedule_days FOR UPDATE
TO anon, authenticated
USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "prayer_schedule_days_delete" ON public.prayer_schedule_days;
CREATE POLICY "prayer_schedule_days_delete"
ON public.prayer_schedule_days FOR DELETE
TO anon, authenticated
USING (true);