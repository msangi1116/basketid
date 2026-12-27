"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase-browser";
import Button from "@/components/Button";
import StatusMessage, { type Msg } from "@/components/StatusMessage";
import { nearMatches, type Candidate, type NearMatch, type RosterOption } from "@/lib/boxscore-match";
import { addRosterEntry, createRosterPlayer, planNewPlayer } from "@/lib/roster";
import type { EditRow } from "@/lib/boxscore-checks";

// Players on the sheet who are not on the roster yet. For each: "Did you mean ...?" when a rostered or
// earlier player has a close name, and "Add to roster", which creates the player exactly like
// "Add a new player" on /team (no login, private profile, details labelled Team-Verified).
// Only our team's rows reach this panel, and only the newest season's roster is used.

type Props = {
  rows: EditRow[];
  roster: RosterOption[];
  earlier: Candidate[];
  teamId: string;
  seasonId: string;
  userId: string;
  // Why adding is not allowed right now (locked game, league setting), or null
  blocked: string | null;
  reloadRoster: () => Promise<void>;
  onMatch: (index: number, athleteId: string) => void;
};

const jerseyText = (n: number | null) => (n === null ? "no number" : `#${n}`);

export default function RosterAdd({ rows, roster, earlier, teamId, seasonId, userId, blocked, reloadRoster, onMatch }: Props) {
  const [msgs, setMsgs] = useState<Record<number, Msg>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [ticks, setTicks] = useState<Record<number, boolean>>({});

  const unmatched = rows.flatMap((r, i) => (r.athleteId ? [] : [{ row: r, index: i }]));
  if (unmatched.length === 0) return null;

  const used = new Set(rows.map((r) => r.athleteId).filter(Boolean) as string[]);
  const candidates: Candidate[] = [...roster.map((p) => ({ ...p, source: "roster" as const })), ...earlier];
  const suggestionsFor = (row: EditRow) => nearMatches(row.name, candidates, used);
  const say = (index: number, msg: Msg) => setMsgs((m) => ({ ...m, [index]: msg }));

  // "Did you mean X?": match to X instead of creating anyone. A player from an earlier season is put on
  // this season's roster (the same jersey rules as a new player); nothing new is created.
  async function matchSuggestion(index: number, c: NearMatch) {
    if (blocked) return;
    if (c.source === "roster") {
      onMatch(index, c.athlete_id);
      return;
    }
    setBusy(`use-${index}`);
    const plan = planNewPlayer(rows[index], roster);
    const error = await addRosterEntry(supabase, { teamId, seasonId, athleteId: c.athlete_id, jerseyNumber: plan.ok ? plan.jerseyNumber : null });
    setBusy(null);
    if (error) return say(index, { kind: "error", text: `${c.full_name} was not added: ${error}` });
    await reloadRoster();
    onMatch(index, c.athlete_id);
  }

  // Creates one player. `alsoTaken` holds players added earlier in the same "Add all" run, so their
  // jersey numbers and names count too. Returns the new athlete's id, or null when nothing was created.
  async function addOne(index: number, alsoTaken: { athlete_id: string; full_name: string; jersey_number: number | null }[] = []) {
    const row = rows[index];
    if (blocked || row.athleteId) return null;
    const taken = [...roster, ...alsoTaken];
    const justAdded = nearMatches(row.name, alsoTaken.map((p) => ({ ...p, source: "roster" as const })));
    if (justAdded.length) {
      say(index, { kind: "warning", text: `Not added: the name is close to ${justAdded[0].full_name}, added just now. Choose that player in the table if it is the same person.` });
      return null;
    }
    const plan = planNewPlayer(row, taken);
    if (!plan.ok) {
      say(index, { kind: "error", text: plan.error });
      return null;
    }
    const result = await createRosterPlayer(supabase, {
      teamId,
      seasonId,
      userId,
      facts: { full_name: plan.fullName, playing_position: null, region: null, date_of_birth: null },
      jerseyNumber: plan.jerseyNumber,
    });
    if (!result.ok) {
      say(index, { kind: "error", text: result.error });
      return null;
    }
    const extra = [plan.note, result.warning].filter(Boolean).join(" ");
    say(index, { kind: extra ? "warning" : "success", text: `Added ${plan.fullName} (${jerseyText(plan.jerseyNumber)}) to the roster.${extra ? ` ${extra}` : ""}` });
    onMatch(index, result.athleteId);
    return { athlete_id: result.athleteId, full_name: plan.fullName, jersey_number: plan.jerseyNumber };
  }

  async function addSingle(index: number) {
    setBusy(`add-${index}`);
    const added = await addOne(index);
    if (added) await reloadRoster();
    setBusy(null);
  }

  // "Add all unmatched players": first a list to approve; rows with a close name start unticked
  function openConfirm() {
    setTicks(Object.fromEntries(unmatched.map(({ row, index }) => [index, suggestionsFor(row).length === 0 && planNewPlayer(row, roster).ok])));
    setConfirming(true);
  }

  async function addTicked() {
    setBusy("all");
    const added: { athlete_id: string; full_name: string; jersey_number: number | null }[] = [];
    for (const { index } of unmatched) {
      if (!ticks[index]) continue;
      const p = await addOne(index, added);
      if (p) added.push(p);
    }
    if (added.length) await reloadRoster();
    setConfirming(false);
    setBusy(null);
  }

  const tickedCount = unmatched.filter(({ index }) => ticks[index]).length;

  return (
    <section aria-labelledby="unmatched-title" className="rounded-2xl border-2 border-ball bg-surface p-4">
      <h2 id="unmatched-title" className="font-display text-[22px] uppercase tracking-wider text-heading">
        Not on your roster: {unmatched.length}
      </h2>
      <p className="mb-3 text-sm text-steel">
        Each row needs a roster player before you can submit. Choose one in the table, use a suggestion, or add the player. New players
        get no login, a private profile and Team-Verified details, the same as &quot;Add a new player&quot; on the Roster page.
      </p>
      {blocked && <StatusMessage msg={{ kind: "warning", text: blocked }} />}

      <ul className="flex flex-col gap-3">
        {unmatched.map(({ row, index }) => {
          const plan = planNewPlayer(row, roster);
          const suggestions = suggestionsFor(row);
          return (
            <li key={index} className="flex flex-col gap-2 rounded-xl bg-raised p-3 text-sm">
              <div className="flex flex-wrap items-center gap-3">
                {confirming && (
                  <label className="flex min-h-12 items-center gap-2 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-circuit">
                    <input
                      type="checkbox"
                      checked={!!ticks[index]}
                      disabled={!plan.ok || !!busy}
                      onChange={(e) => setTicks((t) => ({ ...t, [index]: e.target.checked }))}
                      className="size-6 accent-ball"
                    />
                    <span className="sr-only">Add {row.name || `row ${index + 1}`}</span>
                  </label>
                )}
                <span className="font-semibold break-words">
                  {row.name || `Row ${index + 1}`} <span className="text-steel">· {plan.ok ? jerseyText(plan.jerseyNumber) : "can't be added"}</span>
                </span>
                {!confirming && (
                  <Button size="sm" variant="secondary" disabled={!!blocked || !!busy || !plan.ok} onClick={() => addSingle(index)} className="ml-auto">
                    {busy === `add-${index}` ? "Adding…" : "Add to roster"}
                  </Button>
                )}
              </div>
              {plan.ok && plan.note && <p className="text-steel">{plan.note}</p>}
              {!plan.ok && <p className="text-steel">{plan.error}</p>}
              {suggestions.map((c) => (
                <div key={c.athlete_id} className="flex flex-wrap items-center gap-2">
                  <span>
                    Did you mean <span className="font-semibold">{c.full_name}</span> ({jerseyText(c.jersey_number)},{" "}
                    {c.source === "roster" ? "on this roster" : "played for the team before"})?
                  </span>
                  <Button size="sm" variant="secondary" disabled={!!blocked || !!busy} onClick={() => matchSuggestion(index, c)}>
                    {busy === `use-${index}` ? "Matching…" : `Use ${c.full_name}`}
                  </Button>
                </div>
              ))}
              {msgs[index] && <StatusMessage msg={msgs[index]} />}
            </li>
          );
        })}
      </ul>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row">
        {!confirming ? (
          <Button variant="secondary" disabled={!!blocked || !!busy} onClick={openConfirm}>
            Add all unmatched players
          </Button>
        ) : (
          <>
            <Button disabled={!!busy || tickedCount === 0} onClick={addTicked}>
              {busy === "all" ? "Adding…" : `Add ${tickedCount} ticked ${tickedCount === 1 ? "player" : "players"}`}
            </Button>
            <Button variant="secondary" disabled={!!busy} onClick={() => setConfirming(false)}>
              Cancel
            </Button>
          </>
        )}
      </div>
      {confirming && (
        <p className="mt-2 text-sm text-steel">Untick anyone who is already on your roster under another name. Rows with a close name start unticked.</p>
      )}
    </section>
  );
}
