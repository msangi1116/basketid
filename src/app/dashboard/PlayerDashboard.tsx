"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase-browser";
import SectionCard from "@/components/SectionCard";
import Button from "@/components/Button";
import ProvenanceChip from "@/components/ProvenanceChip";
import StatusMessage from "@/components/StatusMessage";
import { LineChart, PairedBars, Radar, Ring } from "@/components/charts";
import { fetchDateOfBirth } from "@/lib/athlete-dob";
import { latestLabels, type ProvenanceRow } from "@/lib/public-athlete";
import { formatGameDate } from "@/lib/box-scores";
import {
  RECON_LABELS,
  chronological,
  completeness,
  firstVsLast,
  gameProvenance,
  officialOnly,
  perGame,
  profileChecklist,
  radarAxes,
  reconState,
  teamAverage,
  trustMix,
  type GameLine,
  type PerGame,
} from "@/lib/dashboard";
import { Check, DashboardHeading, Empty, Figure, tableClass, tdClass, thClass } from "./parts";

// Read-only. Every query is the player's own data; the database rules decide what comes back.

const ATHLETE_COLUMNS =
  "id, full_name, profile_code, public_profile, photo_path, region, jersey_number, playing_position, secondary_position, dominant_hand, playing_style, height_cm, wingspan_cm, weight_kg, former_clubs, leagues, availability, bio";

type Athlete = Record<string, string | number | boolean | null> & {
  id: string;
  full_name: string;
  profile_code: string | null;
  public_profile: boolean;
};

type Data = {
  athlete: Athlete;
  hasDob: boolean;
  labelOf: (field: string) => ReturnType<ReturnType<typeof latestLabels>>;
  highlights: number;
  onRoster: boolean;
  games: (GameLine & { seasonId: string })[];
  team: { name: string; avg: PerGame | null } | null;
};

async function loadGames(athleteId: string) {
  const s = await supabase
    .from("player_game_stat")
    .select("submission_id, points, rebounds, assists")
    .eq("athlete_id", athleteId)
    .eq("played", true);
  const lines = (s.data as { submission_id: string; points: number | null; rebounds: number | null; assists: number | null }[] | null) ?? [];
  if (lines.length === 0) return [];

  const subs = await supabase
    .from("box_score_submission")
    .select("id, game_id, team_id, status")
    .in("id", lines.map((l) => l.submission_id));
  const subList = (subs.data as { id: string; game_id: string; team_id: string; status: string | null }[] | null) ?? [];
  if (subList.length === 0) return [];

  const g = await supabase
    .from("game")
    .select("id, season_id, game_date, home_team_id, away_team_id, status")
    .in("id", [...new Set(subList.map((x) => x.game_id))]);
  const gameList =
    (g.data as { id: string; season_id: string; game_date: string; home_team_id: string; away_team_id: string; status: string | null }[] | null) ?? [];

  const teamIds = [...new Set(gameList.flatMap((x) => [x.home_team_id, x.away_team_id]))];
  const t = teamIds.length ? await supabase.from("team").select("id, name").in("id", teamIds) : { data: [] };
  const teamName = new Map(((t.data as { id: string; name: string }[] | null) ?? []).map((x) => [x.id, x.name]));

  const out: (GameLine & { seasonId: string })[] = [];
  for (const line of lines) {
    const sub = subList.find((x) => x.id === line.submission_id);
    const game = sub && gameList.find((x) => x.id === sub.game_id);
    if (!sub || !game) continue;
    const opponentId = sub.team_id === game.home_team_id ? game.away_team_id : game.home_team_id;
    out.push({
      gameId: game.id,
      seasonId: game.season_id,
      date: game.game_date,
      opponent: teamName.get(opponentId) ?? "Unknown team",
      points: line.points ?? 0,
      rebounds: line.rebounds ?? 0,
      assists: line.assists ?? 0,
      state: reconState(game.status, sub.status),
    });
  }
  return out;
}

// The team average in the season of the player's newest Official game, from the public season view
async function loadTeam(athleteId: string, seasonId: string | null) {
  const r = await supabase.from("roster_entry").select("team_id, season_id").eq("athlete_id", athleteId);
  const rows = (r.data as { team_id: string; season_id: string }[] | null) ?? [];
  const entry = rows.find((x) => x.season_id === seasonId) ?? null;
  if (!entry || !seasonId) return { onRoster: rows.length > 0, team: null };
  const t = await supabase.from("team").select("name").eq("id", entry.team_id).maybeSingle();
  const name = (t.data?.name as string | undefined) ?? null;
  if (!name) return { onRoster: true, team: null };
  const stats = await supabase
    .from("player_season_stats")
    .select("athlete_id, games, ppg, rpg, apg")
    .eq("season_id", seasonId)
    .eq("team_name", name)
    .neq("athlete_id", athleteId);
  const mates = (stats.data as { games: number; ppg: number; rpg: number; apg: number }[] | null) ?? [];
  return { onRoster: true, team: { name, avg: teamAverage(mates) } };
}

