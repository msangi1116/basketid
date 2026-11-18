-- Fix 10: FIBA box-score PDF upload
-- STATUS: PROPOSED, NOT RUN. Waiting for approval.
--
-- What it adds:
--   A. Shooting and detail columns on player_game_stat (all nullable, so hand entry keeps working)
--   B. box_score_upload: one row per uploaded PDF, linked to the team's box_score_submission
--   C. Private storage bucket "box-score-pdfs" with RLS on storage.objects
--
-- What it does NOT change: box_score_submission, reconcile_game(), make_game_official(),
-- the views, or any existing policy. RLS stays on for everything.
--
-- Assumptions to check against basketid_schema.sql before running (marked ASSUMPTION below):
--   1. can_edit_submission(uuid) and can_view_submission(uuid) take a submission id.
--   2. is_admin() takes no arguments.
--   3. log_audit() is a row-level trigger function used as: AFTER INSERT OR UPDATE OR DELETE ... FOR EACH ROW.
--   4. Whether player_game_stat already has steals / blocks / fouls / minutes columns. "add column if not exists"
--      skips any that exist, but then its existing checks apply instead of the ones below.

begin;

-- ---------------------------------------------------------------------------
-- A. player_game_stat: FIBA columns
-- ---------------------------------------------------------------------------
-- Minutes are stored as seconds (FIBA prints MM:SS). REB stays in the existing "rebounds" column,
-- PTS in "points", AST in "assists".

alter table public.player_game_stat
  add column if not exists seconds_played integer,
  add column if not exists fgm            integer,  -- field goals made
  add column if not exists fga            integer,  -- field goals attempted
  add column if not exists two_pm         integer,
  add column if not exists two_pa         integer,
  add column if not exists three_pm       integer,
  add column if not exists three_pa       integer,
  add column if not exists ftm            integer,
  add column if not exists fta            integer,
  add column if not exists oreb           integer,
  add column if not exists dreb           integer,
  add column if not exists steals         integer,
  add column if not exists blocks         integer,
  add column if not exists turnovers      integer,
  add column if not exists fouls          integer,  -- PF
  add column if not exists fouls_drawn    integer,  -- FD
  add column if not exists plus_minus     integer;

-- Ranges. NULL always passes, so rows entered by hand (no shot data) are unaffected.
alter table public.player_game_stat
  add constraint pgs_seconds_range   check (seconds_played is null or seconds_played between 0 and 4200), -- 70 min covers several overtimes
  add constraint pgs_counts_nonneg   check (
    coalesce(fgm, 0) >= 0 and coalesce(fga, 0) >= 0 and coalesce(two_pm, 0) >= 0 and coalesce(two_pa, 0) >= 0
    and coalesce(three_pm, 0) >= 0 and coalesce(three_pa, 0) >= 0 and coalesce(ftm, 0) >= 0 and coalesce(fta, 0) >= 0
    and coalesce(oreb, 0) >= 0 and coalesce(dreb, 0) >= 0 and coalesce(steals, 0) >= 0 and coalesce(blocks, 0) >= 0
    and coalesce(turnovers, 0) >= 0 and coalesce(fouls_drawn, 0) >= 0
  ),
  add constraint pgs_counts_max      check (
    coalesce(fga, 0) <= 100 and coalesce(fta, 0) <= 60 and coalesce(steals, 0) <= 50 and coalesce(blocks, 0) <= 50
    and coalesce(turnovers, 0) <= 50 and coalesce(fouls_drawn, 0) <= 50
  ),
  add constraint pgs_plus_minus      check (plus_minus is null or plus_minus between -200 and 200),
  -- Shot columns come as a set: all eight filled or all eight empty
  add constraint pgs_shots_complete  check (num_nulls(fgm, fga, two_pm, two_pa, three_pm, three_pa, ftm, fta) in (0, 8)),
  -- Made <= attempted, FG = 2P + 3P, and PTS = 2*(FG - 3P) + 3*3P + FT
  add constraint pgs_shots_arith     check (
    fgm is null or (
      fgm <= fga and two_pm <= two_pa and three_pm <= three_pa and ftm <= fta
      and fgm = two_pm + three_pm
      and fga = two_pa + three_pa
      and points = 2 * (fgm - three_pm) + 3 * three_pm + ftm
    )
  ),
  -- OREB and DREB together, and they add up to REB
  add constraint pgs_reb_split       check (num_nulls(oreb, dreb) in (0, 2) and (oreb is null or oreb + dreb = rebounds));

-- Only add the fouls range if this fix created the column (an existing fouls column keeps its own 0-6 check)
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.player_game_stat'::regclass and pg_get_constraintdef(oid) ilike '%fouls%'
      and conname <> 'pgs_counts_nonneg' and conname <> 'pgs_counts_max'
  ) then
    alter table public.player_game_stat
      add constraint pgs_fouls_range check (fouls is null or fouls between 0 and 6);
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- B. box_score_upload: record of each PDF behind a submission
-- ---------------------------------------------------------------------------
-- Written only when the manager presses Submit (the parser never writes anything).
-- Rows are never updated or deleted: a corrected PDF is a new row, so the evidence trail stays complete.

create table if not exists public.box_score_upload (
  id              uuid primary key default gen_random_uuid(),
  submission_id   uuid not null references public.box_score_submission(id) on delete restrict,
  storage_path    text not null unique,                      -- "<submission_id>/<sha256>.pdf" in bucket box-score-pdfs
  sha256          text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  file_bytes      integer not null check (file_bytes between 1 and 5242880),   -- 5 MB
  page_count      integer check (page_count between 1 and 20),
  parser_version  text not null check (char_length(parser_version) <= 40),
  rows_matched    integer not null check (rows_matched between 0 and 30),
  uploaded_by     uuid not null default auth.uid() references public.app_user(id),
  created_at      timestamptz not null default now(),
  unique (submission_id, sha256),
  -- The path must sit under the submission's own folder and be named by the hash
  check (storage_path = submission_id::text || '/' || sha256 || '.pdf')
);

create index if not exists box_score_upload_submission_idx on public.box_score_upload (submission_id);

alter table public.box_score_upload enable row level security;

revoke all on public.box_score_upload from anon;
grant select, insert on public.box_score_upload to authenticated;

-- ASSUMPTION 1 and 2
create policy box_score_upload_select on public.box_score_upload
  for select to authenticated
  using (public.is_admin() or public.can_view_submission(submission_id));

-- Only staff who may edit the submission (so not once it is reconciled or official), and only as themselves
create policy box_score_upload_insert on public.box_score_upload
  for insert to authenticated
  with check (uploaded_by = auth.uid() and public.can_edit_submission(submission_id));

-- No update or delete policy: with RLS on, both are refused for everyone.

-- ASSUMPTION 3: same audit trigger as the other audited tables
create trigger audit_box_score_upload
  after insert or update or delete on public.box_score_upload
  for each row execute function public.log_audit();

-- ---------------------------------------------------------------------------
-- C. Private storage bucket for the PDFs
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('box-score-pdfs', 'box-score-pdfs', false, 5242880, array['application/pdf'])
on conflict (id) do nothing;

-- Upload: only into "<submission_id>/..." for a submission the user may edit
create policy box_score_pdfs_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'box-score-pdfs'
    and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
    and public.can_edit_submission(((storage.foldername(name))[1])::uuid)
  );

-- Read: the team's staff and league administrators
create policy box_score_pdfs_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'box-score-pdfs'
    and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
    and (public.is_admin() or public.can_view_submission(((storage.foldername(name))[1])::uuid))
  );

-- No update or delete policy for this bucket: stored PDFs can't be replaced or removed.

commit;
