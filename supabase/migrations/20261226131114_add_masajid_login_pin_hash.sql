/*
# Add PIN hash to masajid

1. Modified Tables
- `masajid` — adds `login_pin_hash` (text, nullable, no default).
  - Stores a SHA-256 hash of the 6-digit admin login PIN.
  - NULL means no PIN is configured yet.
  - The app reads it on the Login screen to decide whether PIN sign-in is available,
    and writes it when an admin sets a PIN via "Forgot PIN?" or Settings.

2. Security
- No RLS change: `masajid` is a single shared row with existing permissive grants.
- The column holds only a salted hash, never the raw PIN.
- Login flow verifies by hashing the entered PIN and comparing, so the raw PIN
  is never stored or logged.
*/
ALTER TABLE public.masajid
  ADD COLUMN IF NOT EXISTS login_pin_hash text;