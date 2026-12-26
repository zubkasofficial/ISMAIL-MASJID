/*
# Enable realtime broadcasts for fund_types

1. Modified Tables
- `fund_types` — added to the `supabase_realtime` publication so every signed-in
  admin device receives an immediate update when any device adds or removes a
  custom fund type (no page refresh needed).
2. Security
- No changes: row level security and existing policies still govern which
  clients receive the change events.
3. Notes
- Idempotent: the DO block only adds the table if it is not already a member
  of the publication.
*/

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'fund_types'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE fund_types;
  END IF;
END $$;
