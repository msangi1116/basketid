"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { supabase } from "@/lib/supabase-browser";
import SectionCard from "@/components/SectionCard";
import Button from "@/components/Button";
import FormField, { inputClass } from "@/components/FormField";
import ProvenanceChip, { type ProvenanceKind } from "@/components/ProvenanceChip";
import StatusMessage, { type Msg } from "@/components/StatusMessage";
import { getFieldLabels } from "@/lib/public-athlete";
import { isMissingFeature } from "@/lib/verification";
import {
  EXTERNAL_STAT_COLUMNS,
  EXTERNAL_STATS_FIELD,
  LEVELS,
  MAX_EXTERNAL_ROWS,
  SECTION_TITLE,
  STAT_KEYS,
  TECHNICAL_EVALUATION_FIELD,
  TECHNICAL_EVALUATION_MAX,
  emptyExternalStatForm,
  externalStatSchema,
  outsideKind,
  rowHeading,
  sortExternalStats,
  statTiles,
  technicalEvaluationSchema,
  toExternalStatForm,
  type ExternalStat,
  type ExternalStatForm,
} from "@/lib/external-stats";

// On My profile: seasons from competitions outside BasketID, and the technical evaluation (fix 14).
// Each is saved on its own, not with the big profile form. They are kept apart from BasketID averages,
// which only come from Official games. Any change makes the label Player-Provided again (the database
// does that, not this page). Hidden until fix 14 is installed.

