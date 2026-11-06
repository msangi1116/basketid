# BasketID implementation map

This page shows, for each functional requirement FR1 to FR14 in the revised proposal (section 5.4), the screen, source file and database object that implement it, and how far it is built.

- **Done:** the requirement is met as written.
- **Partly:** the main part works; the "Still missing" column lists what is left.
- **Not yet:** nothing is built for it.

Database objects are named as in `basketid_schema.sql` and fix files 01 to 09 (kept outside this repo). The live checks in `scripts/security-checks.mjs` and the unit tests in `src/__tests__/` are described in [EVIDENCE.md](EVIDENCE.md).

## Summary

| FR | Requirement | Tier | Status |
|----|-------------|:---:|--------|
| FR1 | Registration and sign-in | 1 | Partly |
| FR2 | Role-based access control | 1 | Done |
| FR3 | Consent and visibility | 1 | Partly |
| FR4 | Security events and administration | 1 | Partly |
| FR5 | Athlete profile and career history | 2 | Partly |
| FR6 | Provenance and verification | 2 | Done |
| FR7 | Audit trail of changes | 2 | Partly |
| FR8 | Fixtures and box-score entry | 3 | Partly |
| FR9 | Arithmetic validation | 3 | Partly |
| FR10 | Reconciliation and disputes | 3 | Partly |
| FR11 | Career statistics | 3 | Partly |
| FR12 | Public profile and QR code | 4 | Done |
| FR13 | Player card and scouting summary | 4 | Partly |
| FR14 | Search and standings | 5 | Partly |

Totals: 3 Done, 11 Partly, 0 Not yet.

## a. Access, security and privacy

| FR | Screen | Files | Database objects | Status | Still missing |
|----|--------|-------|------------------|--------|---------------|
| FR1 Registration and sign-in | `/auth` (sign up as Player or Team Manager, sign in, redirect by role, Forgot password?); `/auth/reset` (choose a new password from the email link); Sign out in the top bar | `src/app/auth/page.tsx`, `src/app/auth/reset/page.tsx`, `src/lib/auth-forms.ts`, `src/components/SiteNav.tsx`, `src/lib/supabase-browser.ts`, `src/lib/roles.ts` | Supabase Auth (incl. password recovery email); `app_user`; trigger `on_auth_user_created` → `handle_new_user()` (only `player` or `team_manager` can be chosen, so nobody can sign up as admin) | Partly | Cookie settings and inactivity timeout are Supabase defaults, not configured or tested by the app. (Password reset is done; the same answer is given whether or not an email has an account) |
| FR2 Role-based access control | Every protected screen: `/profile`, `/team`, `/admin`, `/admin/audit` | Role checks and redirects in each page; `src/lib/roles.ts`, `src/components/AccountNav.tsx` | RLS on every table; helpers `is_admin()`, `is_team_staff()`, `can_manage_athlete()`, `can_edit_submission()`; column grants on `athlete` (fix 09); `revoke execute` from anon (fix 08) | Done | — |
| FR3 Consent and visibility | `/profile` (public profile switch); `/team` (roster badge: Public profile / Listed / Not shown publicly) | `src/app/profile/page.tsx`, `src/app/team/page.tsx`, `src/lib/public-athlete.ts` | `athlete.public_profile` (default `false`), `athlete.league_listed`; `athlete_is_public()`; policy `athlete_select_public`; views `league_player`, `team_roster_public` | Partly | No guardian consent record, so an under-18 profile is not held private until consent. The player can't choose which optional fields are public; it is all or nothing |
| FR4 Security events and administration | `/admin` (seasons, teams, assign managers, games); `/admin/audit` (audit log, chain check, filter by who, table, change and date range, CSV export) | `src/app/admin/page.tsx`, `src/app/admin/audit/page.tsx`, `src/lib/audit.ts` | `team`, `season`, `team_staff`, `game`; `audit_log`; `verify_audit_chain()` | Partly | Failed sign-ins and role changes aren't logged (`app_user` has no audit trigger). Filtering is by table, not by field, because the log does not record the field (see FR7). Filtering and CSV export are done; the export carries both hashes and is protected against spreadsheet formula injection |

## b. Identity and provenance

