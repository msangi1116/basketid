-- Security checks for fix 13. Run after 13_stand_in_schema.sql, 13a and 13 on a throwaway database:
--   psql -d test -f db/tests/13_stand_in_schema.sql -f db/13a_coach_verified_label.sql \
--        -f db/13_profile_mode_and_verification_requests.sql -f db/tests/13_security_checks.sql
-- Each '== n' line says what must happen; lines marked FAIL must print an ERROR.
\set QUIET 1
\pset tuples_only on
-- helper: act as
\set albert '''00000000-0000-0000-0000-0000000000a1'''
\set other '''00000000-0000-0000-0000-0000000000a2'''
\set cown '''00000000-0000-0000-0000-0000000000c1'''
\set cother '''00000000-0000-0000-0000-0000000000c2'''
\set cself '''00000000-0000-0000-0000-0000000000c3'''
\set admin '''00000000-0000-0000-0000-0000000000d1'''
\set ath '''00000000-0000-0000-0000-0000000000b1'''

\echo == 1 Albert lists verifiers (expect Coach Own own_team=t, Admin, Coach Other; NOT self-made)
set role authenticated; select set_config('request.jwt.claim.sub', :albert, false);
select full_name, role, teams, own_team from list_verifiers();
\echo == 2 coach cannot list (not a player) -> 0 rows
select set_config('request.jwt.claim.sub', :cother, false); select count(*) from list_verifiers();
\echo == 3 Albert asks self-made manager -> must FAIL
select set_config('request.jwt.claim.sub', :albert, false);
insert into verification_request(athlete_id, verifier_id, fields) values (:ath, :cself, array['height_cm']);
\echo == 4 Albert asks for date_of_birth -> must FAIL
insert into verification_request(athlete_id, verifier_id, fields) values (:ath, :cother, array['date_of_birth']);
\echo == 5 Albert asks Coach Other for height+region -> OK
insert into verification_request(athlete_id, verifier_id, fields, note) values (:ath, :cother, array['height_cm','region'], 'Please check');
select count(*) from verification_request;
\echo == 6 duplicate pending -> FAIL
insert into verification_request(athlete_id, verifier_id, fields) values (:ath, :cother, array['region']);
\echo == 7 Other player tries to request for Albert -> FAIL
select set_config('request.jwt.claim.sub', :other, false);
insert into verification_request(athlete_id, verifier_id, fields) values (:ath, :cown, array['region']);
\echo == 8 Other player cannot see Albert request -> 0
select count(*) from verification_request;
\echo == 9 Coach Other sees request and the player row (no dob column)
select set_config('request.jwt.claim.sub', :cother, false);
select count(*) from verification_request;
select full_name, height_cm from athlete where id = :ath;
\echo == 10 Coach Other reads date_of_birth -> FAIL (permission)
select date_of_birth from athlete where id = :ath;
\echo == 11 Coach Other labels height coach_verified -> OK; full_name (not requested) -> FAIL; team_verified -> FAIL
insert into field_provenance(table_name, record_id, field_name, provenance, set_by) values ('athlete', :ath, 'height_cm', 'coach_verified', :cother);
insert into field_provenance(table_name, record_id, field_name, provenance, set_by) values ('athlete', :ath, 'full_name', 'coach_verified', :cother);
insert into field_provenance(table_name, record_id, field_name, provenance, set_by) values ('athlete', :ath, 'region', 'team_verified', :cother);
\echo == 12 Coach Other cannot cancel (player-only) -> FAIL
update verification_request set status='cancelled';
\echo == 13 Coach Other cannot change fields (no column grant) -> FAIL
update verification_request set fields = array['full_name'];
\echo == 14 Coach Other completes -> OK, decided_by stamped
update verification_request set status='completed';
select status, decided_by = :cother from verification_request;
\echo == 15 after completed: reading Albert row -> 0 rows; labelling region -> FAIL
select count(*) from athlete where id = :ath;
insert into field_provenance(table_name, record_id, field_name, provenance, set_by) values ('athlete', :ath, 'region', 'coach_verified', :cother);
\echo == 16 reopening completed -> FAIL
update verification_request set status='pending';
\echo == 17 Albert sets pdf_only, then a new request -> FAIL
select set_config('request.jwt.claim.sub', :albert, false);
update athlete set profile_mode='pdf_only' where id = :ath;
insert into verification_request(athlete_id, verifier_id, fields) values (:ath, :admin, array['region']);
\echo == 18 back to verified, request admin, player cancels -> OK
update athlete set profile_mode='verified' where id = :ath;
insert into verification_request(athlete_id, verifier_id, fields) values (:ath, :admin, array['region']);
update verification_request set status='cancelled' where verifier_id = :admin;
select status from verification_request order by created_at;
\echo == 19 player cannot complete own request
insert into verification_request(athlete_id, verifier_id, fields) values (:ath, :cown, array['region']);
update verification_request set status='completed' where verifier_id = :cown and status='pending';
\echo == 20 player cannot write coach_verified for self
insert into field_provenance(table_name, record_id, field_name, provenance, set_by) values ('athlete', :ath, 'region', 'coach_verified', :albert);
\echo == 21 delete refused (0 rows)
delete from verification_request;
select count(*) from verification_request;
\echo == 22 anon cannot call list_verifiers
reset role; set role anon; select * from list_verifiers();
reset role;
\echo == 23 audit rows
select tbl, act, count(*) from audit_log group by 1,2 order by 1,2;
