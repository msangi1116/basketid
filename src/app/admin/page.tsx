"use client";

import { useEffect, useId, useState } from "react";
import { z } from "zod";
import { supabase } from "@/lib/supabase-browser";
import PageShell from "@/components/PageShell";
import SectionCard from "@/components/SectionCard";
import FormField, { inputClass } from "@/components/FormField";
import Button from "@/components/Button";

// This page only hides admin tools from the screen.
// The database security rules decide what a user may really read and write.

type Season = { id: string; name: string; start_date: string; end_date: string };
type Team = { id: string; name: string; region: string | null };
type Staff = { user_id: string; team_id: string; staff_title: string | null };
type Manager = { id: string; full_name: string | null };
type Game = {
  id: string;
  season_id: string;
  home_team_id: string;
  away_team_id: string;
  game_date: string;
  venue: string | null;
  status: string | null;
};
type Msg = { kind: "success" | "error"; text: string } | null;

// ---------- validation ----------

const seasonSchema = z
  .object({
    name: z
      .string()
      .min(3, "Season name must be at least 3 characters")
      .max(120, "Season name can be at most 120 characters"),
    start_date: z.iso.date("Choose a start date"),
    end_date: z.iso.date("Choose an end date"),
  })
  .refine((v) => v.end_date >= v.start_date, {
    message: "End date can't be before the start date",
    path: ["end_date"],
  });

const teamSchema = z.object({
  name: z
    .string()
    .min(2, "Team name must be at least 2 characters")
    .max(100, "Team name can be at most 100 characters"),
  region: z.string().max(100, "Region can be at most 100 characters").nullable(),
});

const assignSchema = z.object({
  team_id: z.string().min(1, "Choose a team"),
  user_id: z.string().min(1, "Choose a team manager"),
  staff_title: z
    .string()
    .min(2, "Staff title must be at least 2 characters")
    .max(60, "Staff title can be at most 60 characters"),
});

const gameSchema = z
  .object({
    season_id: z.string().min(1, "Choose a season"),
    home_team_id: z.string().min(1, "Choose the home team"),
    away_team_id: z.string().min(1, "Choose the away team"),
    game_date: z.iso.date("Choose the game date"),
    venue: z.string().max(120, "Venue can be at most 120 characters").nullable(),
  })
  .refine((v) => v.home_team_id !== v.away_team_id, {
    message: "Home and away teams must be different",
    path: ["away_team_id"],
  });

const firstIssue = (e: z.ZodError) => e.issues[0].message;
const text = (s: string) => s.trim() || null;

