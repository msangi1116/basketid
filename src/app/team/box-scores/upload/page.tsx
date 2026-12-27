"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase-browser";
import DashboardShell from "@/components/DashboardShell";
import SectionCard from "@/components/SectionCard";
import Button from "@/components/Button";
import type { Candidate, RosterOption } from "@/lib/boxscore-match";
import UploadWizard, { type WizardGame } from "./UploadWizard";

// Team managers (and league administrators) upload a photographed FIBA box score, check it, and submit it
// through the same blind-entry flow as the hand form. The database rules are the real protection.

type Team = { id: string; name: string };

export default function UploadBoxScorePage() {
  const [state, setState] = useState<"loading" | "signed-out" | "not-allowed" | "no-team" | "ready">("loading");
  const [userId, setUserId] = useState("");
  const [teams, setTeams] = useState<Team[]>([]);
  const [teamId, setTeamId] = useState("");
  const [season, setSeason] = useState<{ id: string; name: string } | null>(null);
  const [games, setGames] = useState<WizardGame[]>([]);
  const [roster, setRoster] = useState<RosterOption[]>([]);
  // The team's players from earlier seasons, for "Did you mean ...?" before adding someone new
  const [earlier, setEarlier] = useState<Candidate[]>([]);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return setState("signed-out");
      const { data: appUser } = await supabase.from("app_user").select("role").eq("id", user.id).maybeSingle();
      const role = appUser?.role as string | undefined;
      if (role !== "team_manager" && role !== "league_admin") return setState("not-allowed");
      setUserId(user.id);
      const [t, s] = await Promise.all([
        role === "league_admin"
          ? supabase.from("team").select("id, name").order("name")
          : supabase.from("team_staff").select("team:team_id(id, name)").eq("user_id", user.id),
        supabase.from("season").select("id, name").order("start_date", { ascending: false, nullsFirst: false }).limit(1).maybeSingle(),
      ]);
      const list =
        role === "league_admin"
          ? ((t.data as Team[] | null) ?? [])
          : (((t.data as unknown as { team: Team | null }[] | null) ?? []).map((x) => x.team).filter(Boolean) as Team[]);
      setTeams(list);
      setSeason((s.data as { id: string; name: string } | null) ?? null);
      if (list.length === 0 || !s.data) return setState("no-team");
      setTeamId(list[0].id);
      setState("ready");
    })();
  }, []);

  // The chosen team's games and roster for the newest season
  // This season's roster, and the team's players from earlier seasons who are not on it
  async function loadRoster(team: string, seasonId: string) {
    const { data, error } = await supabase
      .from("roster_entry")
      .select("athlete_id, jersey_number, season_id, athlete:athlete_id(full_name)")
      .eq("team_id", team)
      .order("jersey_number");
    if (error) {
      setLoadError(error.message);
      return;
    }
    const rows = (data as unknown as { athlete_id: string; jersey_number: number | null; season_id: string; athlete: { full_name: string } | null }[] | null) ?? [];
    const toPlayer = (x: (typeof rows)[number]) => ({ athlete_id: x.athlete_id, jersey_number: x.jersey_number, full_name: x.athlete?.full_name ?? "Hidden player" });
    const current = rows.filter((x) => x.season_id === seasonId).map(toPlayer);
    const onRoster = new Set(current.map((p) => p.athlete_id));
    const past = new Map<string, Candidate>();
    for (const x of rows) {
      if (x.season_id === seasonId || onRoster.has(x.athlete_id) || !x.athlete) continue;
      past.set(x.athlete_id, { ...toPlayer(x), source: "earlier" });
    }
    setRoster(current);
    setEarlier([...past.values()]);
  }

  async function loadTeam(team: string, seasonId: string) {
    setLoadError("");
    const [g] = await Promise.all([
      supabase
        .from("game")
        .select("id, game_date, status, home_team_id, away_team_id")
        .eq("season_id", seasonId)
        .or(`home_team_id.eq.${team},away_team_id.eq.${team}`)
        .order("game_date", { ascending: false }),
      loadRoster(team, seasonId),
    ]);
    if (g.error) setLoadError(g.error.message);
    const gameRows = (g.data as { id: string; game_date: string; status: string | null; home_team_id: string; away_team_id: string }[] | null) ?? [];
    const ids = gameRows.map((x) => x.id);
    const teamIds = [...new Set(gameRows.flatMap((x) => [x.home_team_id, x.away_team_id]))];
    const [subs, names] = await Promise.all([
      ids.length ? supabase.from("box_score_submission").select("id, game_id, team_id, status, team_score, opponent_score").eq("team_id", team).in("game_id", ids) : { data: [] },
      teamIds.length ? supabase.from("team").select("id, name").in("id", teamIds) : { data: [] },
    ]);
    const nameOf = new Map(((names.data as Team[] | null) ?? []).map((x) => [x.id, x.name]));
    const subOf = new Map(((subs.data as WizardGame["own"][] | null) ?? []).map((x) => [x!.game_id, x]));
    setGames(
      gameRows.map((x) => ({
        id: x.id,
        game_date: x.game_date,
        status: x.status,
        opponent: nameOf.get(x.home_team_id === team ? x.away_team_id : x.home_team_id) ?? "Unknown team",
        own: subOf.get(x.id),
      }))
    );
  }

  useEffect(() => {
    if (!teamId || !season) return;
    (async () => {
      await loadTeam(teamId, season.id);
    })();
    // Reload only when the team or season changes; loadTeam only uses setters and these two values
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [teamId, season]);

  return (
    <DashboardShell width="wide">
      <div className="flex flex-col gap-1">
        <p className="text-sm font-semibold uppercase tracking-wider text-circuit-soft">Team manager{season ? ` · ${season.name}` : ""}</p>
        <h1 className="font-display text-[36px] font-extrabold uppercase leading-none sm:text-[44px]">Upload box score</h1>
        <p className="text-steel">Photo or scan of a FIBA box score sheet, one game per page.</p>
      </div>

      {state === "loading" && <p role="status" className="text-steel">Loading…</p>}
      {state === "signed-out" && (
        <SectionCard title="Sign in first">
          <Button href="/auth">Sign in</Button>
        </SectionCard>
      )}
      {state === "not-allowed" && (
        <SectionCard title="Team managers only">
          <p className="text-steel">Only team managers and league administrators can upload box scores.</p>
        </SectionCard>
      )}
      {state === "no-team" && (
        <SectionCard title="No team or season yet">
          <p className="text-steel">A league administrator needs to add you to a team and create a season first.</p>
        </SectionCard>
      )}
      {state === "ready" && (
        <>
          {teams.length > 1 && (
            <label className="flex max-w-sm flex-col gap-2 text-sm font-semibold">
              Team
              <select
                value={teamId}
                onChange={(e) => setTeamId(e.target.value)}
                className="min-h-12 rounded-xl border border-outline bg-court px-4 text-base text-chalk focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit"
              >
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {loadError && <p role="alert" className="text-sm text-bad">Could not load everything: {loadError}</p>}
          <UploadWizard
            key={teamId}
            userId={userId}
            teamId={teamId}
            teamName={teams.find((t) => t.id === teamId)?.name ?? ""}
            games={games}
            roster={roster}
            earlierPlayers={earlier}
            // The upload page only ever uses the newest season (see the season query above)
            seasonId={season?.id ?? ""}
            reloadRoster={async () => {
              if (season) await loadRoster(teamId, season.id);
            }}
            onSubmitted={() => season && loadTeam(teamId, season.id)}
          />
        </>
      )}
    </DashboardShell>
  );
}
