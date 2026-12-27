-- Fix 14: stats from outside BasketID, a technical evaluation, and verification of both
-- STATUS: PROPOSED, NOT RUN. Needs fix 13a and fix 13 first (it uses verification_request,
-- is_requested_verifier() and the coach_verified label). Run it in one go; it is one transaction.
--
-- What it adds:
--   A. external_stat: seasons the player played in competitions that are not in BasketID (college, club,
--      national team...). Entered by the player. They are NEVER mixed into BasketID averages (those only
--      come from player_game_stat in Official games) and can never be labelled Game-Derived.
--      The whole list carries ONE label: field 'external_stats' on the athlete (table 'athlete',
--      record = athlete id). Any added, changed or removed row appends a new Player-Provided label.
--   B. athlete.technical_evaluation: a free-text evaluation (max 2000 characters). Editing it appends a
--      new Player-Provided label, like the other athlete fields (reset_label_on_change() is replaced).
--   C. A player may ask for 'external_stats' and 'technical_evaluation' to be checked in a
--      verification request (the CHECK on verification_request.fields is widened from 9 to 11 names).
--      Team staff of the player's team label them Team-Verified with the existing team rule (fix 03);
--      a chosen outside coach labels them Coach-Verified with the existing coach rule (fix 13).
--   D. A guard on field_provenance: these two fields can never be labelled Game-Derived, by anyone.
--
-- What it does NOT change: existing rows, existing policies, the existing provenance_insert rules,
-- verification_request's other columns, or any grant except the new columns / table below.
-- RLS is enabled on the new table.
--
-- Checked against basketid_schema.sql + fix 01..09 and db/13, 13a: athlete(id, user_id, ...),
-- field_provenance(table_name, record_id, field_name, provenance, set_by, set_at), app_user(id),
-- athlete_is_public(uuid), can_manage_athlete(uuid), log_audit() (reads new.id / old.id),
-- reset_label_on_change() + trigger athlete_reset_label (fix 03), is_requested_verifier(uuid) (fix 13).

begin;

-- Stop early, changing nothing, if fix 13 has not been run yet
do $$
begin
  if to_regclass('public.verification_request') is null
     or to_regprocedure('public.is_requested_verifier(uuid)') is null then
    raise exception 'Run fix 13a and fix 13 before fix 14.';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- A. Stats from outside BasketID
-- ---------------------------------------------------------------------------

create table public.external_stat (
  id            uuid primary key default gen_random_uuid(),   -- log_audit() reads new.id / old.id
  athlete_id    uuid not null references public.athlete (id) on delete cascade,
  competition   text not null check (char_length(btrim(competition)) between 1 and 120),
  team          text check (team is null or char_length(team) <= 120),
  season_label  text not null check (char_length(btrim(season_label)) between 1 and 20),
  level         text check (level is null or char_length(level) <= 40),
  games         int check (games between 0 and 200),
  ppg           numeric(4,1) check (ppg between 0 and 100),
  rpg           numeric(4,1) check (rpg between 0 and 100),
  apg           numeric(4,1) check (apg between 0 and 100),
  spg           numeric(4,1) check (spg between 0 and 100),
  bpg           numeric(4,1) check (bpg between 0 and 100),
  fg_pct        numeric(4,1) check (fg_pct between 0 and 100),
  three_pct     numeric(4,1) check (three_pct between 0 and 100),
  ft_pct        numeric(4,1) check (ft_pct between 0 and 100),
  source_note   text check (source_note is null or char_length(source_note) <= 300),
  created_by    uuid default auth.uid() references public.app_user (id) on delete set null,
  created_at    timestamptz not null default now()
);
create index on public.external_stat (athlete_id);

alter table public.external_stat enable row level security;

-- Column grants: nobody reads created_by (a user id) through the API, nobody sets it or created_at,
-- and a row can't be moved to another athlete (athlete_id is not updatable).
revoke all on public.external_stat from anon, authenticated;
grant select (id, athlete_id, competition, team, season_label, level, games, ppg, rpg, apg, spg, bpg,
              fg_pct, three_pct, ft_pct, source_note, created_at)
  on public.external_stat to anon, authenticated;
grant insert (athlete_id, competition, team, season_label, level, games, ppg, rpg, apg, spg, bpg,
              fg_pct, three_pct, ft_pct, source_note)
  on public.external_stat to authenticated;
grant update (competition, team, season_label, level, games, ppg, rpg, apg, spg, bpg,
              fg_pct, three_pct, ft_pct, source_note)
  on public.external_stat to authenticated;
grant delete on public.external_stat to authenticated;

-- Public only for public profiles (the same rule as achievements and highlights)
create policy external_stat_select_public on public.external_stat for select to anon, authenticated
  using (public.athlete_is_public(athlete_id));
