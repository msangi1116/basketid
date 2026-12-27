-- Security checks for fix 14. Run on a throwaway database (NOT Supabase), in this order:
--   psql -d test -f db/tests/13_stand_in_schema.sql -f db/13a_coach_verified_label.sql \
--        -f db/13_profile_mode_and_verification_requests.sql -f db/tests/14_stand_in_schema.sql \
--        -f db/14_external_stats_and_evaluation.sql -f db/tests/14_security_checks.sql
-- Each '== n' line says what must happen; lines marked FAIL must print an ERROR.
\set QUIET 1
\pset tuples_only on
\set albert '''00000000-0000-0000-0000-0000000000a1'''
\set other '''00000000-0000-0000-0000-0000000000a2'''
\set cown '''00000000-0000-0000-0000-0000000000c1'''
\set cother '''00000000-0000-0000-0000-0000000000c2'''
\set cself '''00000000-0000-0000-0000-0000000000c3'''
\set admin '''00000000-0000-0000-0000-0000000000d1'''
\set ath '''00000000-0000-0000-0000-0000000000b1'''
\set oth '''00000000-0000-0000-0000-0000000000b2'''

\echo == 1 Albert (private profile) adds two outside seasons -> OK; Other Player (public) adds one -> OK
set role authenticated; select set_config('request.jwt.claim.sub', :albert, false);
insert into external_stat(athlete_id, competition, team, season_label, level, games, ppg, fg_pct)
  values (:ath, 'NJCAA Division I', 'Navarro College', '2024/25', 'college', 28, 12.5, 47.3),
         (:ath, 'Burundi National League', 'Urunani', '2023', 'club', 18, 9.0, null);
select set_config('request.jwt.claim.sub', :other, false);
insert into external_stat(athlete_id, competition, season_label, games, ppg) values (:oth, 'Zanzibar Cup', '2025', 5, 7.2);

\echo == 2 out-of-range or too-long values -> FAIL (games 201, ppg 100.5, fg_pct 101, note 301 chars)
insert into external_stat(athlete_id, competition, season_label, games) values (:oth, 'X', '2025', 201);
insert into external_stat(athlete_id, competition, season_label, ppg) values (:oth, 'X', '2025', 100.5);
insert into external_stat(athlete_id, competition, season_label, fg_pct) values (:oth, 'X', '2025', 101);
insert into external_stat(athlete_id, competition, season_label, source_note) values (:oth, 'X', '2025', repeat('x', 301));

\echo == 3 a public visitor sees external stats ONLY for public profiles -> 1 row, Zanzibar Cup
reset role; set role anon; select set_config('request.jwt.claim.sub', '', false);
select competition from external_stat;
\echo == 4 a public visitor cannot read created_by -> FAIL (permission)
select created_by from external_stat;
\echo == 5 a public visitor cannot add rows -> FAIL
insert into external_stat(athlete_id, competition, season_label, games) values (:oth, 'Fake', '2025', 1);
reset role; set role authenticated;

\echo == 6 a stranger player (Other) sees none of Albert's rows -> 0
select set_config('request.jwt.claim.sub', :other, false);
select count(*) from external_stat where athlete_id = :ath;
\echo == 7 a stranger player cannot add to Albert -> FAIL
insert into external_stat(athlete_id, competition, season_label, games) values (:ath, 'Fake', '2025', 99);
\echo == 8 a stranger player cannot edit or delete Albert's rows -> 0 rows changed, so still 28 games and 2 rows
update external_stat set games = 99 where athlete_id = :ath;
delete from external_stat where athlete_id = :ath;
reset role; select games from external_stat where athlete_id = :ath and season_label = '2024/25';
select count(*) from external_stat where athlete_id = :ath;
set role authenticated;
\echo == 9 a row cannot be moved to another athlete (athlete_id not updatable) -> FAIL
select set_config('request.jwt.claim.sub', :albert, false);
update external_stat set athlete_id = :oth where athlete_id = :ath;

\echo == 10 an unrelated coach (no request; Coach Other) cannot read Albert's rows -> 0, nor label them -> FAIL, FAIL
select set_config('request.jwt.claim.sub', :cother, false);
select count(*) from external_stat where athlete_id = :ath;
insert into field_provenance(table_name, record_id, field_name, provenance, set_by) values ('athlete', :ath, 'external_stats', 'coach_verified', :cother);
insert into field_provenance(table_name, record_id, field_name, provenance, set_by) values ('athlete', :ath, 'external_stats', 'team_verified', :cother);
\echo == 11 the self-made manager (not an approved verifier) cannot read or label either -> 0, FAIL
select set_config('request.jwt.claim.sub', :cself, false);
select count(*) from external_stat where athlete_id = :ath;
insert into field_provenance(table_name, record_id, field_name, provenance, set_by) values ('athlete', :ath, 'external_stats', 'coach_verified', :cself);