function formatDate(d: string) {
  const date = new Date(d.length === 10 ? `${d}T00:00:00` : d);
  return Number.isNaN(date.getTime())
    ? d
    : date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

// ---------- page ----------

export default function AdminPage() {
  const [loading, setLoading] = useState(true);
  const [signedIn, setSignedIn] = useState(false);
  const [role, setRole] = useState<string | null>(null);
  const [loadError, setLoadError] = useState("");

  const [seasons, setSeasons] = useState<Season[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [managers, setManagers] = useState<Manager[]>([]);
  const [games, setGames] = useState<Game[]>([]);

  const [seasonForm, setSeasonForm] = useState({ name: "", start: "", end: "" });
  const [teamForm, setTeamForm] = useState({ name: "", region: "" });
  const [assignForm, setAssignForm] = useState({ teamId: "", userId: "", title: "Team Manager" });
  const [gameForm, setGameForm] = useState({ seasonId: "", homeId: "", awayId: "", date: "", venue: "" });

  const [seasonMsg, setSeasonMsg] = useState<Msg>(null);
  const [teamMsg, setTeamMsg] = useState<Msg>(null);
  const [assignMsg, setAssignMsg] = useState<Msg>(null);
  const [gameMsg, setGameMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState("");

  async function loadAll() {
    const [s, t, ts, m, g] = await Promise.all([
      supabase.from("season").select("id, name, start_date, end_date").order("start_date", { ascending: false }),
      supabase.from("team").select("id, name, region").order("name"),
      supabase.from("team_staff").select("user_id, team_id, staff_title"),
      supabase.from("app_user").select("id, full_name").eq("role", "team_manager").order("full_name"),
      supabase
        .from("game")
        .select("id, season_id, home_team_id, away_team_id, game_date, venue, status")
        .order("game_date", { ascending: false }),
    ]);
    const failed = [s, t, ts, m, g].find((r) => r.error);
    setLoadError(failed?.error ? `Could not load everything: ${failed.error.message}` : "");
    setSeasons((s.data as Season[] | null) ?? []);
    setTeams((t.data as Team[] | null) ?? []);
    setStaff((ts.data as Staff[] | null) ?? []);
    setManagers((m.data as Manager[] | null) ?? []);
    setGames((g.data as Game[] | null) ?? []);
  }

  useEffect(() => {
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setLoading(false);
        return;
      }
      setSignedIn(true);
      const { data } = await supabase.from("app_user").select("role").eq("id", user.id).maybeSingle();
      const r = (data?.role as string | undefined) ?? null;
      setRole(r);
      if (r === "league_admin") await loadAll();
      setLoading(false);
    })();
  }, []);

  // Runs a save, shows "Saved." or "Error: ..." in that section, then refreshes every list
  async function run(key: string, setMsg: (m: Msg) => void, work: () => Promise<string | null>) {
    setMsg(null);
    setBusy(key);
    try {
      const error = await work();
      if (error) {
        setMsg({ kind: "error", text: error });
        return false;
      }
      await loadAll();
      setMsg({ kind: "success", text: "Saved." });
      return true;
    } finally {
      setBusy("");
    }
  }

  async function saveSeason(e: React.FormEvent) {
    e.preventDefault();
    const p = seasonSchema.safeParse({
      name: seasonForm.name.trim(),
      start_date: seasonForm.start,
      end_date: seasonForm.end,
    });
    if (!p.success) return setSeasonMsg({ kind: "error", text: firstIssue(p.error) });
    const ok = await run("season", setSeasonMsg, async () => {
      const { error } = await supabase.from("season").insert(p.data);
      return error?.message ?? null;
    });
    if (ok) setSeasonForm({ name: "", start: "", end: "" });
  }

  async function saveTeam(e: React.FormEvent) {
    e.preventDefault();
    const p = teamSchema.safeParse({ name: teamForm.name.trim(), region: text(teamForm.region) });
    if (!p.success) return setTeamMsg({ kind: "error", text: firstIssue(p.error) });
    const taken = `A team called "${p.data.name}" already exists. Choose a different name.`;
    if (teams.some((t) => t.name.toLowerCase() === p.data.name.toLowerCase())) {
      return setTeamMsg({ kind: "error", text: taken });
    }
    const ok = await run("team", setTeamMsg, async () => {
      const { error } = await supabase.from("team").insert(p.data);
      // 23505 = the database's unique-name rule (someone may have added it meanwhile)
      if (error?.code === "23505") return taken;
      return error?.message ?? null;
    });
    if (ok) setTeamForm({ name: "", region: "" });
  }

  async function assignManager(e: React.FormEvent) {
    e.preventDefault();
    const p = assignSchema.safeParse({
      team_id: assignForm.teamId,
      user_id: assignForm.userId,
      staff_title: assignForm.title.trim(),
    });
    if (!p.success) return setAssignMsg({ kind: "error", text: firstIssue(p.error) });
    if (staff.some((s) => s.team_id === p.data.team_id && s.user_id === p.data.user_id)) {
      return setAssignMsg({ kind: "error", text: "That manager is already assigned to this team." });
    }
    const ok = await run("assign", setAssignMsg, async () => {
      const { error } = await supabase.from("team_staff").insert(p.data);
      if (error?.code === "23505") return "That manager is already assigned to this team.";
      return error?.message ?? null;
    });
    if (ok) setAssignForm((f) => ({ ...f, teamId: "", userId: "" }));
  }

  async function removeManager(s: Staff) {
    const who = `${managerName(s.user_id)} from ${teamName(s.team_id)}`;
    if (!window.confirm(`Remove ${who}?`)) return;
    await run(`remove-${s.team_id}-${s.user_id}`, setAssignMsg, async () => {
      const { error } = await supabase
        .from("team_staff")
        .delete()
        .eq("team_id", s.team_id)
        .eq("user_id", s.user_id);
      return error?.message ?? null;
    });
  }

  async function scheduleGame(e: React.FormEvent) {
    e.preventDefault();
    const p = gameSchema.safeParse({
      season_id: gameForm.seasonId,
      home_team_id: gameForm.homeId,
      away_team_id: gameForm.awayId,
      game_date: gameForm.date,
      venue: text(gameForm.venue),
    });
    if (!p.success) return setGameMsg({ kind: "error", text: firstIssue(p.error) });
    const ok = await run("game", setGameMsg, async () => {
      // status is left to the database default
      const { error } = await supabase.from("game").insert(p.data);
      return error?.message ?? null;
    });
    if (ok) setGameForm((f) => ({ ...f, homeId: "", awayId: "", date: "", venue: "" }));
  }

  const teamName = (id: string) => teams.find((t) => t.id === id)?.name ?? "Unknown team";
  const managerName = (id: string) => managers.find((m) => m.id === id)?.full_name || "Unnamed user";
  const seasonName = (id: string) => seasons.find((s) => s.id === id)?.name ?? "Unknown season";

  // ---------- access screens ----------

  if (loading) {
    return (
      <PageShell>
        <p className="text-steel">Loading…</p>
      </PageShell>
    );
  }

  if (!signedIn) {
    return (
      <PageShell>
        <SectionCard title="Sign in first">
          <p className="mb-4 text-steel">You need to sign in as a League Administrator to use this page.</p>
          <Button href="/auth">Sign in</Button>
        </SectionCard>
      </PageShell>
    );
  }

  if (role !== "league_admin") {
    return (
      <PageShell>
        <SectionCard title="Admin">
          <p className="mb-4">This page is for League Administrators.</p>
          <Button href="/auth" variant="secondary">
            Back to my account
          </Button>
        </SectionCard>
      </PageShell>
    );
  }

  const teamOptions = teams.map((t) => ({ value: t.id, label: t.name }));

  return (
    <PageShell>
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-[44px] font-extrabold uppercase leading-none">
          League <span className="text-ball">admin</span>
        </h1>
        <p className="text-steel">Set up seasons, teams, managers and games.</p>
      </div>

      {loadError && <Message msg={{ kind: "error", text: loadError }} />}

      {/* 1. Seasons */}
      <SectionCard title="League or season">
        <form onSubmit={saveSeason} className="flex flex-col gap-4">
          <FormField
            label="Name"
            placeholder="Dar es Salaam Basketball League 2026"
            maxLength={120}
            value={seasonForm.name}
            onChange={(e) => setSeasonForm({ ...seasonForm, name: e.target.value })}
            required
          />
          <FormField
            label="Start date"
            type="date"
            value={seasonForm.start}
            onChange={(e) => setSeasonForm({ ...seasonForm, start: e.target.value })}
            required
          />
          <FormField
            label="End date"
            type="date"
            min={seasonForm.start || undefined}
            hint="Must be on or after the start date."
            value={seasonForm.end}
            onChange={(e) => setSeasonForm({ ...seasonForm, end: e.target.value })}
            required
          />
          <Button type="submit" disabled={busy === "season"} className="w-full">
            {busy === "season" ? "Saving…" : "Add season"}
          </Button>
          {seasonMsg && <Message msg={seasonMsg} />}
        </form>
        <List title="Existing seasons" empty="No seasons yet.">
          {seasons.map((s) => (
            <Row key={s.id} title={s.name} detail={`${formatDate(s.start_date)} to ${formatDate(s.end_date)}`} />
          ))}
        </List>
      </SectionCard>

      {/* 2. Teams */}
      <SectionCard title="Teams">
        <form onSubmit={saveTeam} className="flex flex-col gap-4">
          <FormField
            label="Team name"
            maxLength={100}
            hint="Each team name can only be used once."
            value={teamForm.name}
            onChange={(e) => setTeamForm({ ...teamForm, name: e.target.value })}
            required
          />
          <FormField
            label="Region"
            maxLength={100}
            value={teamForm.region}
            onChange={(e) => setTeamForm({ ...teamForm, region: e.target.value })}
          />
          <Button type="submit" disabled={busy === "team"} className="w-full">
            {busy === "team" ? "Saving…" : "Add team"}
          </Button>
          {teamMsg && <Message msg={teamMsg} />}
        </form>
        <List title="Existing teams" empty="No teams yet.">
          {teams.map((t) => (
            <Row key={t.id} title={t.name} detail={t.region ?? "Region not set"} />
          ))}
        </List>
      </SectionCard>

      {/* 3. Team managers */}
      <SectionCard title="Team managers">
        {managers.length === 0 ? (
          <p className="rounded-xl border border-line bg-raised p-4 text-steel">
            There are no team managers yet. Ask a team manager to create an account at /auth and
            choose &quot;Team Manager&quot;, then come back here to assign them.
          </p>
        ) : teams.length === 0 ? (
          <p className="rounded-xl border border-line bg-raised p-4 text-steel">
            Add a team first, then you can assign a manager to it.
          </p>
        ) : (
          <form onSubmit={assignManager} className="flex flex-col gap-4">
            <SelectField
              label="Team"
              placeholder="Choose a team"
              options={teamOptions}
              value={assignForm.teamId}
              onChange={(v) => setAssignForm({ ...assignForm, teamId: v })}
            />
            <SelectField
              label="Team manager"
              placeholder="Choose a team manager"
              options={managers.map((m) => ({ value: m.id, label: m.full_name || "Unnamed user" }))}
              value={assignForm.userId}
              onChange={(v) => setAssignForm({ ...assignForm, userId: v })}
            />
            <FormField
              label="Staff title"
              maxLength={60}
              value={assignForm.title}
              onChange={(e) => setAssignForm({ ...assignForm, title: e.target.value })}
              required
            />
            <Button type="submit" disabled={busy === "assign"} className="w-full">
              {busy === "assign" ? "Saving…" : "Assign manager"}
            </Button>
          </form>
        )}
        {assignMsg && (
          <div className="mt-4">
            <Message msg={assignMsg} />
          </div>
        )}
        <List title="Current assignments" empty="No managers assigned yet.">
          {staff.map((s) => (
            <li
              key={`${s.team_id}-${s.user_id}`}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-raised p-4"
            >
              <div className="min-w-0">
                <p className="font-semibold break-words">{teamName(s.team_id)}</p>
                <p className="text-sm text-steel break-words">
                  {managerName(s.user_id)}
                  {s.staff_title && ` · ${s.staff_title}`}
                </p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                disabled={busy === `remove-${s.team_id}-${s.user_id}`}
                onClick={() => removeManager(s)}
                aria-label={`Remove ${managerName(s.user_id)} from ${teamName(s.team_id)}`}
              >
                Remove
              </Button>
            </li>
          ))}
        </List>
      </SectionCard>

      {/* 4. Games */}
      <SectionCard title="Games">
        {seasons.length === 0 || teams.length < 2 ? (
          <p className="rounded-xl border border-line bg-raised p-4 text-steel">
            Add at least one season and two teams before scheduling games.
          </p>
        ) : (
          <form onSubmit={scheduleGame} className="flex flex-col gap-4">
            <SelectField
              label="Season"
              placeholder="Choose a season"
              options={seasons.map((s) => ({ value: s.id, label: s.name }))}
              value={gameForm.seasonId}
              onChange={(v) => setGameForm({ ...gameForm, seasonId: v })}
            />
            <SelectField
              label="Home team"
              placeholder="Choose the home team"
              options={teamOptions}
              value={gameForm.homeId}
              onChange={(v) => setGameForm({ ...gameForm, homeId: v })}
            />
            <SelectField
              label="Away team"
              placeholder="Choose the away team"
              // The home team can't also be the away team
              options={teamOptions.filter((t) => t.value !== gameForm.homeId)}
              value={gameForm.awayId === gameForm.homeId ? "" : gameForm.awayId}
              onChange={(v) => setGameForm({ ...gameForm, awayId: v })}
            />
            <FormField
              label="Date"
              type="date"
              value={gameForm.date}
              onChange={(e) => setGameForm({ ...gameForm, date: e.target.value })}
              required
            />
            <FormField
              label="Venue"
              maxLength={120}
              value={gameForm.venue}
              onChange={(e) => setGameForm({ ...gameForm, venue: e.target.value })}
            />
            <Button type="submit" disabled={busy === "game"} className="w-full">
              {busy === "game" ? "Saving…" : "Schedule game"}
            </Button>
          </form>
        )}
        {gameMsg && (
          <div className="mt-4">
            <Message msg={gameMsg} />
          </div>
        )}
        <List title="Scheduled games" empty="No games yet.">
          {games.map((g) => (
            <Row
              key={g.id}
              title={`${teamName(g.home_team_id)} vs ${teamName(g.away_team_id)}`}
              detail={[formatDate(g.game_date), g.venue, seasonName(g.season_id), g.status]
                .filter(Boolean)
                .join(" · ")}
            />
          ))}
        </List>
      </SectionCard>
    </PageShell>
  );
}

