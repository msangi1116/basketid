import type { SupabaseClient } from "@supabase/supabase-js";
import { editDistance, nearMatches, type Candidate } from "@/lib/boxscore-match";
import { addRosterEntry, createRosterPlayer, planNewPlayer, rosterAddBlocked, ROSTER_FROM_UPLOAD } from "@/lib/roster";
import { assignRow, fromEditRow, runChecks, toEditRow } from "@/lib/boxscore-checks";
import { sheetToDraft } from "@/lib/boxscore-sheet";
import { PAGE_2 } from "./fixtures/veins-sample-sheets";

// ---------- a fake Supabase client that records writes and can fail on purpose ----------

type Fail = { athlete?: string; roster?: string; rosterCode?: string; undo?: string; provenance?: string };

function fakeDb(fail: Fail = {}) {
  const writes: { table: string; op: string; payload?: unknown; id?: unknown }[] = [];
  const err = (message?: string, code?: string) => (message || code ? { message: message ?? "failed", code } : null);
  const client = {
    from: (table: string) => ({
      insert: async (payload: unknown) => {
        writes.push({ table, op: "insert", payload });
        if (table === "athlete") return { error: err(fail.athlete) };
        if (table === "roster_entry") return { error: err(fail.roster, fail.rosterCode) };
        if (table === "field_provenance") return { error: err(fail.provenance) };
        return { error: null };
      },
      delete: () => ({
        eq: async (_col: string, id: unknown) => {
          writes.push({ table, op: "delete", id });
          return { error: err(fail.undo) };
        },
      }),
    }),
  };
  return { client: client as unknown as SupabaseClient, writes };
}

const base = {
  teamId: "team-1",
  seasonId: "season-new",
  userId: "manager-1",
  facts: { full_name: "SAM AGUTU", playing_position: null, region: null, date_of_birth: null },
};
const fixedId = () => "athlete-new";

// ---------- near matches ----------

const cand = (name: string, id = name, source: Candidate["source"] = "roster", jersey: number | null = null): Candidate => ({
  athlete_id: id,
  full_name: name,
  jersey_number: jersey,
  source,
});

describe("near matches before creating a player", () => {
  test("SAM AGUTU on the sheet finds Sam Gutu on the roster (one letter)", () => {
    const m = nearMatches("SAM AGUTU", [cand("Sam Gutu", "sam", "roster", 77), cand("Saidi Habibu")]);
    expect(m.map((x) => [x.full_name, x.difference])).toEqual([["Sam Gutu", 1]]);
  });

  test("case, extra spaces, accents and word order don't count", () => {
    expect(nearMatches("  sam   gutu ", [cand("SAM GUTU")])[0].difference).toBe(0);
    expect(nearMatches("Gutu, Sam", [cand("Sam Gutu")])[0].difference).toBe(0);
    expect(nearMatches("Néema Said", [cand("NEEMA SAID")])[0].difference).toBe(0);
  });

  test("up to two letters for longer names, one for shorter, none for very short", () => {
    expect(nearMatches("KENETH MOLEL", [cand("Kenneth Mollel")])).toHaveLength(1); // 2 letters
    expect(nearMatches("KENTH MOLE", [cand("Kenneth Mollel")])).toHaveLength(0); // 4 letters
    expect(nearMatches("BRYAN", [cand("Brian")])).toHaveLength(1); // 5 letters, 1 different
    expect(nearMatches("BRYEN", [cand("Brian")])).toHaveLength(0); // 5 letters, 2 different
    expect(nearMatches("ALI", [cand("ALLY")])).toHaveLength(0); // too short to guess
  });

  test("players already matched to another row are not suggested again; this roster comes before earlier seasons", () => {
    const list = [cand("Sam Gutu", "earlier-sam", "earlier"), cand("Sam Gutu", "roster-sam", "roster")];
    expect(nearMatches("SAM AGUTU", list).map((x) => x.athlete_id)).toEqual(["roster-sam", "earlier-sam"]);
    expect(nearMatches("SAM AGUTU", list, new Set(["roster-sam"])).map((x) => x.athlete_id)).toEqual(["earlier-sam"]);
  });

  test("edit distance", () => {
    expect(editDistance("gutu", "agutu")).toBe(1);
    expect(editDistance("kitten", "sitting")).toBe(3);
    expect(editDistance("", "abc")).toBe(3);
  });
});

