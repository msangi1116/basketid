import type { SupabaseClient } from "@supabase/supabase-js";

// The athlete columns a signed-in page may select. date_of_birth is not among them:
// it is read only through athlete_dob(), which returns it to the athlete, their managers or an admin.
export const ATHLETE_SELECT_COLUMNS =
  "id, user_id, created_by, full_name, playing_position, height_cm, region, bio, public_profile, profile_code, created_at, secondary_position, dominant_hand, wingspan_cm, weight_kg, jersey_number, former_clubs, leagues, playing_style, international_ready, availability, photo_path, instagram, tiktok, youtube, x_handle, cover_path, league_listed";

// The date of birth ("YYYY-MM-DD") or null when it is not set.
// Throws if the database refuses, so a caller never mistakes "not allowed" for "not set".
export async function fetchDateOfBirth(supabase: SupabaseClient, athleteId: string): Promise<string | null> {
  const { data, error } = await supabase.rpc("athlete_dob", { p_athlete: athleteId });
  if (error) throw new Error(error.message);
  if (data === null || data === undefined) return null;
  if (typeof data === "string") return data;
  // Some functions come back as a one-row table: take the first value
  const row = Array.isArray(data) ? data[0] : data;
  const value = row && typeof row === "object" ? Object.values(row)[0] : row;
  return typeof value === "string" ? value : null;
}
