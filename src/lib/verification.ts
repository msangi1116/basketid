import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { splitList } from "@/lib/profile-pdf";
import {
  EXTERNAL_STAT_COLUMNS,
  EXTERNAL_STATS_FIELD,
  SECTION_TITLE,
  TECHNICAL_EVALUATION_FIELD,
  externalStatsSummary,
  type ExternalStat,
} from "@/lib/external-stats";

// Profile type and verification requests (database fix 13).
// The database decides who may ask whom and what a verifier may label; this file only shapes the screens.

export type ProfileMode = "verified" | "pdf_only";

export const PROFILE_MODES: { value: ProfileMode; label: string; hint: string }[] = [
  {
    value: "verified",
    label: "Verified profile",
    hint: "Trust labels on your profile and PDF. Ask your team or a coach you choose to check your details.",
  },
  {
    value: "pdf_only",
    label: "PDF only",
    hint: "A clean downloadable profile with no trust labels and no verification requests.",
  },
];

// Details a player may ask a coach to check. Never the date of birth: a coach outside the
// player's team must not see it, and the database refuses it in a request.
export const REQUEST_FIELDS = [
  ["full_name", "Full name"],
  ["playing_position", "Main position"],
  ["height_cm", "Height"],
  ["wingspan_cm", "Wingspan"],
  ["weight_kg", "Weight"],
  ["dominant_hand", "Dominant hand"],
  ["region", "Region"],
  ["former_clubs", "Former clubs"],
  ["leagues", "Leagues"],
  // Fix 14: not athlete columns of the request query; see loadRequestExtras()
  [EXTERNAL_STATS_FIELD, SECTION_TITLE],
  [TECHNICAL_EVALUATION_FIELD, "Technical evaluation"],
] as const;

export type RequestField = (typeof REQUEST_FIELDS)[number][0];
const FIELD_NAMES = REQUEST_FIELDS.map(([f]) => f) as [RequestField, ...RequestField[]];
export const fieldLabel = (f: string) => REQUEST_FIELDS.find(([k]) => k === f)?.[1] ?? f;

// The athlete columns a verifier reads for a request (no date_of_birth). The fix 14 details are read
// separately by loadRequestExtras(), only when a request names them, so this query still works
// on a database without fix 14.
export const REQUEST_ATHLETE_COLUMNS =
  "id, full_name, playing_position, height_cm, wingspan_cm, weight_kg, dominant_hand, region, former_clubs, leagues, photo_path";

export const requestSchema = z.object({
  verifier_id: z.uuid("Choose who should check your details"),
  fields: z
    .array(z.enum(FIELD_NAMES))
    .min(1, "Tick at least one detail to check")
    .max(REQUEST_FIELDS.length),
  note: z
    .string()
    .trim()
    .max(300, "The note can be at most 300 characters")
    .transform((s) => s || null),
});

export type RequestStatus = "pending" | "completed" | "declined" | "cancelled";

export const STATUS_TEXT: Record<RequestStatus, string> = {
  pending: "Waiting",
  completed: "Checked",
  declined: "Declined",
  cancelled: "Cancelled",
};

export type Verifier = {
  user_id: string;
  full_name: string | null;
  role: string;
  teams: string | null;
  own_team: boolean;
};

export type VerificationRequest = {
  id: string;
  athlete_id: string;
  verifier_id: string;
  fields: string[];
  note: string | null;
  status: RequestStatus;
  created_at: string;
  decided_at: string | null;
};

export const REQUEST_COLUMNS = "id, athlete_id, verifier_id, fields, note, status, created_at, decided_at";

// "Coach Juma, Head coach at Dar City" style text for the picker. Own-team staff come first in the list.
export function verifierLabel(v: Verifier) {
  const name = v.full_name?.trim() || "Unnamed account";
  const where = v.role === "league_admin" ? "League official" : v.teams || "Team staff";
  return `${name} · ${where}${v.own_team ? " · your team" : ""}`;
}

// Group verifiers for the picker: the player's own team, other coaches, league officials
export function groupVerifiers(list: Verifier[]) {
  return {
    ownTeam: list.filter((v) => v.own_team),
    coaches: list.filter((v) => !v.own_team && v.role !== "league_admin"),
    officials: list.filter((v) => !v.own_team && v.role === "league_admin"),
  };
}

