-- Fix 15: a board for news, highlights, opportunities and important notices
-- STATUS: PROPOSED, NOT RUN. It does not need fix 13/13a/14; it only needs the original schema.
--
-- What it adds (one new table and four helper functions, nothing existing is changed):
--   board_post: one row per post. kind = news | highlight | opportunity | notice.
--   Who may write: a league administrator (posts go live at once) and a team manager (every post waits
--   as 'pending' until an administrator publishes it). Nobody else can insert. Players, scouts and
--   visitors only read published posts. Scouts have no account type today, so an administrator posts
--   on a scout's behalf and writes the organisation in source_name.
--   Status: pending -> published | rejected (by an administrator); published -> removed (administrator).
--   A manager may edit or delete his own post only while it is pending or rejected; editing sends it
--   back to 'pending'. A manager can never publish, pin or review, even by calling the API directly:
--   the BEFORE triggers force those columns.
--   At most 5 posts per person may wait for review at the same time (stops queue flooding).
--   Links must start with https://. Text is shown as plain text by the app (never as HTML).
--
-- What it does NOT change: app_user (no new role), existing policies, grants or rows.
-- RLS is enabled on the new table. Everything is one transaction: if anything fails, nothing is kept.
--
-- Uses (confirmed earlier in fixes 10, 12, 13): is_admin() (no arguments), log_audit() (reads new.id / old.id),
-- app_user(id, role, full_name) where role = 'player' | 'team_manager' | 'league_admin'.
--
-- To undo it completely:
--   drop table public.board_post cascade;
--   drop function public.board_can_post(), public.board_post_before_insert(), public.board_post_before_update(),
--                 public.my_board_posts(), public.board_review_queue();

begin;

do $$
begin
  if to_regclass('public.app_user') is null
     or to_regprocedure('public.is_admin()') is null
     or to_regprocedure('public.log_audit()') is null then
    raise exception 'Fix 15 needs app_user, is_admin() and log_audit() (they come with the original schema).';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- The table
-- ---------------------------------------------------------------------------

create table public.board_post (
  id           uuid primary key default gen_random_uuid(),   -- log_audit() reads new.id / old.id
  kind         text not null check (kind in ('news', 'highlight', 'opportunity', 'notice')),
  title        text not null check (char_length(btrim(title)) between 3 and 120),
  body         text not null check (char_length(btrim(body)) between 10 and 4000),
  source_name  text check (source_name is null or char_length(source_name) <= 120),   -- e.g. a scout's organisation
  location     text check (location is null or char_length(location) <= 120),
  deadline     date,                                                                  -- for opportunities
  link_url     text check (link_url is null or (char_length(link_url) <= 300 and link_url ~* '^https://[^[:space:]]+$')),
  status       text not null default 'pending' check (status in ('pending', 'published', 'rejected', 'removed')),
  pinned       boolean not null default false,
  author_role  text,                                                                  -- copied from app_user by the trigger
  created_by   uuid references public.app_user (id) on delete set null,
  created_at   timestamptz not null default now(),
  published_at timestamptz,
  reviewed_by  uuid references public.app_user (id) on delete set null,
  reviewed_at  timestamptz,
  review_note  text check (review_note is null or char_length(review_note) <= 300)
);
create index board_post_feed on public.board_post (status, kind, published_at desc);
create index board_post_author on public.board_post (created_by, status);

alter table public.board_post enable row level security;

-- ---------------------------------------------------------------------------
-- Who may write
-- ---------------------------------------------------------------------------

create function public.board_can_post() returns boolean
  language sql
  stable
  security definer
  set search_path = public
as $$
  select public.is_admin()
      or exists (select 1 from public.app_user u where u.id = auth.uid() and u.role = 'team_manager');
$$;
revoke all on function public.board_can_post() from public, anon;
grant execute on function public.board_can_post() to authenticated;

-- ---------------------------------------------------------------------------
-- Column grants: nobody reads created_by / reviewed_by through the API (they are user ids)
-- ---------------------------------------------------------------------------

revoke all on public.board_post from anon, authenticated;

grant select (id, kind, title, body, source_name, location, deadline, link_url, pinned, author_role,
              created_at, published_at)
  on public.board_post to anon, authenticated;
-- Signed-in users may also read the review columns (the rows they can see are limited by the policies)
grant select (status, reviewed_at, review_note) on public.board_post to authenticated;

grant insert (kind, title, body, source_name, location, deadline, link_url, status, pinned)
  on public.board_post to authenticated;
grant update (kind, title, body, source_name, location, deadline, link_url, status, pinned, review_note)
  on public.board_post to authenticated;
grant delete on public.board_post to authenticated;

-- ---------------------------------------------------------------------------
-- Row rules
-- ---------------------------------------------------------------------------

-- Everyone, even signed-out visitors, reads published posts only
create policy board_post_select_published on public.board_post for select to anon, authenticated
  using (status = 'published');
-- Administrators read everything (the review queue, rejected and removed posts)
create policy board_post_select_admin on public.board_post for select to authenticated
  using (public.is_admin());
