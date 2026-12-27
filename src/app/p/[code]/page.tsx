import { Suspense } from "react";
import { notFound } from "next/navigation";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import PageShell from "@/components/PageShell";
import SectionCard from "@/components/SectionCard";
import Button from "@/components/Button";
import StatTile from "@/components/StatTile";
import ProvenanceChip, { type ProvenanceKind } from "@/components/ProvenanceChip";
import GalleryLightbox from "@/components/GalleryLightbox";
import FollowLinks from "@/components/FollowLinks";
import {
  type SeasonInfo,
  type StatLine,
  careerTotals,
  feetInches,
  getPublicAthlete,
  initials,
  positionText,
  latestLabels,
  toKind,
} from "@/lib/public-athlete";
import { isPhotoPath, photoUrl } from "@/lib/photos";
import { socialLinks } from "@/lib/social";

const HAND_LABELS: Record<string, string> = { right: "Right", left: "Left", both: "Both" };
const AVAILABILITY_LABELS: Record<string, string> = {
  available: "Available",
  open_to_offers: "Open to offers",
  not_available: "Not available",
};
const LEGEND: [ProvenanceKind, string][] = [
  ["player_provided", "The player entered this themselves."],
  ["team_verified", "The player's team has checked and confirmed it."],
  ["coach_verified", "A coach or league official the player chose has checked it."],
  ["game_derived", "Worked out from official game records."],
];

