-- Fix 10: FIBA box-score PDF upload
-- STATUS: PROPOSED, NOT RUN. Waiting for approval.
--
-- What it adds:
--   A. Missing FIBA columns on player_game_stat (all nullable, so hand entry keeps working)
--   B. box_score_upload: one row per uploaded game page, linked to the team's box_score_submission
--   C. Private storage bucket "box-score-pdfs" with RLS on storage.objects
--
-- What it does NOT change: existing player_game_stat columns or checks (minutes, points, rebounds,
-- assists, steals, blocks, turnovers, fouls), box_score_submission, reconcile_game(),
-- make_game_official(), the views, or any existing policy. RLS stays on for everything.
--
-- Confirmed from basketid_schema.sql:
--   can_view_submission(p_sub uuid) and can_edit_submission(p_sub uuid) return boolean;
--   can_edit_submission is true only while the submission is 'pending' or 'disputed' (or for an admin).
--   is_admin() takes no arguments.
--   log_audit() needs an "id" column and must be attached to each new table by hand.
--   is_team_staff(p_team uuid) takes a team id.
--   storage.objects has both owner and owner_id; the delete rule uses owner_id.
--   player_game_stat uses table-level grants (authenticated: normal access, anon: select) with RLS
--   deciding rows, so the new columns need no extra grants and none are added here.
--
-- Flow this supports (no service-role key anywhere):
--   1. Browser hashes the PDF (SHA-256) and uploads it straight to Storage at
--      <team_id>/<game_id>/<sha256>.pdf, as the signed-in manager. (Vercel rejects bodies over 4.5 MB.)
--   2. Server route reads the file back by that path with the manager's own session, checks the
--      hash, and returns a draft table. It writes nothing to the database.
--   3. On Submit: existing blind-entry save (submission + player lines), then insert the
--      box_score_upload row, then reconcile_game(). The row must come before reconcile_game(),
--      because a reconciled submission can no longer be edited.

begin;

-- ---------------------------------------------------------------------------
-- A. player_game_stat: missing FIBA columns
-- ---------------------------------------------------------------------------
-- Minutes stay in the existing "minutes" column (whole minutes, mm:ss rounded down by the app).
-- REB stays in "rebounds", PTS in "points", AST in "assists", STL/BLK/TO/PF in their existing columns.

alter table public.player_game_stat
  add column fg_made     integer,
  add column fg_att      integer,
  add column two_made    integer,
  add column two_att     integer,
  add column three_made  integer,
  add column three_att   integer,
  add column ft_made     integer,
  add column ft_att      integer,
  add column off_reb     integer,
  add column def_reb     integer,
  add column fouls_drawn integer,
  add column plus_minus  integer,
  add column efficiency  integer;

-- In SQL a check on NULL passes, so rows without these numbers (hand entry, old games) are unaffected.
alter table public.player_game_stat
  add constraint pgs_fiba_nonneg check (
    fg_made >= 0 and fg_att >= 0 and two_made >= 0 and two_att >= 0
    and three_made >= 0 and three_att >= 0 and ft_made >= 0 and ft_att >= 0
    and off_reb >= 0 and def_reb >= 0 and fouls_drawn >= 0
  ),
  add constraint pgs_fiba_max check (
    fg_att <= 100 and ft_att <= 60 and off_reb <= 60 and def_reb <= 60 and fouls_drawn <= 30
  ),
  add constraint pgs_plus_minus_range check (plus_minus between -200 and 200),
  add constraint pgs_efficiency_range check (efficiency between -100 and 200),
  -- The eight shooting numbers come as a set: all filled or all empty
  add constraint pgs_shots_complete check (
    num_nulls(fg_made, fg_att, two_made, two_att, three_made, three_att, ft_made, ft_att) in (0, 8)
  ),
  -- Made <= attempted, FG = 2P + 3P, and PTS = 2*(FG - 3P) + 3*3P + FT
  add constraint pgs_shots_arith check (
    fg_made is null or (
      fg_made <= fg_att and two_made <= two_att and three_made <= three_att and ft_made <= ft_att
      and fg_made = two_made + three_made
      and fg_att = two_att + three_att
      and points = 2 * (fg_made - three_made) + 3 * three_made + ft_made
    )
  ),
  -- OREB and DREB together, and they add up to REB
  add constraint pgs_reb_split check (
    num_nulls(off_reb, def_reb) in (0, 2) and (off_reb is null or off_reb + def_reb = rebounds)
  );