-- The player and whoever manages them; a coach the player asked, while the request is pending
create policy external_stat_select_managers on public.external_stat for select to authenticated
  using (public.can_manage_athlete(athlete_id) or public.is_requested_verifier(athlete_id));
create policy external_stat_insert on public.external_stat for insert to authenticated
  with check (public.can_manage_athlete(athlete_id));
create policy external_stat_update on public.external_stat for update to authenticated
  using (public.can_manage_athlete(athlete_id)) with check (public.can_manage_athlete(athlete_id));
create policy external_stat_delete on public.external_stat for delete to authenticated
  using (public.can_manage_athlete(athlete_id));

create trigger audit_external_stat after insert or update or delete on public.external_stat
  for each row execute function public.log_audit();

-- Any change to the list makes it Player-Provided again (the newest label wins), so a verified
-- label never covers numbers the coach did not see.
create function public.external_stat_reset_label()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_athlete uuid := case when tg_op = 'DELETE' then old.athlete_id else new.athlete_id end;
begin
  if tg_op = 'UPDATE' and to_jsonb(new) = to_jsonb(old) then
    return new;  -- nothing really changed
  end if;
  -- When the athlete itself is being deleted (cascade), there is nothing left to label
  if exists (select 1 from public.athlete where id = v_athlete) then
    insert into public.field_provenance (table_name, record_id, field_name, provenance, set_by)
    values ('athlete', v_athlete, 'external_stats', 'player_provided', auth.uid());
  end if;
  return null;  -- AFTER trigger: the return value is ignored
end;
$$;
revoke all on function public.external_stat_reset_label() from public, anon, authenticated;

create trigger external_stat_reset_label
  after insert or update or delete on public.external_stat
  for each row execute function public.external_stat_reset_label();

-- ---------------------------------------------------------------------------
-- B. Technical evaluation
-- ---------------------------------------------------------------------------

alter table public.athlete
  add column technical_evaluation text check (char_length(technical_evaluation) <= 2000);

-- Same style as fix 02 (anon reads it on public profiles only, through the athlete row rules)
-- and fix 09 (every new athlete column must be added to the authenticated select list).
grant select (technical_evaluation) on public.athlete to anon;
grant select (technical_evaluation), update (technical_evaluation) on public.athlete to authenticated;

-- Fix 03's function, unchanged except that technical_evaluation is in the list.
-- The trigger athlete_reset_label (fix 03) already calls it, so it is not created again.
create or replace function public.reset_label_on_change()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  f text;
  fields text[] := array['full_name','date_of_birth','playing_position','secondary_position',
    'dominant_hand','height_cm','wingspan_cm','weight_kg','jersey_number','region',
    'former_clubs','leagues','playing_style','international_ready','availability','bio',
    'technical_evaluation'];
begin
  foreach f in array fields loop
    if to_jsonb(new) -> f is distinct from to_jsonb(old) -> f then
      insert into public.field_provenance (table_name, record_id, field_name, provenance, set_by)
      values ('athlete', new.id, f, 'player_provided', auth.uid());
    end if;
  end loop;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- C. Allow the two new names in a verification request
-- ---------------------------------------------------------------------------

-- Fix 13 wrote the CHECK inline, so Postgres named it. Find it by what it says instead of guessing
-- the name, drop it, and add the wider one under a fixed name.
do $$
declare
  con record;
  dropped int := 0;
begin
  for con in
    select c.conname
    from pg_constraint c
    where c.conrelid = 'public.verification_request'::regclass
      and c.contype = 'c'
      and pg_get_constraintdef(c.oid) like '%cardinality(fields)%'
  loop
    execute format('alter table public.verification_request drop constraint %I', con.conname);
    dropped := dropped + 1;
  end loop;
  if dropped <> 1 then
    raise exception 'Expected one CHECK on verification_request.fields, found %. Look at it by hand.', dropped;
  end if;
end;
$$;

alter table public.verification_request
  add constraint verification_request_fields_check check (
    cardinality(fields) between 1 and 11
    and fields <@ array['full_name', 'playing_position', 'height_cm', 'wingspan_cm', 'weight_kg',
                        'dominant_hand', 'region', 'former_clubs', 'leagues',
                        'external_stats', 'technical_evaluation']::text[]
  );

-- ---------------------------------------------------------------------------
-- D. Never Game-Derived
-- ---------------------------------------------------------------------------

-- Game-Derived means "worked out from Official BasketID games". Outside stats and a written
-- evaluation never are, so the database refuses that label for them, whoever asks (admins included).
create function public.block_game_derived_label()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if new.provenance::text = 'game_derived'
     and new.field_name in ('external_stats', 'technical_evaluation') then
    raise exception '% can never be labelled Game-Derived.', new.field_name using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke all on function public.block_game_derived_label() from public, anon, authenticated;

create trigger field_provenance_no_game_derived
  before insert or update on public.field_provenance
  for each row execute function public.block_game_derived_label();

commit;
