"use client";

import { useEffect, useState } from "react";
import { z } from "zod";
import { supabase } from "@/lib/supabase-browser";
import SectionCard from "@/components/SectionCard";
import FormField from "@/components/FormField";
import Button from "@/components/Button";
import StatusMessage, { type Msg } from "@/components/StatusMessage";
import {
  type Submission,
  describeReconcile,
  formatGameDate,
  isLocked,
  teamGameStatus,
} from "@/lib/box-scores";

type Game = {
  id: string;
  home_team_id: string;
  away_team_id: string;
  game_date: string;
  status: string | null;
};
type RosterPlayer = { athlete_id: string; jersey_number: number | null; athlete: { full_name: string } | null };
// played = false means "Did not play": the numbers are kept at 0 and saved with played = false
type StatLine = { points: string; rebounds: string; assists: string; played: boolean };

const SUBMISSION_COLUMNS = "id, game_id, team_id, status, team_score, opponent_score";

const count = (label: string, max: number) =>
  z
    .number(`${label} must be a number`)
    .int(`${label} must be a whole number`)
    .min(0, `${label} can't be below 0`)
    .max(max, `${label} can be at most ${max}`);

const boxScoreSchema = z.object({
  team_score: count("Our final score", 300),
  opponent_score: count("Opponent's final score", 300),
  stats: z.array(
    z.object({
      athlete_id: z.string(),
      points: count("Points", 200),
      rebounds: count("Rebounds", 100),
      assists: count("Assists", 100),
      played: z.boolean(),
    })
  ),
});

const num = (s: string) => (s.trim() === "" ? NaN : Number(s));
const ZERO: StatLine = { points: "0", rebounds: "0", assists: "0", played: true };