// ---------- small pieces used only on this page ----------

function Message({ msg }: { msg: NonNullable<Msg> }) {
  const isError = msg.kind === "error";
  return (
    <div
      role={isError ? "alert" : "status"}
      className={`rounded-xl border bg-surface px-4 py-3 text-sm ${
        isError ? "border-[#FF8F8F] text-[#FFA3A3]" : "border-[#6EE7A8] text-[#8EF0BE]"
      }`}
    >
      {isError ? (
        <>
          <span className="font-semibold">Error: </span>
          {msg.text}
        </>
      ) : (
        <span className="font-semibold">{msg.text}</span>
      )}
    </div>
  );
}

function SelectField({
  label,
  placeholder,
  options,
  value,
  onChange,
}: {
  label: string;
  placeholder: string;
  options: { value: string; label: string }[];
  value: string;
  onChange: (v: string) => void;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      <select id={id} className={inputClass} value={value} onChange={(e) => onChange(e.target.value)} required>
        <option value="">{placeholder}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function List({ title, empty, children }: { title: string; empty: string; children: React.ReactNode[] }) {
  return (
    <div className="mt-6 flex flex-col gap-3 border-t border-line pt-4">
      <h3 className="text-sm font-semibold text-steel">{title}</h3>
      {children.length === 0 ? <p className="text-steel">{empty}</p> : <ul className="flex flex-col gap-2">{children}</ul>}
    </div>
  );
}

function Row({ title, detail }: { title: string; detail: string }) {
  return (
    <li className="flex flex-col gap-1 rounded-xl bg-raised p-4">
      <span className="font-semibold break-words">{title}</span>
      <span className="text-sm text-steel break-words">{detail}</span>
    </li>
  );
}
