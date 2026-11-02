import { Suspense } from "react";
import Link from "next/link";
import PageShell from "@/components/PageShell";
import Avatar from "@/components/Avatar";
import { inputClass } from "@/components/FormField";
import { getLatestSeason, publicClient } from "@/lib/league";
import { POSITION_NAMES } from "@/lib/public-athlete";

const PAGE = 12;
const MAX_SHOWN = 120;
const POSITIONS = ["PG", "SG", "SF", "PF", "C"];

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

async function Directory({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const q = one(sp.q).slice(0, 60);
  const position = POSITIONS.includes(one(sp.position)) ? one(sp.position) : "";
  const region = one(sp.region).slice(0, 100);
  const shown = Math.min(MAX_SHOWN, Math.max(PAGE, Math.floor(Number(one(sp.show)) / PAGE) * PAGE || PAGE));

  const supabase = publicClient();
  // The database only returns public profiles
  let query = supabase
    .from("athlete")
    .select("id, full_name, profile_code, playing_position, region, photo_path", { count: "exact" })
    .order("full_name")
    .range(0, shown - 1);
  if (q) query = query.ilike("full_name", `%${likeSafe(q)}%`);
  if (position) query = query.eq("playing_position", position);
  if (region) query = query.eq("region", region);

  const [{ data, count }, regionRows, season] = await Promise.all([
    query,
    supabase.from("athlete").select("region").not("region", "is", null).limit(1000),
    getLatestSeason(supabase),
  ]);
  const players = (data as Player[] | null) ?? [];
  const regions = [...new Set(((regionRows.data as { region: string }[] | null) ?? []).map((r) => r.region))].sort();

  const ids = players.map((p) => p.id);
  const [ageGroups, ppgRows] = await Promise.all([
    // Worked out inside the database, so no date of birth ever reaches this page
    Promise.all(ids.map((id) => supabase.rpc("athlete_age_group", { p_athlete: id }))),
    season && ids.length
      ? supabase.from("player_season_stats").select("athlete_id, ppg").eq("season_id", season.id).in("athlete_id", ids)
      : Promise.resolve({ data: [] }),
  ]);
  const ageGroup = new Map(ids.map((id, i) => [id, (ageGroups[i].data as string | null) ?? null]));
  const ppg = new Map(((ppgRows.data as { athlete_id: string; ppg: number }[] | null) ?? []).map((r) => [r.athlete_id, r.ppg]));

  const more = new URLSearchParams();
  if (q) more.set("q", q);
  if (position) more.set("position", position);
  if (region) more.set("region", region);
  more.set("show", String(shown + PAGE));
  const total = count ?? players.length;

  return (
    <>
      <form method="get" action="/players" role="search" className="grid gap-3 rounded-2xl border border-line bg-surface p-4 md:grid-cols-[2fr_1fr_1fr_auto] md:items-end">
        <div className="flex flex-col gap-2">
          <label htmlFor="q" className="text-sm font-semibold">
            Search by name
          </label>
          <input id="q" name="q" type="search" defaultValue={q} maxLength={60} className={inputClass} />
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="position" className="text-sm font-semibold">
            Position
          </label>
          <select id="position" name="position" defaultValue={position} className={inputClass}>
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
          <select id="region" name="region" defaultValue={region} className={inputClass}>
            <option value="">Any region</option>
            {regions.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>
        <button
          type="submit"
          className="inline-flex min-h-12 items-center justify-center rounded-xl bg-ball px-5 font-bold text-court hover:bg-ball-soft focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit"
        >
          Search
        </button>
      </form>

      <p role="status" className="text-sm text-steel">
        {total === 0 ? "No public players match." : `Showing ${players.length} of ${total} public players.`}
        {season && " PPG is for " + season.name + "."}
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
      <p className="text-steel">Players who have chosen to make their profile public.</p>
      <Suspense fallback={<p className="text-steel">Loading players…</p>}>
        <Directory searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}
