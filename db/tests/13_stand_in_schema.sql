-- Stand-in for the parts of basketid_schema.sql that fix 13 touches, for testing fix 13a + 13 on a
-- throwaway local Postgres. NOT for Supabase. auth.uid() reads the request.jwt.claim.sub setting, like Supabase.
create role anon nologin; create role authenticated nologin;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
grant usage on schema auth to anon, authenticated;
grant usage on schema public to anon, authenticated;
create type provenance_kind as enum ('player_provided','team_verified','game_derived');
create table app_user(id uuid primary key, role text not null, full_name text);
create table team(id uuid primary key default gen_random_uuid(), name text);
create table season(id uuid primary key default gen_random_uuid(), name text);
create table team_staff(user_id uuid references app_user(id), team_id uuid references team(id), staff_title text);
create table athlete(id uuid primary key default gen_random_uuid(), user_id uuid references app_user(id), full_name text, date_of_birth date, height_cm int, region text, former_clubs text, leagues text, public_profile boolean default false);
create table roster_entry(id uuid primary key default gen_random_uuid(), athlete_id uuid references athlete(id), team_id uuid references team(id), season_id uuid references season(id));
create table field_provenance(id uuid primary key default gen_random_uuid(), table_name text, record_id uuid, field_name text, provenance provenance_kind, set_by uuid, set_at timestamptz default now());
create table audit_log(id bigserial, tbl text, rec uuid, act text);
create function log_audit() returns trigger language plpgsql security definer as $$ begin insert into audit_log(tbl,rec,act) values (tg_table_name, coalesce(new.id, old.id), tg_op); return coalesce(new,old); end $$;
create function is_admin() returns boolean language sql stable security definer as $$ select exists(select 1 from app_user where id=auth.uid() and role='league_admin') $$;
create function can_verify_athlete(p uuid) returns boolean language sql stable security definer as $$ select exists(select 1 from roster_entry r join team_staff s on s.team_id=r.team_id where r.athlete_id=p and s.user_id=auth.uid()) $$;
alter table athlete enable row level security; alter table field_provenance enable row level security; alter table app_user enable row level security;
grant select (id,user_id,full_name,height_cm,region,former_clubs,leagues,public_profile) on athlete to authenticated;
grant update (full_name,height_cm,region,public_profile) on athlete to authenticated;
grant select on app_user, team, team_staff, roster_entry to authenticated;
grant select, insert on field_provenance to authenticated;
create policy app_user_self on app_user for select to authenticated using (id=auth.uid() or is_admin());
create policy athlete_own on athlete for select to authenticated using (user_id=auth.uid() or can_verify_athlete(id) or is_admin());
create policy athlete_upd on athlete for update to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());
create policy prov_sel on field_provenance for select to authenticated using (true);
create policy provenance_insert on field_provenance for insert to authenticated with check (set_by=auth.uid() and ((provenance='player_provided' and exists(select 1 from athlete a where a.id=record_id and a.user_id=auth.uid())) or (provenance='team_verified' and can_verify_athlete(record_id))));
-- people
insert into app_user values ('00000000-0000-0000-0000-0000000000a1','player','Albert'),('00000000-0000-0000-0000-0000000000a2','player','Other Player'),
 ('00000000-0000-0000-0000-0000000000c1','team_manager','Coach Own'),('00000000-0000-0000-0000-0000000000c2','team_manager','Coach Other'),
 ('00000000-0000-0000-0000-0000000000c3','team_manager','Self-made Manager'),('00000000-0000-0000-0000-0000000000d1','league_admin','Admin');
insert into team values ('00000000-0000-0000-0000-0000000000f1','Urunani'),('00000000-0000-0000-0000-0000000000f2','Dar City');
insert into season values ('00000000-0000-0000-0000-0000000000e1','2026');
insert into team_staff values ('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000f1','Head coach'),('00000000-0000-0000-0000-0000000000c2','00000000-0000-0000-0000-0000000000f2',null);
insert into athlete(id,user_id,full_name,date_of_birth,height_cm) values ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000a1','Albert','2006-05-03',196),('00000000-0000-0000-0000-0000000000b2','00000000-0000-0000-0000-0000000000a2','Other','2005-01-01',180);
insert into roster_entry(athlete_id,team_id,season_id) values ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000f1','00000000-0000-0000-0000-0000000000e1');
