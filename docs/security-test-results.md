# BasketID security test results

- Date: 2026-11-02 13:47 UTC
- Supabase project: `rjbruatjmpfmmismfrpr`
- Result: **30 of 30 checks passed**, 0 failed, 7 skipped or inconclusive
- Produced by `node scripts/security-checks.mjs` using only the public (anon) key over HTTP, plus test accounts where present. No keys, passwords or tokens are stored here.

| # | Who | Check | Expected | Actual | Result |
|---|-----|-------|----------|--------|--------|
| 1 | Anonymous | 1. Reading athlete.date_of_birth is refused | refused | HTTP 401 42501: permission denied for table athlete | **PASS** |
| 2 | Anonymous | 2. Private athletes cannot be listed (filter public_profile = false) | refused or 0 rows | HTTP 401 42501: permission denied for table athlete | **PASS** |
| 3 | Anonymous | 3. audit_log cannot be read | refused or 0 rows | HTTP 401 42501: permission denied for table audit_log | **PASS** |
| 4 | Anonymous | 4a. Non-Official box_score_submission rows cannot be read | refused or 0 rows | HTTP 200, 0 row(s) | **PASS** |
| 5 | Anonymous | 4b. player_game_stat rows are only from Official games | every visible row is Official | 4 stat row(s) from 4 submission(s); 0 not Official | **PASS** |
| 6 | Anonymous | 5. Insert into athlete is refused | refused | HTTP 401 42501: permission denied for table athlete | **PASS** |
| 7 | Anonymous | 5. Insert into game is refused | refused | HTTP 401 42501: permission denied for table game | **PASS** |
| 8 | Anonymous | 5. Insert into roster_entry is refused | refused | HTTP 401 42501: permission denied for table roster_entry | **PASS** |
| 9 | Anonymous | 5. Insert into field_provenance is refused | refused | HTTP 401 42501: permission denied for table field_provenance | **PASS** |
| 10 | Anonymous | 5. Insert into athlete_photo is refused | refused | HTTP 401 42501: permission denied for table athlete_photo | **PASS** |
| 11 | Anonymous | 5. Insert into achievement is refused | refused | HTTP 401 42501: permission denied for table achievement | **PASS** |
| 12 | Anonymous | 6a. Update on athlete is refused | refused or 0 rows changed | HTTP 401 42501: permission denied for table athlete | **PASS** |
| 13 | Anonymous | 6b. Update on game is refused | refused or 0 rows changed | HTTP 401 42501: permission denied for table game | **PASS** |
| 14 | Anonymous | 6c. Delete on athlete is refused | refused by permissions | HTTP 401 42501: permission denied for table athlete | **PASS** |
| 15 | Anonymous | 6c. Delete on game is refused | refused by permissions | HTTP 401 42501: permission denied for table game | **PASS** |
| 16 | Anonymous | 7. rpc verify_audit_chain is refused | refused by permission or role check | HTTP 401 42501: permission denied for function verify_audit_chain | **PASS** |
| 17 | Anonymous | 7. rpc reconcile_game is refused | refused by permission or role check | HTTP 401 42501: permission denied for function reconcile_game | **PASS** |
| 18 | Anonymous | 7. rpc make_game_official is refused | refused by permission or role check | HTTP 401 42501: permission denied for function make_game_official | **PASS** |
| 19 | Anonymous | 12. Anonymous rpc reconcile_game gets "permission denied for function" | permission denied for function | HTTP 401 42501: permission denied for function reconcile_game | **PASS** |
| 20 | Anonymous | 12. Anonymous rpc make_game_official gets "permission denied for function" | permission denied for function | HTTP 401 42501: permission denied for function make_game_official | **PASS** |
| 21 | Anonymous | 12. Anonymous rpc verify_audit_chain gets "permission denied for function" | permission denied for function | HTTP 401 42501: permission denied for function verify_audit_chain | **PASS** |
| 22 | Anonymous | 8. Uploading to athlete-photos without signing in is refused | refused | HTTP 400 AccessDenied: new row violates row-level security policy | **PASS** |
| 23 | Anonymous | 9. View official_results is readable without private columns | readable, no email/phone/date_of_birth | HTTP 200, 1 row(s); columns: game_id, season_id, game_date, venue, home_team_id, home_name, home_score, away_team_id, away_name, away_score; no email/phone/date_of_birth | **PASS** |
| 24 | Anonymous | 9. View team_standings is readable without private columns | readable, no email/phone/date_of_birth | HTTP 200, 1 row(s); columns: season_id, team_id, team_name, played, wins, losses, points_for, points_against, points_diff; no email/phone/date_of_birth | **PASS** |
| 25 | Anonymous | 9. View player_season_stats is readable without private columns | readable, no email/phone/date_of_birth | HTTP 200, 1 row(s); columns: season_id, athlete_id, full_name, profile_code, team_name, games, ppg, rpg, apg; no email/phone/date_of_birth | **PASS** |
| 26 | Anonymous | 10. Profile code "not a code!!" returns nothing | 0 rows | HTTP 200, 0 row(s) | **PASS** |
| 27 | Anonymous | 10. Profile code "x' or '1'='1" returns nothing | 0 rows | HTTP 200, 0 row(s) | **PASS** |
| 28 | Anonymous | 10. Profile code "' OR 1=1 --" returns nothing | 0 rows | HTTP 403: blocked by Supabase's web firewall before reaching the database | **PASS** |
| 29 | Anonymous | 10. Profile code "%" returns nothing | 0 rows | HTTP 200, 0 row(s) | **PASS** |
| 30 | Anonymous | 11. app_user cannot be read anonymously | refused or 0 rows | HTTP 401 42501: permission denied for table app_user | **PASS** |
| 31 | Anonymous | 2b. A private athlete cannot be read by id | - | needs the test player's private profile id | **SKIPPED (no test credentials)** |
| 32 | Signed-in player | P1. A player cannot change their own role | - | no TEST_PLAYER_EMAIL / TEST_PLAYER_PASSWORD | **SKIPPED (no test credentials)** |
| 33 | Signed-in player | P2. A player cannot read another athlete's date of birth | - | no TEST_PLAYER_EMAIL / TEST_PLAYER_PASSWORD | **SKIPPED (no test credentials)** |
| 34 | Signed-in player | P3. A player cannot write a team_verified label | - | no TEST_PLAYER_EMAIL / TEST_PLAYER_PASSWORD | **SKIPPED (no test credentials)** |
| 35 | Signed-in player | P4. A player cannot upload into another athlete's photo folder | - | no TEST_PLAYER_EMAIL / TEST_PLAYER_PASSWORD | **SKIPPED (no test credentials)** |
| 36 | Signed-in team manager | M1. A manager cannot edit a player of another team | - | no TEST_MANAGER_EMAIL / TEST_MANAGER_PASSWORD | **SKIPPED (no test credentials)** |
| 37 | Signed-in team manager | M2. A manager cannot set a box score to reconciled or official | - | no TEST_MANAGER_EMAIL / TEST_MANAGER_PASSWORD | **SKIPPED (no test credentials)** |
