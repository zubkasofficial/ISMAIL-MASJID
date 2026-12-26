/*
# Relax fund check constraints to allow custom fund types

1. Changes
- Replaces donations_fund_check and expenses_fund_check (fixed list of five
  built-in funds) with a non-empty validation so admin-created custom fund
  names from the Settings screen are accepted.
2. Security
- No policy changes.
*/

ALTER TABLE donations DROP CONSTRAINT donations_fund_check;
ALTER TABLE donations ADD CONSTRAINT donations_fund_check CHECK (length(trim(fund)) > 0);

ALTER TABLE expenses DROP CONSTRAINT expenses_fund_check;
ALTER TABLE expenses ADD CONSTRAINT expenses_fund_check CHECK (length(trim(fund)) > 0);
