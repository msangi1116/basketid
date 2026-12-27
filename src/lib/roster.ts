import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";

// Adding players to a team's roster. Shared by /team ("Add a player by code", "Add a new player") and
// the box score review screen ("Add to roster"), so both follow exactly the same rules.

export const jerseySchema = z
  .number("Jersey number must be a number")
  .int("Jersey number must be a whole number")
  .min(0, "Jersey number must be between 0 and 99")
  .max(99, "Jersey number must be between 0 and 99");

export const fullNameSchema = z.string().min(1, "Full name is required").max(100, "Full name can be at most 100 characters");

// The roster's duplicate error (same player, or same jersey number, twice in one team and season), in plain words
const DUPLICATE = "23505";
// A required column left empty (here: the database requires a jersey number)
const NOT_NULL = "23502";

export async function addRosterEntry(client: SupabaseClient, e: { teamId: string; seasonId: string; athleteId: string; jerseyNumber: number | null }) {
  const { error } = await client.from("roster_entry").insert({
    team_id: e.teamId,
    season_id: e.seasonId,
    athlete_id: e.athleteId,
    jersey_number: e.jerseyNumber,
  });
  if (error?.code === DUPLICATE) return "This player or jersey number is already on this team's roster for this season.";
  if (error?.code === NOT_NULL) return "The roster needs a jersey number for every player. Add this player on the Roster page with a free number.";
  return error?.message ?? null;
}

export type NewPlayer = {
  teamId: string;
  seasonId: string;
  // The signed-in manager (or administrator): recorded as the athlete's creator
  userId: string;
  facts: { full_name: string; playing_position: string | null; region: string | null; date_of_birth: string | null };
  jerseyNumber: number | null;
};

export type CreateResult = { ok: true; athleteId: string; warning?: string } | { ok: false; error: string };

// "Add a new player": a new athlete with no login, a private profile and this user as creator, put on the
// roster, with the details entered labelled Team-Verified. If the roster step fails, the new athlete is
// removed again so nothing is left half-done; if even that is refused, the message says so.
export async function createRosterPlayer(
  client: SupabaseClient,
  p: NewPlayer,
  newId: () => string = () => crypto.randomUUID()
): Promise<CreateResult> {
  // The id is made here so the roster entry can be added straight after,
  // even before the database lets this manager read the new athlete back.
  let athleteId: string;
  try {
    athleteId = newId();
  } catch {
    return { ok: false, error: "This browser can't create a new player here. Open the site over https and try again." };
  }

  const { error: athleteError } = await client.from("athlete").insert({
    id: athleteId,
    ...p.facts,
    user_id: null,
    created_by: p.userId,
    public_profile: false,
  });
  if (athleteError) return { ok: false, error: athleteError.message };

  const rosterError = await addRosterEntry(client, { teamId: p.teamId, seasonId: p.seasonId, athleteId, jerseyNumber: p.jerseyNumber });
  if (rosterError) {
    const { error: undoError } = await client.from("athlete").delete().eq("id", athleteId);
    return {
      ok: false,
      error: undoError
        ? `The player was created but not added to the roster: ${rosterError} (The new player could not be removed again; ask the administrator to delete it.)`
        : `The player was not added, and nothing was saved: ${rosterError}`,
    };
  }

  // Now on this team's roster, so the team may label these details as verified
  const rows = Object.entries(p.facts)
    .filter(([, v]) => v !== null && v !== "")
    .map(([field]) => ({ table_name: "athlete", record_id: athleteId, field_name: field, provenance: "team_verified", set_by: p.userId }));
  const { error: provError } = await client.from("field_provenance").insert(rows);
  if (provError) return { ok: true, athleteId, warning: `The player was added, but their details were not labelled Team-Verified: ${provError.message}` };
  return { ok: true, athleteId };
}

// ---------- adding from a box score sheet ----------

export type RosterPlayer = { athlete_id: string; full_name: string; jersey_number: number | null };

export type Plan = { ok: true; fullName: string; jerseyNumber: number | null; note: string | null } | { ok: false; error: string };

// What "Add to roster" will create for one sheet row. The jersey is left empty, with a note, when the
// sheet has none, it is not a number from 0 to 99, or another rostered player already wears it.
// Nobody already on the roster is ever changed.
export function planNewPlayer(row: { no: string; name: string }, roster: RosterPlayer[]): Plan {
  const name = fullNameSchema.safeParse(row.name.replace(/\s+/g, " ").trim());
  if (!name.success) return { ok: false, error: name.error.issues[0].message };

  const raw = row.no.trim();
  if (raw === "") return { ok: true, fullName: name.data, jerseyNumber: null, note: "No jersey number on the sheet, so the player is added without one." };
  const number = /^\d{1,2}$/.test(raw) ? jerseySchema.safeParse(Number(raw)) : null;
  if (!number?.success) return { ok: true, fullName: name.data, jerseyNumber: null, note: `"${raw}" is not a jersey number from 0 to 99, so the player is added without one.` };
  const holder = roster.find((p) => p.jersey_number === number.data);
  if (holder) {
    return {
      ok: true,
      fullName: name.data,
      jerseyNumber: null,
      note: `Jersey ${number.data} already belongs to ${holder.full_name}, so this player is added without a number. Nobody else is changed.`,
    };
  }
  return { ok: true, fullName: name.data, jerseyNumber: number.data, note: null };
}

// League setting for adding players from a box score upload (db/12, proposed). Until that fix is
// approved and run, the app behaves as "allowed".
export type RosterFromUpload = "off" | "allowed" | "needs_approval";
export const ROSTER_FROM_UPLOAD: RosterFromUpload = "allowed";

// Why "Add to roster" is not available right now, or null when it is
export function rosterAddBlocked(c: { setting: RosterFromUpload; gameLocked: boolean; newestSeason: boolean }): string | null {
  if (c.setting === "off") return "The league does not allow adding players from a box score. Use the Roster page.";
  if (c.gameLocked) return "This game's entry is locked (reconciled or official), so players can't be added from it.";
  if (!c.newestSeason) return "Players can only be added to the newest season's roster.";
  return null;
}
