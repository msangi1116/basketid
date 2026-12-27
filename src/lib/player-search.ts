import { z } from "zod";
import type { ProvenanceRow } from "@/lib/public-athlete";

// Filters for the public /players search. Every value comes from the address bar, so each one is
// checked on its own: a bad value is dropped (as if it was not set) instead of breaking the page.

export const POSITIONS = ["PG", "SG", "SF", "PF", "C"] as const;
// The groups athlete_age_group() returns. The date of birth itself never leaves the database.
export const AGE_GROUPS = ["U12", "U14", "U16", "U18", "U20", "U23", "Senior"] as const;
export const HEIGHT_MIN = 100;
export const HEIGHT_MAX = 260;

const height = z.coerce.number().int().min(HEIGHT_MIN).max(HEIGHT_MAX);
const fields = {
  q: z.string().trim().max(60),
  position: z.enum(POSITIONS),
  region: z.string().trim().min(1).max(100),
  team: z.uuid(),
  heightMin: height,
  heightMax: height,
  ageGroup: z.enum(AGE_GROUPS),
  verified: z.literal("1"),
};

export type PlayerFilters = {
  q: string;
  position: string;
  region: string;
  team: string;
  heightMin: number | null;
  heightMax: number | null;
  ageGroup: string;
  verified: boolean;
};

type Params = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

function pick<T>(schema: z.ZodType<T>, raw: string): T | undefined {
  if (raw.trim() === "") return undefined;
  const r = schema.safeParse(raw);
  return r.success ? r.data : undefined;
}

export function parsePlayerFilters(sp: Params): PlayerFilters {
  let heightMin = pick(fields.heightMin, one(sp.hmin)) ?? null;
  let heightMax = pick(fields.heightMax, one(sp.hmax)) ?? null;
  // "From 190 to 170" is read as 170 to 190
  if (heightMin !== null && heightMax !== null && heightMin > heightMax) [heightMin, heightMax] = [heightMax, heightMin];
  return {
    q: pick(fields.q, one(sp.q)) ?? "",
    position: pick(fields.position, one(sp.position)) ?? "",
    region: pick(fields.region, one(sp.region)) ?? "",
    team: pick(fields.team, one(sp.team)) ?? "",
    heightMin,
    heightMax,
    ageGroup: pick(fields.ageGroup, one(sp.age)) ?? "",
    verified: pick(fields.verified, one(sp.verified)) === "1",
  };
}

// The same filters as address-bar parameters, for links such as "Load more"
export function filtersToParams(f: PlayerFilters) {
  const p = new URLSearchParams();
  if (f.q) p.set("q", f.q);
  if (f.position) p.set("position", f.position);
  if (f.region) p.set("region", f.region);
  if (f.team) p.set("team", f.team);
  if (f.heightMin !== null) p.set("hmin", String(f.heightMin));
  if (f.heightMax !== null) p.set("hmax", String(f.heightMax));
  if (f.ageGroup) p.set("age", f.ageGroup);
  if (f.verified) p.set("verified", "1");
  return p;
}

// Age group and verified status are worked out per player after the database search
export const needsPerPlayerCheck = (f: PlayerFilters) => Boolean(f.ageGroup) || f.verified;

// Athlete ids that have at least one field whose current label is Team-Verified or Coach-Verified.
// Rows must come newest first: the first row seen for a field is its current label (newest label wins).
export function verifiedAthletes(rows: (ProvenanceRow & { record_id: string })[]) {
  const seen = new Set<string>();
  const verified = new Set<string>();
  for (const r of rows) {
    const key = `${r.record_id}|${r.field_name}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (r.provenance === "team_verified" || r.provenance === "coach_verified") verified.add(r.record_id);
  }
  return verified;
}
