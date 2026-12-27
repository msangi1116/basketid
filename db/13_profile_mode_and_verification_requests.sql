-- Fix 13: profile type (PDF only or Verified) and verification requests to a coach the player chooses
-- STATUS: PROPOSED, NOT RUN. Run fix 13a first (on its own), then this file.
--
-- What it adds:
--   A. athlete.profile_mode = 'verified' | 'pdf_only' (default 'verified', so every existing player keeps
--      today's behaviour). 'pdf_only' = the player only wants a downloadable profile: no trust labels on
--      their PDF and no verification requests. Public listing stays a separate choice (public_profile).
--   B. list_verifiers(): the people a player may ask. Only accounts the league has approved can be picked:
--      team staff (assigned by an administrator in team_staff) and league administrators. A self-made
--      team_manager account with no team is NOT listed, because anyone can sign up as a manager.
--   C. verification_request: the player picks a verifier and the details to check (never date of birth).
--      Status: pending -> completed | declined (by the verifier) or cancelled (by the player).
--   D. While a request is pending, the chosen verifier may read that player's profile (same columns as
--      team staff, so never date of birth) and label the requested details as coach_verified.
--
-- What it does NOT change: existing tables' rows, existing policies, functions or grants. Team staff
-- still verify their own roster in /team → Verify details exactly as before (Team-Verified).
-- RLS is enabled on the new table. Everything new is additive: existing policies are OR'ed with the new ones.
--
-- Uses (confirmed earlier): is_admin(), log_audit() (reads new.id / old.id). Column grants as in fix 09.
-- Assumes: athlete.user_id is the player's account; app_user(id, role, full_name);
-- team_staff(user_id, team_id, staff_title); roster_entry(athlete_id, team_id, season_id); team(id, name);
-- field_provenance(table_name, record_id, field_name, provenance, set_by, set_at).

begin;

-- ---------------------------------------------------------------------------
-- A. Profile type
-- ---------------------------------------------------------------------------

alter table public.athlete
  add column profile_mode text not null default 'verified'
  check (profile_mode in ('verified', 'pdf_only'));

-- The player may read and set it on their own row (row access is decided by the existing athlete policies).
-- Not granted to anon: scouts don't need it.
grant select (profile_mode), insert (profile_mode), update (profile_mode) on public.athlete to authenticated;

