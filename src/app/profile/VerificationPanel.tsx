"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { supabase } from "@/lib/supabase-browser";
import SectionCard from "@/components/SectionCard";
import Button from "@/components/Button";
import { inputClass } from "@/components/FormField";
import ProvenanceChip, { type ProvenanceKind } from "@/components/ProvenanceChip";
import StatusMessage, { type Msg } from "@/components/StatusMessage";
import { getFieldLabels } from "@/lib/public-athlete";
import { outsideKind } from "@/lib/external-stats";
import {
  PROFILE_MODES,
  REQUEST_COLUMNS,
  REQUEST_FIELDS,
  STATUS_TEXT,
  type ProfileMode,
  type RequestField,
  type VerificationRequest,
  type Verifier,
  FIX14_FIELDS,
  fetchProfileMode,
  fieldLabel,
  groupVerifiers,
  hasFix14,
  isMissingFeature,
  requestSchema,
  verifierLabel,
} from "@/lib/verification";

// On My profile: the player chooses "PDF only" or "Verified profile", downloads their PDF, and
// (for a Verified profile) asks a team staff member, another coach or a league official to check details.
// The database checks every rule again: who may be asked, which details, and who may label them.

type Labels = (field: string) => ProvenanceKind;

const dateText = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

export default function VerificationPanel({ athleteId }: { athleteId: string }) {
  const [installed, setInstalled] = useState(true);
  const [mode, setMode] = useState<ProfileMode>("verified");
  const [verifiers, setVerifiers] = useState<Verifier[]>([]);
  const [requests, setRequests] = useState<VerificationRequest[]>([]);
  const [labels, setLabels] = useState<Labels | null>(null);
  // Outside stats and the technical evaluation can be asked for once fix 14 is installed
  const [fix14, setFix14] = useState(false);
  const [modeMsg, setModeMsg] = useState<Msg>(null);
  const [askMsg, setAskMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState("");

  const [verifierId, setVerifierId] = useState("");
  const [fields, setFields] = useState<RequestField[]>([]);
  const [note, setNote] = useState("");
  const noteId = useId();
  const pickerId = useId();

  const load = useCallback(async () => {
    try {
      const m = await fetchProfileMode(supabase, athleteId);
      setInstalled(m.installed);
      setMode(m.mode);
      if (!m.installed) return;
      const [v, r, l, f14] = await Promise.all([
        supabase.rpc("list_verifiers"),
        supabase
          .from("verification_request")
          .select(REQUEST_COLUMNS)
          .eq("athlete_id", athleteId)
          .order("created_at", { ascending: false }),
        getFieldLabels(supabase, athleteId),
        hasFix14(supabase).catch(() => false),
      ]);
      if (v.error || r.error) {
        const err = (v.error ?? r.error)!;
        if (isMissingFeature(err)) return setInstalled(false);
        throw new Error(err.message);
      }
      setVerifiers((v.data as Verifier[] | null) ?? []);
      setRequests((r.data as VerificationRequest[] | null) ?? []);
      setLabels(() => l);
      setFix14(f14);
    } catch (err) {
      setAskMsg({ kind: "error", text: `Could not load verification: ${(err as Error).message}` });
    }
  }, [athleteId]);

  useEffect(() => {
    (async () => {
      await load();
    })();
  }, [load]);

  const pending = requests.filter((r) => r.status === "pending");
  const nameOf = (id: string) => {
    const v = verifiers.find((x) => x.user_id === id);
    return v ? verifierLabel(v) : "A verifier who is no longer listed";
  };

  async function changeMode(next: ProfileMode) {
    if (next === mode) return;
    setBusy("mode");
    setModeMsg(null);
    const { error } = await supabase.from("athlete").update({ profile_mode: next }).eq("id", athleteId);
    if (error) {
      setBusy("");
      return setModeMsg({ kind: "error", text: `Could not change your profile type: ${error.message}` });
    }
    // A PDF-only profile has no open requests: cancel them so coaches don't keep them in their queue
    let cancelNote = "";
    if (next === "pdf_only" && pending.length > 0) {
      const { error: cancelError } = await supabase
        .from("verification_request")
        .update({ status: "cancelled" })
        .in(
          "id",
          pending.map((r) => r.id)
        );
      cancelNote = cancelError
        ? ` Your open requests could not be cancelled: ${cancelError.message}`
        : ` ${pending.length} open request${pending.length === 1 ? " was" : "s were"} cancelled.`;
    }
    setMode(next);
    setBusy("");
    setModeMsg({
      kind: cancelNote.includes("could not") ? "warning" : "success",
      text:
        (next === "pdf_only"
          ? "Saved. Your PDF has no trust labels and you won't get verification requests."
          : "Saved. Your profile shows trust labels and you can ask for verification.") + cancelNote,
    });
    await load();
  }

  async function sendRequest(e: React.FormEvent) {
    e.preventDefault();
    setAskMsg(null);
    const p = requestSchema.safeParse({ verifier_id: verifierId, fields, note });
    if (!p.success) return setAskMsg({ kind: "error", text: p.error.issues[0].message });
    setBusy("ask");
    const { error } = await supabase.from("verification_request").insert({ athlete_id: athleteId, ...p.data });
    setBusy("");
    if (error) {
      const text =
        error.code === "23505"
          ? "You already have an open request with this person. Wait for them or cancel it first."
          : `Could not send the request: ${error.message}`;
      return setAskMsg({ kind: "error", text });
    }
    setVerifierId("");
    setFields([]);
    setNote("");
    setAskMsg({ kind: "success", text: "Request sent. It shows in their verification queue." });
    await load();
  }

  async function cancel(id: string) {
    setBusy(`cancel-${id}`);
    const { error } = await supabase.from("verification_request").update({ status: "cancelled" }).eq("id", id);
    setBusy("");
    if (error) return setAskMsg({ kind: "error", text: `Could not cancel: ${error.message}` });
    await load();
  }

  const groups = groupVerifiers(verifiers);
  const askable = REQUEST_FIELDS.filter(([f]) => fix14 || !FIX14_FIELDS.includes(f));
  const toggle = (f: RequestField) =>
    setFields((cur) => (cur.includes(f) ? cur.filter((x) => x !== f) : [...cur, f]));

  return (
    <>
      <SectionCard id="pdf" title="My profile PDF">
        <p className="mb-4 text-sm text-steel">
          A two-page A4 profile to send to scouts and clubs. It works even while your profile is private.
          {mode === "pdf_only" ? " It has no trust labels." : " You can include or leave out the trust labels."}
        </p>
        <Button href="/profile/pdf" className="w-full">
          Open my profile PDF
        </Button>
      </SectionCard>

      {installed && (
        <SectionCard id="verification" title="Profile type and verification">
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">What do you want your profile for?</legend>
            <div className="grid grid-cols-1 gap-2">
              {PROFILE_MODES.map((o) => (
                <label
                  key={o.value}
                  className={`flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border-2 p-3 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-circuit ${
                    mode === o.value ? "border-ball bg-raised" : "border-line bg-court"
                  }`}
                >
                  <input
                    type="radio"
                    name="profile-mode"
                    value={o.value}
                    checked={mode === o.value}
                    disabled={busy === "mode"}
                    onChange={() => changeMode(o.value)}
                    className="mt-0.5 size-5 shrink-0 accent-ball"
                  />
                  <span className="flex min-w-0 flex-col gap-1">
                    <span className="font-semibold">{o.label}</span>
                    <span className="text-sm text-steel">{o.hint}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <p className="mt-3 text-sm text-steel">
            Showing your profile to scouts on the Players list is a separate choice, under Visibility.
          </p>
          {modeMsg && (
            <div className="mt-3">
              <StatusMessage msg={modeMsg} />
            </div>
          )}

          {mode === "verified" && (
            <form onSubmit={sendRequest} className="mt-6 flex flex-col gap-4 border-t border-line pt-6">
              <h3 className="font-display text-lg uppercase tracking-wider">Ask someone to check your details</h3>
              {verifiers.length === 0 ? (
                <p className="text-sm text-steel">
                  No coaches or league officials are available yet. Coaches appear here once the league has
                  added them to a team.
                </p>
              ) : (
                <>
                  <div className="flex flex-col gap-2">
                    <label htmlFor={pickerId} className="text-sm font-semibold">
                      Who should check them?
                    </label>
                    <select
                      id={pickerId}
                      className={inputClass}
                      value={verifierId}
                      onChange={(e) => setVerifierId(e.target.value)}
                      required
                    >
                      <option value="">Choose a person</option>
                      {(
                        [
                          ["Your team", groups.ownTeam],
                          ["Other coaches", groups.coaches],
                          ["League officials", groups.officials],
                        ] as const
                      ).map(
                        ([title, list]) =>
                          list.length > 0 && (
                            <optgroup key={title} label={title}>
                              {list.map((v) => (
                                <option key={v.user_id} value={v.user_id}>
                                  {verifierLabel(v)}
                                </option>
                              ))}
                            </optgroup>
                          )
                      )}
                    </select>
                    <p className="text-sm text-steel">
                      Your team&apos;s staff give the <ProvenanceChip kind="team_verified" /> label. Anyone else
                      you choose gives <ProvenanceChip kind="coach_verified" />. They never see your date of birth.
                    </p>
                  </div>

                  <fieldset>
                    <legend className="mb-2 text-sm font-semibold">Which details?</legend>
                    <ul className="flex flex-col gap-2">
                      {askable.map(([f, text]) => {
                        const kind = outsideKind(labels?.(f) ?? "player_provided");
                        const id = `ask-${f}`;
                        return (
                          <li key={f} className="flex min-h-12 items-center gap-3 rounded-xl bg-raised px-3 py-2">
                            <input
                              id={id}
                              type="checkbox"
                              checked={fields.includes(f)}
                              onChange={() => toggle(f)}
                              className="size-5 shrink-0 accent-ball"
                            />
                            <label htmlFor={id} className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2">
                              <span className="font-semibold">{text}</span>
                              <ProvenanceChip kind={kind} />
                            </label>
                          </li>
                        );
                      })}
                    </ul>
                  </fieldset>

                  <div className="flex flex-col gap-2">
                    <label htmlFor={noteId} className="text-sm font-semibold">
                      Note (optional)
                    </label>
                    <textarea
                      id={noteId}
                      rows={3}
                      maxLength={300}
                      className={inputClass}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="For example: you coached me at Urunani BBC in 2026."
                    />
                  </div>

                  <Button type="submit" disabled={busy === "ask"} className="w-full">
                    {busy === "ask" ? "Sending…" : "Send request"}
                  </Button>
                </>
              )}
              {askMsg && <StatusMessage msg={askMsg} />}
            </form>
          )}

          {requests.length > 0 && (
            <div className="mt-6 flex flex-col gap-3 border-t border-line pt-6">
              <h3 className="font-display text-lg uppercase tracking-wider">My requests</h3>
              <ul className="flex flex-col gap-2">
                {requests.map((r) => (
                  <li key={r.id} className="flex flex-col gap-2 rounded-xl bg-raised p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold">{nameOf(r.verifier_id)}</span>
                      <span className="rounded-full border border-outline px-2 py-0.5 text-xs font-semibold">
                        {STATUS_TEXT[r.status]}
                      </span>
                    </div>
                    <p className="text-sm text-steel">
                      {r.fields.map(fieldLabel).join(", ")} · sent {dateText(r.created_at)}
                      {r.decided_at && ` · ${STATUS_TEXT[r.status].toLowerCase()} ${dateText(r.decided_at)}`}
                    </p>
                    {r.status === "pending" && (
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={busy === `cancel-${r.id}`}
                        onClick={() => cancel(r.id)}
                        className="self-start"
                      >
                        Cancel request
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {mode !== "verified" && askMsg && (
            <div className="mt-3">
              <StatusMessage msg={askMsg} />
            </div>
          )}
        </SectionCard>
      )}
    </>
  );
}