export default function PlayerDashboard() {
  const [data, setData] = useState<Data | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "no-profile" | "error">("loading");
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) return setState("no-profile");
        const a = await supabase.from("athlete").select(ATHLETE_COLUMNS).eq("user_id", user.id).maybeSingle();
        if (a.error) throw new Error(a.error.message);
        if (!a.data) return setState("no-profile");
        const athlete = a.data as unknown as Athlete;

        const [dob, labels, highlights, games] = await Promise.all([
          fetchDateOfBirth(supabase, athlete.id).catch(() => null),
          supabase
            .from("field_provenance")
            .select("field_name, provenance")
            .eq("table_name", "athlete")
            .eq("record_id", athlete.id)
            .order("set_at", { ascending: false }),
          supabase.from("highlight_link").select("id", { count: "exact", head: true }).eq("athlete_id", athlete.id),
          loadGames(athlete.id),
        ]);
        const newestOfficial = chronological(officialOnly(games)).at(-1);
        const { onRoster, team } = await loadTeam(athlete.id, newestOfficial?.seasonId ?? null);

        setData({
          athlete,
          hasDob: !!dob,
          labelOf: latestLabels((labels.data as ProvenanceRow[] | null) ?? []),
          highlights: highlights.count ?? 0,
          onRoster,
          games,
          team,
        });
        setState("ready");
      } catch (e) {
        setError((e as Error).message);
        setState("error");
      }
    })();
  }, []);

  if (state === "loading") return <p role="status" className="text-steel">Loading your dashboard…</p>;
  if (state === "error") return <StatusMessage msg={{ kind: "error", text: `Could not load your dashboard: ${error}` }} />;
  if (state === "no-profile" || !data) {
    return (
      <SectionCard title="Start your profile">
        <p className="mb-4 text-steel">Your dashboard fills in once you have saved your player profile.</p>
        <Button href="/profile">Create my profile</Button>
      </SectionCard>
    );
  }

  const { athlete, games, team } = data;
  const values = { ...athlete, date_of_birth: data.hasDob ? "set" : null };
  const done = completeness(values);
  const mix = trustMix(values, data.labelOf);
  const mixTotal = mix.player_provided + mix.team_verified + mix.game_derived;
  const official = chronological(officialOnly(games));
  const newestSeason = official.at(-1)?.seasonId;
  const seasonGames = official.filter((g) => g.seasonId === newestSeason);
  const avg = perGame(official);
  const seasonAvg = perGame(seasonGames);
  const split = firstVsLast(official);
  const checklist = profileChecklist({
    values,
    isPublic: athlete.public_profile,
    highlights: data.highlights,
    teamVerifiedFields: mix.team_verified + mix.game_derived,
    onRoster: data.onRoster,
  });
  const recent = [...games].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8);

  return (
    <>
      <DashboardHeading kicker="Player dashboard" title={athlete.full_name}>
        {athlete.public_profile && athlete.profile_code ? (
          <p>
            Your profile is public.{" "}
            <Link href={`/p/${encodeURIComponent(athlete.profile_code)}`} className="font-semibold text-circuit-soft underline underline-offset-4">
              See what scouts see
            </Link>
          </p>
        ) : (
          <p>Your profile is private. Scouts can&apos;t see it yet.</p>
        )}
      </DashboardHeading>

      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <SectionCard title="Profile">
          <div className="flex items-center gap-4">
            <Ring percent={done.percent} />
            <div className="flex flex-col gap-1 text-sm">
              <p className="font-semibold">
                {done.filled} of {done.total} fields filled
              </p>
              {done.missing.length > 0 && <p className="text-steel">Next: {done.missing.slice(0, 3).join(", ")}</p>}
              <Link href="/profile" className="mt-1 font-semibold text-circuit-soft underline underline-offset-4">
                Edit my profile
              </Link>
            </div>
          </div>
        </SectionCard>

        <SectionCard title="Per game" className="flex flex-col">
          <div className="grid grid-cols-3 gap-2">
            <Figure label="PPG" value={avg.ppg.toFixed(1)} />
            <Figure label="RPG" value={avg.rpg.toFixed(1)} />
            <Figure label="APG" value={avg.apg.toFixed(1)} />
          </div>
          <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-steel">
            <ProvenanceChip kind="game_derived" />
            {avg.games === 0 ? "No Official games yet." : `Career, from ${avg.games} Official ${avg.games === 1 ? "game" : "games"}.`}
          </p>
        </SectionCard>
      </div>

      <SectionCard id="stats" title="Stats and progress">
        {official.length === 0 ? (
          <Empty>Charts appear after your first Official game. A game becomes Official when both teams&apos; box scores match and the league confirms it.</Empty>
        ) : (
          <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-2">
              <h3 className="font-semibold">Points in each game</h3>
              <LineChart
                title="Points scored in each Official game, oldest to newest"
                unit="points"
                points={official.map((g) => ({ label: formatGameDate(g.date), value: g.points, detail: `vs ${g.opponent}` }))}
                reference={{ value: avg.ppg, label: "career average" }}
              />
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              <div className="flex flex-col gap-2">
                <h3 className="font-semibold">You against your team</h3>
                {team?.avg ? (
                  <>
                    <Radar axes={radarAxes(seasonAvg, team.avg)} mainName="You" compareName={`${team.name} average`} />
                    <p className="text-xs text-steel">
                      This season, per game. Team average is your teammates with Official games.
                    </p>
                  </>
                ) : (
                  <Empty>Shown once teammates on your current team have Official games.</Empty>
                )}
              </div>
              <div className="flex flex-col gap-2">
                <h3 className="font-semibold">
                  {split ? `First ${split.size} against last ${split.size} games` : "Improvement"}
                </h3>
                {split ? (
                  <PairedBars
                    beforeName={`First ${split.size}`}
                    afterName={`Last ${split.size}`}
                    rows={[
                      { label: "Points", before: split.first.ppg, after: split.last.ppg },
                      { label: "Rebounds", before: split.first.rpg, after: split.last.rpg },
                      { label: "Assists", before: split.first.apg, after: split.last.apg },
                    ]}
                  />
                ) : (
                  <Empty>Needs at least two Official games.</Empty>
                )}
              </div>
            </div>
          </div>
        )}
      </SectionCard>

      <SectionCard id="games" title="Recent games">
        {recent.length === 0 ? (
          <Empty>No games yet. Your team manager enters each game&apos;s box score.</Empty>
        ) : (
          <div className="-mx-4 overflow-x-auto px-4">
            <table className={tableClass}>
              <caption className="sr-only">Your most recent games, newest first</caption>
              <thead>
                <tr>
                  <th scope="col" className={thClass}>Date</th>
                  <th scope="col" className={thClass}>Opponent</th>
                  <th scope="col" className={`${thClass} text-right`}>PTS</th>
                  <th scope="col" className={`${thClass} text-right`}>REB</th>
                  <th scope="col" className={`${thClass} text-right`}>AST</th>
                  <th scope="col" className={thClass}>Source</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((g) => (
                  <tr key={g.gameId}>
                    <td className={`${tdClass} whitespace-nowrap`}>{formatGameDate(g.date)}</td>
                    <td className={`${tdClass} break-words`}>{g.opponent}</td>
                    <td className={`${tdClass} text-right tabular-nums`}>{g.points}</td>
                    <td className={`${tdClass} text-right tabular-nums`}>{g.rebounds}</td>
                    <td className={`${tdClass} text-right tabular-nums`}>{g.assists}</td>
                    <td className={tdClass}>
                      <span className="flex flex-wrap items-center gap-1">
                        <ProvenanceChip kind={gameProvenance(g.state)} />
                        {g.state !== "official" && <span className="text-xs text-steel">{RECON_LABELS[g.state]}</span>}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <div className="grid gap-4 md:grid-cols-2">
        <SectionCard title="Profile checklist">
          <ul className="flex flex-col gap-1">
            {checklist.map((item) => (
              <li key={item.label}>
                <Link
                  href={item.href}
                  className="flex min-h-12 items-center gap-3 rounded-lg px-2 text-sm hover:bg-raised focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit"
                >
                  <Check done={item.done} />
                  <span className={item.done ? "text-steel line-through" : "font-semibold"}>{item.label}</span>
                  <span className="sr-only">{item.done ? "(done)" : "(to do)"}</span>
                </Link>
              </li>
            ))}
          </ul>
        </SectionCard>

        <SectionCard id="trust" title="Trust labels">
          {mixTotal === 0 ? (
            <Empty>Fill in your details on My profile to see how they are labelled.</Empty>
          ) : (
            <div className="flex flex-col gap-3">
              <p className="text-sm text-steel">How your {mixTotal} filled-in identity and body details are labelled.</p>
              {/* One bar, three parts, each also listed with its number below */}
              <div className="flex h-3 gap-0.5 overflow-hidden rounded-full" aria-hidden>
                {mix.game_derived > 0 && <span className="bg-ball" style={{ flex: mix.game_derived }} />}
                {mix.team_verified > 0 && <span className="bg-circuit" style={{ flex: mix.team_verified }} />}
                {mix.player_provided > 0 && <span className="bg-player-line" style={{ flex: mix.player_provided }} />}
              </div>
              <ul className="flex flex-col gap-2 text-sm">
                {(["team_verified", "game_derived", "player_provided"] as const).map((k) => (
                  <li key={k} className="flex items-center justify-between gap-2">
                    <ProvenanceChip kind={k} />
                    <span className="tabular-nums">{mix[k]}</span>
                  </li>
                ))}
              </ul>
              {mix.player_provided > 0 && (
                <p className="text-sm text-steel">Ask your team manager to check your details so scouts see them as Team-Verified.</p>
              )}
            </div>
          )}
        </SectionCard>
      </div>
    </>
  );
}