-- ---------------------------------------------------------------------------
-- Helpers (security definer so policies can use them without looping through each other's RLS)
-- ---------------------------------------------------------------------------

-- True when the signed-in user is the player who owns this athlete profile
create function public.owns_athlete(p_athlete uuid) returns boolean
  language sql
  stable
  security definer
  set search_path = public
as $$
  select exists (select 1 from public.athlete a where a.id = p_athlete and a.user_id = auth.uid());
$$;

-- True when the user is someone a player may ask: staff of a team, or a league administrator
create function public.is_approved_verifier(p_user uuid) returns boolean
  language sql
  stable
  security definer
  set search_path = public
as $$
  select exists (select 1 from public.team_staff s where s.user_id = p_user)
      or exists (select 1 from public.app_user u where u.id = p_user and u.role = 'league_admin');
$$;

-- ---------------------------------------------------------------------------
-- B. Who a player may ask
-- ---------------------------------------------------------------------------

-- One row per approved verifier: name, role, their teams, and whether they are staff of a team
-- this player is (or was) rostered on. Only players get rows; it returns nothing to anyone else.
create function public.list_verifiers()
  returns table (user_id uuid, full_name text, role text, teams text, own_team boolean)
  language sql
  stable
  security definer
  set search_path = public
as $$
  with me as (
    select a.id as athlete_id from public.athlete a where a.user_id = auth.uid() limit 1
  ),
  people as (
    select s.user_id from public.team_staff s
    union
    select u.id from public.app_user u where u.role = 'league_admin'
  )
  select
    u.id,
    u.full_name,
    u.role,
    (
      select string_agg(distinct t.name || coalesce(' (' || s.staff_title || ')', ''), ', ')
      from public.team_staff s join public.team t on t.id = s.team_id
      where s.user_id = u.id
    ),
    exists (
      select 1
      from public.team_staff s
      join public.roster_entry r on r.team_id = s.team_id
      join me on me.athlete_id = r.athlete_id
      where s.user_id = u.id
    )
  from people p
  join public.app_user u on u.id = p.user_id
  where exists (select 1 from me)
    and u.id <> auth.uid()
  order by 5 desc, u.full_name;
$$;

-- ---------------------------------------------------------------------------
-- C. Requests
-- ---------------------------------------------------------------------------

create table public.verification_request (
  id          uuid primary key default gen_random_uuid(),     -- log_audit() reads new.id / old.id
  athlete_id  uuid not null references public.athlete(id) on delete cascade,
  verifier_id uuid not null references public.app_user(id),
  -- Details the player asks to be checked. Never date_of_birth: an outside coach must not see it.
  fields      text[] not null check (
                cardinality(fields) between 1 and 9
                and fields <@ array['full_name', 'playing_position', 'height_cm', 'wingspan_cm', 'weight_kg',
                                    'dominant_hand', 'region', 'former_clubs', 'leagues']::text[]
              ),
  note        text check (note is null or char_length(note) <= 300),
  status      text not null default 'pending'
              check (status in ('pending', 'completed', 'declined', 'cancelled')),
  created_by  uuid not null default auth.uid() references public.app_user(id),
  created_at  timestamptz not null default now(),
  decided_by  uuid references public.app_user(id),
  decided_at  timestamptz
);

-- At most one open request from a player to the same person
create unique index verification_request_one_pending
  on public.verification_request (athlete_id, verifier_id) where status = 'pending';
create index verification_request_verifier_idx on public.verification_request (verifier_id, status);

alter table public.verification_request enable row level security;

revoke all on public.verification_request from anon;
revoke all on public.verification_request from authenticated;
grant select on public.verification_request to authenticated;
grant insert (athlete_id, verifier_id, fields, note) on public.verification_request to authenticated;
grant update (status) on public.verification_request to authenticated;

-- The player, the chosen verifier and administrators can see a request
create policy verification_request_select on public.verification_request
  for select to authenticated
  using (public.owns_athlete(athlete_id) or verifier_id = auth.uid() or public.is_admin());

-- Only the player, for their own Verified profile, to an approved verifier who isn't themselves
create policy verification_request_insert on public.verification_request
  for insert to authenticated
  with check (
    created_by = auth.uid()
    and status = 'pending'
    and public.owns_athlete(athlete_id)
    and verifier_id <> auth.uid()
    and public.is_approved_verifier(verifier_id)
    and exists (
      select 1 from public.athlete a
      where a.id = verification_request.athlete_id and a.profile_mode = 'verified'
    )
  );

-- The player or the verifier may change the status; the trigger below decides which changes are allowed
create policy verification_request_update on public.verification_request
  for update to authenticated
  using (public.owns_athlete(athlete_id) or verifier_id = auth.uid())
  with check (public.owns_athlete(athlete_id) or verifier_id = auth.uid());

-- No delete policy: with RLS on, deletes are refused, so the record of who asked whom stays.

-- Only pending requests change. The verifier completes or declines; the player cancels.
-- Who decided and when is filled in by the database, not the browser.
create function public.verification_request_guard() returns trigger
  language plpgsql
  set search_path = public
as $$
begin
  if old.status <> 'pending' then
    raise exception 'This request is already %.', old.status using errcode = 'P0001';
  end if;
  if new.status = 'cancelled' then
    if not public.owns_athlete(old.athlete_id) then
      raise exception 'Only the player can cancel a request.' using errcode = 'P0001';
    end if;
  elsif new.status in ('completed', 'declined') then
    if old.verifier_id <> auth.uid() then
      raise exception 'Only the chosen verifier can complete or decline a request.' using errcode = 'P0001';
    end if;
  else
    raise exception 'A request can only be completed, declined or cancelled.' using errcode = 'P0001';
  end if;
  new.decided_by := auth.uid();
  new.decided_at := now();
  return new;
end;
$$;

create trigger verification_request_guard
  before update on public.verification_request
  for each row execute function public.verification_request_guard();

create trigger audit_verification_request
  after insert or update or delete on public.verification_request
  for each row execute function public.log_audit();

-- ---------------------------------------------------------------------------
-- D. What the chosen verifier may do while the request is pending
-- ---------------------------------------------------------------------------

-- True when the signed-in user has a PENDING request from this player
create function public.is_requested_verifier(p_athlete uuid) returns boolean
  language sql
  stable
  security definer
  set search_path = public
as $$
  select exists (
    select 1 from public.verification_request r
    where r.athlete_id = p_athlete and r.verifier_id = auth.uid() and r.status = 'pending'
  );
$$;

-- True when the signed-in user may label this field: a pending request names it, and the player
-- still wants a Verified profile
create function public.can_coach_verify(p_athlete uuid, p_field text) returns boolean
  language sql
  stable
  security definer
  set search_path = public
as $$
  select exists (
    select 1
    from public.verification_request r
    join public.athlete a on a.id = r.athlete_id
    where r.athlete_id = p_athlete
      and r.verifier_id = auth.uid()
      and r.status = 'pending'
      and p_field = any (r.fields)
      and a.profile_mode = 'verified'
  );
$$;

-- Read the player's profile row. Column grants still apply, so date_of_birth stays hidden.
create policy athlete_select_requested_verifier on public.athlete
  for select to authenticated
  using (public.is_requested_verifier(id));

-- Label the requested details Coach-Verified, in their own name
create policy provenance_insert_coach on public.field_provenance
  for insert to authenticated
  with check (
    table_name = 'athlete'
    and provenance = 'coach_verified'
    and set_by = auth.uid()
    and public.can_coach_verify(record_id, field_name)
  );

-- ---------------------------------------------------------------------------
-- Function permissions: signed-in users only
-- ---------------------------------------------------------------------------

revoke execute on function public.owns_athlete(uuid) from public, anon;
revoke execute on function public.is_approved_verifier(uuid) from public, anon;
revoke execute on function public.is_requested_verifier(uuid) from public, anon;
revoke execute on function public.can_coach_verify(uuid, text) from public, anon;
revoke execute on function public.list_verifiers() from public, anon;
grant execute on function public.owns_athlete(uuid) to authenticated;
grant execute on function public.is_approved_verifier(uuid) to authenticated;
grant execute on function public.is_requested_verifier(uuid) to authenticated;
grant execute on function public.can_coach_verify(uuid, text) to authenticated;
grant execute on function public.list_verifiers() to authenticated;

commit;