export default function OutsideStatsPanel({ athleteId }: { athleteId: string }) {
  const [installed, setInstalled] = useState(true);
  const [rows, setRows] = useState<ExternalStat[]>([]);
  const [labels, setLabels] = useState<{ of: (f: string) => ProvenanceKind } | null>(null);
  const [editing, setEditing] = useState<string | null>(null); // a row id, "new", or null
  const [form, setForm] = useState<ExternalStatForm>(emptyExternalStatForm);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [statsMsg, setStatsMsg] = useState<Msg>(null);
  const [evaluation, setEvaluation] = useState("");
  const [evalMsg, setEvalMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState("");
  const evalId = useId();
  const levelId = useId();
  const noteId = useId();

  const load = useCallback(async () => {
    const [s, a, l] = await Promise.all([
      supabase.from("external_stat").select(EXTERNAL_STAT_COLUMNS).eq("athlete_id", athleteId),
      supabase.from("athlete").select(TECHNICAL_EVALUATION_FIELD).eq("id", athleteId).maybeSingle(),
      getFieldLabels(supabase, athleteId),
    ]);
    const err = s.error ?? a.error;
    if (err) {
      if (isMissingFeature(err)) return setInstalled(false);
      return setStatsMsg({ kind: "error", text: `Could not load your outside stats: ${err.message}` });
    }
    setRows(sortExternalStats((s.data as ExternalStat[] | null) ?? []));
    setEvaluation((a.data as { technical_evaluation?: string | null } | null)?.technical_evaluation ?? "");
    setLabels({ of: l });
  }, [athleteId]);

  useEffect(() => {
    (async () => {
      await load();
    })();
  }, [load]);

  if (!installed) return null;

  const statsKind = outsideKind(labels?.of(EXTERNAL_STATS_FIELD) ?? "player_provided");
  const evalKind = outsideKind(labels?.of(TECHNICAL_EVALUATION_FIELD) ?? "player_provided");
  const set = <K extends keyof ExternalStatForm>(k: K, v: string) => setForm((f) => ({ ...f, [k]: v }));

  function startEdit(row: ExternalStat | null) {
    setStatsMsg(null);
    setConfirmDelete(null);
    setEditing(row ? row.id : "new");
    setForm(row ? toExternalStatForm(row) : emptyExternalStatForm());
  }

  async function saveRow(e: React.FormEvent) {
    e.preventDefault();
    setStatsMsg(null);
    const p = externalStatSchema.safeParse(form);
    if (!p.success) return setStatsMsg({ kind: "error", text: p.error.issues[0].message });
    setBusy("row");
    const { error } =
      editing === "new"
        ? await supabase.from("external_stat").insert({ ...p.data, athlete_id: athleteId })
        : await supabase.from("external_stat").update(p.data).eq("id", editing!);
    setBusy("");
    if (error) return setStatsMsg({ kind: "error", text: `Could not save: ${error.message}` });
    setEditing(null);
    setStatsMsg({
      kind: "success",
      text:
        statsKind === "player_provided"
          ? "Saved."
          : "Saved. Because the numbers changed, they show as Player-Provided until they are checked again.",
    });
    await load();
  }

  async function deleteRow(id: string) {
    setBusy(`delete-${id}`);
    setStatsMsg(null);
    const { error } = await supabase.from("external_stat").delete().eq("id", id);
    setBusy("");
    setConfirmDelete(null);
    if (error) return setStatsMsg({ kind: "error", text: `Could not delete: ${error.message}` });
    if (editing === id) setEditing(null);
    setStatsMsg({ kind: "success", text: "Deleted." });
    await load();
  }

  async function saveEvaluation(e: React.FormEvent) {
    e.preventDefault();
    setEvalMsg(null);
    const p = technicalEvaluationSchema.safeParse(evaluation);
    if (!p.success) return setEvalMsg({ kind: "error", text: p.error.issues[0].message });
    setBusy("eval");
    const { error } = await supabase
      .from("athlete")
      .update({ technical_evaluation: p.data })
      .eq("id", athleteId);
    setBusy("");
    if (error) return setEvalMsg({ kind: "error", text: `Could not save: ${error.message}` });
    setEvalMsg({ kind: "success", text: "Saved." });
    await load();
  }

  const rowForm = (
    <form onSubmit={saveRow} className="flex flex-col gap-4 rounded-xl border border-ball bg-raised p-4">
      <h3 className="font-display text-lg uppercase tracking-wider">
        {editing === "new" ? "Add a season" : "Edit season"}
      </h3>
      <FormField
        label="Competition or league"
        placeholder="For example NJCAA Division I"
        maxLength={120}
        required
        value={form.competition}
        onChange={(e) => set("competition", e.target.value)}
      />
      <FormField
        label="Team (optional)"
        placeholder="For example Navarro College"
        maxLength={120}
        value={form.team}
        onChange={(e) => set("team", e.target.value)}
      />
      <div className="grid grid-cols-2 gap-3">
        <FormField
          label="Season"
          placeholder="2024/25"
          maxLength={20}
          required
          value={form.season_label}
          onChange={(e) => set("season_label", e.target.value)}
        />
        <div className="flex flex-col gap-2">
          <label htmlFor={levelId} className="text-sm font-semibold">
            Level (optional)
          </label>
          <select id={levelId} className={inputClass} value={form.level} onChange={(e) => set("level", e.target.value)}>
            <option value="">Not set</option>
            {LEVELS.map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
        </div>
      </div>
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">Numbers (leave empty what you don&apos;t know)</legend>
        <div className="grid grid-cols-3 gap-3">
          {STAT_KEYS.map(([k, label]) => (
            <FormField
              key={k}
              label={label}
              inputMode={k === "games" ? "numeric" : "decimal"}
              maxLength={5}
              value={form[k]}
              onChange={(e) => set(k, e.target.value)}
            />
          ))}
        </div>
        <p className="mt-2 text-sm text-steel">
          Games 0 to 200. Per-game numbers and percentages 0 to 100, one decimal place.
        </p>
      </fieldset>
      <div className="flex flex-col gap-2">
        <label htmlFor={noteId} className="text-sm font-semibold">
          Where the numbers come from (optional)
        </label>
        <textarea
          id={noteId}
          rows={2}
          maxLength={300}
          className={inputClass}
          placeholder="For example the league website or the team's season report"
          value={form.source_note}
          onChange={(e) => set("source_note", e.target.value)}
        />
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button type="submit" disabled={busy === "row"} className="flex-1">
          {busy === "row" ? "Saving…" : "Save season"}
        </Button>
        <Button variant="secondary" onClick={() => setEditing(null)} className="flex-1">
          Cancel
        </Button>
      </div>
    </form>
  );

  return (
    <>
      <SectionCard id="outside-stats" title={SECTION_TITLE}>
        <p className="mb-2 text-sm text-steel">
          Seasons you played in competitions that are not on BasketID, such as college, club or national team.
          They are shown on their own and are never added to your BasketID averages, which only come from
          Official league games.
        </p>
        <p className="mb-4 flex flex-wrap items-center gap-2 text-sm text-steel">
          Current label: <ProvenanceChip kind={statsKind} />
          <span>Any change makes it Player-Provided again until it is checked.</span>
        </p>

        <div className="flex flex-col gap-3">
          {rows.length === 0 && editing !== "new" && <p className="text-steel">No outside seasons yet.</p>}
          {rows.map((r) =>
            editing === r.id ? (
              <div key={r.id}>{rowForm}</div>
            ) : (
              <div key={r.id} className="flex flex-col gap-3 rounded-xl bg-raised p-3">
                <p className="font-semibold break-words">{rowHeading(r)}</p>
                <dl className="grid grid-cols-3 gap-2 text-center">
                  {statTiles(r).map((t) => (
                    <div key={t.key} className="rounded-lg bg-court p-2">
                      <dd className="font-display text-2xl font-extrabold leading-none">{t.value}</dd>
                      <dt className="mt-1 text-xs font-semibold uppercase tracking-wider text-steel">{t.label}</dt>
                    </div>
                  ))}
                </dl>
                {r.source_note && <p className="text-sm text-steel break-words">Source: {r.source_note}</p>}
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Button variant="secondary" onClick={() => startEdit(r)} className="flex-1">
                    Edit
                  </Button>
                  {confirmDelete === r.id ? (
                    <Button
                      onClick={() => deleteRow(r.id)}
                      disabled={busy === `delete-${r.id}`}
                      className="flex-1"
                    >
                      {busy === `delete-${r.id}` ? "Deleting…" : "Yes, delete this season"}
                    </Button>
                  ) : (
                    <Button variant="secondary" onClick={() => setConfirmDelete(r.id)} className="flex-1">
                      Delete
                    </Button>
                  )}
                </div>
              </div>
            )
          )}
          {editing === "new" && rowForm}
          {editing === null && rows.length < MAX_EXTERNAL_ROWS && (
            <Button variant="secondary" onClick={() => startEdit(null)}>
              + Add a season
            </Button>
          )}
          {statsMsg && <StatusMessage msg={statsMsg} />}
        </div>
      </SectionCard>

      <SectionCard id="technical-evaluation" title="Technical evaluation">
        <form onSubmit={saveEvaluation} className="flex flex-col gap-3">
          <p className="text-sm text-steel">
            A written assessment of your game: shooting, ball handling, defence, decision making. If a coach
            wrote it, paste it as written and say who wrote it.
          </p>
          <p className="flex flex-wrap items-center gap-2 text-sm text-steel">
            Current label: <ProvenanceChip kind={evalKind} />
          </p>
          <label htmlFor={evalId} className="text-sm font-semibold">
            Technical evaluation
          </label>
          <textarea
            id={evalId}
            rows={6}
            maxLength={TECHNICAL_EVALUATION_MAX}
            aria-describedby={`${evalId}-count`}
            className={inputClass}
            value={evaluation}
            onChange={(e) => setEvaluation(e.target.value)}
          />
          <p id={`${evalId}-count`} className="text-right text-sm text-steel">
            {evaluation.length} / {TECHNICAL_EVALUATION_MAX}
          </p>
          <Button type="submit" disabled={busy === "eval"} className="w-full">
            {busy === "eval" ? "Saving…" : "Save evaluation"}
          </Button>
          {evalMsg && <StatusMessage msg={evalMsg} />}
        </form>
      </SectionCard>
    </>
  );
}
