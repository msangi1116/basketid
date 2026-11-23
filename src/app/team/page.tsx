"use client";

import { useEffect, useState } from "react";
import { z } from "zod";
import { supabase } from "@/lib/supabase-browser";
import DashboardShell from "@/components/DashboardShell";
import SectionCard from "@/components/SectionCard";
import FormField from "@/components/FormField";
import SelectField from "@/components/SelectField";
import Button from "@/components/Button";
import PhotoUploader from "@/components/PhotoUploader";
import { fetchDateOfBirth } from "@/lib/athlete-dob";
import ProvenanceChip, { type ProvenanceKind } from "@/components/ProvenanceChip";
import StatusMessage, { type Msg } from "@/components/StatusMessage";
import BoxScores from "./BoxScores";

// This page only hides team tools from the screen.
// The database security rules decide what a user may really read and write.

const POSITIONS = ["PG", "SG", "SF", "PF", "C"] as const;
const POSITION_NAMES: Record<string, string> = {
  PG: "Point guard",
  SG: "Shooting guard",
  SF: "Small forward",
  PF: "Power forward",
  C: "Center",
};
const HAND_LABELS: Record<string, string> = { right: "Right", left: "Left", both: "Both" };
const PROVENANCE_KINDS: ProvenanceKind[] = ["player_provided", "team_verified", "game_derived"];

// Fields a team manager can confirm, in display order
const VERIFY_FIELDS = [
  ["full_name", "Full name"],
  ["date_of_birth", "Date of birth"],
  ["playing_position", "Main position"],
  ["height_cm", "Height"],
  ["wingspan_cm", "Wingspan"],
  ["weight_kg", "Weight"],
  ["dominant_hand", "Dominant hand"],
  ["region", "Region"],
] as const;
type VerifyField = (typeof VERIFY_FIELDS)[number][0];

type Team = { id: string; name: string; region: string | null };
type Season = { id: string; name: string };
type RosterRow = {
  id: string;
  athlete_id: string;
  jersey_number: number | null;
  athlete: {
    full_name: string;
    playing_position: string | null;
    league_listed: boolean;
    public_profile: boolean;
  } | null;
};
type FoundAthlete = { id: string; full_name: string; playing_position: string | null };
type VerifyAthlete = Record<VerifyField, string | number | null> & {
  id: string;
  photo_path: string | null;
  league_listed: boolean;
};

// ---------- validation ----------

const jersey = z
  .number("Jersey number must be a number")
  .int("Jersey number must be a whole number")
  .min(0, "Jersey number must be between 0 and 99")
  .max(99, "Jersey number must be between 0 and 99");

const codeSchema = z
  .string()
  .min(4, "Enter the player's profile code")
  .max(64, "That code is too long")
  .regex(/^[A-Za-z0-9_-]+$/, "A profile code only has letters, numbers, - and _");

const newPlayerSchema = z.object({
  full_name: z.string().min(1, "Full name is required").max(100, "Full name can be at most 100 characters"),
  playing_position: z.enum(POSITIONS).nullable(),
  region: z.string().max(100, "Region can be at most 100 characters").nullable(),
  date_of_birth: z.iso
    .date("Date of birth is not a valid date")
    .refine((d) => d <= new Date().toISOString().slice(0, 10), "Date of birth can't be in the future")
    .nullable(),
  jersey_number: jersey,
});

const verifySchema = z
  .array(z.enum(VERIFY_FIELDS.map(([f]) => f) as [VerifyField, ...VerifyField[]]))
  .min(1, "Tick at least one field to verify");

const firstIssue = (e: z.ZodError) => e.issues[0].message;
const text = (s: string) => s.trim() || null;
const num = (s: string) => (s.trim() === "" ? NaN : Number(s));
const toKind = (v: string | null | undefined): ProvenanceKind =>
  PROVENANCE_KINDS.includes(v as ProvenanceKind) ? (v as ProvenanceKind) : "player_provided";

// Accepts the bare code or the whole public link, and keeps the last part
function codeFromInput(input: string) {
  const trimmed = input.trim().replace(/\/+$/, "");
  return trimmed.slice(trimmed.lastIndexOf("/") + 1);
}