| FR | Screen | Files | Database objects | Status | Still missing |
|----|--------|-------|------------------|--------|---------------|
| FR5 Athlete profile and career history | `/profile` (details, measurements, achievements, highlight links, photos, social handles); `/team` (roster per season with jersey number) | `src/app/profile/page.tsx`, `src/app/team/page.tsx`, `src/components/PhotoUploader.tsx`, `src/components/GalleryEditor.tsx`, `src/lib/athlete-dob.ts`, `src/lib/social.ts`, `src/lib/photos.ts` | `athlete` (fix 02 and 06 columns), `achievement`, `highlight_link`, `athlete_photo`, `roster_entry` (athlete, team, season, jersey number), bucket `athlete-photos`; `athlete_dob()` | Partly | Measurements have no date or method. Achievements have no evidence link. `roster_entry` has no position per season. No canonical club, competition or venue names (no alias table) |
| FR6 Provenance and verification | `/team` → Verify details; trust labels on `/profile`, `/p/[code]` and the card | `src/app/team/page.tsx`, `src/components/ProvenanceChip.tsx`, `src/lib/public-athlete.ts` (`latestLabels`) | `field_provenance` (`set_by`, `set_at`); `can_verify_athlete()`; policy `provenance_insert`; trigger `athlete_reset_label` → `reset_label_on_change()` | Done | The verifier's role isn't stored on the label itself; it is found from `set_by` through `app_user` and `team_staff` |
| FR7 Audit trail of changes | `/admin/audit` | `src/app/admin/audit/page.tsx` | `audit_log` (`prev_hash`, `hash`); triggers `audit_*` → `log_audit()`, `audit_log_chain_trg`, `audit_log_no_update_delete`, `audit_log_no_truncate`; `verify_audit_chain()` | Partly | Each row records actor, action, table, record and time, but not the field, old value or new value (`details` is empty). The actor's role isn't recorded |

## c. Match integrity

| FR | Screen | Files | Database objects | Status | Still missing |
|----|--------|-------|------------------|--------|---------------|
| FR8 Fixtures and box-score entry | `/admin` (schedule games); `/team` → Box scores (own team's entry only) | `src/app/admin/page.tsx`, `src/app/team/BoxScores.tsx`, `src/lib/box-scores.ts` | `game`, `box_score_submission` (`team_score`, `opponent_score`), `player_game_stat` (`played`); `can_view_submission()`, `can_edit_submission()`, `check_stat_roster()`; policies `submission_select_team`, `submission_insert`, `submission_update` | Partly | No quarter scores. Blind entry works: the other team's entry is hidden until it is Official. Teams aren't canonical (no alias handling) |
| FR9 Arithmetic validation | `/team` → Box scores | `src/lib/box-scores.ts` (`boxScoreSchema`, `pointsTotal`, `pointsMismatch`), `src/app/team/BoxScores.tsx` | `player_game_stat` check constraints (ranges, fouls 0–6) | Partly | No shots made and attempted columns, so the points formula and "made ≤ attempted" can't be checked. Points against the team score is a warning, not a block |
| FR10 Reconciliation and disputes | `/team` → Box scores (Reconcile: compare with the other team's entry); `/admin` → Game results (reconcile, make official) | `src/app/team/BoxScores.tsx`, `src/app/admin/GameResults.tsx` | `reconcile_game()`, `make_game_official()`, enum `reconciliation_state`; views `official_game`, `official_results` (only Official games count) | Partly | No dispute notifications. No recorded reason when the admin resolves a dispute. No import of a transcribed official box score |
| FR11 Career statistics | `/p/[code]` (newest season's averages, career totals table per season and for the whole career, game log); league leaders | `src/app/p/[code]/page.tsx`, `src/lib/public-athlete.ts` (`careerTotals`), `src/lib/league.ts` | `player_game_stat`, `box_score_submission`, `game` (`season_id`), `season`; view `player_season_stats` (Official games where the player played) | Partly | Career totals are done. No shooting percentages (no shot data, see FR9) and no efficiency figure |

## d. Portability and outputs

| FR | Screen | Files | Database objects | Status | Still missing |
|----|--------|-------|------------------|--------|---------------|
| FR12 Public profile and QR code | `/p/[code]` (scout view with trust labels and QR code) | `src/app/p/[code]/page.tsx`, `src/lib/public-athlete.ts`, `src/components/ProvenanceChip.tsx`; `qrcode` package; `NEXT_PUBLIC_SITE_URL` | `athlete` (anon column grant, never `date_of_birth`), `athlete_age_group()`, `field_provenance`, `achievement`, `highlight_link`, `athlete_photo` | Done | Per-field choice of public fields belongs to FR3 |
| FR13 Player card and scouting summary | `/p/[code]/card` (responsive card, prints on one A6 page, Print or save as PDF) | `src/app/p/[code]/card/page.tsx`, `src/lib/card-print.ts`, `src/components/PrintButton.tsx` | Same objects as FR12 | Partly | The A6 card is done (105 × 148 mm, checked as one page). The PDF comes from the browser's print dialog, not from the server. No separate scouting summary PDF |
| FR14 Search and standings | `/players` (name, position, region, team, height range, age group, Team-Verified only); `/leagues`, `/leagues/[id]` (results, standings, leaders); `/teams`, `/teams/[id]` | `src/app/players/page.tsx`, `src/lib/player-search.ts`, `src/app/leagues/page.tsx`, `src/app/leagues/[id]/page.tsx`, `src/app/teams/page.tsx`, `src/app/teams/[id]/page.tsx`, `src/components/League.tsx`, `src/lib/league.ts` | `athlete` (public columns), `roster_entry`, `team`, `field_provenance`, `athlete_age_group()`; views `team_standings`, `official_results`, `player_season_stats`, `league_player`, `team_roster_public` | Partly | Birth year is replaced by age group: the public may not read dates of birth, so a birth-year filter would need a new database function. Team, height range, age group and verified filters, standings and leaders are done |
