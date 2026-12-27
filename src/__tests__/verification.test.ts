import {
  REQUEST_FIELDS,
  groupVerifiers,
  isMissingFeature,
  labelForVerifier,
  requestSchema,
  requestValueText,
  verifierLabel,
  type Verifier,
} from "@/lib/verification";
import { PROVENANCE_KINDS } from "@/components/ProvenanceChip";
import { toKind, latestLabels } from "@/lib/public-athlete";
import { verifiedAthletes } from "@/lib/player-search";

const V = (over: Partial<Verifier>): Verifier => ({
  user_id: "00000000-0000-4000-8000-000000000001",
  full_name: "Coach Juma",
  role: "team_manager",
  teams: "Dar City (Head coach)",
  own_team: false,
  ...over,
});

describe("verification requests", () => {
  test("a request can never ask for the date of birth", () => {
    expect(REQUEST_FIELDS.map(([f]) => f)).not.toContain("date_of_birth");
    const p = requestSchema.safeParse({ verifier_id: V({}).user_id, fields: ["date_of_birth"], note: "" });
    expect(p.success).toBe(false);
  });

  test("needs a verifier and at least one detail; empty note becomes null", () => {
    expect(requestSchema.safeParse({ verifier_id: "", fields: ["height_cm"], note: "" }).success).toBe(false);
    expect(requestSchema.safeParse({ verifier_id: V({}).user_id, fields: [], note: "" }).success).toBe(false);
    const ok = requestSchema.parse({ verifier_id: V({}).user_id, fields: ["height_cm", "region"], note: "   " });
    expect(ok.note).toBeNull();
  });

  test("note is limited to 300 characters", () => {
    const p = requestSchema.safeParse({ verifier_id: V({}).user_id, fields: ["region"], note: "x".repeat(301) });
    expect(p.success).toBe(false);
  });

  test("own-team staff give Team-Verified, anyone else Coach-Verified", () => {
    expect(labelForVerifier(true)).toBe("team_verified");
    expect(labelForVerifier(false)).toBe("coach_verified");
  });

  test("picker groups: own team, other coaches, league officials", () => {
    const g = groupVerifiers([
      V({ user_id: "a", own_team: true }),
      V({ user_id: "b" }),
      V({ user_id: "c", role: "league_admin", teams: null }),
    ]);
    expect(g.ownTeam.map((v) => v.user_id)).toEqual(["a"]);
    expect(g.coaches.map((v) => v.user_id)).toEqual(["b"]);
    expect(g.officials.map((v) => v.user_id)).toEqual(["c"]);
  });

  test("picker text names the person and where they coach", () => {
    expect(verifierLabel(V({ own_team: true }))).toBe("Coach Juma · Dar City (Head coach) · your team");
    expect(verifierLabel(V({ role: "league_admin", teams: null, full_name: null }))).toBe("Unnamed account · League official");
  });

  test("values are shown the way a coach reads them", () => {
    expect(requestValueText("height_cm", 196)).toBe("196 cm");
    expect(requestValueText("playing_position", "PG")).toBe("Point guard (PG)");
    expect(requestValueText("dominant_hand", "right")).toBe("Right");
    expect(requestValueText("region", "")).toBeNull();
    expect(requestValueText("former_clubs", "Remesha ,Urunani ,Navarro college")).toBe("Remesha, Urunani, Navarro college");
    expect(requestValueText("weight_kg", null)).toBeNull();
  });

  test("a database without fix 13 is recognised, other errors are not", () => {
    expect(isMissingFeature({ code: "42703", message: 'column athlete.profile_mode does not exist' })).toBe(true);
    expect(isMissingFeature({ code: "PGRST202", message: "Could not find the function public.list_verifiers" })).toBe(true);
    expect(isMissingFeature({ code: "42501", message: "permission denied for table athlete" })).toBe(false);
    expect(isMissingFeature(null)).toBe(false);
  });
});

describe("Coach-Verified label", () => {
  test("is a known label and is read back as itself", () => {
    expect(PROVENANCE_KINDS).toContain("coach_verified");
    expect(toKind("coach_verified")).toBe("coach_verified");
    expect(toKind("made_up")).toBe("player_provided");
  });

  test("the newest label wins, so a later change resets Coach-Verified", () => {
    const label = latestLabels([
      { field_name: "height_cm", provenance: "player_provided" },
      { field_name: "height_cm", provenance: "coach_verified" },
    ]);
    expect(label("height_cm")).toBe("player_provided");
  });

  test("counts as verified in the players search", () => {
    const ids = verifiedAthletes([
      { record_id: "a", field_name: "height_cm", provenance: "coach_verified" },
      { record_id: "b", field_name: "height_cm", provenance: "player_provided" },
    ]);
    expect([...ids]).toEqual(["a"]);
  });
});
