"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase-browser";
import SectionCard from "@/components/SectionCard";
import SelectField from "@/components/SelectField";
import StatusMessage from "@/components/StatusMessage";
import { BarList } from "@/components/charts";
import { formatGameDate, teamGameStatus, type Submission } from "@/lib/box-scores";
import {
  CORE_VERIFY_FIELDS,
  boxScoreBuckets,
  currentLabels,
  managerTodos,
  teamRecord,
  verifiedCoreFields,
  type LabelRow,
  type OfficialResult,
  type TeamGame,
} from "@/lib/dashboard";
import { useT } from "@/components/T";
import { Check, DashboardHeading, Empty, Figure, tableClass, tdClass, thClass } from "./parts";

// Read-only summary of the manager's team for the newest season. Changes are made on /team.

type Team = { id: string; name: string };
type Season = { id: string; name: string };
type RosterRow = {
  athlete_id: string;
  jersey_number: number | null;
  athlete: { full_name: string; public_profile: boolean; league_listed: boolean } | null;
};
type Game = { id: string; game_date: string; status: string | null; home_team_id: string; away_team_id: string };
type SeasonStat = { athlete_id: string; games: number; ppg: number };

type Data = {
  roster: RosterRow[];
  labels: Map<string, string>;
  games: Game[];
  subs: Record<string, Submission>;
  teamNames: Record<string, string>;
  results: OfficialResult[];
  stats: Map<string, SeasonStat>;
};

const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

async function loadTeamSeason(team: Team, seasonId: string): Promise<Data> {
  const [r, g, res, st] = await Promise.all([
    supabase
      .from("roster_entry")
      .select("athlete_id, jersey_number, athlete:athlete_id(full_name, public_profile, league_listed)")
      .eq("team_id", team.id)
      .eq("season_id", seasonId)
      .order("jersey_number"),
    supabase
      .from("game")
      .select("id, game_date, status, home_team_id, away_team_id")
      .eq("season_id", seasonId)
      .or(`home_team_id.eq.${team.id},away_team_id.eq.${team.id}`)
      .order("game_date"),
    supabase
      .from("official_results")
      .select("home_team_id, away_team_id, home_score, away_score")
      .eq("season_id", seasonId)
      .or(`home_team_id.eq.${team.id},away_team_id.eq.${team.id}`),
    supabase.from("player_season_stats").select("athlete_id, games, ppg").eq("season_id", seasonId).eq("team_name", team.name),
  ]);
  const err = r.error ?? g.error;
  if (err) throw new Error(err.message);

  const roster = (r.data as unknown as RosterRow[]) ?? [];
  const games = (g.data as Game[]) ?? [];
  const ids = roster.map((x) => x.athlete_id);
  const gameIds = games.map((x) => x.id);
  const teamIds = [...new Set(games.flatMap((x) => [x.home_team_id, x.away_team_id]))];

  const [p, s, t] = await Promise.all([
    ids.length
      ? supabase
          .from("field_provenance")
          .select("record_id, field_name, provenance")
          .eq("table_name", "athlete")
          .in("record_id", ids)
          .in("field_name", [...CORE_VERIFY_FIELDS])
          .order("set_at", { ascending: false })
      : { data: [] },
    gameIds.length
      ? supabase.from("box_score_submission").select("id, game_id, team_id, status, team_score, opponent_score").eq("team_id", team.id).in("game_id", gameIds)
      : { data: [] },
    teamIds.length ? supabase.from("team").select("id, name").in("id", teamIds) : { data: [] },
  ]);

  return {
    roster,
    labels: currentLabels((p.data as LabelRow[] | null) ?? []),
    games,
    subs: Object.fromEntries(((s.data as Submission[] | null) ?? []).map((x) => [x.game_id, x])),
    teamNames: Object.fromEntries(((t.data as Team[] | null) ?? []).map((x) => [x.id, x.name])),
    results: (res.data as OfficialResult[] | null) ?? [],
    stats: new Map(((st.data as SeasonStat[] | null) ?? []).map((x) => [x.athlete_id, x])),
  };
}

