/*
Seed built-in fund types (previously code-only constants) into fund_types so
they can be edited (renamed / restricted) from the Manage Fund Types modal,
and grant UPDATE which the new Edit action needs.
- built_in flags rows that must never be deleted by the UI.
- Monthly Chanda remains code-only (used for dues tracking keys).
*/

ALTER TABLE fund_types ADD COLUMN IF NOT EXISTS built_in boolean NOT NULL DEFAULT false;

INSERT INTO fund_types (masjid_id, name, restricted, built_in)
VALUES ('00000000-0000-0000-0000-000000000001', 'General', false, true),
       ('00000000-0000-0000-0000-000000000001', 'Zakat', true, true),
       ('00000000-0000-0000-0000-000000000001', 'Sadaqah', false, true),
       ('00000000-0000-0000-0000-000000000001', 'Fitra', false, true),
       ('00000000-0000-0000-0000-000000000001', 'Construction', false, true)
ON CONFLICT DO NOTHING;

GRANT SELECT, INSERT, UPDATE, DELETE ON fund_types TO anon, authenticated, service_role;