-- ---------------------------------------------------------------------------
-- B. box_score_upload: the PDF behind a submission
-- ---------------------------------------------------------------------------
-- Written only on Submit. Never updated or deleted: a corrected page is a new row.

create table public.box_score_upload (
  id              uuid primary key default gen_random_uuid(),   -- log_audit() reads new.id / old.id
  submission_id   uuid not null references public.box_score_submission(id) on delete restrict,
  storage_path    text not null unique,                         -- "<team_id>/<game_id>/<sha256>.pdf"
  sha256          text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  file_bytes      integer not null check (file_bytes between 1 and 5242880),   -- 5 MB, same as the bucket
  page_count      integer not null check (page_count = 1),                     -- one upload = one game page
  -- How the numbers were read: from the PDF's text, by OCR of a scan, or typed by the manager from a scan
  extraction      text not null check (extraction in ('text_layer', 'ocr_vision', 'manual_from_scan')),
  parser_version  text check (char_length(parser_version) <= 40),
  rows_matched    integer not null check (rows_matched between 0 and 30),
  uploaded_by     uuid not null default auth.uid() references public.app_user(id),
  created_at      timestamptz not null default now(),
  unique (submission_id, sha256),
  check (storage_path like '%/' || sha256 || '.pdf'),
  -- A parser version is required for text_layer and ocr_vision, not for manual_from_scan
  check (extraction = 'manual_from_scan' or parser_version is not null)
);

create index box_score_upload_submission_idx on public.box_score_upload (submission_id);

alter table public.box_score_upload enable row level security;

revoke all on public.box_score_upload from anon;
revoke all on public.box_score_upload from authenticated;
grant select, insert on public.box_score_upload to authenticated;

create policy box_score_upload_select on public.box_score_upload
  for select to authenticated
  using (public.is_admin() or public.can_view_submission(submission_id));

create policy box_score_upload_insert on public.box_score_upload
  for insert to authenticated
  with check (
    uploaded_by = auth.uid()
    -- Only while the submission is still pending or disputed (or by an admin)
    and public.can_edit_submission(submission_id)
    -- The file must sit in the folder of this submission's own team and game
    and storage_path = (
      select s.team_id::text || '/' || s.game_id::text || '/' || sha256 || '.pdf'
      from public.box_score_submission s
      where s.id = submission_id
    )
    -- ...and really be in the bucket, with the size the row claims
    and exists (
      select 1 from storage.objects o
      where o.bucket_id = 'box-score-pdfs'
        and o.name = storage_path
        and (o.metadata ->> 'size')::bigint = file_bytes
    )
  );

-- No update or delete policy: with RLS on, both are refused for everyone.

create trigger audit_box_score_upload
  after insert or update or delete on public.box_score_upload
  for each row execute function public.log_audit();

-- ---------------------------------------------------------------------------
-- C. Private storage bucket for the PDFs
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('box-score-pdfs', 'box-score-pdfs', false, 5242880, array['application/pdf'])
on conflict (id) do nothing;

-- Upload: "<team_id>/<game_id>/<64 hex>.pdf", by staff of that team, for a game that
-- team plays in, and only while the team's entry for that game is not yet reconciled or official.
create policy box_score_pdfs_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'box-score-pdfs'
    and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f]{64}\.pdf$'
    and (public.is_admin() or public.is_team_staff((split_part(name, '/', 1))::uuid))
    and exists (
      select 1 from public.game g
      where g.id = (split_part(name, '/', 2))::uuid
        and (split_part(name, '/', 1))::uuid in (g.home_team_id, g.away_team_id)
        and g.status is distinct from 'official'
    )
    and not exists (
      select 1 from public.box_score_submission s
      where s.game_id = (split_part(name, '/', 2))::uuid
        and s.team_id = (split_part(name, '/', 1))::uuid
        and s.status in ('reconciled', 'official')
    )
  );

-- Read: that team's staff and league administrators (the server route reads with the manager's session)
create policy box_score_pdfs_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'box-score-pdfs'
    and name ~ '^[0-9a-f-]{36}/'
    and (public.is_admin() or public.is_team_staff((split_part(name, '/', 1))::uuid))
  );

-- Delete: only your own upload, and only while no box_score_upload row points at it
-- (a wrong page picked by mistake). Once submitted, a file can never be removed.
create policy box_score_pdfs_delete_unsubmitted on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'box-score-pdfs'
    and owner_id = auth.uid()::text
    and not exists (select 1 from public.box_score_upload u where u.storage_path = name)
  );

-- No update policy: a stored PDF can't be overwritten.

commit;
