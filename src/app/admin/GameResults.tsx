"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase-browser";
import SectionCard from "@/components/SectionCard";
import Button from "@/components/Button";
import StatusMessage, { type Msg } from "@/components/StatusMessage";
import { type Submission, describeReconcile, formatGameDate } from "@/lib/box-scores";

type Game = { id: string; home_team_id: string; away_team_id: string; game_date: string; status: string | null };
type Totals = { points: number; rebounds: number; assists: number };
type State = "official" | "disputed" | "reconciled" | "waiting";

const STATE_LABELS: Record<State, string> = {
  official: "Official",
  disputed: "Disputed: the two entries don't match",
  reconciled: "Reconciled: ready to make official",
  waiting: "Waiting for the other team",
};

const SUBMISSION_LABELS: Record<string, string> = {
  pending: "Pending",
  reconciled: "Reconciled",
  disputed: "Disputed",
  official: "Official",
};

function gameState(game: Game, entries: Submission[]): State {
  if (game.status === "official" || entries.some((e) => e.status === "official")) return "official";
  if (game.status === "disputed" || entries.some((e) => e.status === "disputed")) return "disputed";
  if (game.status === "reconciled" || (entries.length === 2 && entries.every((e) => e.status === "reconciled"))) {
    return "reconciled";
  }
  return "waiting";
}

export default function GameResults({
  games,
  teamName,
  onChanged,
}: {
  games: Game[];
  teamName: (id: string) => string;
  onChanged: () => Promise<void>;
}) {
  const [subs, setSubs] = useState<Submission[]>([]);
  const [totals, setTotals] = useState<Record<string, Totals>>({});
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState("");

  async function load() {
    const s = await supabase
      .from("box_score_submission")
      .select("id, game_id, team_id, status, team_score, opponent_score");
    if (s.error) {
      setMsg({ kind: "error", text: `Could not load game results: ${s.error.message}` });
      return;
    }
    const list = (s.data as Submission[]) ?? [];
    const t = list.length
      ? await supabase
          .from("player_game_stat")
          .select("submission_id, points, rebounds, assists")
          .in("submission_id", list.map((x) => x.id))
      : { data: [], error: null };
    if (t.error) setMsg({ kind: "error", text: `Could not load player numbers: ${t.error.message}` });

    const sums: Record<string, Totals> = {};
    for (const row of (t.data as ({ submission_id: string } & Totals)[] | null) ?? []) {
      const sum = (sums[row.submission_id] ??= { points: 0, rebounds: 0, assists: 0 });
      sum.points += row.points ?? 0;
      sum.rebounds += row.rebounds ?? 0;
      sum.assists += row.assists ?? 0;
    }
    setSubs(list);
    setTotals(sums);
  }

  // Reload whenever the list of games changes (for example after scheduling one)
  useEffect(() => {
    (async () => {
      await load();
    })();
  }, [games]);

  async function act(key: string, work: () => Promise<NonNullable<Msg>>) {
    setMsg(null);
    setBusy(key);
    try {
      const result = await work();
      await Promise.all([load(), onChanged()]);
      setMsg(result);
    } catch (err) {
      setMsg({ kind: "error", text: (err as Error).message });
    } finally {
      setBusy("");
    }
  }

  const makeOfficial = (g: Game) =>
    act(`official-${g.id}`, async () => {
      const { error } = await supabase.rpc("make_game_official", { p_game: g.id });
      if (error) throw new Error(error.message);
      return { kind: "success", text: "Saved. The game is now official." };
    });

  const recheck = (g: Game) =>
    act(`recheck-${g.id}`, async () => {
      const { data, error } = await supabase.rpc("reconcile_game", { p_game: g.id });
      if (error) throw new Error(error.message);
      return describeReconcile(data);
    });

  const withEntries = games.filter((g) => subs.some((s) => s.game_id === g.id));

  return (
    <SectionCard id="game-results" title="Game results">
      <p className="mb-4 text-sm text-steel">
        Each team enters its own scoresheet. A game can be made official once both entries match.
        Games without any entries are not shown here.
      </p>
      {msg && (
        <div className="mb-4">
          <StatusMessage msg={msg} />
        </div>
      )}

      {withEntries.length === 0 ? (
        <p className="text-steel">No results have been entered yet.</p>
      ) : (
        <ul className="flex flex-col gap-4">
          {withEntries.map((g) => {
            const entries = subs.filter((s) => s.game_id === g.id);
            const state = gameState(g, entries);
            return (
              <li key={g.id} className="flex flex-col gap-3 rounded-xl border border-line bg-raised p-4">
                <div>
                  <p className="font-semibold break-words">
                    {teamName(g.home_team_id)} vs {teamName(g.away_team_id)}
                  </p>
                  <p className="text-sm text-steel">{formatGameDate(g.game_date)}</p>
                  <p
                    className={`mt-1 text-sm font-semibold ${
                      state === "disputed" ? "text-ball-soft" : state === "official" ? "text-[#8EF0BE]" : "text-circuit-soft"
                    }`}
                  >
                    {STATE_LABELS[state]}
                  </p>
                </div>

                {/* Both teams' entries side by side */}
                <div className="grid grid-cols-2 gap-2">
                  {[g.home_team_id, g.away_team_id].map((teamId) => {
                    const entry = entries.find((e) => e.team_id === teamId);
                    const sum = entry ? totals[entry.id] : undefined;
                    return (
                      <dl key={teamId} className="flex min-w-0 flex-col gap-1 rounded-lg bg-court p-3 text-sm">
                        <dt className="sr-only">Team</dt>
                        <dd className="font-semibold break-words">{teamName(teamId)}</dd>
                        <dt className="sr-only">Entry</dt>
                        <dd className="text-steel">
                          {entry ? SUBMISSION_LABELS[entry.status ?? "pending"] ?? entry.status : "Not entered"}
                        </dd>
                        {entry && (
                          <>
                            <dt className="mt-1 text-steel">Score entered</dt>
                            <dd className="font-display text-xl font-extrabold">
                              {entry.team_score ?? "–"} – {entry.opponent_score ?? "–"}
                            </dd>
                            <dt className="text-steel">Player points</dt>
                            <dd>{sum?.points ?? 0}</dd>
                            {state === "disputed" && (
                              <>
                                <dt className="text-steel">Rebounds</dt>
                                <dd>{sum?.rebounds ?? 0}</dd>
                                <dt className="text-steel">Assists</dt>
                                <dd>{sum?.assists ?? 0}</dd>
                              </>
                            )}
                          </>
                        )}
                      </dl>
                    );
                  })}
                </div>

                {state === "reconciled" && (
                  <Button disabled={busy === `official-${g.id}`} onClick={() => makeOfficial(g)} className="w-full">
                    {busy === `official-${g.id}` ? "Saving…" : "Make official"}
                  </Button>
                )}
                {state === "disputed" && (
                  <Button
                    variant="secondary"
                    disabled={busy === `recheck-${g.id}`}
                    onClick={() => recheck(g)}
                    className="w-full"
                  >
                    {busy === `recheck-${g.id}` ? "Checking…" : "Re-check"}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </SectionCard>
  );
}
