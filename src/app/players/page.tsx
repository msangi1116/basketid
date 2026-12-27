import { Suspense } from "react";
import Link from "next/link";
import PageShell from "@/components/PageShell";
import Avatar from "@/components/Avatar";
import { inputClass } from "@/components/FormField";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getLatestSeason, publicClient } from "@/lib/league";
import { POSITION_NAMES } from "@/lib/public-athlete";
import {
  AGE_GROUPS,
  HEIGHT_MAX,
  HEIGHT_MIN,
  POSITIONS,
  filtersToParams,
  needsPerPlayerCheck,
  parsePlayerFilters,
  verifiedAthletes,
} from "@/lib/player-search";

const PAGE = 12;
const MAX_SHOWN = 120;
// With an age group or verified filter, at most this many name/position/region matches are checked
const CHECK_LIMIT = 300;

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
// Safe columns only: never date_of_birth, phone or address
type Player = {
  id: string;
  full_name: string;
  profile_code: string;
  playing_position: string | null;
  region: string | null;
  photo_path: string | null;
};

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() ?? "";
// % and _ are wildcards in a "contains" search, so typed ones are matched literally
const likeSafe = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);
const chunks = <T,>(list: T[], size: number) =>
  Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, i * size + size));

// Age groups, worked out inside the database, so no date of birth ever reaches this page.
// Asked in small batches so a long list does not open hundreds of requests at once.
async function ageGroupsFor(supabase: SupabaseClient, ids: string[]) {
  const groups = new Map<string, string | null>();
  for (const batch of chunks(ids, 20)) {
    const answers = await Promise.all(batch.map((id) => supabase.rpc("athlete_age_group", { p_athlete: id })));
    batch.forEach((id, i) => groups.set(id, (answers[i].data as string | null) ?? null));
  }
  return groups;
}

async function verifiedAmong(supabase: SupabaseClient, ids: string[]) {
  const rows: { record_id: string; field_name: string; provenance: string }[] = [];
  for (const batch of chunks(ids, 100)) {
    const { data } = await supabase
      .from("field_provenance")
      .select("record_id, field_name, provenance")
      .eq("table_name", "athlete")
      .in("record_id", batch)
      // Newest first, so the first row for a field is its current label
      .order("set_at", { ascending: false });
    rows.push(...((data as typeof rows | null) ?? []));
  }
  return verifiedAthletes(rows);
}