export default function ManagerDashboard() {
  const t = useT();
  const [teams, setTeams] = useState<Team[]>([]);
  const [season, setSeason] = useState<Season | null>(null);
  const [teamId, setTeamId] = useState("");
  const [data, setData] = useState<Data | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "no-team" | "error">("loading");
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return setState("no-team");
      const [t, s] = await Promise.all([
        supabase.from("team_staff").select("team:team_id(id, name)").eq("user_id", user.id),
        supabase.from("season").select("id, name").order("start_date", { ascending: false, nullsFirst: false }).limit(1).maybeSingle(),
      ]);
      const mine = (((t.data as unknown as { team: Team | null }[] | null) ?? []).map((x) => x.team).filter(Boolean) as Team[]).sort((a, b) =>
        a.name.localeCompare(b.name)
      );
      setTeams(mine);
      setSeason((s.data as Season | null) ?? null);
      if (mine.length === 0 || !s.data) return setState("no-team");
      setTeamId(mine[0].id);
    })();
  }, []);

  useEffect(() => {
    const team = teams.find((x) => x.id === teamId);
    if (!team || !season) return;
    (async () => {
      setState("loading");
      try {
        setData(await loadTeamSeason(team, season.id));
        setState("ready");
      } catch (e) {
        setError((e as Error).message);
        setState("error");
      }
    })();
  }, [teamId, teams, season]);

  const team = teams.find((x) => x.id === teamId);

  if (state === "no-team") {
    return (
      <SectionCard title={teams.length ? t("No season yet", "Bado hakuna msimu") : t("No team yet", "Bado hakuna timu")}>
        <p className="text-steel">
          {teams.length
            ? t("The league administrator has not created a season yet.", "Msimamizi wa ligi bado hajaunda msimu.")
            : t(
                "A league administrator needs to add you as staff of a team before your dashboard can show it.",
                "Msimamizi wa ligi anahitaji kukuongeza kama mfanyakazi wa timu kabla dashibodi yako haijaonyesha timu.",
              )}
        </p>
      </SectionCard>
    );
  }

  const heading = (
    <DashboardHeading kicker={`${t("Team manager", "Meneja wa timu")} · ${season?.name ?? ""}`} title={team?.name ?? t("My team", "Timu yangu")}>
      {teams.length > 1 && (
        <div className="mt-3 max-w-xs">
          <SelectField label="Team" value={teamId} onChange={setTeamId} options={teams.map((x) => ({ value: x.id, label: x.name }))} />
        </div>
      )}
    </DashboardHeading>
  );

  if (state === "error") return <>{heading}<StatusMessage msg={{ kind: "error", text: `Could not load your team: ${error}` }} /></>;
  if (state === "loading" || !data || !team) return <>{heading}<p role="status" className="text-steel">{t("Loading your team…", "Inapakia timu yako…")}</p></>;

  const record = teamRecord(data.results, team.id);
  const teamGames: TeamGame[] = data.games.map((g) => ({
    id: g.id,
    game_date: g.game_date,
    status: g.status,
    submissionStatus: data.subs[g.id]?.status ?? null,
    hasSubmission: !!data.subs[g.id],
  }));
  const buckets = boxScoreBuckets(teamGames, todayISO());
  const rows = data.roster.map((r) => ({
    ...r,
    verified: verifiedCoreFields(r.athlete_id, data.labels),
    stat: data.stats.get(r.athlete_id),
  }));
  const toVerify = rows.filter((r) => r.verified < CORE_VERIFY_FIELDS.length);
  const awaiting = buckets.needsEntry.length + buckets.waiting.length + buckets.disputed.length + buckets.reconciled.length;
  const todos = managerTodos({
    rosterSize: data.roster.length,
    toVerify: toVerify.length,
    needsEntry: buckets.needsEntry.length,
    disputed: buckets.disputed.length,
  });
  const scoring = rows
    .filter((r) => r.stat && r.stat.games > 0)
    .map((r) => ({ key: r.athlete_id, label: r.athlete?.full_name ?? "Hidden player", value: Number(r.stat!.ppg) }))
    .sort((a, b) => b.value - a.value);
  const opponent = (g: Game) => data.teamNames[g.home_team_id === team.id ? g.away_team_id : g.home_team_id] ?? "Unknown team";
  const pastOrEntered = data.games.filter((g) => !buckets.upcoming.some((u) => u.id === g.id)).reverse();

  return (
    <>
      {heading}

      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <Figure tone="light" label="Record" value={`${record.wins}–${record.losses}`} note={record.ties ? `${record.ties} tied` : "Official games"} />
        <Figure tone="light" label="Roster" value={data.roster.length} note="players this season" />
        <Figure tone="light" label="Players to verify" value={toVerify.length} note={`missing a check on ${CORE_VERIFY_FIELDS.length} key details`} />
        <Figure tone="light" label="Box scores awaiting" value={awaiting} note="not yet Official" />
      </div>

      <SectionCard title={t("To do", "Ya kufanya")}>
        {todos.length === 0 ? (
          <p className="flex items-center gap-2 text-sm">
            <Check done /> Nothing waiting. Every played game has an entry and every player is verified.
          </p>
        ) : (
          <ul className="flex flex-col gap-1">
            {todos.map((t) => (
              <li key={t.label}>
                <Link
                  href={t.href}
                  className="flex min-h-12 items-center gap-3 rounded-lg px-2 text-sm font-semibold hover:bg-raised focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit"
                >
                  <Check done={false} />
                  {t.label}
                  <span aria-hidden className="ml-auto text-circuit-soft">→</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      <div id="insights" className="grid scroll-mt-24 gap-4 md:grid-cols-2">
        <SectionCard tone="light" title={t("Points per game", "Pointi kwa kila mechi")}>
          {scoring.length === 0 ? (
            <Empty>Shown after your first Official game. Only players with a public or listed profile appear.</Empty>
          ) : (
            <BarList title="Points per game this season, highest first" unit="ppg" rows={scoring} />
          )}
        </SectionCard>

        <SectionCard id="games" title={t("Box score status", "Hali ya karatasi za alama")}>
          {pastOrEntered.length === 0 ? (
            <Empty>No games played yet this season.</Empty>
          ) : (
            <ul className="flex flex-col gap-2">
              {pastOrEntered.slice(0, 8).map((g) => (
                <li key={g.id} className="flex flex-col gap-0.5 rounded-xl bg-raised p-3 text-sm">
                  <span className="font-semibold break-words">vs {opponent(g)}</span>
                  <span className="text-steel">{formatGameDate(g.game_date)}</span>
                  <span className="font-semibold text-circuit-soft">{teamGameStatus(data.subs[g.id], g.status)}</span>
                </li>
              ))}
            </ul>
          )}
          {buckets.upcoming.length > 0 && (
            <p className="mt-3 text-sm text-steel">
              {buckets.upcoming.length} upcoming {buckets.upcoming.length === 1 ? "game" : "games"}.
            </p>
          )}
        </SectionCard>
      </div>

      <SectionCard tone="light" title={t("Roster progress", "Maendeleo ya kikosi")}>
        {rows.length === 0 ? (
          <Empty>
            No players on this season&apos;s roster yet.{" "}
            <Link href="/team#roster" className="font-semibold text-circuit-soft underline underline-offset-4">
              Add players
            </Link>
          </Empty>
        ) : (
          <div className="-mx-4 overflow-x-auto px-4">
            <table className={tableClass}>
              <caption className="sr-only">Each rostered player: games, points per game and how many key details are verified</caption>
              <thead>
                <tr>
                  <th scope="col" className={thClass}>#</th>
                  <th scope="col" className={thClass}>Player</th>
                  <th scope="col" className={`${thClass} text-right`}>Games</th>
                  <th scope="col" className={`${thClass} text-right`}>PPG</th>
                  <th scope="col" className={thClass}>Verified</th>
                  <th scope="col" className={thClass}>Visibility</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.athlete_id}>
                    <td className={`${tdClass} font-display text-lg font-extrabold text-heading`}>{r.jersey_number ?? "–"}</td>
                    <td className={`${tdClass} break-words`}>{r.athlete?.full_name ?? "Hidden player"}</td>
                    <td className={`${tdClass} text-right tabular-nums`}>{r.stat?.games ?? 0}</td>
                    <td className={`${tdClass} text-right tabular-nums`}>{r.stat ? Number(r.stat.ppg).toFixed(1) : "–"}</td>
                    <td className={tdClass}>
                      <span className="flex items-center gap-2">
                        <span className="h-2 w-16 rounded-full bg-court" aria-hidden>
                          <span className="block h-2 rounded-full bg-circuit" style={{ width: `${(r.verified / CORE_VERIFY_FIELDS.length) * 100}%` }} />
                        </span>
                        <span className="tabular-nums">
                          {r.verified}/{CORE_VERIFY_FIELDS.length}
                        </span>
                      </span>
                    </td>
                    <td className={`${tdClass} text-steel`}>
                      {r.athlete?.public_profile ? "Public" : r.athlete?.league_listed ? "Listed" : "Not shown"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-3 text-xs text-steel">Key details: full name, date of birth, position and height.</p>
      </SectionCard>
    </>
  );
}
