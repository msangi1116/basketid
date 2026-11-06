# BasketID test and security evidence

This page explains how to produce the evidence for the project's evaluation, and which proposal objective each test supports. Both parts can be re-run at any time; neither changes any data.

## 1. Unit tests (application logic)

Run:

```bash
npm test
```

Jest and React Testing Library run the tests in `src/__tests__/`. They test the app's own logic without a database:

| Test file | What it proves |
|-----------|----------------|
| `season-averages.test.ts` | Averages are the sum divided by games played, rounded to one decimal; no games means no averages; only "played" lines are requested |
| `provenance.test.ts` | "Newest label wins": the newest `field_provenance` row decides a field's label; no row or an unknown value shows as Player-Provided, never stronger |
| `social.test.ts` | Instagram, TikTok, YouTube and X handles: a leading @ and pasted links are stripped; spaces, symbols and too-long handles are rejected (same patterns as the database); follow links only point to the four fixed sites |
| `photos.test.ts` | Only `<athlete_id>/<uuid>.jpg` is accepted as a photo path, so a stored value can never point outside the `athlete-photos` bucket |
| `box-scores.test.ts` | Box score checks (whole numbers, ranges), the warning when players' points differ from the team score, reconciliation status wording, and that reconciled or official entries are locked |
| `no-date-of-birth.test.ts` | No public page, component or query selects `date_of_birth` (or `*`); the age group comes from the database function |
| `athlete-columns.test.ts` | No source file selects `athlete` with `*` (or no columns) or reads `date_of_birth` with `.select`; the date of birth is read only through `athlete_dob()`, and a refusal is never mistaken for "not set" |
| `forgot-password.test.tsx` | The sign-in form has a "Forgot password?" link; the reset email links back to `/auth/reset`; the answer is the same whether or not an email has an account; new passwords need 8–72 characters, typed twice |
| `player-search.test.ts` | `/players` filters (team, height range, age group, verified) drop bad or injected values; a verification later replaced by a Player-Provided label does not count as verified; there is no birth-date filter |
| `audit-export.test.ts` | Audit filters accept only known tables, change types, ids and dates; the end date includes the whole day; the CSV keeps commas and quotes in one cell and makes formula-like text harmless |
| `career-totals.test.ts` | Career totals per season and overall; career per-game figures are career totals divided by career games; the Player Card prints at A6 (105 × 148 mm) and fits the page width |
| `components.test.tsx` | Trust labels and messages carry their meaning in words ("Team-Verified", "Error:"), not by colour alone |

Not covered by unit tests:
- **Age groups (U12 to Senior):** worked out only inside the database (`athlete_age_group`), so there is no TypeScript to unit-test.
- **"Official games only":** enforced by the database rules. The security script checks it live (check 4).
- **Player points against the team score:** on the box score form this is a warning, not a block, so the tests check that the warning appears, not that saving is refused.

## 2. Security checks (database rules, live)

Run:

```bash
node scripts/security-checks.mjs
```

The script talks to Supabase over HTTP like a visitor's browser, using only the public (anon) key from `.env.local`. Each check prints PASS, FAIL, SKIPPED or INCONCLUSIVE with the expected and actual result. The table is written to [`security-test-results.md`](security-test-results.md), with the date, the number passed and the Supabase project ref; no keys are stored.

No check can change data, even if a rule were missing:
- **Updates** write back the value a row already has.
- **Deletes and function calls** use an id that does not exist.
- **Uploads** use a new random file name.

### Optional signed-in checks

Add these to `.env.local`, which is git-ignored. Use test accounts only; the values are never printed.

```
TEST_PLAYER_EMAIL=...
TEST_PLAYER_PASSWORD=...
TEST_MANAGER_EMAIL=...
TEST_MANAGER_PASSWORD=...
```

Without them, those checks show "SKIPPED (no test credentials)".

### What each result means

| Result | Meaning |
|--------|---------|
| PASS | The database refused, or returned nothing, as expected |
| FAIL | The database allowed something it should not |
| SKIPPED | Not run: test credentials or test data are missing |
| INCONCLUSIVE | The safe test could not prove the rule either way (the "actual" column says why) |

## 3. Which check supports which objective

| Check | Access control and RLS | Provenance | Reconciliation | Aggregation | Evaluation |
|-------|:---:|:---:|:---:|:---:|:---:|
| 1. Date of birth cannot be read anonymously | ✓ | | | | ✓ |
| 2 / 2b. Private athletes cannot be read | ✓ | | | | ✓ |
| 3. Audit log cannot be read anonymously | ✓ | | | | ✓ |
| 4. Only Official box scores and stat lines are public | ✓ | | ✓ | ✓ | ✓ |
| 5. Anonymous inserts are refused (athlete, game, roster, labels, photos, achievements) | ✓ | ✓ | | | ✓ |
| 6. Anonymous updates and deletes are refused | ✓ | | | | ✓ |
| 7. Admin and reconciliation functions are refused | ✓ | | ✓ | | ✓ |
| 8. Anonymous photo uploads are refused | ✓ | | | | ✓ |
| 9. Public views expose no email, phone or date of birth | ✓ | | | ✓ | ✓ |
| 10. Malformed and SQL-injection style codes return nothing | ✓ | | | | ✓ |
| 11. User accounts cannot be read anonymously | ✓ | | | | ✓ |
| 12. Anonymous calls to reconcile_game, make_game_official and verify_audit_chain get "permission denied for function" | ✓ | | ✓ | | ✓ |
| P1. A player cannot change their own role | ✓ | | | | ✓ |
| P2. A player is refused when reading another athlete's date of birth directly | ✓ | | | | ✓ |
| P3. A player cannot write a Team-Verified label | ✓ | ✓ | | | ✓ |
| P4. A player cannot upload into another athlete's folder | ✓ | | | | ✓ |
| M1. A manager cannot edit another team's player | ✓ | ✓ | | | ✓ |
| M2. A manager cannot set a box score to reconciled or official | ✓ | | ✓ | | ✓ |
| Unit: newest label wins, labels never stronger than stored | | ✓ | | | ✓ |
| Unit: box score checks and status wording | | | ✓ | | ✓ |
| Unit: season averages and rounding | | | | ✓ | ✓ |
| Unit: no date of birth on public pages | ✓ | | | | ✓ |
| Unit: no source file selects athlete with `*` or reads date_of_birth with `.select`; it is read only through `athlete_dob()` | ✓ | | | | ✓ |
| Unit: handle and photo path checks | ✓ | | | | ✓ |