-- Authors read their own posts. Postgres also needs this so an author can edit or delete his own
-- pending post (an UPDATE or DELETE with a WHERE clause must be allowed to see the row first).
create policy board_post_select_own on public.board_post for select to authenticated
  using (created_by = auth.uid());

create policy board_post_insert on public.board_post for insert to authenticated
  with check (public.board_can_post() and created_by = auth.uid());

create policy board_post_update_admin on public.board_post for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy board_post_update_owner on public.board_post for update to authenticated
  using (created_by = auth.uid() and status in ('pending', 'rejected') and public.board_can_post())
  with check (created_by = auth.uid() and status = 'pending' and not pinned and public.board_can_post());

create policy board_post_delete_admin on public.board_post for delete to authenticated
  using (public.is_admin());
create policy board_post_delete_owner on public.board_post for delete to authenticated
  using (created_by = auth.uid() and status in ('pending', 'rejected'));

-- ---------------------------------------------------------------------------
-- Triggers: the database, not the app, decides who is published
-- ---------------------------------------------------------------------------

create function public.board_post_before_insert() returns trigger
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_pending int;
begin
  new.created_by   := auth.uid();
  new.created_at   := now();
  new.author_role  := (select u.role from public.app_user u where u.id = auth.uid());
  new.reviewed_by  := null;
  new.reviewed_at  := null;
  new.review_note  := null;
  new.published_at := null;

  if public.is_admin() then
    -- An administrator may publish at once; anything else starts as pending
    if new.status = 'published' then
      new.published_at := now();
      new.reviewed_by  := auth.uid();
      new.reviewed_at  := now();
    else
      new.status := 'pending';
    end if;
  else
    new.status := 'pending';
    new.pinned := false;
    select count(*) into v_pending from public.board_post p
     where p.created_by = auth.uid() and p.status = 'pending';
    if v_pending >= 5 then
      raise exception 'You already have 5 posts waiting for review. Wait for an administrator to review them first.';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.board_post_before_insert() from public, anon, authenticated;

create trigger board_post_before_insert before insert on public.board_post
  for each row execute function public.board_post_before_insert();

create function public.board_post_before_update() returns trigger
  language plpgsql
  security definer
  set search_path = ''
as $$
begin
  -- These never change
  new.id          := old.id;
  new.created_by  := old.created_by;
  new.created_at  := old.created_at;
  new.author_role := old.author_role;

  if public.is_admin() then
    if new.status is distinct from old.status then
      new.reviewed_by := auth.uid();
      new.reviewed_at := now();
      if new.status = 'published' and old.published_at is null then
        new.published_at := now();
      else
        new.published_at := old.published_at;
      end if;
    else
      new.published_at := old.published_at;
      new.reviewed_by  := old.reviewed_by;
      new.reviewed_at  := old.reviewed_at;
    end if;
  else
    -- The author edits a post that is not live: it goes back to the queue, never pinned, no review marks
    new.status       := 'pending';
    new.pinned       := false;
    new.published_at := null;
    new.reviewed_by  := null;
    new.reviewed_at  := null;
    new.review_note  := null;
  end if;
  return new;
end;
$$;
revoke all on function public.board_post_before_update() from public, anon, authenticated;

create trigger board_post_before_update before update on public.board_post
  for each row execute function public.board_post_before_update();

create trigger audit_board_post after insert or update or delete on public.board_post
  for each row execute function public.log_audit();

-- ---------------------------------------------------------------------------
-- Two lists that need the author's identity, without exposing user ids through the table
-- ---------------------------------------------------------------------------

-- My own posts, any status
create function public.my_board_posts()
  returns table (id uuid, kind text, title text, body text, source_name text, location text, deadline date,
                 link_url text, status text, review_note text, created_at timestamptz, published_at timestamptz)
  language sql
  stable
  security definer
  set search_path = public
as $$
  select p.id, p.kind, p.title, p.body, p.source_name, p.location, p.deadline, p.link_url, p.status,
         p.review_note, p.created_at, p.published_at
    from public.board_post p
   where p.created_by = auth.uid()
   order by p.created_at desc
   limit 100;
$$;
revoke all on function public.my_board_posts() from public, anon;
grant execute on function public.my_board_posts() to authenticated;

-- The administrator's queue: posts waiting for review, with who wrote them. Returns nothing to anyone else.
create function public.board_review_queue()
  returns table (id uuid, kind text, title text, body text, source_name text, location text, deadline date,
                 link_url text, author_name text, author_role text, created_at timestamptz)
  language sql
  stable
  security definer
  set search_path = public
as $$
  select p.id, p.kind, p.title, p.body, p.source_name, p.location, p.deadline, p.link_url,
         u.full_name, p.author_role, p.created_at
    from public.board_post p
    left join public.app_user u on u.id = p.created_by
   where public.is_admin() and p.status = 'pending'
   order by p.created_at
   limit 100;
$$;
revoke all on function public.board_review_queue() from public, anon;
grant execute on function public.board_review_queue() to authenticated;

commit;
