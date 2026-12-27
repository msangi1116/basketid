"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase-browser";
import SectionCard from "@/components/SectionCard";
import Button from "@/components/Button";
import ProvenanceChip, { type ProvenanceKind } from "@/components/ProvenanceChip";
import StatusMessage, { type Msg } from "@/components/StatusMessage";
import { getFieldLabels } from "@/lib/public-athlete";
import {
  REQUEST_ATHLETE_COLUMNS,
  REQUEST_COLUMNS,
  type VerificationRequest,
  fieldLabel,
  isMissingFeature,
  labelForVerifier,
  loadRequestExtras,
  requestValueText,
} from "@/lib/verification";
import { outsideKind } from "@/lib/external-stats";

// Requests that players sent to the signed-in coach or league official (database fix 13).
// While a request is waiting, the database lets this person read the player's profile (never the
// date of birth) and label only the requested details. Staff of the player's own team write
// Team-Verified, as in "Verify details"; anyone else writes Coach-Verified.

type Item = {
  request: VerificationRequest;
  athlete: Record<string, unknown> & { id: string; full_name: string };
  labelOf: (field: string) => ProvenanceKind;
  ownTeam: boolean;
};

const dateText = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

export default function VerificationRequests({ userId, teamIds }: { userId: string; teamIds: string[] }) {
  const [installed, setInstalled] = useState(true);
  const [items, setItems] = useState<Item[]>([]);
  const [ticked, setTicked] = useState<Record<string, string[]>>({});
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState("");
  // A string, so a new array with the same teams doesn't reload the list
  const teamKey = teamIds.join(",");

  const load = useCallback(async () => {
    const myTeams = teamKey ? teamKey.split(",") : [];
    const { data, error } = await supabase
      .from("verification_request")
      .select(REQUEST_COLUMNS)
      .eq("verifier_id", userId)
      .eq("status", "pending")
      .order("created_at");
    if (error) {
      if (isMissingFeature(error)) return setInstalled(false);
      return setMsg({ kind: "error", text: `Could not load requests: ${error.message}` });
    }
    const requests = (data as VerificationRequest[] | null) ?? [];
    const loaded = await Promise.all(
      requests.map(async (request): Promise<Item | null> => {
        const [a, labelOf, roster] = await Promise.all([
          supabase.from("athlete").select(REQUEST_ATHLETE_COLUMNS).eq("id", request.athlete_id).maybeSingle(),
          getFieldLabels(supabase, request.athlete_id),
          myTeams.length
            ? supabase.from("roster_entry").select("team_id").eq("athlete_id", request.athlete_id).in("team_id", myTeams)
            : Promise.resolve({ data: [] as { team_id: string }[] }),
        ]);
        if (!a.data) return null;
        // Outside stats and the technical evaluation are read on their own (fix 14), only when asked for
        let extras: Record<string, string | null> = {};
        try {
          extras = await loadRequestExtras(supabase, request.athlete_id, request.fields);
        } catch (err) {
          setMsg({ kind: "warning", text: `Some details could not be loaded: ${(err as Error).message}` });
        }
        return {
          request,
          athlete: { ...(a.data as Item["athlete"]), ...extras },
          labelOf,
          ownTeam: ((roster.data as { team_id: string }[] | null) ?? []).length > 0,
        };
      })
    );
    const ready = loaded.filter(Boolean) as Item[];
    setItems(ready);
    // Every requested detail that has a value starts ticked
    setTicked(
      Object.fromEntries(
        ready.map((it) => [
          it.request.id,
          it.request.fields.filter((f) => requestValueText(f, it.athlete[f]) !== null),
        ])
      )
    );
  }, [userId, teamKey]);

  useEffect(() => {
    (async () => {
      await load();
    })();
  }, [load]);

  function toggle(requestId: string, field: string) {
    setTicked((t) => {
      const cur = t[requestId] ?? [];
      return { ...t, [requestId]: cur.includes(field) ? cur.filter((f) => f !== field) : [...cur, field] };
    });
  }

  async function label(item: Item, fields: string[], provenance: string) {
    return supabase.from("field_provenance").insert(
      fields.map((field) => ({
        table_name: "athlete",
        record_id: item.athlete.id,
        field_name: field,
        provenance,
        set_by: userId,
      }))
    );
  }

  async function confirm(item: Item) {
    const fields = ticked[item.request.id] ?? [];
    if (fields.length === 0) {
      return setMsg({ kind: "error", text: "Tick at least one detail you have checked, or decline the request." });
    }
    setBusy(item.request.id);
    setMsg(null);
    // Own-team staff try the stronger Team-Verified label first; if the team rule doesn't allow it
    // (for example an old season), the request still lets them give Coach-Verified.
    let { error } = await label(item, fields, labelForVerifier(item.ownTeam));
    if (error && item.ownTeam) ({ error } = await label(item, fields, labelForVerifier(false)));
    if (!error) {
      ({ error } = await supabase
        .from("verification_request")
        .update({ status: "completed" })
        .eq("id", item.request.id));
    }
    setBusy("");
    if (error) return setMsg({ kind: "error", text: `Could not save: ${error.message}` });
    setMsg({ kind: "success", text: `Saved. ${fields.length} detail${fields.length === 1 ? "" : "s"} of ${item.athlete.full_name} confirmed.` });
    await load();
  }

  async function decline(item: Item) {
    setBusy(item.request.id);
    setMsg(null);
    const { error } = await supabase
      .from("verification_request")
      .update({ status: "declined" })
      .eq("id", item.request.id);
    setBusy("");
    if (error) return setMsg({ kind: "error", text: `Could not decline: ${error.message}` });
    setMsg({ kind: "success", text: `Declined. ${item.athlete.full_name} can see that you declined.` });
    await load();
  }

  if (!installed) return null;

  return (
    <SectionCard id="requests" title="Verification requests">
      <p className="mb-4 text-sm text-steel">
        Players who chose you to check their details. Only tick what you know is true, for example because you
        coached the player or measured them yourself.
      </p>
      {items.length === 0 ? (
        <p className="text-steel">No requests waiting.</p>
      ) : (
        <ul className="flex flex-col gap-4">
          {items.map((item) => {
            const give: ProvenanceKind = item.ownTeam ? "team_verified" : "coach_verified";
            return (
              <li key={item.request.id} className="flex flex-col gap-3 rounded-xl border border-line bg-raised p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-display text-xl font-bold uppercase">{item.athlete.full_name}</span>
                  <span className="text-sm text-steel">Sent {dateText(item.request.created_at)}</span>
                </div>
                {item.request.note && (
                  <p className="rounded-lg border-l-2 border-ball bg-court px-3 py-2 text-sm">“{item.request.note}”</p>
                )}
                <ul className="flex flex-col gap-2">
                  {item.request.fields.map((f) => {
                    const value = requestValueText(f, item.athlete[f]);
                    const id = `req-${item.request.id}-${f}`;
                    return (
                      <li key={f} className="flex min-h-12 items-center gap-3 rounded-lg bg-court px-3 py-2">
                        {value !== null ? (
                          <input
                            id={id}
                            type="checkbox"
                            checked={(ticked[item.request.id] ?? []).includes(f)}
                            onChange={() => toggle(item.request.id, f)}
                            className="size-5 shrink-0 accent-ball"
                          />
                        ) : (
                          <span className="size-5 shrink-0" aria-hidden />
                        )}
                        <label htmlFor={value !== null ? id : undefined} className="flex min-w-0 flex-1 flex-col gap-1">
                          <span className="text-sm text-steel">{fieldLabel(f)}</span>
                          <span className="font-semibold break-words whitespace-pre-line">{value ?? "Not filled in"}</span>
                        </label>
                        <ProvenanceChip kind={outsideKind(item.labelOf(f))} />
                      </li>
                    );
                  })}
                </ul>
                <p className="flex flex-wrap items-center gap-2 text-sm text-steel">
                  Ticked details will show as <ProvenanceChip kind={give} />
                </p>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Button onClick={() => confirm(item)} disabled={busy === item.request.id} className="flex-1">
                    {busy === item.request.id ? "Saving…" : "Confirm ticked details"}
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => decline(item)}
                    disabled={busy === item.request.id}
                    className="flex-1"
                  >
                    Decline
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {msg && (
        <div className="mt-4">
          <StatusMessage msg={msg} />
        </div>
      )}
    </SectionCard>
  );
}