// Which label a verifier writes: staff of the player's own team keep the stronger Team-Verified label
// (allowed by the existing team rule); anyone else the player chose writes Coach-Verified.
export const labelForVerifier = (ownTeam: boolean) => (ownTeam ? "team_verified" : "coach_verified");

// True when the database has fix 13 (the column or function exists). Until then the screens hide
// the new controls instead of showing errors. Postgres "undefined column/function" codes and the
// API's "not found in schema cache" message both mean "not installed yet".
export function isMissingFeature(error: { code?: string; message?: string } | null | undefined) {
  if (!error) return false;
  return (
    error.code === "42703" ||
    error.code === "42883" ||
    error.code === "42P01" ||
    error.code === "PGRST202" ||
    error.code === "PGRST205" ||
    /schema cache|does not exist/i.test(error.message ?? "")
  );
}

// The player's profile type. 'verified' when fix 13 isn't installed, which is today's behaviour.
export async function fetchProfileMode(
  supabase: SupabaseClient,
  athleteId: string
): Promise<{ mode: ProfileMode; installed: boolean }> {
  const { data, error } = await supabase.from("athlete").select("profile_mode").eq("id", athleteId).maybeSingle();
  if (error) {
    if (isMissingFeature(error)) return { mode: "verified", installed: false };
    throw new Error(error.message);
  }
  const mode = (data as { profile_mode?: string } | null)?.profile_mode;
  return { mode: mode === "pdf_only" ? "pdf_only" : "verified", installed: true };
}

const POSITION_TEXT: Record<string, string> = {
  PG: "Point guard (PG)",
  SG: "Shooting guard (SG)",
  SF: "Small forward (SF)",
  PF: "Power forward (PF)",
  C: "Center (C)",
};
const HAND_TEXT: Record<string, string> = { right: "Right", left: "Left", both: "Both" };

// A requested detail as the verifier sees it, or null when the player left it empty
export function requestValueText(field: string, value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  switch (field) {
    case "playing_position":
      return POSITION_TEXT[String(value)] ?? String(value);
    case "height_cm":
    case "wingspan_cm":
      return `${value} cm`;
    case "weight_kg":
      return `${value} kg`;
    case "dominant_hand":
      return HAND_TEXT[String(value)] ?? String(value);
    case "former_clubs":
    case "leagues":
      return splitList(String(value)).join(", ") || null;
    default:
      return String(value);
  }
}

// Values of the fix 14 details a request names: the technical evaluation, and the outside stats as
// one line per season. A request can only name them once fix 14 is installed.
export async function loadRequestExtras(
  supabase: SupabaseClient,
  athleteId: string,
  fields: readonly string[]
): Promise<Record<string, string | null>> {
  const out: Record<string, string | null> = {};
  const jobs: Promise<void>[] = [];
  if (fields.includes(TECHNICAL_EVALUATION_FIELD)) {
    jobs.push(
      (async () => {
        const { data, error } = await supabase
          .from("athlete")
          .select(TECHNICAL_EVALUATION_FIELD)
          .eq("id", athleteId)
          .maybeSingle();
        if (error && !isMissingFeature(error)) throw new Error(error.message);
        out[TECHNICAL_EVALUATION_FIELD] =
          ((data as { technical_evaluation?: string | null } | null)?.technical_evaluation ?? "").trim() || null;
      })()
    );
  }
  if (fields.includes(EXTERNAL_STATS_FIELD)) {
    jobs.push(
      (async () => {
        const { data, error } = await supabase
          .from("external_stat")
          .select(EXTERNAL_STAT_COLUMNS)
          .eq("athlete_id", athleteId);
        if (error && !isMissingFeature(error)) throw new Error(error.message);
        out[EXTERNAL_STATS_FIELD] = externalStatsSummary((data as ExternalStat[] | null) ?? []);
      })()
    );
  }
  await Promise.all(jobs);
  return out;
}

// True when the database has fix 14 (the external_stat table). Until then the screens leave out the
// two fix 14 details, which the database would refuse in a request.
export async function hasFix14(supabase: SupabaseClient) {
  const { error } = await supabase.from("external_stat").select("id").limit(1);
  if (!error) return true;
  if (isMissingFeature(error)) return false;
  throw new Error(error.message);
}

export const FIX14_FIELDS: readonly string[] = [EXTERNAL_STATS_FIELD, TECHNICAL_EVALUATION_FIELD];
