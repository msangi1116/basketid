"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase-browser";
import SectionCard from "@/components/SectionCard";
import Button from "@/components/Button";
import StatusMessage, { type Msg } from "@/components/StatusMessage";
import { Columns } from "@/components/charts";
import { formatGameDate } from "@/lib/box-scores";
import { athletesPerMonth, openDiscrepancies, type MonthCount } from "@/lib/dashboard";
import { useT } from "@/components/T";
import { DashboardHeading, Empty, Figure, tableClass, tdClass, thClass } from "./parts";

// League administrators only (the database lets only them read audit_log and every submission).
// Read-only, except the "Verify audit chain" button, which runs the read-only check verify_audit_chain().

const MONTHS = 6;
const ACTION_LABELS: Record<string, string> = { INSERT: "Added", UPDATE: "Changed", DELETE: "Deleted" };

type Discrepancy = { gameId: string; date: string; home: string; away: string };
type AuditRow = { id: number; action: string; table_name: string; actor_id: string | null; created_at: string };

type Data = {
  athletes: number;
  teams: number;
  officialGames: number;
  months: MonthCount[];
  discrepancies: Discrepancy[];
  audit: AuditRow[];
  names: Record<string, string>;
};

async function load(): Promise<Data> {
  const now = new Date();
  const since = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (MONTHS - 1), 1)).toISOString();
  const [a, t, o, recent, d, log] = await Promise.all([
    supabase.from("athlete").select("id", { count: "exact", head: true }),
    supabase.from("team").select("id", { count: "exact", head: true }),
    supabase.from("official_results").select("game_id", { count: "exact", head: true }),
    supabase.from("athlete").select("created_at").gte("created_at", since).limit(5000),
    // reconcile_game() stores "disputed" on the submissions when the two teams' entries don't match
    supabase.from("box_score_submission").select("game_id, status").eq("status", "disputed"),
    supabase.from("audit_log").select("id, action, table_name, actor_id, created_at").order("id", { ascending: false }).limit(8),
  ]);
  const err = a.error ?? t.error ?? recent.error ?? d.error ?? log.error;
  if (err) throw new Error(err.message);

  const subs = (d.data as { game_id: string; status: string | null }[] | null) ?? [];
  const gameIds = [...new Set(subs.map((s) => s.game_id))];
  const g = gameIds.length
    ? await supabase.from("game").select("id, game_date, status, home_team_id, away_team_id").in("id", gameIds)
    : { data: [] };
  const games = (g.data as { id: string; game_date: string; status: string | null; home_team_id: string; away_team_id: string }[] | null) ?? [];
  const open = openDiscrepancies(subs, (id) => games.find((x) => x.id === id)?.status);

  const audit = (log.data as AuditRow[] | null) ?? [];
  const teamIds = [...new Set(games.flatMap((x) => [x.home_team_id, x.away_team_id]))];
  const actorIds = [...new Set(audit.map((x) => x.actor_id).filter(Boolean))] as string[];
  const [tn, an] = await Promise.all([
    teamIds.length ? supabase.from("team").select("id, name").in("id", teamIds) : { data: [] },
    actorIds.length ? supabase.from("app_user").select("id, full_name").in("id", actorIds) : { data: [] },
  ]);
  const teamName = new Map(((tn.data as { id: string; name: string }[] | null) ?? []).map((x) => [x.id, x.name]));

  return {
    athletes: a.count ?? 0,
    teams: t.count ?? 0,
    officialGames: o.count ?? 0,
    months: athletesPerMonth(((recent.data as { created_at: string | null }[] | null) ?? []).map((x) => x.created_at), MONTHS, now),
    discrepancies: open
      .map((id) => games.find((x) => x.id === id)!)
      .filter(Boolean)
      .sort((x, y) => y.game_date.localeCompare(x.game_date))
      .map((x) => ({
        gameId: x.id,
        date: x.game_date,
        home: teamName.get(x.home_team_id) ?? "Unknown team",
        away: teamName.get(x.away_team_id) ?? "Unknown team",
      })),
    audit,
    names: Object.fromEntries(((an.data as { id: string; full_name: string | null }[] | null) ?? []).map((x) => [x.id, x.full_name ?? "Unnamed user"])),
  };
}