function isHttpsUrl(value: string) {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

// Small status pill for age group and availability (not a trust label)
function StatusChip({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-full border border-outline bg-raised px-3 py-1 text-xs font-semibold">
      {children}
    </span>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-sm text-steel">{label}</dt>
      <dd className="flex flex-wrap items-center gap-2 break-words">{children}</dd>
    </div>
  );
}

type GameLogEntry = {
  gameId: string;
  seasonId: string;
  date: string;
  opponent: string;
  points: number;
  rebounds: number;
  assists: number;
  result: { letter: "W" | "L" | "T"; word: string; score: string } | null;
};

// Every Official game from the player's stat lines, newest first
async function loadGames(supabase: SupabaseClient, lines: StatLine[]): Promise<GameLogEntry[]> {
  const subs = await supabase
    .from("box_score_submission")
    .select("id, game_id, team_id")
    .in("id", lines.map((l) => l.submission_id));
  const subList = (subs.data as { id: string; game_id: string; team_id: string }[] | null) ?? [];
  if (subList.length === 0) return [];

  const games = await supabase
    .from("game")
    .select("id, season_id, game_date, home_team_id, away_team_id, home_score, away_score")
    .in("id", subList.map((s) => s.game_id));
  const gameList =
    (games.data as
      | {
          id: string;
          season_id: string;
          game_date: string;
          home_team_id: string;
          away_team_id: string;
          home_score: number | null;
          away_score: number | null;
        }[]
      | null) ?? [];

  const teamIds = [...new Set(gameList.flatMap((g) => [g.home_team_id, g.away_team_id]))];
  const teams = teamIds.length ? await supabase.from("team").select("id, name").in("id", teamIds) : { data: [] };
  const teamName = new Map(((teams.data as { id: string; name: string }[] | null) ?? []).map((t) => [t.id, t.name]));

  const entries: GameLogEntry[] = [];
  for (const line of lines) {
    const sub = subList.find((s) => s.id === line.submission_id);
    const game = sub && gameList.find((g) => g.id === sub.game_id);
    if (!sub || !game) continue;

    // Scores from the point of view of this player's team
    const isHome = sub.team_id === game.home_team_id;
    const ours = isHome ? game.home_score : game.away_score;
    const theirs = isHome ? game.away_score : game.home_score;
    const result =
      ours === null || theirs === null
        ? null
        : ours > theirs
          ? { letter: "W" as const, word: "Win", score: `${ours}-${theirs}` }
          : ours < theirs
            ? { letter: "L" as const, word: "Loss", score: `${ours}-${theirs}` }
            : { letter: "T" as const, word: "Tie", score: `${ours}-${theirs}` };

    entries.push({
      gameId: game.id,
      seasonId: game.season_id,
      date: game.game_date,
      opponent: teamName.get(isHome ? game.away_team_id : game.home_team_id) ?? "Unknown team",
      points: line.points ?? 0,
      rebounds: line.rebounds ?? 0,
      assists: line.assists ?? 0,
      result,
    });
  }
  return entries.sort((a, b) => b.date.localeCompare(a.date));
}

async function loadSeasons(supabase: SupabaseClient, ids: string[]) {
  if (ids.length === 0) return [];
  const { data } = await supabase.from("season").select("id, name, start_date").in("id", ids);
  return (data as SeasonInfo[] | null) ?? [];
}

function formatDate(d: string) {
  const date = new Date(d.length === 10 ? `${d}T00:00:00` : d);
  return Number.isNaN(date.getTime())
    ? d
    : date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

async function PublicProfile({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  const athlete = await getPublicAthlete(supabase, code);
  if (!athlete) notFound();

  const [ageGroupResult, achievementResult, highlightResult, provResult, statResult, galleryResult] = await Promise.all([
    supabase.rpc("athlete_age_group", { p_athlete: athlete.id }),
    supabase
      .from("achievement")
      .select("title, description, achieved_on, provenance")
      .eq("athlete_id", athlete.id)
      .order("achieved_on", { ascending: false }),
    supabase.from("highlight_link").select("title, url").eq("athlete_id", athlete.id),
    supabase
      .from("field_provenance")
      .select("field_name, provenance")
      .eq("table_name", "athlete")
      .eq("record_id", athlete.id)
      // Newest first, so the first row found for a field is its current label
      .order("set_at", { ascending: false }),
    // The database only returns lines from Official games of public players.
    // Lines marked "Did not play" are left out of games played, the averages and the game log.
    supabase
      .from("player_game_stat")
      .select("submission_id, points, rebounds, assists")
      .eq("athlete_id", athlete.id)
      .eq("played", true),
    // The database only returns gallery photos of public players
    supabase.from("athlete_photo").select("id, path, caption").eq("athlete_id", athlete.id).order("created_at"),
  ]);

  const heroPhoto = photoUrl(athlete.photo_path);
  const cover = photoUrl(athlete.cover_path);
  const follow = socialLinks(athlete);
  const gallery = ((galleryResult.data as { id: string; path: string; caption: string | null }[] | null) ?? [])
    .filter((g) => isPhotoPath(g.path))
    .map((g) => ({ id: g.id, url: photoUrl(g.path)!, caption: g.caption }));

  const statLines = (statResult.data as StatLine[] | null) ?? [];
  const games = statLines.length ? await loadGames(supabase, statLines) : [];
  const gameLog = games.slice(0, 10);
  const career = careerTotals(
    games.map((g) => ({ season_id: g.seasonId, points: g.points, rebounds: g.rebounds, assists: g.assists })),
    await loadSeasons(supabase, [...new Set(games.map((g) => g.seasonId))])
  );
  // The averages box shows the newest season; the career table below covers every season
  const latest = career?.seasons[0] ?? null;

  const ageGroup = (ageGroupResult.data as string | null) ?? null;
  const achievements =
    (achievementResult.data as
      | { title: string; description: string | null; achieved_on: string | null; provenance: string | null }[]
      | null) ?? [];
  // Never link to anything that is not https, even if it somehow reached the database
  const highlights = ((highlightResult.data as { title: string; url: string }[] | null) ?? []).filter((h) =>
    isHttpsUrl(h.url)
  );
  const prov = provResult.data ?? [];

  // A field with no provenance row counts as Player-Provided
  const kind = latestLabels(prov);

  const availability =
    athlete.availability && athlete.availability !== "not_set"
      ? AVAILABILITY_LABELS[athlete.availability]
      : null;

  const tiles = [
    athlete.height_cm && {
      label: `Height (${feetInches(athlete.height_cm)})`,
      value: athlete.height_cm,
      unit: "cm",
      field: "height_cm",
    },
    athlete.wingspan_cm && {
      label: `Wingspan (${feetInches(athlete.wingspan_cm)})`,
      value: athlete.wingspan_cm,
      unit: "cm",
      field: "wingspan_cm",
    },
    athlete.weight_kg && { label: "Weight", value: athlete.weight_kg, unit: "kg", field: "weight_kg" },
    athlete.dominant_hand && {
      label: "Dominant hand",
      value: HAND_LABELS[athlete.dominant_hand] ?? athlete.dominant_hand,
      field: "dominant_hand",
    },
    // The age group is worked out from the date of birth inside the database
    ageGroup && { label: "Age group", value: ageGroup, field: "date_of_birth" },
  ].filter(Boolean) as { label: string; value: string | number; unit?: string; field: string }[];

  const hasCareer = athlete.former_clubs || athlete.leagues || athlete.international_ready;

  return (
    <>
      {/* 1. Hero */}
      <section
        className={`relative overflow-hidden rounded-2xl border border-line bg-surface p-4 ${cover ? "pt-40" : ""}`}
      >
        {cover && (
          <>
            {/* Behind everything; the top padding above reserves its space, so nothing moves while it loads */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={cover}
              alt=""
              width={1600}
              height={900}
              className="absolute inset-0 size-full object-cover"
            />
            {/* Dark at the bottom, where the name and chips sit, so they stay readable */}
            <span aria-hidden className="absolute inset-0 bg-linear-to-b from-court/10 via-court/85 to-court" />
          </>
        )}
        {athlete.jersey_number !== null && (
          <span
            aria-hidden
            className="pointer-events-none absolute -top-2 right-2 font-display text-[88px] font-extrabold leading-none text-transparent [-webkit-text-stroke:2px_var(--color-ball)] opacity-60"
          >
            {athlete.jersey_number}
          </span>
        )}
        <div className="relative flex flex-col gap-4">
          <div className="flex items-center gap-4">
            {heroPhoto ? (
              <span className="block size-20 shrink-0 overflow-hidden rounded-full border-[3px] border-ball bg-raised">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={heroPhoto}
                  alt={`Photo of ${athlete.full_name}`}
                  width={80}
                  height={80}
                  loading="lazy"
                  className="size-full object-cover"
                />
              </span>
            ) : (
              <span
                aria-hidden
                className="flex size-20 shrink-0 items-center justify-center rounded-full border-[3px] border-ball bg-raised font-display text-2xl font-extrabold"
              >
                {initials(athlete.full_name)}
              </span>
            )}
            {/* Right padding keeps the name clear of the outlined jersey number */}
            <div className={`min-w-0 ${athlete.jersey_number !== null ? "pr-14" : ""}`}>
              <h1 className="font-display text-[32px] font-extrabold uppercase leading-tight break-words">
                {athlete.full_name}
              </h1>
              {athlete.jersey_number !== null && (
                <p className="text-sm text-steel">Jersey #{athlete.jersey_number}</p>
              )}
            </div>
          </div>
          <dl className="grid gap-3">
            {athlete.playing_position && (
              <Fact label="Position">
                {positionText(athlete.playing_position)}
                {athlete.secondary_position && ` · also ${positionText(athlete.secondary_position)}`}
                <ProvenanceChip kind={kind("playing_position")} />
              </Fact>
            )}
            {athlete.region && (
              <Fact label="Region">
                {athlete.region}
                <ProvenanceChip kind={kind("region")} />
              </Fact>
            )}
          </dl>
          <div className="flex flex-wrap items-center gap-2">
            <ProvenanceChip kind={kind("full_name")} />
            {ageGroup && <StatusChip>Age group: {ageGroup}</StatusChip>}
            {availability && <StatusChip>{availability}</StatusChip>}
          </div>
          {follow.length > 0 && (
            <div className="flex flex-col gap-2 border-t border-line pt-4">
              <p className="text-sm font-semibold text-steel">Follow</p>
              <FollowLinks links={follow} />
            </div>
          )}
        </div>
      </section>

      {/* 2. Key facts */}
      {tiles.length > 0 && (
        <SectionCard title="Key facts">
          <div className="grid grid-cols-2 gap-2">
            {tiles.map((t) => (
              <StatTile key={t.field} label={t.label} value={t.value} unit={t.unit} chip={kind(t.field)} />
            ))}
          </div>
        </SectionCard>
      )}

      {/* Season averages (Official games only) */}
      {latest && (
        <section aria-labelledby="averages-title" className="rounded-2xl border border-ball bg-ball/14 p-4">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 id="averages-title" className="font-display text-[22px] uppercase tracking-wider text-ball">
              Season averages
            </h2>
            <ProvenanceChip kind="game_derived" />
          </div>
          <p className="-mt-2 mb-3 text-sm text-steel">{latest.name}</p>
          <dl className="grid grid-cols-2 gap-2">
            {[
              ["Games played", String(latest.games)],
              ["Points per game", latest.ppg],
              ["Rebounds per game", latest.rpg],
              ["Assists per game", latest.apg],
            ].map(([label, value]) => (
              <div key={label} className="flex flex-col gap-1 rounded-xl bg-court/60 p-3">
                <dt className="text-sm text-steel">{label}</dt>
                <dd className="font-display text-[40px] font-extrabold leading-none">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-sm text-steel">Calculated from Official games only.</p>
        </section>
      )}

      {/* Career totals across seasons (Official games only) */}
      {career && (
        <SectionCard title="Career totals">
          <div className="-mt-2 mb-3">
            <ProvenanceChip kind="game_derived" />
          </div>
          <dl className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              ["Games", String(career.career.games)],
              ["Points", String(career.career.points)],
              ["Rebounds", String(career.career.rebounds)],
              ["Assists", String(career.career.assists)],
            ].map(([label, value]) => (
              <div key={label} className="flex flex-col gap-1 rounded-xl bg-raised p-3">
                <dt className="text-sm text-steel">Career {label.toLowerCase()}</dt>
                <dd className="font-display text-[32px] font-extrabold leading-none">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[22rem] text-left text-sm">
              <caption className="sr-only">Totals and per-game figures for each season and the whole career</caption>
              <thead className="text-steel">
                <tr>
                  <th scope="col" className="py-2 pr-2 font-semibold">Season</th>
                  <th scope="col" className="px-2 py-2 text-right font-semibold">GP</th>
                  <th scope="col" className="px-2 py-2 text-right font-semibold">PTS</th>
                  <th scope="col" className="px-2 py-2 text-right font-semibold">REB</th>
                  <th scope="col" className="px-2 py-2 text-right font-semibold">AST</th>
                  <th scope="col" className="py-2 pl-2 text-right font-semibold">PPG</th>
                </tr>
              </thead>
              <tbody>
                {[...career.seasons, career.career].map((r) => {
                  const total = r.seasonId === null;
                  return (
                    <tr key={r.seasonId ?? "career"} className={`border-t border-line ${total ? "font-bold" : ""}`}>
                      <th scope="row" className="py-2 pr-2 font-[inherit] break-words">{r.name}</th>
                      <td className="px-2 py-2 text-right tabular-nums">{r.games}</td>
                      <td className="px-2 py-2 text-right tabular-nums">{r.points}</td>
                      <td className="px-2 py-2 text-right tabular-nums">{r.rebounds}</td>
                      <td className="px-2 py-2 text-right tabular-nums">{r.assists}</td>
                      <td className="py-2 pl-2 text-right tabular-nums">{r.ppg}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-sm text-steel">
            GP is games played. Career PPG is career points divided by career games. Official games only.
          </p>
        </SectionCard>
      )}

      {/* Game log (Official games only) */}
      {gameLog.length > 0 && (
        <SectionCard title="Game log">
          <div className="-mt-2 mb-3">
            <ProvenanceChip kind="game_derived" />
          </div>
          <ul className="flex flex-col gap-2">
            {gameLog.map((g) => (
              <li key={g.gameId} className="flex items-center gap-3 rounded-xl bg-raised p-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-steel">{formatDate(g.date)}</p>
                  <p className="font-semibold break-words">vs {g.opponent}</p>
                  <p className="text-sm">
                    {g.points} pts · {g.rebounds} reb · {g.assists} ast
                  </p>
                </div>
                {g.result && (
                  <span
                    className={`shrink-0 rounded-lg border px-2 py-1 font-display text-lg font-extrabold ${
                      g.result.letter === "W" ? "border-ok-line text-ok" : g.result.letter === "L" ? "border-bad-line text-bad" : "border-outline text-chalk"
                    }`}
                  >
                    <span className="sr-only">{g.result.word}, </span>
                    {g.result.letter} {g.result.score}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </SectionCard>
      )}

      {/* 3. Career and leagues */}
      {hasCareer && (
        <SectionCard title="Career and leagues">
          <dl className="grid gap-4">
            {athlete.former_clubs && (
              <Fact label="Former clubs">
                {athlete.former_clubs}
                <ProvenanceChip kind={kind("former_clubs")} />
              </Fact>
            )}
            {athlete.leagues && (
              <Fact label="Leagues">
                {athlete.leagues}
                <ProvenanceChip kind={kind("leagues")} />
              </Fact>
            )}
            {athlete.international_ready && (
              <Fact label="International ready">
                Yes, holds a valid passport
                <ProvenanceChip kind={kind("international_ready")} />
              </Fact>
            )}
          </dl>
        </SectionCard>
      )}

      {/* 4. Playing style and About */}
      {athlete.playing_style && (
        <SectionCard title="Playing style">
          <p className="mb-3 whitespace-pre-line break-words">{athlete.playing_style}</p>
          <ProvenanceChip kind={kind("playing_style")} />
        </SectionCard>
      )}
      {athlete.bio && (
        <SectionCard title="About">
          <p className="mb-3 whitespace-pre-line break-words">{athlete.bio}</p>
          <ProvenanceChip kind={kind("bio")} />
        </SectionCard>
      )}

      {/* Gallery */}
      {gallery.length > 0 && (
        <SectionCard title="Gallery">
          <GalleryLightbox photos={gallery} name={athlete.full_name} />
        </SectionCard>
      )}

      {/* 5. Achievements */}
      {achievements.length > 0 && (
        <SectionCard title="Achievements">
          <ul className="flex flex-col gap-3">
            {achievements.map((a, i) => (
              <li key={i} className="flex gap-4 rounded-xl bg-raised p-4">
                {a.achieved_on && (
                  <span className="w-12 shrink-0 font-display text-xl font-extrabold text-ball">
                    {a.achieved_on.slice(0, 4)}
                  </span>
                )}
                <div className="flex min-w-0 flex-col gap-1">
                  <p className="font-semibold break-words">{a.title}</p>
                  {a.description && <p className="text-sm text-steel break-words">{a.description}</p>}
                  <span className="mt-1">
                    <ProvenanceChip kind={toKind(a.provenance)} />
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </SectionCard>
      )}

      {/* 6. Highlights */}
      {highlights.length > 0 && (
        <SectionCard title="Highlights">
          <ul className="flex flex-col gap-2">
            {highlights.map((h, i) => (
              <li key={i}>
                <a
                  href={h.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-line bg-raised px-4 py-3 text-circuit-soft underline-offset-4 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit"
                >
                  <span className="min-w-0 break-words">{h.title}</span>
                  <span aria-hidden>↗</span>
                  <span className="sr-only">(opens in a new tab)</span>
                </a>
              </li>
            ))}
          </ul>
        </SectionCard>
      )}

      {/* Player Card: a one-page summary to print or save as PDF */}
      <Button href={`/p/${encodeURIComponent(code)}/card`} variant="secondary" className="w-full sm:w-auto sm:self-start">
        Download Player Card
      </Button>

      {/* 7. Request contact */}
      <SectionCard title="Request contact">
        <p className="text-steel">
          Contact requests are coming soon. Scouts and teams will be able to send a request
          through BasketID, and the player decides whether to reply.
        </p>
      </SectionCard>

      {/* 8. Legend */}
      <SectionCard title="How to read this profile">
        <ul className="grid gap-4">
          {LEGEND.map(([k, meaning]) => (
            <li key={k} className="flex flex-col items-start gap-1">
              <ProvenanceChip kind={k} />
              <span className="text-sm text-steel">{meaning}</span>
            </li>
          ))}
        </ul>
      </SectionCard>
    </>
  );
}

export default function PublicProfilePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  return (
    <PageShell>
      <Suspense fallback={<p className="text-steel">Loading…</p>}>
        <PublicProfile params={params} />
      </Suspense>
    </PageShell>
  );
}
