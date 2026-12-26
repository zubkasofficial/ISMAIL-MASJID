/*
# Create fund_types table for synced custom fund types

1. New Tables
- `fund_types` — admin-created custom fund types (previously stored only in
  each browser's local storage, so they never synced across devices).
  - `id` (uuid, primary key)
  - `masjid_id` (uuid, not null, references masajid on delete cascade)
  - `name` (text, not null, non-empty; the fund name shown in dropdowns)
  - `restricted` (boolean, not null, default false — marks Shariah-restricted funds)
  - `created_at` (timestamptz, default now)
2. Indexes
- Unique index on (masjid_id, lower(trim(name))) to prevent duplicate fund names.
3. Security
- RLS enabled on `fund_types`.
- Single-tenant app with no Supabase sign-in: policies allow shared CRUD for
  anon + authenticated, matching every other table in this schema.
- Explicit grants to anon, authenticated, service_role for the operations the
  app performs (list, insert, delete).
4. Notes
- Built-in funds (General, Zakat, Sadaqah, Fitra, Construction) and Monthly
  Chanda remain code constants and are NOT stored in this table.
*/

CREATE TABLE IF NOT EXISTS fund_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  masjid_id uuid NOT NULL REFERENCES masajid(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(trim(name)) > 0),
  restricted boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_fund_types_masjid_name
  ON fund_types (masjid_id, lower(trim(name)));

ALTER TABLE fund_types ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, DELETE ON fund_types TO anon, authenticated, service_role;

DROP POLICY IF EXISTS "fund_types_select" ON fund_types;
CREATE POLICY "fund_types_select" ON fund_types
FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "fund_types_insert" ON fund_types;
CREATE POLICY "fund_types_insert" ON fund_types
FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "fund_types_update" ON fund_types;
CREATE POLICY "fund_types_update" ON fund_types
FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "fund_types_delete" ON fund_types;
CREATE POLICY "fund_types_delete" ON fund_types
FOR DELETE TO anon, authenticated USING (true);
