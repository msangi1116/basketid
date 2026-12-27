"use client";

import { useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase-browser";
import SectionCard from "@/components/SectionCard";
import Button from "@/components/Button";
import StatusMessage, { type Msg } from "@/components/StatusMessage";
import { describeReconcile, formatGameDate, isLocked, saveTeamBoxScore, teamGameStatus, type Submission } from "@/lib/box-scores";
import {
  BUCKET,
  MAX_PDF_BYTES,
  SUBMITTABLE_EXTRACTIONS,
  uploadPath,
  type DraftSheet,
  type Extraction,
  type ParseResponse,
} from "@/lib/boxscore-sheet";
import { guessOurTable, matchRows, type Candidate, type RosterOption } from "@/lib/boxscore-match";
import { ROSTER_FROM_UPLOAD, rosterAddBlocked } from "@/lib/roster";
import RosterAdd from "./RosterAdd";
import {
  COUNT_KEYS,
  PAIR_KEYS,
  allPass,
  assignRow,
  fromEditRow,
  gameMinutesFromQuarters,
  parseCount,
  runChecks,
  toEditRow,
  toStatLine,
  type EditRow,
} from "@/lib/boxscore-checks";
import { previewPage, sha256Hex, splitPages, type PdfPage } from "@/lib/pdf-browser";

export type WizardGame = { id: string; game_date: string; status: string | null; opponent: string; own: Submission | undefined };

type Step = "upload" | "review" | "done";
type Uploaded = { path: string; sha256: string; size: number };

const HAND_ENTRY = "/team#box-scores";
const mb = (n: number) => `${(n / 1024 / 1024).toFixed(1)} MB`;

const COLUMNS: { key: (typeof PAIR_KEYS)[number] | (typeof COUNT_KEYS)[number]; label: string; title: string }[] = [
  { key: "fg", label: "FG", title: "Field goals made/attempted" },
  { key: "two", label: "2P", title: "Two-pointers made/attempted" },
  { key: "three", label: "3P", title: "Three-pointers made/attempted" },
  { key: "ft", label: "FT", title: "Free throws made/attempted" },
  { key: "oreb", label: "OR", title: "Offensive rebounds" },
  { key: "dreb", label: "DR", title: "Defensive rebounds" },
  { key: "reb", label: "TOT", title: "Total rebounds" },
  { key: "ast", label: "AS", title: "Assists" },
  { key: "to", label: "TO", title: "Turnovers" },
  { key: "stl", label: "ST", title: "Steals" },
  { key: "blk", label: "BS", title: "Blocks" },
  { key: "pf", label: "PF", title: "Personal fouls" },
  { key: "fd", label: "FD", title: "Fouls drawn" },
  { key: "plus_minus", label: "+/-", title: "Plus/minus" },
  { key: "eff", label: "EF", title: "Efficiency" },
  { key: "pts", label: "PTS", title: "Points" },
];

const cell =
  "h-12 w-16 rounded-lg border border-outline bg-court px-2 text-center text-sm tabular-nums text-chalk focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit";

function Steps({ step }: { step: Step }) {
  const items: [Step, string][] = [
    ["upload", "Upload"],
    ["review", "Review"],
    ["done", "Submit"],
  ];
  const at = items.findIndex(([s]) => s === step);
  return (
    <ol className="grid grid-cols-3 gap-2" aria-label="Progress">
      {items.map(([s, label], i) => (
        <li
          key={s}
          aria-current={i === at ? "step" : undefined}
          className={`flex min-h-12 items-center gap-2 rounded-xl border px-3 text-sm font-semibold ${
            i === at ? "border-ball bg-raised text-chalk" : i < at ? "border-line text-steel" : "border-line text-steel/80"
          }`}
        >
          <span className={`font-display text-xl ${i <= at ? "text-ball" : ""}`}>{i + 1}</span>
          {label}
          {i < at && <span className="sr-only">(done)</span>}
        </li>
      ))}
    </ol>
  );
}

// An error with the way out the brief asks for: type the box score by hand
function ErrorBox({ text }: { text: string }) {
  return (
    <div role="alert" className="flex flex-col gap-2 rounded-xl border border-bad-line bg-surface px-4 py-3 text-sm text-bad">
      <p>
        <span className="font-semibold">Error: </span>
        {text}
      </p>
      <Link href={HAND_ENTRY} className="font-semibold text-circuit-soft underline underline-offset-4">
        Type it by hand instead
      </Link>
    </div>
  );
}

export default function UploadWizard({
  userId,
  teamId,
  teamName,
  games,
  roster,
  earlierPlayers,
  seasonId,
  reloadRoster,
  onSubmitted,
}: {
  userId: string;
  teamId: string;
  teamName: string;
  games: WizardGame[];
  roster: RosterOption[];
  // The team's players from earlier seasons, for "Did you mean ...?"
  earlierPlayers: Candidate[];
  // The newest season: the only roster players can be added to from here
  seasonId: string;
  reloadRoster: () => Promise<void>;
  onSubmitted: () => void;
}) {
  const [step, setStep] = useState<Step>("upload");
  const [gameId, setGameId] = useState("");
  const [pages, setPages] = useState<PdfPage[]>([]);
  const [previews, setPreviews] = useState<(string | null)[]>([]);
  const [pageIndex, setPageIndex] = useState<number | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const [uploaded, setUploaded] = useState<Uploaded | null>(null);
  const [sheet, setSheet] = useState<DraftSheet | null>(null);
  const [parserVersion, setParserVersion] = useState("");
  const [extraction, setExtraction] = useState<Extraction>("ocr_vision");
  const [ourIndex, setOurIndex] = useState<number | null>(null);
  const [rows, setRows] = useState<EditRow[]>([]);
  const [ourPts, setOurPts] = useState("");
  const [oppPts, setOppPts] = useState("");
  const [gameMinutes, setGameMinutes] = useState("40");
  const [result, setResult] = useState<Msg>(null);

  const game = games.find((g) => g.id === gameId);
  const openGames = games.filter((g) => !isLocked(g.own, g.status));

  // ---------- step 1: pick the file and the page ----------

  async function pickFile(file: File | undefined) {
    setError("");
    setPages([]);
    setPreviews([]);
    setPageIndex(null);
    if (!file) return;
    if (file.type && file.type !== "application/pdf") return setError("Choose a PDF file.");
    setBusy("Opening the PDF…");
    try {
      const split = await splitPages(await file.arrayBuffer());
      setPages(split);
      if (split.length === 1) setPageIndex(0);
      setPreviews(split.map(() => null));
      // Previews one by one, so a slow phone shows the first page quickly
      for (const p of split) {
        const url = await previewPage(p.bytes).catch(() => null);
        setPreviews((prev) => prev.map((x, i) => (i === p.index ? url : x)));
      }
    } catch {
      setError("This PDF could not be opened. It may be damaged or password-protected.");
    } finally {
      setBusy("");
    }
  }

  async function readPage() {
    if (!game || pageIndex === null) return;
    const page = pages[pageIndex];
    setError("");
    if (page.size > MAX_PDF_BYTES) return setError(`This page is ${mb(page.size)}. The limit is 5 MB per page; try a smaller scan.`);
    try {
      setBusy("Uploading the page…");
      const sha256 = await sha256Hex(page.bytes);
      const path = uploadPath(teamId, game.id, sha256);
      const up = await supabase.storage
        .from(BUCKET)
        .upload(path, new Blob([page.bytes as BlobPart], { type: "application/pdf" }), { contentType: "application/pdf", upsert: false });
      // The same page uploaded before is already there under its fingerprint; that's fine
      if (up.error && !/exist|duplicate/i.test(up.error.message)) throw new Error(`The page could not be uploaded: ${up.error.message}`);
      setUploaded({ path, sha256, size: page.size });

      setBusy("Reading the box score… this can take up to a minute.");
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) throw new Error("Your session has ended. Sign in again.");
      const res = await fetch("/api/box-scores/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ path }),
      });
      const body = (await res.json().catch(() => null)) as ParseResponse | null;
      if (!body) throw new Error("The server did not answer properly.");
      if (!body.ok) throw new Error(body.message);
      openReview(body.sheet, body.parserVersion, body.extraction);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  }

  // ---------- step 2: review ----------

  function chooseTable(sheetData: DraftSheet, index: number) {
    setOurIndex(index);
    const ours = sheetData.teams[index];
    const other = sheetData.teams[1 - index];
    const matches = matchRows(ours.rows, roster);
    setRows(ours.rows.map((r, i) => toEditRow(r, matches[i].athleteId)));
    // Empty when the reader could not find the Totals row: the manager types it in
    setOurPts(ours.totals.pts);
    setOppPts(other.totals.pts);
    setGameMinutes(String(gameMinutesFromQuarters(ours.quarter_scores)));
  }

  function openReview(s: DraftSheet, version: string, how: Extraction) {
    setSheet(s);
    setParserVersion(version);
    setExtraction(how);
    setResult(null);
    const guess = guessOurTable(s.teams, teamName);
    if (guess === null) {
      setOurIndex(null);
      setRows([]);
    } else chooseTable(s, guess);
    setStep("review");
  }

  const setCell = (i: number, key: keyof EditRow, value: string | null) =>
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, [key]: value } : r)));

  const draft = rows.map(fromEditRow);
  const ourTotals = sheet && ourIndex !== null ? sheet.teams[ourIndex].totals : null;
  const checks = ourTotals ? runChecks(draft, parseCount(ourPts), Number(gameMinutes) || 0) : [];
  const scoresOk = Number.isInteger(parseCount(ourPts)) && Number.isInteger(parseCount(oppPts)) && parseCount(ourPts) >= 0 && parseCount(oppPts) >= 0;
  // The database only accepts some ways of reading a page (fix 10); "ocr_tesseract" waits for db/11
  const canStore = SUBMITTABLE_EXTRACTIONS.includes(extraction);
  const ready = !!ourTotals && rows.length > 0 && allPass(checks) && scoresOk && canStore;
  const failing = checks.filter((c) => !c.pass).length;

  // ---------- step 3: submit through the existing blind-entry flow ----------

  async function submit() {
    if (!game || !uploaded || !ready) return;
    setBusy("Submitting…");
    setResult(null);
    try {
      const used = new Set(draft.map((r) => r.athleteId));
      // Rostered players not on the sheet did not play (the hand form saves them the same way)
      const lines = [
        ...draft.map(toStatLine),
        ...roster.filter((p) => !used.has(p.athlete_id)).map((p) => ({ athlete_id: p.athlete_id, played: false, points: 0, rebounds: 0, assists: 0 })),
      ];
      const answer = await saveTeamBoxScore(supabase, {
        gameId: game.id,
        teamId,
        userId,
        existingId: game.own?.id,
        teamScore: parseCount(ourPts),
        opponentScore: parseCount(oppPts),
        lines,
        // The PDF record must be written while the entry can still be edited, so before reconcile_game
        beforeReconcile: async (submissionId) => {
          const { data: existing } = await supabase
            .from("box_score_upload")
            .select("id")
            .eq("submission_id", submissionId)
            .eq("sha256", uploaded.sha256)
            .maybeSingle();
          if (existing) return;
          const { error: insertError } = await supabase.from("box_score_upload").insert({
            submission_id: submissionId,
            storage_path: uploaded.path,
            sha256: uploaded.sha256,
            file_bytes: uploaded.size,
            page_count: 1,
            extraction,
            parser_version: parserVersion,
            rows_matched: draft.length,
            uploaded_by: userId,
          });
          if (insertError) throw new Error(`Your box score was saved, but the PDF record was not: ${insertError.message}`);
        },
      });
      setResult(describeReconcile(answer));
      setStep("done");
      onSubmitted();
    } catch (err) {
      setResult({ kind: "error", text: (err as Error).message });
    } finally {
      setBusy("");
    }
  }

  function another() {
    setStep("upload");
    setGameId("");
    setPageIndex(pages.length === 1 ? null : pageIndex);
    setSheet(null);
    setRows([]);
    setUploaded(null);
    setResult(null);
    setError("");
  }

  // ---------- screens ----------

  return (
    <div className="flex flex-col gap-4">
      <Steps step={step} />

      {step === "upload" && (
        <SectionCard title="1. Game and page">
          <div className="flex flex-col gap-4">
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-sm font-semibold">Which game is this box score for?</legend>
              {openGames.length === 0 ? (
                <p className="text-sm text-steel">No games are waiting for a box score. Reconciled and official games are locked.</p>
              ) : (
                openGames.map((g) => (
                  <label
                    key={g.id}
                    className={`flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border-2 p-3 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-circuit ${
                      g.id === gameId ? "border-ball bg-raised" : "border-line bg-court"
                    }`}
                  >
                    <input type="radio" name="game" value={g.id} checked={g.id === gameId} onChange={() => setGameId(g.id)} className="mt-1 size-5 accent-ball" />
                    <span className="flex flex-col text-sm">
                      <span className="font-semibold break-words">vs {g.opponent}</span>
                      <span className="text-steel">
                        {formatGameDate(g.game_date)} · {teamGameStatus(g.own, g.status)}
                      </span>
                    </span>
                  </label>
                ))
              )}
            </fieldset>

            {gameId && (
              <div className="flex flex-col gap-2">
                <label htmlFor="pdf" className="text-sm font-semibold">
                  Box score PDF
                </label>
                <input
                  id="pdf"
                  type="file"
                  accept="application/pdf"
                  aria-describedby="pdf-hint"
                  onChange={(e) => pickFile(e.target.files?.[0])}
                  className="min-h-12 rounded-xl border border-outline bg-court px-3 py-2 text-sm text-chalk file:mr-3 file:min-h-10 file:rounded-lg file:border-0 file:bg-ball file:px-3 file:font-bold file:text-court"
                />
                <p id="pdf-hint" className="text-sm text-steel">
                  One game per page, up to 5 MB per page. A file with several games is split into pages here, on your phone.
                </p>
              </div>
            )}

            {pages.length > 1 && (
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-2 text-sm font-semibold">This file has {pages.length} pages. Which page is this game?</legend>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {pages.map((p, i) => (
                    <label
                      key={p.index}
                      className={`flex cursor-pointer flex-col gap-2 rounded-xl border-2 p-2 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-circuit ${
                        i === pageIndex ? "border-ball bg-raised" : "border-line bg-court"
                      }`}
                    >
                      <input type="radio" name="page" checked={i === pageIndex} onChange={() => setPageIndex(i)} className="sr-only" />
                      {previews[i] ? (
                        // eslint-disable-next-line @next/next/no-img-element -- a local data: URL preview, not a remote image
                        <img src={previews[i]!} alt={`Page ${i + 1} preview`} className="aspect-[3/4] w-full rounded-lg bg-chalk object-contain" />
                      ) : (
                        <span aria-hidden className="block aspect-[3/4] w-full animate-pulse rounded-lg bg-raised" />
                      )}
                      <span className="text-sm font-semibold">
                        Page {i + 1} <span className="font-normal text-steel">· {mb(p.size)}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
            )}

            {pages.length === 1 && previews[0] && (
              // eslint-disable-next-line @next/next/no-img-element -- a local data: URL preview, not a remote image
              <img src={previews[0]} alt="Page preview" className="w-40 rounded-lg bg-chalk" />
            )}

            {busy && <p role="status" className="text-sm text-steel">{busy}</p>}
            {error && <ErrorBox text={error} />}

            <Button onClick={readPage} disabled={!gameId || pageIndex === null || !!busy} className="w-full sm:w-auto sm:self-start">
              {busy ? "Working…" : "Upload and read this page"}
            </Button>
          </div>
        </SectionCard>
      )}

      {step === "review" && sheet && game && (
        <>
          {extraction === "ocr_tesseract" && (
            <p role="status" className="rounded-2xl border-2 border-ball bg-surface p-4 font-semibold text-ball-soft">
              Read with free text recognition. Check every row against your sheet.
            </p>
          )}
          <SectionCard title="2. Check the numbers">
            <div className="flex flex-col gap-4 text-sm">
              <p className="text-steel">
                vs {game.opponent} · {formatGameDate(game.game_date)}
                {sheet.game_number ? ` · Game ${sheet.game_number}` : ""}
                {sheet.venue ? ` · ${sheet.venue}` : ""}. This is a draft read from the photo: nothing is saved until you submit.
              </p>

              <fieldset className="flex flex-col gap-2">
                <legend className="mb-2 font-semibold">Which table is {teamName || "your team"}?</legend>
                <div className="grid gap-2 sm:grid-cols-2">
                  {sheet.teams.map((t, i) => (
                    <label
                      key={i}
                      className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border-2 p-3 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-circuit ${
                        i === ourIndex ? "border-ball bg-raised" : "border-line bg-court"
                      }`}
                    >
                      <input type="radio" name="table" checked={i === ourIndex} onChange={() => chooseTable(sheet, i)} className="size-5 accent-ball" />
                      <span className="flex flex-col">
                        <span className="font-semibold break-words">
                          {t.name}
                          {t.abbreviation ? ` (${t.abbreviation})` : ""}
                        </span>
                        <span className="text-steel">
                          {t.totals.pts || "?"} points · {t.rows.length} players
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
                {ourIndex === null && <p className="text-ball-soft">Choose your team&apos;s table to continue.</p>}
              </fieldset>
            </div>
          </SectionCard>

          {ourIndex !== null && (
            <>
              <RosterAdd
                rows={rows}
                roster={roster}
                earlier={earlierPlayers}
                teamId={teamId}
                seasonId={seasonId}
                userId={userId}
                blocked={rosterAddBlocked({ setting: ROSTER_FROM_UPLOAD, gameLocked: isLocked(game.own, game.status), newestSeason: seasonId !== "" })}
                reloadRoster={reloadRoster}
                onMatch={(index, athleteId) => setRows((rs) => assignRow(rs, index, athleteId))}
              />

              <SectionCard title="Players">
                <p className="mb-3 text-sm text-steel">
                  Every cell can be corrected. Shots are made/attempted, as on the sheet. Rows are matched to your roster by name, then by jersey number.
                </p>
                <div className="-mx-4 overflow-x-auto px-4">
                  <table className="w-max border-collapse text-left text-sm">
                    <caption className="sr-only">Your team&apos;s box score rows, all editable</caption>
                    <thead>
                      <tr>
                        <th scope="col" className="px-1 py-2 font-semibold text-steel">Roster player</th>
                        <th scope="col" className="px-1 py-2 font-semibold text-steel">No</th>
                        <th scope="col" className="px-1 py-2 font-semibold text-steel">Name on sheet</th>
                        <th scope="col" className="px-1 py-2 font-semibold text-steel" title="Minutes, mm:ss">MIN</th>
                        {COLUMNS.map((c) => (
                          <th key={c.key} scope="col" title={c.title} className="px-1 py-2 text-center font-semibold text-steel">
                            {c.label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r, i) => {
                        const label = r.name || `row ${i + 1}`;
                        return (
                          <tr key={i} className="border-t border-line/60">
                            <td className="px-1 py-1">
                              <select
                                aria-label={`Roster player for ${label}`}
                                value={r.athleteId ?? ""}
                                onChange={(e) => setCell(i, "athleteId", e.target.value || null)}
                                className={`h-12 w-48 rounded-lg border bg-court px-2 text-sm text-chalk focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit ${
                                  r.athleteId ? "border-outline" : "border-ball"
                                }`}
                              >
                                <option value="">Choose a player…</option>
                                {roster.map((p) => (
                                  <option key={p.athlete_id} value={p.athlete_id}>
                                    {p.jersey_number ?? "–"} · {p.full_name}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="px-1 py-1">
                              <input aria-label={`Jersey number for ${label}`} value={r.no} onChange={(e) => setCell(i, "no", e.target.value)} className={`${cell} w-12`} />
                            </td>
                            <td className="px-1 py-1">
                              <input
                                aria-label={`Name on sheet, row ${i + 1}`}
                                value={r.name}
                                onChange={(e) => setCell(i, "name", e.target.value)}
                                className={`${cell} w-40 text-left`}
                              />
                              <span className="sr-only">
                                {r.starter ? "Starter. " : ""}
                                {r.captain ? "Captain." : ""}
                              </span>
                              {(r.starter || r.captain) && (
                                <span aria-hidden className="ml-1 text-xs text-steel">
                                  {r.starter ? "*" : ""}
                                  {r.captain ? "C" : ""}
                                </span>
                              )}
                            </td>
                            <td className="px-1 py-1">
                              <input aria-label={`Minutes for ${label}`} value={r.min} onChange={(e) => setCell(i, "min", e.target.value)} className={`${cell} w-20`} />
                            </td>
                            {COLUMNS.map((c) => (
                              <td key={c.key} className="px-1 py-1">
                                <input
                                  aria-label={`${c.title} for ${label}`}
                                  inputMode={PAIR_KEYS.includes(c.key as (typeof PAIR_KEYS)[number]) ? "text" : "numeric"}
                                  value={r[c.key]}
                                  onChange={(e) => setCell(i, c.key, e.target.value)}
                                  className={`${cell} ${PAIR_KEYS.includes(c.key as (typeof PAIR_KEYS)[number]) ? "w-20" : ""}`}
                                />
                              </td>
                            ))}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </SectionCard>

              <SectionCard title="Scores and game length">
                <div className="grid gap-4 sm:grid-cols-3">
                  {(
                    [
                      ["Our final score (Totals PTS)", ourPts, setOurPts],
                      ["Opponent's final score", oppPts, setOppPts],
                      ["Game length in minutes", gameMinutes, setGameMinutes],
                    ] as const
                  ).map(([label, value, set]) => (
                    <label key={label} className="flex flex-col gap-2 text-sm font-semibold">
                      {label}
                      <input inputMode="numeric" value={value} onChange={(e) => set(e.target.value)} className={`${cell} w-full text-left text-base`} />
                    </label>
                  ))}
                </div>
                <p className="mt-2 text-sm text-steel">Game length is 40 minutes, plus 5 for each overtime. It was guessed from the period scores.</p>
              </SectionCard>

              <SectionCard title="Checks">
                <ul className="flex flex-col gap-2">
                  {checks.map((c) => (
                    <li key={c.id} className="flex items-start gap-3 rounded-xl bg-raised p-3 text-sm">
                      <span
                        className={`shrink-0 rounded-full border px-2 py-0.5 text-xs font-bold ${
                          c.pass ? "border-ok-line text-ok" : "border-ball text-ball-soft"
                        }`}
                      >
                        {c.pass ? "Pass" : "Fix"}
                      </span>
                      <span className="flex flex-col gap-0.5">
                        <span className="font-semibold">{c.label}</span>
                        <span className="text-steel">{c.detail}</span>
                      </span>
                    </li>
                  ))}
                  {!scoresOk && (
                    <li className="flex items-start gap-3 rounded-xl bg-raised p-3 text-sm">
                      <span className="shrink-0 rounded-full border border-ball px-2 py-0.5 text-xs font-bold text-ball-soft">Fix</span>
                      <span className="font-semibold">Both final scores must be whole numbers.</span>
                    </li>
                  )}
                </ul>
              </SectionCard>

              {result && <StatusMessage msg={result} />}
              {!canStore && (
                <div role="status" className="flex flex-col gap-2 rounded-xl border border-ball bg-surface px-4 py-3 text-sm text-ball-soft">
                  <p>
                    <span className="font-semibold">Submit is switched off for pages read with free text recognition. </span>
                    The database can&apos;t record this way of reading a page yet (it is waiting for an approved change). You can check
                    the numbers here, then type them in by hand.
                  </p>
                  <Link href={HAND_ENTRY} className="font-semibold text-circuit-soft underline underline-offset-4">
                    Type it by hand instead
                  </Link>
                </div>
              )}
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <Button onClick={submit} disabled={!ready || !!busy}>
                  {busy ||
                    (!canStore
                      ? "Submit not available yet"
                      : ready
                        ? "Submit box score"
                        : `Fix ${failing + (scoresOk ? 0 : 1)} ${failing + (scoresOk ? 0 : 1) === 1 ? "check" : "checks"} to submit`)}
                </Button>
                <Button variant="secondary" onClick={another} disabled={!!busy}>
                  Start again
                </Button>
              </div>
            </>
          )}
        </>
      )}

      {step === "done" && (
        <SectionCard title="3. Submitted">
          <div className="flex flex-col gap-4">
            {result && <StatusMessage msg={result} />}
            <p className="text-sm text-steel">The PDF page is kept privately with its SHA-256 fingerprint as evidence for this entry.</p>
            <div className="flex flex-col gap-3 sm:flex-row">
              {pages.length > 1 && (
                <Button onClick={another} variant="secondary">
                  Use another page from this file
                </Button>
              )}
              <Button href="/dashboard" variant="secondary">
                Back to dashboard
              </Button>
            </div>
          </div>
        </SectionCard>
      )}
    </div>
  );
}