export default function BoxScores({
  teamId,
  seasonId,
  userId,
  roster,
}: {
  teamId: string;
  seasonId: string;
  userId: string;
  roster: RosterPlayer[];
}) {
  const [games, setGames] = useState<Game[]>([]);
  const [teamNames, setTeamNames] = useState<Record<string, string>>({});
  const [subs, setSubs] = useState<Record<string, Submission>>({});
  const [loadMsg, setLoadMsg] = useState<Msg>(null);

  const [gameId, setGameId] = useState("");
  const [ourScore, setOurScore] = useState("");
  const [oppScore, setOppScore] = useState("");
  const [stats, setStats] = useState<Record<string, StatLine>>({});
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);

  async function load(team: string, season: string) {
    const g = await supabase
      .from("game")
      .select("id, home_team_id, away_team_id, game_date, status")
      .eq("season_id", season)
      .or(`home_team_id.eq.${team},away_team_id.eq.${team}`)
      .order("game_date");
    if (g.error) {
      setLoadMsg({ kind: "error", text: `Could not load games: ${g.error.message}` });
      return;
    }
    const list = (g.data as Game[]) ?? [];
    const ids = list.map((x) => x.id);
    const teamIds = [...new Set(list.flatMap((x) => [x.home_team_id, x.away_team_id]))];
    const [t, s] = await Promise.all([
      supabase.from("team").select("id, name").in("id", teamIds.length ? teamIds : [team]),
      supabase
        .from("box_score_submission")
        .select(SUBMISSION_COLUMNS)
        .eq("team_id", team)
        .in("game_id", ids.length ? ids : [""]),
    ]);
    const err = t.error ?? (ids.length ? s.error : null);
    setLoadMsg(err ? { kind: "error", text: `Could not load everything: ${err.message}` } : null);
    setGames(list);
    setTeamNames(Object.fromEntries(((t.data as { id: string; name: string }[] | null) ?? []).map((x) => [x.id, x.name])));
    setSubs(Object.fromEntries(((s.data as Submission[] | null) ?? []).map((x) => [x.game_id, x])));
  }

  useEffect(() => {
    (async () => {
      setGameId("");
      setMsg(null);
      await load(teamId, seasonId);
    })();
  }, [teamId, seasonId]);

  async function openGame(id: string, submission: Submission | undefined) {
    setGameId(id);
    setMsg(null);
    setOurScore(submission?.team_score?.toString() ?? "");
    setOppScore(submission?.opponent_score?.toString() ?? "");
    const lines: Record<string, StatLine> = Object.fromEntries(roster.map((r) => [r.athlete_id, { ...ZERO }]));
    if (submission) {
      const { data, error } = await supabase
        .from("player_game_stat")
        .select("athlete_id, points, rebounds, assists, played")
        .eq("submission_id", submission.id);
      if (error) setMsg({ kind: "error", text: `Could not load the saved player numbers: ${error.message}` });
      for (const row of (data as { athlete_id: string; points: number; rebounds: number; assists: number; played: boolean | null }[] | null) ?? []) {
        lines[row.athlete_id] = {
          points: String(row.points ?? 0),
          rebounds: String(row.rebounds ?? 0),
          assists: String(row.assists ?? 0),
          played: row.played !== false,
        };
      }
    }
    setStats(lines);
  }

  const game = games.find((g) => g.id === gameId);
  const own = game ? subs[game.id] : undefined;
  const locked = game ? isLocked(own, game.status) : false;
  const name = (id: string) => teamNames[id] ?? "Unknown team";
  const opponentOf = (g: Game) => (g.home_team_id === teamId ? g.away_team_id : g.home_team_id);

  const pointsTotal = roster.reduce((sum, r) => sum + (Number(stats[r.athlete_id]?.points) || 0), 0);
  const ourNumber = Number(ourScore);
  const totalDiffers = ourScore.trim() !== "" && Number.isFinite(ourNumber) && ourNumber !== pointsTotal;

  const setStat = (athleteId: string, key: "points" | "rebounds" | "assists", value: string) =>
    setStats((s) => ({ ...s, [athleteId]: { ...(s[athleteId] ?? ZERO), [key]: value } }));

  // Ticking "Did not play" resets the numbers to 0; unticking keeps the 0s ready to edit
  const setPlayed = (athleteId: string, played: boolean) =>
    setStats((s) => ({
      ...s,
      [athleteId]: played ? { ...(s[athleteId] ?? ZERO), played } : { ...ZERO, played },
    }));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!game || locked) return;
    setMsg(null);
    const p = boxScoreSchema.safeParse({
      team_score: num(ourScore),
      opponent_score: num(oppScore),
      stats: roster.map((r) => {
        const line = stats[r.athlete_id] ?? ZERO;
        return {
          athlete_id: r.athlete_id,
          points: num(line.points),
          rebounds: num(line.rebounds),
          assists: num(line.assists),
          played: line.played,
        };
      }),
    });
    if (!p.success) return setMsg({ kind: "error", text: p.error.issues[0].message });

    setBusy(true);
    try {
      // 1. This team's submission: update it if it exists, otherwise create it (status stays pending)
      let submissionId = own?.id;
      if (submissionId) {
        const { error } = await supabase
          .from("box_score_submission")
          .update({ team_score: p.data.team_score, opponent_score: p.data.opponent_score, submitted_by: userId })
          .eq("id", submissionId);
        if (error) throw new Error(error.message);
      } else {
        const { data, error } = await supabase
          .from("box_score_submission")
          .insert({
            game_id: game.id,
            team_id: teamId,
            team_score: p.data.team_score,
            opponent_score: p.data.opponent_score,
            submitted_by: userId,
          })
          .select("id")
          .single();
        if (error) throw new Error(error.message);
        submissionId = data.id as string;
      }

      // 2. Replace this submission's player lines, one per rostered player (zeros included)
      const { error: deleteError } = await supabase.from("player_game_stat").delete().eq("submission_id", submissionId);
      if (deleteError) throw new Error(`Your scores were saved, but the old player numbers could not be cleared: ${deleteError.message}`);
      if (p.data.stats.length) {
        const { error: insertError } = await supabase
          .from("player_game_stat")
          .insert(p.data.stats.map((s) => ({ ...s, submission_id: submissionId })));
        if (insertError) throw new Error(`Your scores were saved, but the player numbers were not: ${insertError.message}`);
      }

      // 3. Compare with the other team's entry
      const { data: answer, error: rpcError } = await supabase.rpc("reconcile_game", { p_game: game.id });
      if (rpcError) throw new Error(`Your entry was saved, but it could not be compared yet: ${rpcError.message}`);

      await load(teamId, seasonId);
      setMsg(describeReconcile(answer));
    } catch (err) {
      setMsg({ kind: "error", text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <SectionCard title="Box scores">
      <p className="mb-4 text-sm text-steel">
        Enter your scoresheet after each game. When both teams have entered theirs, BasketID compares them.
        Other team&apos;s entry: not visible to you.
      </p>
      {loadMsg && (
        <div className="mb-4">
          <StatusMessage msg={loadMsg} />
        </div>
      )}

      {games.length === 0 ? (
        <p className="text-steel">No games are scheduled for this team in this season yet.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {games.map((g) => {
            const sub = subs[g.id];
            const selected = g.id === gameId;
            return (
              <li key={g.id}>
                <button
                  type="button"
                  aria-pressed={selected}
                  onClick={() => openGame(g.id, sub)}
                  className={`flex min-h-12 w-full flex-col items-start gap-1 rounded-xl border-2 p-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit ${
                    selected ? "border-ball bg-raised" : "border-line bg-court"
                  }`}
                >
                  <span className="font-semibold break-words">
                    {name(g.home_team_id)} vs {name(g.away_team_id)}
                  </span>
                  <span className="text-sm text-steel">
                    {formatGameDate(g.game_date)} · {g.home_team_id === teamId ? "Home" : "Away"}
                  </span>
                  <span className="text-sm font-semibold text-circuit-soft">{teamGameStatus(sub, g.status)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {game && (
        <form onSubmit={save} className="mt-6 flex flex-col gap-4 border-t border-line pt-4">
          <h3 className="font-display text-[22px] font-bold uppercase tracking-wider break-words">
            vs {name(opponentOf(game))}
          </h3>
          {locked && (
            <p className="rounded-xl border border-line bg-raised p-3 text-sm text-steel">
              This entry is locked because the game is{" "}
              {game.status === "official" || own?.status === "official" ? "official" : "reconciled"}. Ask the
              administrator if something is wrong.
            </p>
          )}
          <fieldset disabled={locked || busy} className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <FormField
                label="Our final score"
                type="number"
                inputMode="numeric"
                min={0}
                max={300}
                hint={`Players' points add up to ${pointsTotal}.`}
                value={ourScore}
                onChange={(e) => setOurScore(e.target.value)}
                required
              />
              {totalDiffers && (
                <p role="status" className="rounded-xl border border-ball bg-surface px-3 py-2 text-sm text-ball-soft">
                  <span className="font-semibold">Check: </span>the players&apos; points add up to {pointsTotal}, but
                  the final score is {ourScore}.
                </p>
              )}
            </div>
            <FormField
              label="Opponent's final score"
              type="number"
              inputMode="numeric"
              min={0}
              max={300}
              value={oppScore}
              onChange={(e) => setOppScore(e.target.value)}
              required
            />

            {roster.length === 0 ? (
              <p className="text-steel">Add players to the roster before entering a box score.</p>
            ) : (
              roster.map((r) => {
                const line = stats[r.athlete_id] ?? ZERO;
                return (
                  <fieldset key={r.athlete_id} className="flex flex-col gap-2 rounded-xl bg-raised p-3">
                    <legend className="sr-only">{r.athlete?.full_name ?? "Player"}</legend>
                    <p aria-hidden className="font-semibold break-words">
                      <span className="mr-2 font-display text-xl font-extrabold text-ball">{r.jersey_number ?? "–"}</span>
                      {r.athlete?.full_name ?? "Hidden player"}
                    </p>
                    <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg px-1 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-circuit">
                      <input
                        type="checkbox"
                        checked={!line.played}
                        onChange={(e) => setPlayed(r.athlete_id, !e.target.checked)}
                        className="size-6 shrink-0 accent-ball"
                      />
                      <span className="text-sm font-semibold">Did not play</span>
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {(["points", "rebounds", "assists"] as const).map((key) => (
                        <FormField
                          key={key}
                          label={key[0].toUpperCase() + key.slice(1)}
                          type="number"
                          inputMode="numeric"
                          min={0}
                          disabled={!line.played}
                          className="disabled:opacity-50"
                          value={line[key]}
                          onChange={(e) => setStat(r.athlete_id, key, e.target.value)}
                          required
                        />
                      ))}
                    </div>
                  </fieldset>
                );
              })
            )}

            {!locked && (
              <Button type="submit" disabled={busy || roster.length === 0} className="w-full">
                {busy ? "Saving…" : "Save and compare"}
              </Button>
            )}
          </fieldset>
          {msg && <StatusMessage msg={msg} />}
        </form>
      )}
    </SectionCard>
  );
}