// ---------- what will be created: jersey conflicts ----------

describe("planning a new player from a sheet row", () => {
  const roster = [{ athlete_id: "a", full_name: "Alex Bwana", jersey_number: 2 }];

  test("a free jersey number is used", () => {
    expect(planNewPlayer({ no: "8", name: " ENGLIBERT   MACHUMU " }, roster)).toEqual({ ok: true, fullName: "ENGLIBERT MACHUMU", jerseyNumber: 8, note: null });
  });

  test("a number another rostered player wears is left empty, with a note, and nobody is changed", () => {
    const plan = planNewPlayer({ no: "2", name: "JORDAN PAMBA" }, roster);
    expect(plan).toMatchObject({ ok: true, jerseyNumber: null });
    expect(plan.ok && plan.note).toContain("Jersey 2 already belongs to Alex Bwana");
    expect(roster).toEqual([{ athlete_id: "a", full_name: "Alex Bwana", jersey_number: 2 }]);
  });

  test("no number on the sheet, or something that isn't 0 to 99: added without one", () => {
    expect(planNewPlayer({ no: "", name: "FOYIUS NGAIZA" }, roster)).toMatchObject({ ok: true, jerseyNumber: null });
    expect(planNewPlayer({ no: "1a", name: "X Y" }, roster)).toMatchObject({ ok: true, jerseyNumber: null });
    expect(planNewPlayer({ no: "100", name: "X Y" }, roster)).toMatchObject({ ok: true, jerseyNumber: null });
  });

  test("a row without a name can't be added", () => {
    expect(planNewPlayer({ no: "9", name: "   " }, roster)).toEqual({ ok: false, error: "Full name is required" });
  });
});

// ---------- the shared create function (the same one /team uses) ----------

