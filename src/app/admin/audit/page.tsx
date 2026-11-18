"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase-browser";
import DashboardShell from "@/components/DashboardShell";
import SectionCard from "@/components/SectionCard";
import Button from "@/components/Button";
import { inputClass } from "@/components/FormField";
import StatusMessage, { type Msg } from "@/components/StatusMessage";
import {
  AUDITED_TABLES,
  AUDIT_ACTIONS,
  NO_AUDIT_FILTERS,
  auditCsv,
  auditFilterSchema,
  dayRange,
  type AuditCsvRow,
  type AuditFilters,
} from "@/lib/audit";

// League administrators only. The database lets only them read audit_log; this page just keeps others away.

type AuditRow = AuditCsvRow;

const ACTION_LABELS: Record<string, string> = { INSERT: "Added", UPDATE: "Changed", DELETE: "Deleted" };
const SHOWN = 100;
// The database hands back at most 1000 rows per request, so a larger export is read in pages
const EXPORT_PAGE = 1000;
const EXPORT_MAX = 10000;
const COLUMNS = "id, actor_id, action, table_name, record_id, prev_hash, hash, created_at";

function formatTime(t: string) {
  return new Date(t).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

// The audit query with the chosen filters applied
function auditQuery(f: AuditFilters) {
  let q = supabase.from("audit_log").select(COLUMNS).order("id", { ascending: false });
  if (f.actor) q = q.eq("actor_id", f.actor);
  if (f.table) q = q.eq("table_name", f.table);
  if (f.action) q = q.eq("action", f.action);
  const { start, end } = dayRange(f.from, f.to);
  if (start) q = q.gte("created_at", start);
  if (end) q = q.lt("created_at", end);
  return q;
}

export default function AuditPage() {
  const router = useRouter();
  const [allowed, setAllowed] = useState(false);
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<Msg>(null);
  const [verifyMsg, setVerifyMsg] = useState<Msg>(null);
  const [exportMsg, setExportMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  // What is typed in the form, and the filters the list was last loaded with
  const [draft, setDraft] = useState<AuditFilters>(NO_AUDIT_FILTERS);
  const [applied, setApplied] = useState<AuditFilters>(NO_AUDIT_FILTERS);

  const load = useCallback(async (f: AuditFilters) => {
    setMsg(null);
    const { data, error } = await auditQuery(f).limit(SHOWN);
    if (error) {
      setRows([]);
      setMsg({ kind: "error", text: `Could not load the audit log: ${error.message}` });
      return;
    }
    setRows((data as AuditRow[]) ?? []);
  }, []);

  useEffect(() => {
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      const { data: me } = user
        ? await supabase.from("app_user").select("role").eq("id", user.id).maybeSingle()
        : { data: null };
      if (me?.role !== "league_admin") {
        router.replace("/auth");
        return;
      }
      setAllowed(true);

      // Every account, for the "who" filter and for names in the list (administrators may read app_user)
      const { data: users } = await supabase.from("app_user").select("id, full_name").order("full_name").limit(1000);
      setNames(
        Object.fromEntries(((users as { id: string; full_name: string | null }[] | null) ?? []).map((u) => [u.id, u.full_name ?? ""]))
      );
      await load(NO_AUDIT_FILTERS);
    })();
  }, [router, load]);

  async function verify() {
    setVerifyMsg(null);
    setBusy(true);
    const { data, error } = await supabase.rpc("verify_audit_chain");
    setBusy(false);
    if (error) return setVerifyMsg({ kind: "error", text: `Could not check the chain: ${error.message}` });
    const result = (Array.isArray(data) ? data[0] : data) as { is_valid: boolean; first_broken_id: number | null } | null;
    if (result?.is_valid) {
      setVerifyMsg({ kind: "success", text: "Chain intact. Every row's hash matches the row before it." });
    } else {
      setVerifyMsg({ kind: "error", text: `Tampering detected at row ${result?.first_broken_id ?? "unknown"}.` });
    }
  }

  async function applyFilters(e: React.FormEvent) {
    e.preventDefault();
    setExportMsg(null);
    const parsed = auditFilterSchema.safeParse(draft);
    if (!parsed.success) return setMsg({ kind: "error", text: parsed.error.issues[0].message });
    setApplied(parsed.data);
    await load(parsed.data);
  }

  async function clearFilters() {
    setDraft(NO_AUDIT_FILTERS);
    setApplied(NO_AUDIT_FILTERS);
    setExportMsg(null);
    await load(NO_AUDIT_FILTERS);
  }

  // Every row matching the applied filters (up to EXPORT_MAX), downloaded as a CSV file
  async function exportCsv() {
    setExportMsg(null);
    setExporting(true);
    const all: AuditRow[] = [];
    let failed: string | null = null;
    for (let from = 0; from < EXPORT_MAX; from += EXPORT_PAGE) {
      const { data, error } = await auditQuery(applied).range(from, from + EXPORT_PAGE - 1);
      if (error) {
        failed = error.message;
        break;
      }
      const page = (data as AuditRow[]) ?? [];
      all.push(...page);
      if (page.length < EXPORT_PAGE) break;
    }
    setExporting(false);
    if (failed) return setExportMsg({ kind: "error", text: `Could not export: ${failed}` });
    if (all.length === 0) return setExportMsg({ kind: "warning", text: "No rows match these filters, so there is nothing to export." });

    const blob = new Blob([auditCsv(all, actorName)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `basketid-audit-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setExportMsg({
      kind: all.length >= EXPORT_MAX ? "warning" : "success",
      text:
        all.length >= EXPORT_MAX
          ? `Exported the newest ${EXPORT_MAX} rows. Narrow the dates to export older ones.`
          : `Exported ${all.length} row${all.length === 1 ? "" : "s"}.`,
    });
  }

  if (!allowed) {
    return (
      <DashboardShell>
        <p className="text-steel">Loading…</p>
      </DashboardShell>
    );
  }

  const actor = (id: string | null) => (id ? names[id] || `User ${id.slice(0, 8)}` : "System");
  const actorName = (id: string | null) => (id ? names[id] ?? "" : "System");
  const set = (key: keyof AuditFilters) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setDraft((d) => ({ ...d, [key]: e.target.value }));
  const isFiltered = Object.values(applied).some(Boolean);

  return (
    <DashboardShell width="wide">
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-[44px] font-extrabold uppercase leading-none">
          Audit <span className="text-ball">log</span>
        </h1>
        <p className="text-steel">
          Every change to athletes, rosters, games, box scores, labels and photos is recorded here. Each row carries
          the hash of the row before it, so any edit to the history breaks the chain.
        </p>
      </div>

      <SectionCard title="Check the chain">
        <div className="flex flex-col gap-3">
          <Button onClick={verify} disabled={busy} className="w-full sm:w-auto sm:self-start">
            {busy ? "Checking…" : "Verify chain"}
          </Button>
          {verifyMsg && <StatusMessage msg={verifyMsg} />}
        </div>
      </SectionCard>

      <SectionCard title="Filter and export">
        <form onSubmit={applyFilters} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
          <label className="flex flex-col gap-2 text-sm font-semibold">
            Who
            <select value={draft.actor} onChange={set("actor")} className={inputClass}>
              <option value="">Anyone</option>
              {Object.entries(names).map(([id, name]) => (
                <option key={id} value={id}>
                  {name || `User ${id.slice(0, 8)}`}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-2 text-sm font-semibold">
            Table
            <select value={draft.table} onChange={set("table")} className={inputClass}>
              <option value="">Any table</option>
              {AUDITED_TABLES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-2 text-sm font-semibold">
            Change
            <select value={draft.action} onChange={set("action")} className={inputClass}>
              <option value="">Any change</option>
              {AUDIT_ACTIONS.map((a) => (
                <option key={a} value={a}>
                  {ACTION_LABELS[a]}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-2 text-sm font-semibold">
            From
            <input type="date" value={draft.from} onChange={set("from")} className={inputClass} />
          </label>
          <label className="flex flex-col gap-2 text-sm font-semibold">
            To
            <input type="date" value={draft.to} onChange={set("to")} className={inputClass} />
          </label>
          <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-5">
            <Button type="submit">Apply filters</Button>
            <Button type="button" variant="secondary" onClick={clearFilters}>
              Clear
            </Button>
            <Button type="button" variant="secondary" onClick={exportCsv} disabled={exporting}>
              {exporting ? "Exporting…" : "Export CSV"}
            </Button>
          </div>
        </form>
        <p className="mt-3 text-sm text-steel">
          The export holds every row that matches the applied filters, with both hashes, so the chain can be checked
          outside BasketID. Times are in UTC.
        </p>
        {exportMsg && <StatusMessage msg={exportMsg} />}
      </SectionCard>

      <SectionCard title={isFiltered ? `Latest ${SHOWN} matching changes` : `Latest ${SHOWN} changes`}>
        {msg && <StatusMessage msg={msg} />}
        {!msg && rows.length === 0 && (
          <p className="text-steel">{isFiltered ? "No changes match these filters." : "No changes recorded yet."}</p>
        )}
        <ol className="grid gap-2 md:grid-cols-2">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-col gap-1 rounded-xl bg-raised p-3 text-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-semibold">
                  {ACTION_LABELS[r.action] ?? r.action} · {r.table_name}
                </span>
                <span className="text-xs text-steel">Row {r.id}</span>
              </div>
              <span className="text-steel">
                <time dateTime={r.created_at}>{formatTime(r.created_at)}</time> · {actor(r.actor_id)}
              </span>
              <span className="break-all font-mono text-xs text-steel">
                Record {r.record_id ? r.record_id.slice(0, 8) : "–"} · Hash {r.hash.slice(0, 12)}
              </span>
            </li>
          ))}
        </ol>
      </SectionCard>
    </DashboardShell>
  );
}
