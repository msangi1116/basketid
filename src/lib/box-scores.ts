import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Msg } from "@/components/StatusMessage";

// One team's entry for one game (box_score_submission)
export type Submission = {
  id: string;
  game_id: string;
  team_id: string;
  status: string | null;
  team_score: number | null;
  opponent_score: number | null;
};

// Status line a team manager sees for a game. A team can only read its own submission,
// so the other team's state comes from the result of reconcile_game (stored on our submission).
export function teamGameStatus(own: Submission | undefined, gameStatus: string | null) {
  if (gameStatus === "official" || own?.status === "official") return "Official";
  if (!own) return "Waiting for your entry";
  if (own.status === "reconciled") return "Reconciled (waiting for the administrator)";
  if (own.status === "disputed") return "Disputed: check both entries";
  return "Waiting for the other team";
}

export const isLocked = (own: Submission | undefined, gameStatus: string | null) =>
  gameStatus === "official" || own?.status === "reconciled" || own?.status === "official";

// Turns the answer from supabase.rpc("reconcile_game") into plain words
export function describeReconcile(data: unknown): NonNullable<Msg> {
  const raw =
    typeof data === "string"
      ? data
      : data && typeof data === "object"
        ? String((data as Record<string, unknown>).status ?? (data as Record<string, unknown>).result ?? JSON.stringify(data))
        : String(data ?? "");
  const answer = raw.toLowerCase();

  if (answer.includes("reconcil")) {
    return {
      kind: "success",
      text: "Saved. Both teams' numbers match, so the game is reconciled. It now waits for the administrator to make it official.",
    };
  }
  if (answer.includes("disput")) {
    return {
      kind: "warning",
      text: "Saved, but the two teams' numbers don't match, so the game is disputed. Check your entry against your scoresheet and correct it, or ask the administrator.",
    };
  }
  if (answer.includes("wait") || answer.includes("pending")) {
    return {
      kind: "success",
      text: "Saved. The other team has not submitted yet, so there is nothing to compare. The result will be checked when they do.",
    };
  }
  return { kind: "success", text: raw ? `Saved. The database answered: ${raw}` : "Saved." };
}

export function formatGameDate(d: string) {
  const date = new Date(d.length === 10 ? `${d}T00:00:00` : d);
  return Number.isNaN(date.getTime())
    ? d
    : date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

// ---------- box score entry ----------

const count = (label: string, max: number) =>
  z
    .number(`${label} must be a number`)
    .int(`${label} must be a whole number`)
    .min(0, `${label} can't be below 0`)
    .max(max, `${label} can be at most ${max}`);

// Checked before a team's box score is saved
export const boxScoreSchema = z.object({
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

// ---------- saving: the blind-entry flow shared by the hand form and the PDF upload ----------

export type SaveBoxScore = {
  gameId: string;
  teamId: string;
  userId: string;
  // This team's existing submission for the game, if there is one
  existingId: string | undefined;
  teamScore: number;
  opponentScore: number;
  // One line per rostered player (with athlete_id); extra columns are passed through as they are
  lines: ({ athlete_id: string } & Record<string, unknown>)[];
  // Runs after the lines are saved and before reconcile_game, while the entry can still be edited
  beforeReconcile?: (submissionId: string) => Promise<void>;
};

// 1. This team's submission: update it if it exists, otherwise create it (status stays pending).
// 2. Replace its player lines. 3. Compare with the other team's entry through reconcile_game.
// Returns reconcile_game's answer, for describeReconcile.
export async function saveTeamBoxScore(client: SupabaseClient, s: SaveBoxScore) {
  let submissionId = s.existingId;
  if (submissionId) {
    const { error } = await client
      .from("box_score_submission")
      .update({ team_score: s.teamScore, opponent_score: s.opponentScore, submitted_by: s.userId })
      .eq("id", submissionId);
    if (error) throw new Error(error.message);
  } else {
    const { data, error } = await client
      .from("box_score_submission")
      .insert({ game_id: s.gameId, team_id: s.teamId, team_score: s.teamScore, opponent_score: s.opponentScore, submitted_by: s.userId })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    submissionId = data.id as string;
  }

  const { error: deleteError } = await client.from("player_game_stat").delete().eq("submission_id", submissionId);
  if (deleteError) throw new Error(`Your scores were saved, but the old player numbers could not be cleared: ${deleteError.message}`);
  if (s.lines.length) {
    const { error: insertError } = await client.from("player_game_stat").insert(s.lines.map((l) => ({ ...l, submission_id: submissionId })));
    if (insertError) throw new Error(`Your scores were saved, but the player numbers were not: ${insertError.message}`);
  }

  if (s.beforeReconcile) await s.beforeReconcile(submissionId!);

  const { data: answer, error: rpcError } = await client.rpc("reconcile_game", { p_game: s.gameId });
  if (rpcError) throw new Error(`Your entry was saved, but it could not be compared yet: ${rpcError.message}`);
  return answer as unknown;
}

// Sum of the players' points as typed in the form (empty or invalid boxes count as 0)
export const pointsTotal = (points: string[]) => points.reduce((sum, p) => sum + (Number(p) || 0), 0);

// True when a final score has been typed and it differs from the players' points.
// The form shows this as a "Check:" warning; it does not stop saving.
export function pointsMismatch(ourScore: string, total: number) {
  const ours = Number(ourScore);
  return ourScore.trim() !== "" && Number.isFinite(ours) && ours !== total;
}