\echo == 12 Albert writes a technical evaluation -> OK, label is Player-Provided
select set_config('request.jwt.claim.sub', :albert, false);
update athlete set technical_evaluation = 'Quick first step. Needs a left hand.' where id = :ath;
select provenance from field_provenance where record_id = :ath and field_name = 'technical_evaluation' order by set_at desc limit 1;
\echo == 13 the evaluation can be at most 2000 characters -> FAIL
update athlete set technical_evaluation = repeat('x', 2001) where id = :ath;
\echo == 14 Albert asks Coach Other to check external_stats only -> OK; asking for a made-up field -> FAIL
insert into verification_request(athlete_id, verifier_id, fields) values (:ath, :cother, array['external_stats']);
insert into verification_request(athlete_id, verifier_id, fields) values (:ath, :admin, array['external_stats', 'shoe_size']);

\echo == 15 Coach Other (pending request) can now read Albert's rows -> 2
select set_config('request.jwt.claim.sub', :cother, false);
select count(*) from external_stat where athlete_id = :ath;
\echo == 16 ... cannot edit them -> 0 rows changed (still 28)
update external_stat set games = 1 where athlete_id = :ath;
reset role; select games from external_stat where athlete_id = :ath and season_label = '2024/25'; set role authenticated;
select set_config('request.jwt.claim.sub', :cother, false);
\echo == 17 ... labels external_stats Coach-Verified -> OK; technical_evaluation (not requested) -> FAIL
insert into field_provenance(table_name, record_id, field_name, provenance, set_by) values ('athlete', :ath, 'external_stats', 'coach_verified', :cother);
insert into field_provenance(table_name, record_id, field_name, provenance, set_by) values ('athlete', :ath, 'technical_evaluation', 'coach_verified', :cother);
\echo == 18 ... can never label them Game-Derived -> FAIL
insert into field_provenance(table_name, record_id, field_name, provenance, set_by) values ('athlete', :ath, 'external_stats', 'game_derived', :cother);
\echo == 19 current label is coach_verified
select provenance from field_provenance where record_id = :ath and field_name = 'external_stats' order by set_at desc limit 1;

\echo == 20 Albert edits a verified row -> its label is Player-Provided again
select set_config('request.jwt.claim.sub', :albert, false);
update external_stat set ppg = 13.1 where athlete_id = :ath and season_label = '2024/25';
select provenance from field_provenance where record_id = :ath and field_name = 'external_stats' order by set_at desc limit 1;
\echo == 21 an update that changes nothing adds no label; adding or deleting a row does (expect f, t, t)
select count(*) as n from field_provenance where field_name = 'external_stats' \gset before_
update external_stat set ppg = ppg where athlete_id = :ath and season_label = '2024/25';
select count(*) > :before_n from field_provenance where field_name = 'external_stats';
insert into external_stat(athlete_id, competition, season_label, games) values (:ath, 'Summer league', '2026', 4);
select count(*) > :before_n from field_provenance where field_name = 'external_stats';
select count(*) as n from field_provenance where field_name = 'external_stats' \gset before_
delete from external_stat where athlete_id = :ath and season_label = '2026';
select count(*) > :before_n from field_provenance where field_name = 'external_stats';

\echo == 22 own-team coach labels both Team-Verified (Verify details) -> OK, OK
select set_config('request.jwt.claim.sub', :cown, false);
insert into field_provenance(table_name, record_id, field_name, provenance, set_by) values ('athlete', :ath, 'external_stats', 'team_verified', :cown);
insert into field_provenance(table_name, record_id, field_name, provenance, set_by) values ('athlete', :ath, 'technical_evaluation', 'team_verified', :cown);
\echo == 23 Albert edits the verified evaluation -> Player-Provided again
select set_config('request.jwt.claim.sub', :albert, false);
update athlete set technical_evaluation = 'Quick first step. Left hand improving.' where id = :ath;
select provenance from field_provenance where record_id = :ath and field_name = 'technical_evaluation' order by set_at desc limit 1;

\echo == 24 once Coach Other completes the request they can no longer read the rows -> 0
select set_config('request.jwt.claim.sub', :cother, false);
update verification_request set status = 'completed' where verifier_id = :cother and status = 'pending';
select count(*) from external_stat where athlete_id = :ath;

\echo == 25 Albert deletes their own row -> OK, 1 left
select set_config('request.jwt.claim.sub', :albert, false);
delete from external_stat where athlete_id = :ath and season_label = '2023';
select count(*) from external_stat where athlete_id = :ath;

\echo == 26 not even the database owner may write Game-Derived for these fields -> FAIL, FAIL
reset role;
insert into field_provenance(table_name, record_id, field_name, provenance) values ('athlete', :ath, 'external_stats', 'game_derived');
insert into field_provenance(table_name, record_id, field_name, provenance) values ('athlete', :ath, 'technical_evaluation', 'game_derived');
\echo == 27 RLS is on for external_stat -> t
select relrowsecurity from pg_class where oid = 'public.external_stat'::regclass;
\echo == 28 audit rows for external_stat (INSERT 4, UPDATE 2, DELETE 2)
select tbl, act, count(*) from audit_log where tbl = 'external_stat' group by 1,2 order by 1,2;
