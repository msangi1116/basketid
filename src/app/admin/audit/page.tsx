"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase-browser";
import PageShell from "@/components/PageShell";
import SectionCard from "@/components/SectionCard";
import Button from "@/components/Button";
import StatusMessage, { type Msg } from "@/components/StatusMessage";

// League administrators only. The database lets only them read audit_log; this page just keeps others away.

type AuditRow = {
  id: number;
  actor_id: string | null;
  action: string;
  table_name: string;
  record_id: string | null;
  hash: string;
  created_at: string;
};

const ACTION_LABELS: Record<string, string> = { INSERT: "Added", UPDATE: "Changed", DELETE: "Deleted" };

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

export default function AuditPage() {
  const router = useRouter();
  const [allowed, setAllowed] = useState(false);
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<Msg>(null);
  const [verifyMsg, setVerifyMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);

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

      const { data, error } = await supabase
        .from("audit_log")
        .select("id, actor_id, action, table_name, record_id, hash, created_at")
        .order("id", { ascending: false })
        .limit(100);
      if (error) {
        setMsg({ kind: "error", text: `Could not load the audit log: ${error.message}` });
        return;
      }
      const list = (data as AuditRow[]) ?? [];
      setRows(list);

      // Names where the database lets an administrator read them
      const actorIds = [...new Set(list.map((r) => r.actor_id).filter(Boolean))] as string[];
      if (actorIds.length) {
        const { data: users } = await supabase.from("app_user").select("id, full_name").in("id", actorIds);
        setNames(
          Object.fromEntries(((users as { id: string; full_name: string | null }[] | null) ?? []).map((u) => [u.id, u.full_name ?? ""]))
        );
      }
    })();
  }, [router]);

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

  if (!allowed) {
    return (
      <PageShell>
        <p className="text-steel">Loading…</p>
      </PageShell>
    );
  }

  const actor = (id: string | null) => (id ? names[id] || `User ${id.slice(0, 8)}` : "System");

  return (
    <PageShell width="wide">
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

      <SectionCard title="Latest 100 changes">
        {msg && <StatusMessage msg={msg} />}
        {!msg && rows.length === 0 && <p className="text-steel">No changes recorded yet.</p>}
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
    </PageShell>
  );
}
