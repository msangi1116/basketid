import type { SupabaseClient } from "@supabase/supabase-js";

// What anonymous visitors may see of an athlete. Never add date_of_birth, phone or address here.
export const PUBLIC_COLUMNS =
  "id, full_name, playing_position, secondary_position, dominant_hand, height_cm, wingspan_cm, weight_kg, jersey_number, region, bio, playing_style, former_clubs, leagues, international_ready, availability, photo_path, instagram, tiktok, youtube, x_handle";

export type PublicAthlete = {
  id: string;
  full_name: string;
  playing_position: string | null;
  secondary_position: string | null;
  dominant_hand: string | null;
  height_cm: number | null;
  wingspan_cm: number | null;
  weight_kg: number | null;
  jersey_number: number | null;
  region: string | null;
  bio: string | null;
  playing_style: string | null;
  former_clubs: string | null;
  leagues: string | null;
  international_ready: boolean;
  availability: string;
  photo_path: string | null;
  instagram: string | null;
  tiktok: string | null;
  youtube: string | null;
  x_handle: string | null;
};

// The database only returns athletes whose profile is public
export async function getPublicAthlete(supabase: SupabaseClient, code: string) {
  const { data } = await supabase.from("athlete").select(PUBLIC_COLUMNS).eq("profile_code", code).maybeSingle();
  return (data as PublicAthlete | null) ?? null;
}

export const POSITION_NAMES: Record<string, string> = {
  PG: "Point guard",
  SG: "Shooting guard",
  SF: "Small forward",
  PF: "Power forward",
  C: "Center",
};

export const positionText = (p: string) => `${POSITION_NAMES[p] ?? p} (${p})`;

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const letters = parts.length === 1 ? parts[0][0] : parts[0][0] + parts[parts.length - 1][0];
  return letters.toUpperCase();
}

export function feetInches(cm: number) {
  const totalInches = Math.round(cm / 2.54);
  return `${Math.floor(totalInches / 12)}'${totalInches % 12}"`;
}