async function Directory({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const f = parsePlayerFilters(sp);
  const shown = Math.min(MAX_SHOWN, Math.max(PAGE, Math.floor(Number(one(sp.show)) / PAGE) * PAGE || PAGE));
  const perPlayer = needsPerPlayerCheck(f);

  const supabase = publicClient();
  const [regionRows, season, teamRows, teamMembers] = await Promise.all([
    supabase.from("athlete").select("region").not("region", "is", null).limit(1000),
    getLatestSeason(supabase),
    supabase.from("team").select("id, name").order("name"),
    // Anyone on the team's roster in any season (the database only returns public players)
    f.team ? supabase.from("roster_entry").select("athlete_id").eq("team_id", f.team).limit(1000) : null,
  ]);
  const regions = [...new Set(((regionRows.data as { region: string }[] | null) ?? []).map((r) => r.region))].sort();
  const teams = (teamRows.data as { id: string; name: string }[] | null) ?? [];
  const teamIds = teamMembers
    ? [...new Set(((teamMembers.data as { athlete_id: string }[] | null) ?? []).map((r) => r.athlete_id))]
    : null;

  let players: Player[] = [];
  let total = 0;
  let checkedAll = true;
  let ageGroup = new Map<string, string | null>();

  if (!teamIds || teamIds.length > 0) {
    // The database only returns public profiles
    let query = supabase
      .from("athlete")
      .select("id, full_name, profile_code, playing_position, region, photo_path", { count: "exact" })
      .order("full_name")
      .range(0, (perPlayer ? CHECK_LIMIT : shown) - 1);
    if (f.q) query = query.ilike("full_name", `%${likeSafe(f.q)}%`);
    if (f.position) query = query.eq("playing_position", f.position);
    if (f.region) query = query.eq("region", f.region);
    if (f.heightMin !== null) query = query.gte("height_cm", f.heightMin);
    if (f.heightMax !== null) query = query.lte("height_cm", f.heightMax);
    if (teamIds) query = query.in("id", teamIds);
    const { data, count } = await query;
    players = (data as Player[] | null) ?? [];
    total = count ?? players.length;

    if (perPlayer) {
      checkedAll = total <= CHECK_LIMIT;
      const ids = players.map((p) => p.id);
      const [groups, verified] = await Promise.all([
        f.ageGroup ? ageGroupsFor(supabase, ids) : null,
        f.verified ? verifiedAmong(supabase, ids) : null,
      ]);
      players = players.filter(
        (p) => (!groups || groups.get(p.id) === f.ageGroup) && (!verified || verified.has(p.id))
      );
      total = players.length;
      if (groups) ageGroup = groups;
      players = players.slice(0, shown);
    }
  }

  const ids = players.map((p) => p.id);
  const [missingGroups, ppgRows] = await Promise.all([
    ageGroupsFor(supabase, ids.filter((id) => !ageGroup.has(id))),
    season && ids.length
      ? supabase.from("player_season_stats").select("athlete_id, ppg").eq("season_id", season.id).in("athlete_id", ids)
      : Promise.resolve({ data: [] }),
  ]);
  missingGroups.forEach((g, id) => ageGroup.set(id, g));
  const ppg = new Map(((ppgRows.data as { athlete_id: string; ppg: number }[] | null) ?? []).map((r) => [r.athlete_id, r.ppg]));

  const more = filtersToParams(f);
  more.set("show", String(shown + PAGE));
  const filtered = filtersToParams(f).size > 0;

  return (
    <>
      <form
        method="get"
        action="/players"
        role="search"
        className="grid gap-3 rounded-2xl border border-line bg-surface p-4 sm:grid-cols-2 lg:grid-cols-4 lg:items-end"
      >
        <div className="flex flex-col gap-2 sm:col-span-2">
          <label htmlFor="q" className="text-sm font-semibold">
            Search by name
          </label>
          <input id="q" name="q" type="search" defaultValue={f.q} maxLength={60} className={inputClass} />
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="position" className="text-sm font-semibold">
            Position
          </label>
          <select id="position" name="position" defaultValue={f.position} className={inputClass}>
            <option value="">Any position</option>
            {POSITIONS.map((p) => (
              <option key={p} value={p}>
                {POSITION_NAMES[p]} ({p})
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="region" className="text-sm font-semibold">
            Region
          </label>
          <select id="region" name="region" defaultValue={f.region} className={inputClass}>
            <option value="">Any region</option>
            {regions.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="team" className="text-sm font-semibold">
            Team
          </label>
          <select id="team" name="team" defaultValue={f.team} className={inputClass}>
            <option value="">Any team</option>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-semibold">Height (cm)</legend>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 text-xs text-steel">
              From
              <input
                name="hmin"
                type="number"
                inputMode="numeric"
                min={HEIGHT_MIN}
                max={HEIGHT_MAX}
                defaultValue={f.heightMin ?? ""}
                className={inputClass}
              />
            </label>
            <label className="flex flex-col gap-1 text-xs text-steel">
              To
              <input
                name="hmax"
                type="number"
                inputMode="numeric"
                min={HEIGHT_MIN}
                max={HEIGHT_MAX}
                defaultValue={f.heightMax ?? ""}
                className={inputClass}
              />
            </label>
          </div>
        </fieldset>
        <div className="flex flex-col gap-2">
          <label htmlFor="age" className="text-sm font-semibold">
            Age group
          </label>
          <select id="age" name="age" defaultValue={f.ageGroup} className={inputClass}>
            <option value="">Any age group</option>
            {AGE_GROUPS.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </div>
        <label className="flex min-h-12 cursor-pointer items-center gap-3 self-end rounded-xl border border-line px-3 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-circuit">
          <input type="checkbox" name="verified" value="1" defaultChecked={f.verified} className="size-5 accent-ball" />
          <span className="text-sm font-semibold">Verified details only (team or coach)</span>
        </label>
        <div className="flex gap-2 self-end">
          <button
            type="submit"
            className="inline-flex min-h-12 flex-1 items-center justify-center rounded-xl bg-ball px-5 font-bold text-court hover:bg-ball-soft focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit"
          >
            Search
          </button>
          {filtered && (
            <Link
              href="/players"
              className="inline-flex min-h-12 items-center justify-center rounded-xl border border-line px-4 font-semibold text-steel hover:text-chalk focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit"
            >
              Clear
            </Link>
          )}
        </div>
      </form>

      <p role="status" className="text-sm text-steel">
        {total === 0 ? "No public players match." : `Showing ${players.length} of ${total} public players.`}
        {season && " PPG is for " + season.name + "."}
        {!checkedAll && ` Only the first ${CHECK_LIMIT} name matches were checked for age group or verified details; narrow the search to see more.`}
      </p>

      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {players.map((p) => (
          <li key={p.id}>
            <Link
              href={`/p/${p.profile_code}`}
              className="flex min-h-12 items-center gap-3 rounded-2xl border border-line bg-surface p-4 hover:border-ball focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit"
            >
              <Avatar name={p.full_name} photoPath={p.photo_path} size={56} />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold break-words">{p.full_name}</span>
                <span className="block text-sm text-steel">
                  {[
                    p.playing_position ? POSITION_NAMES[p.playing_position] ?? p.playing_position : null,
                    ageGroup.get(p.id),
                    p.region,
                  ]
                    .filter(Boolean)
                    .join(" · ") || "Details not set"}
                </span>
              </span>
              {ppg.has(p.id) && (
                <span className="shrink-0 text-right">
                  <span className="block font-display text-[26px] font-extrabold leading-none">
                    {Number(ppg.get(p.id)).toFixed(1)}
                  </span>
                  <span className="block text-xs text-steel">PPG</span>
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>

      {players.length < total && shown < MAX_SHOWN && (
        <Link
          href={`/players?${more.toString()}`}
          scroll={false}
          className="mx-auto inline-flex min-h-12 items-center rounded-xl border border-circuit px-5 font-semibold text-circuit-soft hover:bg-circuit/12 focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit"
        >
          Load more
        </Link>
      )}
    </>
  );
}

export default function PlayersPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <PageShell width="wide">
      <h1 className="font-display text-[44px] font-extrabold uppercase leading-none">Players</h1>
      <p className="text-steel">
        Players who have chosen to make their profile public. Search by age group, not birth date: dates of birth
        are never shown.
      </p>
      <Suspense fallback={<p className="text-steel">Loading players…</p>}>
        <Directory searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}