describe("createRosterPlayer", () => {
  test("creates a private athlete with no login, records the creator, adds them to the roster and labels the details Team-Verified", async () => {
    const { client, writes } = fakeDb();
    const result = await createRosterPlayer(client, { ...base, facts: { ...base.facts, region: "Dar es Salaam" }, jerseyNumber: 77 }, fixedId);
    expect(result).toEqual({ ok: true, athleteId: "athlete-new" });
    expect(writes[0]).toEqual({
      table: "athlete",
      op: "insert",
      payload: { id: "athlete-new", full_name: "SAM AGUTU", playing_position: null, region: "Dar es Salaam", date_of_birth: null, user_id: null, created_by: "manager-1", public_profile: false },
    });
    expect(writes[1]).toEqual({
      table: "roster_entry",
      op: "insert",
      payload: { team_id: "team-1", season_id: "season-new", athlete_id: "athlete-new", jersey_number: 77 },
    });
    // Only the details that were filled in get a label
    expect(writes[2]).toEqual({
      table: "field_provenance",
      op: "insert",
      payload: [
        { table_name: "athlete", record_id: "athlete-new", field_name: "full_name", provenance: "team_verified", set_by: "manager-1" },
        { table_name: "athlete", record_id: "athlete-new", field_name: "region", provenance: "team_verified", set_by: "manager-1" },
      ],
    });
  });

  test("a player added without a jersey number gets an empty one on the roster", async () => {
    const { client, writes } = fakeDb();
    await createRosterPlayer(client, { ...base, jerseyNumber: null }, fixedId);
    expect(writes[1].payload).toMatchObject({ jersey_number: null });
  });

  test("if creating the athlete fails, nothing else is written", async () => {
    const { client, writes } = fakeDb({ athlete: "permission denied" });
    expect(await createRosterPlayer(client, { ...base, jerseyNumber: 7 }, fixedId)).toEqual({ ok: false, error: "permission denied" });
    expect(writes).toHaveLength(1);
  });

  test("if the roster step fails, the new athlete is removed again: nothing is left behind", async () => {
    const { client, writes } = fakeDb({ rosterCode: "23505" });
    const result = await createRosterPlayer(client, { ...base, jerseyNumber: 7 }, fixedId);
    expect(result).toEqual({
      ok: false,
      error: "The player was not added, and nothing was saved: This player or jersey number is already on this team's roster for this season.",
    });
    expect(writes.map((w) => `${w.op} ${w.table}`)).toEqual(["insert athlete", "insert roster_entry", "delete athlete"]);
    expect(writes[2].id).toBe("athlete-new");
  });

  test("if removing it again is refused too, the message says so", async () => {
    const { client } = fakeDb({ roster: "network", undo: "permission denied" });
    const result = await createRosterPlayer(client, { ...base, jerseyNumber: 7 }, fixedId);
    expect(!result.ok && result.error).toContain("could not be removed again");
  });

  test("a database that requires a jersey number gives a plain message", async () => {
    const { client } = fakeDb({ rosterCode: "23502" });
    const result = await createRosterPlayer(client, { ...base, jerseyNumber: null }, fixedId);
    expect(!result.ok && result.error).toContain("needs a jersey number");
  });

  test("labels failing after the player was added: added, with a warning", async () => {
    const { client } = fakeDb({ provenance: "denied" });
    expect(await createRosterPlayer(client, { ...base, jerseyNumber: 7 }, fixedId)).toEqual({
      ok: true,
      athleteId: "athlete-new",
      warning: "The player was added, but their details were not labelled Team-Verified: denied",
    });
  });

  test("a browser that can't make ids writes nothing", async () => {
    const { client, writes } = fakeDb();
    const result = await createRosterPlayer(client, { ...base, jerseyNumber: 7 }, () => {
      throw new TypeError("crypto.randomUUID is not a function");
    });
    expect(result.ok).toBe(false);
    expect(writes).toHaveLength(0);
  });

  test("an earlier player is put on the roster without creating anyone", async () => {
    const { client, writes } = fakeDb();
    expect(await addRosterEntry(client, { teamId: "team-1", seasonId: "season-new", athleteId: "old-player", jerseyNumber: 77 })).toBeNull();
    expect(writes.map((w) => `${w.op} ${w.table}`)).toEqual(["insert roster_entry"]);
  });
});

// ---------- when adding is allowed ----------

describe("when players can be added from a box score", () => {
  test("until db/12 is approved, the setting behaves as 'allowed'", () => {
    expect(ROSTER_FROM_UPLOAD).toBe("allowed");
    expect(rosterAddBlocked({ setting: "allowed", gameLocked: false, newestSeason: true })).toBeNull();
  });
  test("never for a locked game, outside the newest season, or when the league turns it off", () => {
    expect(rosterAddBlocked({ setting: "allowed", gameLocked: true, newestSeason: true })).toContain("locked");
    expect(rosterAddBlocked({ setting: "allowed", gameLocked: false, newestSeason: false })).toContain("newest season");
    expect(rosterAddBlocked({ setting: "off", gameLocked: false, newestSeason: true })).toContain("does not allow");
  });
});

// ---------- the review checks update after adding ----------

describe("review checks after a player is added", () => {
  test("an unmatched row blocks Submit; once added and matched, every check passes", () => {
    const veins = sheetToDraft(PAGE_2).teams[1];
    let rows = veins.rows.map((r, i) => toEditRow(r, i === 11 ? null : `p${i}`)); // SAM AGUTU not on the roster
    const failing = () => runChecks(rows.map(fromEditRow), 67, 40).filter((c) => !c.pass).map((c) => c.id);
    expect(failing()).toEqual(["assigned"]);
    rows = assignRow(rows, 11, "athlete-new");
    expect(failing()).toEqual([]);
    expect(rows[11].athleteId).toBe("athlete-new");
    expect(rows[0].athleteId).toBe("p0");
  });
});
