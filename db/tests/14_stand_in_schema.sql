-- Stand-in for the parts of basketid_schema.sql + fix 03 that fix 14 uses, on top of
-- 13_stand_in_schema.sql, for testing fix 14 on a throwaway local Postgres. NOT for Supabase.
-- Run after 13_stand_in_schema.sql, 13a and 13, and before 14 (see 14_security_checks.sql).

-- Schema helpers (same meaning as basketid_schema.sql; the stand-in athlete has no created_by)
create function athlete_is_public(p uuid) returns boolean language sql stable security definer as $$
  select exists (select 1 from athlete where id = p and public_profile) $$;
create function can_manage_athlete(p uuid) returns boolean language sql stable security definer as $$
  select is_admin()
      or exists (select 1 from athlete a where a.id = p and a.user_id = auth.uid())
      or exists (select 1 from roster_entry r join team_staff s on s.team_id = r.team_id
                 where r.athlete_id = p and s.user_id = auth.uid()) $$;

-- Fix 03's trigger (fix 14 replaces the function and keeps the trigger)
create function reset_label_on_change() returns trigger language plpgsql security definer as $$
declare f text;
begin
  foreach f in array array['full_name','height_cm','region'] loop
    if to_jsonb(new) -> f is distinct from to_jsonb(old) -> f then
      insert into field_provenance (table_name, record_id, field_name, provenance, set_by)
      values ('athlete', new.id, f, 'player_provided', auth.uid());
    end if;
  end loop;
  return new;
end $$;
create trigger athlete_reset_label after update on athlete for each row execute function reset_label_on_change();

-- Anonymous visitors: public profiles only, safe columns only (as in the schema)
create policy athlete_select_public on athlete for select to anon, authenticated using (public_profile);
grant select (id, full_name, height_cm, region) on athlete to anon;
grant select on field_provenance to anon;
create policy prov_sel_anon on field_provenance for select to anon using (true);

-- "Other Player" has a public profile; Albert stays private
update athlete set public_profile = true where id = '00000000-0000-0000-0000-0000000000b2';