const formatTime = (t: string) =>
  new Date(t).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export default function AdminDashboard() {
  const t = useT();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [chain, setChain] = useState<Msg>(null);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        setData(await load());
      } catch (e) {
        setError((e as Error).message);
      }
    })();
  }, []);

  // Same check and wording as on /admin/audit
  async function verifyChain() {
    setChain(null);
    setChecking(true);
    const { data: answer, error: rpcError } = await supabase.rpc("verify_audit_chain");
    setChecking(false);
    if (rpcError) return setChain({ kind: "error", text: `Could not check the chain: ${rpcError.message}` });
    const result = (Array.isArray(answer) ? answer[0] : answer) as { is_valid: boolean; first_broken_id: number | null } | null;
    setChain(
      result?.is_valid
        ? { kind: "success", text: "Chain intact. Every row's hash matches the row before it." }
        : { kind: "error", text: `Tampering detected at row ${result?.first_broken_id ?? "unknown"}.` }
    );
  }

  const heading = <DashboardHeading kicker={t("League administrator", "Msimamizi wa ligi")} title={t("League overview", "Muhtasari wa ligi")} />;
  if (error) return <>{heading}<StatusMessage msg={{ kind: "error", text: `Could not load the dashboard: ${error}` }} /></>;
  if (!data) return <>{heading}<p role="status" className="text-steel">{t("Loading the league…", "Inapakia ligi…")}</p></>;

  const newThisMonth = data.months.at(-1)?.count ?? 0;

  return (
    <>
      {heading}

      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <Figure tone="light" label="Athletes" value={data.athletes} note={`${newThisMonth} new this month`} />
        <Figure tone="light" label="Teams" value={data.teams} />
        <Figure tone="light" label="Official games" value={data.officialGames} />
        <Figure tone="light" label="Open discrepancies" value={data.discrepancies.length} note="disputed, not yet Official" />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <SectionCard tone="light" title={t("New athletes", "Wachezaji wapya")}>
          <Columns title={`New athlete profiles in each of the last ${MONTHS} months`} data={data.months.map((m) => ({ label: m.label, value: m.count }))} />
        </SectionCard>

        <SectionCard title={t("Open discrepancies", "Tofauti zilizo wazi")}>
          {data.discrepancies.length === 0 ? (
            <Empty>No disputed games. Every pair of box scores either matches or is still waiting for the other team.</Empty>
          ) : (
            <ul className="flex flex-col gap-2">
              {data.discrepancies.slice(0, 6).map((x) => (
                <li key={x.gameId} className="flex flex-col gap-0.5 rounded-xl bg-raised p-3 text-sm">
                  <span className="font-semibold break-words">
                    {x.home} vs {x.away}
                  </span>
                  <span className="text-steel">{formatGameDate(x.date)} · Disputed: the two entries don&apos;t match</span>
                </li>
              ))}
            </ul>
          )}
          <Link href="/admin#game-results" className="mt-3 inline-flex min-h-12 items-center font-semibold text-circuit-soft underline underline-offset-4">
            Open game results
          </Link>
        </SectionCard>
      </div>

      <SectionCard title={t("Audit log", "Kumbukumbu za ukaguzi")}>
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
          <Button onClick={verifyChain} disabled={checking}>
            {checking ? "Checking…" : "Verify audit chain"}
          </Button>
          <Link href="/admin/audit" className="inline-flex min-h-12 items-center font-semibold text-circuit-soft underline underline-offset-4">
            Open the full audit log
          </Link>
        </div>
        {chain && (
          <div className="mb-4">
            <StatusMessage msg={chain} />
          </div>
        )}
        {data.audit.length === 0 ? (
          <Empty>No changes recorded yet.</Empty>
        ) : (
          <div className="-mx-4 overflow-x-auto px-4">
            <table className={tableClass}>
              <caption className="sr-only">The most recent changes recorded in the audit log</caption>
              <thead>
                <tr>
                  <th scope="col" className={thClass}>Row</th>
                  <th scope="col" className={thClass}>When</th>
                  <th scope="col" className={thClass}>Who</th>
                  <th scope="col" className={thClass}>Change</th>
                </tr>
              </thead>
              <tbody>
                {data.audit.map((r) => (
                  <tr key={r.id}>
                    <td className={`${tdClass} tabular-nums text-steel`}>{r.id}</td>
                    <td className={`${tdClass} whitespace-nowrap`}>{formatTime(r.created_at)}</td>
                    <td className={`${tdClass} break-words`}>{r.actor_id ? (data.names[r.actor_id] ?? "Unknown user") : "System"}</td>
                    <td className={tdClass}>
                      {ACTION_LABELS[r.action] ?? r.action} <span className="text-steel">{r.table_name.replace(/_/g, " ")}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </>
  );
}
