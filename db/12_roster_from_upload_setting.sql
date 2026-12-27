-- Fix 12: league setting for adding players from a box score upload, with admin approval
-- STATUS: PROPOSED, NOT RUN. Waiting for approval.
--
-- What it adds:
--   A. league_setting: one row holding roster_from_upload = 'off' | 'allowed' | 'needs_approval'
--      (default 'needs_approval'). Readable by signed-in users, changeable by league administrators.
--   B. roster_addition: one row for every player created from a box score upload, with status
--      'pending' | 'approved' | 'rejected'. Managers add rows; administrators approve or reject.
--   C. A trigger on player_game_stat that refuses a "played" line for a player who is not approved, so a
--      box score with that player cannot be saved (hand entry included) until an administrator approves.
--
-- What it does NOT change: athlete, roster_entry, box_score_submission, box_score_upload, existing
-- policies or grants. RLS is enabled on both new tables. Existing player_game_stat rows are untouched;
-- the trigger only looks at new or changed rows, and only for players listed in roster_addition.
--
-- Uses (confirmed earlier): is_admin(), is_team_staff(p_team uuid), log_audit() (needs an id column,
-- attached by hand). Column grants as in fix 09: clients may only write the columns they need.
--
-- Order of work after approval: run this file, then the app is updated to read the setting, write a
-- roster_addition row for each player it creates from an upload, show "waiting for approval", and give
-- administrators the approval list. Until the app is updated it writes no roster_addition rows, so
-- nothing becomes pending (the app keeps behaving as 'allowed').

begin;

-- ---------------------------------------------------------------------------
-- A. League setting (exactly one row)
-- ---------------------------------------------------------------------------

create table public.league_setting (
  id                 uuid primary key default gen_random_uuid(),   -- log_audit() reads new.id / old.id
  singleton          boolean not null default true unique check (singleton),
  roster_from_upload text not null default 'needs_approval'
                     check (roster_from_upload in ('off', 'allowed', 'needs_approval')),
  updated_by         uuid references public.app_user(id),
  updated_at         timestamptz not null default now()
);

insert into public.league_setting default values;

alter table public.league_setting enable row level security;

revoke all on public.league_setting from anon;
revoke all on public.league_setting from authenticated;
grant select on public.league_setting to authenticated;
grant update (roster_from_upload) on public.league_setting to authenticated;

create policy league_setting_select on public.league_setting
  for select to authenticated
  using (true);

create policy league_setting_update on public.league_setting
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Who changed it and when, filled in by the database, not the browser
create function public.league_setting_stamp() returns trigger
  language plpgsql
  set search_path = public
as $$
begin
  new.updated_by := auth.uid();
  new.updated_at := now();
  return new;
end;
$$;

create trigger league_setting_stamp
  before update on public.league_setting
  for each row execute function public.league_setting_stamp();

create trigger audit_league_setting
  after insert or update or delete on public.league_setting
  for each row execute function public.log_audit();

-- ---------------------------------------------------------------------------
-- B. Players created from a box score upload
-- ---------------------------------------------------------------------------

create table public.roster_addition (
  id          uuid primary key default gen_random_uuid(),           -- log_audit() reads new.id / old.id
  athlete_id  uuid not null unique references public.athlete(id) on delete restrict,
  team_id     uuid not null references public.team(id),
  season_id   uuid not null references public.season(id),
  game_id     uuid references public.game(id),                      -- the game whose sheet the player came from
  status      text not null check (status in ('pending', 'approved', 'rejected')),
  created_by  uuid not null default auth.uid() references public.app_user(id),
  created_at  timestamptz not null default now(),
  decided_by  uuid references public.app_user(id),
  decided_at  timestamptz
);

create index roster_addition_pending_idx on public.roster_addition (created_at) where status = 'pending';
create index roster_addition_team_idx on public.roster_addition (team_id, season_id);

alter table public.roster_addition enable row level security;

revoke all on public.roster_addition from anon;
revoke all on public.roster_addition from authenticated;
grant select on public.roster_addition to authenticated;
grant insert (athlete_id, team_id, season_id, game_id, status) on public.roster_addition to authenticated;
grant update (status) on public.roster_addition to authenticated;

create policy roster_addition_select on public.roster_addition
  for select to authenticated
  using (public.is_admin() or public.is_team_staff(team_id));

-- A manager of the team records a player they just put on that team's roster. The status must follow
-- the league setting: 'pending' when approval is needed, 'approved' when allowed; when the setting is
-- 'off' no status fits, so the insert is refused.
create policy roster_addition_insert on public.roster_addition
  for insert to authenticated
  with check (
    created_by = auth.uid()
    and (public.is_admin() or public.is_team_staff(team_id))
    and exists (
      select 1 from public.roster_entry r
      where r.athlete_id = roster_addition.athlete_id
        and r.team_id = roster_addition.team_id
        and r.season_id = roster_addition.season_id
    )
    and status = (
      select case s.roster_from_upload when 'allowed' then 'approved' when 'needs_approval' then 'pending' end
      from public.league_setting s
    )
  );

-- Only administrators decide, and only to approved or rejected
create policy roster_addition_update on public.roster_addition
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin() and status in ('approved', 'rejected'));

-- No delete policy: with RLS on, deletes are refused, so the record of who added whom stays.

create function public.roster_addition_stamp() returns trigger
  language plpgsql
  set search_path = public
as $$
begin
  new.decided_by := auth.uid();
  new.decided_at := now();
  return new;
end;
$$;

create trigger roster_addition_stamp
  before update on public.roster_addition
  for each row execute function public.roster_addition_stamp();

create trigger audit_roster_addition
  after insert or update or delete on public.roster_addition
  for each row execute function public.log_audit();

-- ---------------------------------------------------------------------------
-- C. A box score can't include a player who is waiting for approval
-- ---------------------------------------------------------------------------

-- security definer so the check sees every roster_addition row, whatever the caller may read.
-- It only reads; it changes nothing. "played" missing counts as played, as in the app.
create function public.block_unapproved_player_stats() returns trigger
  language plpgsql
  security definer
  set search_path = public
as $$
begin
  if coalesce(new.played, true) and exists (
    select 1 from public.roster_addition a
    where a.athlete_id = new.athlete_id and a.status <> 'approved'
  ) then
    raise exception 'This player was added from a box score and is waiting for league approval.'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger player_game_stat_needs_approval
  before insert or update on public.player_game_stat
  for each row execute function public.block_unapproved_player_stats();

-- No "revoke execute" on these three functions: Postgres only lets a trigger function run as a
-- trigger (it can't be called through the API), so revoking adds nothing and isn't worth the risk.

commit;