function displayValue(field: VerifyField, v: string | number | null) {
  if (v === null || v === "") return null;
  switch (field) {
    case "date_of_birth":
      return new Date(`${v}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
    case "playing_position":
      return `${POSITION_NAMES[v as string] ?? v} (${v})`;
    case "height_cm":
    case "wingspan_cm":
      return `${v} cm`;
    case "weight_kg":
      return `${v} kg`;
    case "dominant_hand":
      return HAND_LABELS[v as string] ?? String(v);
    default:
      return String(v);
  }
}

// ---------- page ----------

export default function TeamPage() {
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [setupError, setSetupError] = useState("");

  const [teams, setTeams] = useState<Team[]>([]);
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [teamId, setTeamId] = useState("");
  const [seasonId, setSeasonId] = useState("");

  const [roster, setRoster] = useState<RosterRow[]>([]);
  const [rosterMsg, setRosterMsg] = useState<Msg>(null);

  const [code, setCode] = useState("");
  const [found, setFound] = useState<FoundAthlete | null>(null);
  const [codeJersey, setCodeJersey] = useState("");
  const [codeMsg, setCodeMsg] = useState<Msg>(null);

  const emptyNewPlayer = { fullName: "", position: "", region: "", dob: "", jersey: "" };
  const [newPlayer, setNewPlayer] = useState(emptyNewPlayer);
  const [newMsg, setNewMsg] = useState<Msg>(null);

  const [verifyId, setVerifyId] = useState("");
  const [verifyAthlete, setVerifyAthlete] = useState<VerifyAthlete | null>(null);
  const [labels, setLabels] = useState<Partial<Record<VerifyField, ProvenanceKind>>>({});
  const [checked, setChecked] = useState<VerifyField[]>([]);
  const [verifyMsg, setVerifyMsg] = useState<Msg>(null);
  const [listMsg, setListMsg] = useState<Msg>(null);

  const [busy, setBusy] = useState("");

  useEffect(() => {
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setLoading(false);
        return;
      }
      setUserId(user.id);
      const { data: appUser } = await supabase.from("app_user").select("role").eq("id", user.id).maybeSingle();
      const r = (appUser?.role as string | undefined) ?? null;
      setRole(r);
      if (r !== "team_manager" && r !== "league_admin") {
        setLoading(false);
        return;
      }

      // Managers see the teams they are staff of; administrators see every team
      const teamQuery =
        r === "league_admin"
          ? supabase.from("team").select("id, name, region").order("name")
          : supabase.from("team_staff").select("team:team_id(id, name, region)").eq("user_id", user.id);
      const [t, s] = await Promise.all([
        teamQuery,
        supabase.from("season").select("id, name").order("start_date", { ascending: false }),
      ]);
      if (t.error || s.error) setSetupError((t.error ?? s.error)!.message);

      const myTeams =
        r === "league_admin"
          ? ((t.data as Team[] | null) ?? [])
          : (((t.data as unknown as { team: Team | null }[] | null) ?? [])
              .map((row) => row.team)
              .filter(Boolean) as Team[]);
      const allSeasons = (s.data as Season[] | null) ?? [];
      setTeams(myTeams);
      setSeasons(allSeasons);
      setTeamId(myTeams[0]?.id ?? "");
      setSeasonId(allSeasons[0]?.id ?? "");
      setLoading(false);
    })();
  }, []);

  async function loadRoster(team: string, season: string) {
    const { data, error } = await supabase
      .from("roster_entry")
      .select("id, athlete_id, jersey_number, athlete:athlete_id(full_name, playing_position, league_listed, public_profile)")
      .eq("team_id", team)
      .eq("season_id", season)
      .order("jersey_number");
    if (error) {
      setRosterMsg({ kind: "error", text: `Could not load the roster: ${error.message}` });
      return [];
    }
    const rows = (data as unknown as RosterRow[]) ?? [];
    setRoster(rows);
    return rows;
  }

  // Reload the roster whenever the team or season changes
  useEffect(() => {
    if (!teamId || !seasonId) return;
    (async () => {
      setVerifyId("");
      setVerifyAthlete(null);
      await loadRoster(teamId, seasonId);
    })();
  }, [teamId, seasonId]);

  async function loadVerify(athleteId: string) {
    setVerifyAthlete(null);
    setChecked([]);
    if (!athleteId) return;
    const [a, p] = await Promise.all([
      supabase
        .from("athlete")
        // Every field shown below except the date of birth, which comes from athlete_dob()
        .select("id, photo_path, league_listed, full_name, playing_position, height_cm, wingspan_cm, weight_kg, dominant_hand, region")
        .eq("id", athleteId)
        .maybeSingle(),
      supabase
        .from("field_provenance")
        .select("field_name, provenance")
        .eq("table_name", "athlete")
        .eq("record_id", athleteId)
        // Newest first, so the first row found for a field is its current label
        .order("set_at", { ascending: false }),
    ]);
    if (a.error || p.error || !a.data) {
      setVerifyMsg({
        kind: "error",
        text: `Could not load this player's details: ${(a.error ?? p.error)?.message ?? "not found"}`,
      });
      return;
    }
    const current: Partial<Record<VerifyField, ProvenanceKind>> = {};
    for (const row of p.data) {
      const f = row.field_name as VerifyField;
      if (!(f in current)) current[f] = toKind(row.provenance);
    }
    setLabels(current);

    let dob: string | null = null;
    try {
      dob = await fetchDateOfBirth(supabase, athleteId);
    } catch (err) {
      // Without the value there is nothing to verify, so the date of birth shows no tick box
      setVerifyMsg({ kind: "warning", text: `The date of birth could not be loaded: ${(err as Error).message}` });
    }
    setVerifyAthlete({ ...(a.data as unknown as Omit<VerifyAthlete, "date_of_birth">), date_of_birth: dob } as VerifyAthlete);
  }

  // Runs a save, shows "Saved." or "Error: ...", then refreshes the roster
  async function run(key: string, setMsg: (m: Msg) => void, work: () => Promise<string | null>) {
    setMsg(null);
    setBusy(key);
    try {
      const error = await work();
      if (error) {
        setMsg({ kind: "error", text: error });
        return false;
      }
      await loadRoster(teamId, seasonId);
      setMsg({ kind: "success", text: "Saved." });
      return true;
    } finally {
      setBusy("");
    }
  }

  const jerseyTaken = (n: number) =>
    `Jersey number ${n} is already taken on this team for this season. Choose another number.`;

  // A roster insert, with the database's duplicate error turned into plain words
  async function addToRoster(athleteId: string, jerseyNumber: number) {
    const { error } = await supabase.from("roster_entry").insert({
      team_id: teamId,
      season_id: seasonId,
      athlete_id: athleteId,
      jersey_number: jerseyNumber,
    });
    if (error?.code === "23505") {
      return "This player or jersey number is already on this team's roster for this season.";
    }
    return error?.message ?? null;
  }

  async function findPlayer(e: React.FormEvent) {
    e.preventDefault();
    setFound(null);
    setCodeMsg(null);
    const p = codeSchema.safeParse(codeFromInput(code));
    if (!p.success) return setCodeMsg({ kind: "error", text: firstIssue(p.error) });
    setBusy("find");
    const { data, error } = await supabase
      .from("athlete")
      .select("id, full_name, playing_position")
      .eq("profile_code", p.data)
      .eq("public_profile", true)
      .maybeSingle();
    setBusy("");
    if (error) return setCodeMsg({ kind: "error", text: error.message });
    if (!data) {
      return setCodeMsg({
        kind: "error",
        text: "No public profile has that code. Check the code, and ask the player to make their profile public.",
      });
    }
    setFound(data as FoundAthlete);
  }

  async function addFound(e: React.FormEvent) {
    e.preventDefault();
    if (!found) return;
    const p = jersey.safeParse(num(codeJersey));
    if (!p.success) return setCodeMsg({ kind: "error", text: firstIssue(p.error) });
    if (roster.some((r) => r.athlete_id === found.id)) {
      return setCodeMsg({ kind: "error", text: `${found.full_name} is already on this roster.` });
    }
    if (roster.some((r) => r.jersey_number === p.data)) {
      return setCodeMsg({ kind: "error", text: jerseyTaken(p.data) });
    }
    const ok = await run("add-found", setCodeMsg, () => addToRoster(found.id, p.data));
    if (ok) {
      setFound(null);
      setCode("");
      setCodeJersey("");
    }
  }

  async function addNewPlayer(e: React.FormEvent) {
    e.preventDefault();
    if (!userId) return;
    const p = newPlayerSchema.safeParse({
      full_name: newPlayer.fullName.trim(),
      playing_position: newPlayer.position || null,
      region: text(newPlayer.region),
      date_of_birth: newPlayer.dob || null,
      jersey_number: num(newPlayer.jersey),
    });
    if (!p.success) return setNewMsg({ kind: "error", text: firstIssue(p.error) });
    const { jersey_number, ...facts } = p.data;
    if (roster.some((r) => r.jersey_number === jersey_number)) {
      return setNewMsg({ kind: "error", text: jerseyTaken(jersey_number) });
    }

    const ok = await run("new", setNewMsg, async () => {
      // The id is made here so the roster entry can be added straight after,
      // even before the database lets this manager read the new athlete back.
      if (typeof crypto?.randomUUID !== "function") {
        return "This browser can't create a new player here. Open the site over https and try again.";
      }
      const athleteId = crypto.randomUUID();

      const { error: athleteError } = await supabase.from("athlete").insert({
        id: athleteId,
        ...facts,
        user_id: null,
        created_by: userId,
        public_profile: false,
      });
      if (athleteError) return athleteError.message;

      const rosterError = await addToRoster(athleteId, jersey_number);
      if (rosterError) return `The player was created but not added to the roster: ${rosterError}`;

      // Now on this team's roster, so the team may label these details as verified
      const rows = Object.entries(facts)
        .filter(([, v]) => v !== null && v !== "")
        .map(([field]) => ({
          table_name: "athlete",
          record_id: athleteId,
          field_name: field,
          provenance: "team_verified",
          set_by: userId,
        }));
      const { error: provError } = await supabase.from("field_provenance").insert(rows);
      if (provError) return `The player was added, but their details were not labelled Team-Verified: ${provError.message}`;
      return null;
    });
    if (ok) setNewPlayer(emptyNewPlayer);
  }

  async function removeFromRoster(r: RosterRow) {
    const name = r.athlete?.full_name ?? "this player";
    if (!window.confirm(`Remove ${name} from the roster for this season?`)) return;
    await run(`remove-${r.id}`, setRosterMsg, async () => {
      const { error } = await supabase.from("roster_entry").delete().eq("id", r.id);
      return error?.message ?? null;
    });
    if (verifyId === r.athlete_id) {
      setVerifyId("");
      setVerifyAthlete(null);
    }
  }

  // A normal athlete update, so the change is recorded in the audit log
  async function setListed(listed: boolean) {
    if (!verifyAthlete) return;
    setListMsg(null);
    setBusy("listing");
    const { error } = await supabase.from("athlete").update({ league_listed: listed }).eq("id", verifyAthlete.id);
    setBusy("");
    if (error) return setListMsg({ kind: "error", text: error.message });
    setVerifyAthlete((a) => (a ? { ...a, league_listed: listed } : a));
    await loadRoster(teamId, seasonId);
    setListMsg({
      kind: "success",
      text: listed
        ? "Saved. The player now appears in rosters and rankings with name, number, team and game stats only."
        : "Saved. The player is no longer listed.",
    });
  }

  async function verifySelected(e: React.FormEvent) {
    e.preventDefault();
    if (!userId || !verifyAthlete) return;
    const p = verifySchema.safeParse(checked);
    if (!p.success) return setVerifyMsg({ kind: "error", text: firstIssue(p.error) });
    const ok = await run("verify", setVerifyMsg, async () => {
      const { error } = await supabase.from("field_provenance").insert(
        p.data.map((field) => ({
          table_name: "athlete",
          record_id: verifyAthlete.id,
          field_name: field,
          provenance: "team_verified",
          set_by: userId,
        }))
      );
      return error?.message ?? null;
    });
    if (ok) await loadVerify(verifyAthlete.id);
  }

  // ---------- access screens ----------

  if (loading) {
    return (
      <DashboardShell>
        <p className="text-steel">Loading…</p>
      </DashboardShell>
    );
  }

  if (!userId || (role !== "team_manager" && role !== "league_admin")) {
    return (
      <DashboardShell>
        <SectionCard title="My team">
          <p className="mb-4">This page is for Team Managers.</p>
          <Button href="/auth" variant="secondary">
            {userId ? "Back to my account" : "Sign in"}
          </Button>
        </SectionCard>
      </DashboardShell>
    );
  }

  const team = teams.find((t) => t.id === teamId);

  return (
    <DashboardShell>
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-[44px] font-extrabold uppercase leading-none break-words">
          {team ? team.name : <>My <span className="text-ball">team</span></>}
        </h1>
        <p className="text-steel">Manage your roster and confirm your players&apos; details.</p>
      </div>

      {setupError && <StatusMessage msg={{ kind: "error", text: `Could not load everything: ${setupError}` }} />}

      {teams.length === 0 ? (
        <SectionCard title="No team yet">
          <p className="text-steel">An administrator has not assigned you to a team yet.</p>
        </SectionCard>
      ) : seasons.length === 0 ? (
        <SectionCard title="No season yet">
          <p className="text-steel">An administrator has not created a season yet.</p>
        </SectionCard>
      ) : (
        <>
          {/* Team and season pickers */}
          <SectionCard>
            <div className="flex flex-col gap-4">
              {teams.length > 1 && (
                <SelectField
                  label="Team"
                  options={teams.map((t) => ({ value: t.id, label: t.name }))}
                  value={teamId}
                  onChange={setTeamId}
                />
              )}
              <SelectField
                label="Season"
                options={seasons.map((s) => ({ value: s.id, label: s.name }))}
                value={seasonId}
                onChange={setSeasonId}
              />
            </div>
          </SectionCard>

          {/* 1. Roster */}
          <SectionCard id="roster" title="Roster">
            {rosterMsg && (
              <div className="mb-4">
                <StatusMessage msg={rosterMsg} />
              </div>
            )}
            {roster.length === 0 ? (
              <p className="text-steel">No players on this roster yet. Add them below.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {roster.map((r) => (
                  <li key={r.id} className="flex items-center gap-3 rounded-xl bg-raised p-3">
                    <span className="w-12 shrink-0 text-center font-display text-[28px] font-extrabold text-ball">
                      {r.jersey_number ?? "–"}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold break-words">{r.athlete?.full_name ?? "Hidden player"}</p>
                      <p className="text-sm text-steel">
                        {r.athlete?.playing_position
                          ? POSITION_NAMES[r.athlete.playing_position] ?? r.athlete.playing_position
                          : "Position not set"}
                      </p>
                      {r.athlete && <VisibilityBadge athlete={r.athlete} />}
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={busy === `remove-${r.id}`}
                      onClick={() => removeFromRoster(r)}
                      aria-label={`Remove ${r.athlete?.full_name ?? "player"} from the roster`}
                    >
                      Remove
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>

          {/* 2. Add by profile code */}
          <SectionCard title="Add a player by code">
            <p className="mb-4 text-sm text-steel">
              Ask the player for the code from their profile page: the last part of their public link,
              after <span className="font-semibold text-chalk">/p/</span>. Only players whose profile is
              public can be found.
            </p>
            <form onSubmit={findPlayer} className="flex flex-col gap-4">
              <FormField
                label="Profile code"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                hint="You can also paste the whole link."
                value={code}
                onChange={(e) => {
                  setCode(e.target.value);
                  setFound(null);
                }}
                required
              />
              <Button type="submit" variant="secondary" disabled={busy === "find"} className="w-full">
                {busy === "find" ? "Searching…" : "Find player"}
              </Button>
            </form>
            {found && (
              <form onSubmit={addFound} className="mt-4 flex flex-col gap-4 rounded-xl border-2 border-ball bg-raised p-4">
                <div>
                  <p className="text-sm text-steel">Found</p>
                  <p className="font-display text-[24px] font-extrabold uppercase break-words">{found.full_name}</p>
                  {found.playing_position && (
                    <p className="text-sm text-steel">{POSITION_NAMES[found.playing_position] ?? found.playing_position}</p>
                  )}
                </div>
                <FormField
                  label="Jersey number"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={99}
                  hint="0 to 99. Each number can only be used once per team and season."
                  value={codeJersey}
                  onChange={(e) => setCodeJersey(e.target.value)}
                  required
                />
                <Button type="submit" disabled={busy === "add-found"} className="w-full">
                  {busy === "add-found" ? "Adding…" : "Add to roster"}
                </Button>
              </form>
            )}
            {codeMsg && (
              <div className="mt-4">
                <StatusMessage msg={codeMsg} />
              </div>
            )}
          </SectionCard>

          {/* 3. Add a new player */}
          <SectionCard title="Add a new player">
            <p className="mb-4 text-sm text-steel">
              For players who don&apos;t have an account yet. Their profile stays private: it can only be
              made public once the player has given their consent.
            </p>
            <form onSubmit={addNewPlayer} className="flex flex-col gap-4">
              <FormField
                label="Full name"
                maxLength={100}
                value={newPlayer.fullName}
                onChange={(e) => setNewPlayer({ ...newPlayer, fullName: e.target.value })}
                required
              />
              <SelectField
                label="Main position"
                placeholder="Not set"
                options={POSITIONS.map((p) => ({ value: p, label: `${POSITION_NAMES[p]} (${p})` }))}
                value={newPlayer.position}
                onChange={(v) => setNewPlayer({ ...newPlayer, position: v })}
              />
              <FormField
                label="Region"
                maxLength={100}
                value={newPlayer.region}
                onChange={(e) => setNewPlayer({ ...newPlayer, region: e.target.value })}
              />
              <FormField
                label="Date of birth"
                type="date"
                hint="Private. Scouts only see the age group."
                value={newPlayer.dob}
                onChange={(e) => setNewPlayer({ ...newPlayer, dob: e.target.value })}
              />
              <FormField
                label="Jersey number"
                type="number"
                inputMode="numeric"
                min={0}
                max={99}
                hint="0 to 99"
                value={newPlayer.jersey}
                onChange={(e) => setNewPlayer({ ...newPlayer, jersey: e.target.value })}
                required
              />
              <p className="text-sm text-steel">
                The details you enter are labelled <ProvenanceChip kind="team_verified" /> because your team is
                confirming them.
              </p>
              <Button type="submit" disabled={busy === "new"} className="w-full">
                {busy === "new" ? "Adding…" : "Add new player"}
              </Button>
              {newMsg && <StatusMessage msg={newMsg} />}
            </form>
          </SectionCard>

          {/* 4. Verify details */}
          <SectionCard id="verify" title="Verify details">
            {roster.length === 0 ? (
              <p className="text-steel">Add players to the roster first.</p>
            ) : (
              <form onSubmit={verifySelected} className="flex flex-col gap-4">
                <SelectField
                  label="Player"
                  placeholder="Choose a player"
                  options={roster.map((r) => ({
                    value: r.athlete_id,
                    label: `${r.jersey_number ?? "–"} · ${r.athlete?.full_name ?? "Hidden player"}`,
                  }))}
                  value={verifyId}
                  onChange={(v) => {
                    setVerifyId(v);
                    setVerifyMsg(null);
                    setListMsg(null);
                    loadVerify(v);
                  }}
                />
                {verifyAthlete && (
                  <>
                    <ul className="flex flex-col gap-2">
                      {VERIFY_FIELDS.map(([field, label]) => {
                        const value = displayValue(field, verifyAthlete[field]);
                        const kind = labels[field] ?? "player_provided";
                        const canVerify = value !== null && kind !== "team_verified";
                        const inputId = `verify-${field}`;
                        return (
                          <li key={field} className="flex items-start gap-3 rounded-xl bg-raised p-3">
                            {canVerify ? (
                              <input
                                id={inputId}
                                type="checkbox"
                                checked={checked.includes(field)}
                                onChange={(e) =>
                                  setChecked((c) => (e.target.checked ? [...c, field] : c.filter((f) => f !== field)))
                                }
                                className="mt-1 size-6 shrink-0 accent-ball"
                              />
                            ) : (
                              <span aria-hidden className="size-6 shrink-0" />
                            )}
                            <label htmlFor={canVerify ? inputId : undefined} className="flex min-w-0 flex-1 flex-col gap-1">
                              <span className="text-sm text-steel">{label}</span>
                              <span className="font-semibold break-words">{value ?? "Not filled in"}</span>
                              {field === "date_of_birth" && (
                                <span className="text-sm text-steel">Private. Not shown to the public.</span>
                              )}
                              {value !== null && (
                                <span>
                                  <ProvenanceChip kind={kind} />
                                </span>
                              )}
                            </label>
                          </li>
                        );
                      })}
                    </ul>
                    <Button type="submit" disabled={busy === "verify" || checked.length === 0} className="w-full">
                      {busy === "verify" ? "Saving…" : "Verify selected fields"}
                    </Button>

                    {/* League listing: name, number, team and game stats only, with the player's agreement */}
                    <div className="flex flex-col gap-3 border-t border-line pt-4">
                      <h3 className="text-sm font-semibold">League listing</h3>
                      <label className="flex cursor-pointer items-start gap-4">
                        <input
                          type="checkbox"
                          role="switch"
                          checked={verifyAthlete.league_listed}
                          disabled={busy === "listing"}
                          onChange={(e) => setListed(e.target.checked)}
                          className="peer sr-only"
                        />
                        <span
                          aria-hidden
                          className="relative mt-0.5 inline-flex h-8 w-14 shrink-0 items-center rounded-full border border-outline bg-court transition-colors peer-checked:border-ball peer-checked:bg-ball peer-focus-visible:ring-2 peer-focus-visible:ring-circuit peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-surface peer-disabled:opacity-60 [&>span]:translate-x-1 peer-checked:[&>span]:translate-x-7 peer-checked:[&>span]:bg-court"
                        >
                          <span className="size-6 rounded-full bg-steel transition-transform" />
                        </span>
                        <span className="flex min-h-12 flex-col gap-1">
                          <span className="font-semibold">
                            List in the league (name, number, team and game stats only)
                          </span>
                          <span className="text-sm text-steel">
                            {verifyAthlete.league_listed ? "Listed" : "Not listed"}
                          </span>
                        </span>
                      </label>
                      <p className="rounded-xl border border-ball/60 bg-ball/14 p-3 text-sm text-ball-soft">
                        Only switch this on if the player (or their guardian, if under 18) agreed.
                      </p>
                      {listMsg && <StatusMessage msg={listMsg} />}
                    </div>

                    {/* The same photo uploader players use on /profile; saved straight away */}
                    <div className="flex flex-col gap-2 border-t border-line pt-4">
                      <h3 className="text-sm font-semibold">Profile photo</h3>
                      <PhotoUploader
                        athleteId={verifyAthlete.id}
                        photoPath={verifyAthlete.photo_path}
                        name={String(verifyAthlete.full_name ?? "")}
                        onChange={(path) => setVerifyAthlete((a) => (a ? { ...a, photo_path: path } : a))}
                      />
                    </div>
                  </>
                )}
                {verifyMsg && <StatusMessage msg={verifyMsg} />}
              </form>
            )}
          </SectionCard>

          {/* 5. Box scores */}
          {userId && <BoxScores teamId={teamId} seasonId={seasonId} userId={userId} roster={roster} />}
        </>
      )}
    </DashboardShell>
  );
}

// What the public can see of a rostered player: a full profile, the league listing only, or nothing
function VisibilityBadge({ athlete }: { athlete: { public_profile: boolean; league_listed: boolean } }) {
  const [label, style] = athlete.public_profile
    ? ["Public profile", "border-ball text-ball-soft"]
    : athlete.league_listed
      ? ["Listed", "border-circuit text-circuit-soft"]
      : ["Not shown publicly", "border-line text-steel"];
  return <span className={`mt-1 inline-flex rounded-full border px-2 py-0.5 text-xs font-semibold ${style}`}>{label}</span>;
}
