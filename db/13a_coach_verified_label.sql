-- Fix 13a: a fourth trust label, "coach_verified" (shown as Coach-Verified)
-- STATUS: PROPOSED, NOT RUN. Run this file ON ITS OWN, before fix 13, and let it finish.
--
-- Why a separate file: when field_provenance.provenance is a Postgres enum, a new enum value can't be
-- used in the same transaction that adds it. Fix 13 creates a rule that uses 'coach_verified', so this
-- value must already be committed when fix 13 runs.
--
-- What it means: a coach or league official the PLAYER CHOSE has checked the detail. It is weaker than
-- Team-Verified (the player's own team) and is never written by the player. Team-Verified and
-- Game-Derived are unchanged.
--
-- What it changes: only the list of allowed values for field_provenance.provenance. Nothing else.
-- It works whether that column is an enum, or text/varchar with a CHECK list; it stops with an error
-- (changing nothing) if it finds some other shape, so the column can be looked at by hand.

do $$
declare
  col_type   oid;
  type_kind  "char";
  con        record;
  new_def    text;
  changed    int := 0;
  found_any  boolean := false;
begin
  select a.atttypid into col_type
  from pg_attribute a
  where a.attrelid = 'public.field_provenance'::regclass
    and a.attname = 'provenance'
    and not a.attisdropped;

  if col_type is null then
    raise exception 'field_provenance.provenance was not found';
  end if;

  select t.typtype into type_kind from pg_type t where t.oid = col_type;

  if type_kind = 'e' then
    -- Enum: add the value after team_verified
    execute format('alter type %s add value if not exists %L after %L',
                   col_type::regtype, 'coach_verified', 'team_verified');
    raise notice 'Added coach_verified to enum %', col_type::regtype;
    return;
  end if;

  if type_kind <> 'b' then
    raise exception 'field_provenance.provenance has type % (not an enum or plain text). Add coach_verified by hand.',
      col_type::regtype;
  end if;

  -- Text or varchar: rewrite each CHECK constraint on field_provenance that lists 'team_verified'
  for con in
    select c.conname, pg_get_constraintdef(c.oid) as def
    from pg_constraint c
    where c.conrelid = 'public.field_provenance'::regclass
      and c.contype = 'c'
      and pg_get_constraintdef(c.oid) like '%''team_verified''%'
  loop
    found_any := true;
    if con.def like '%''coach_verified''%' then
      continue; -- already there
    end if;
    -- 'team_verified'::text  ->  'team_verified'::text, 'coach_verified'::text  (same cast kept)
    new_def := regexp_replace(
      con.def,
      '''team_verified''(::[a-z ]+)?',
      '''team_verified''\1, ''coach_verified''\1'
    );
    if new_def = con.def or new_def not like 'CHECK %' then
      raise exception 'Could not rewrite constraint % (%). Change it by hand.', con.conname, con.def;
    end if;
    execute format('alter table public.field_provenance drop constraint %I', con.conname);
    execute format('alter table public.field_provenance add constraint %I %s', con.conname, new_def);
    changed := changed + 1;
    raise notice 'Rewrote constraint %: %', con.conname, new_def;
  end loop;

  if not found_any then
    raise notice 'No enum and no CHECK list found for field_provenance.provenance: any text is allowed, nothing to change.';
  elsif changed = 0 then
    raise notice 'coach_verified is already allowed, nothing to change.';
  end if;
end;
$$;
