"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import { supabase } from "@/lib/supabase-browser";
import PageShell from "@/components/PageShell";
import SectionCard from "@/components/SectionCard";
import Button from "@/components/Button";
import ProvenanceChip, { type ProvenanceKind } from "@/components/ProvenanceChip";
import PrintButton from "@/components/PrintButton";
import { isPhotoPath, photoUrl } from "@/lib/photos";
import { socialLinks } from "@/lib/social";
import { HAND_LABELS, feetInches, getFieldLabels, initials, positionText, toKind } from "@/lib/public-athlete";
import { fetchProfileMode, type ProfileMode } from "@/lib/verification";
import {
  AVAILABILITY_TEXT,
  PDF_HEADING,
  PDF_PANEL,
  PROFILE_PDF_CSS,
  achievementWhen,
  paragraphs,
  pdfTitle,
  splitList,
} from "@/lib/profile-pdf";
import { isMissingFeature } from "@/lib/verification";
import {
  EXTERNAL_STAT_COLUMNS,
  EXTERNAL_STATS_FIELD,
  TECHNICAL_EVALUATION_FIELD,
  type ExternalStat,
} from "@/lib/external-stats";
import { OutsideStatsSection, TechnicalEvaluationSection } from "./OutsideSections";

// The signed-in player's own two-page A4 profile, for sending to scouts and clubs.
// It works for private profiles too: everything is read with the player's own permissions.
// Never shows date of birth, phone or address; the age group comes from the database.
// "PDF only" profiles never show trust labels; Verified profiles can switch them on or off.

const COLUMNS =
  "id, full_name, playing_position, secondary_position, dominant_hand, height_cm, wingspan_cm, weight_kg, jersey_number, region, former_clubs, leagues, playing_style, international_ready, availability, bio, public_profile, profile_code, photo_path, cover_path, instagram, tiktok, youtube, x_handle";

type Athlete = {
  id: string;
  full_name: string;
  playing_position: string | null;
  secondary_position: string | null;
  dominant_hand: string | null;
  height_cm: number | null;
  wingspan_cm: number | null;
  weight_kg: number | null;
  jersey_number: number | null;
  region: string | null;
  former_clubs: string | null;
  leagues: string | null;
  playing_style: string | null;
  international_ready: boolean;
  availability: string;
  bio: string | null;
  public_profile: boolean;
  profile_code: string;
  photo_path: string | null;
  cover_path: string | null;
  instagram: string | null;
  tiktok: string | null;
  youtube: string | null;
  x_handle: string | null;
};
type Achievement = { title: string; description: string | null; achieved_on: string | null; provenance: string | null };
type Highlight = { title: string; url: string };
type Averages = { games: number; points: string; rebounds: string; assists: string };

type Data = {
  athlete: Athlete;
  mode: ProfileMode;
  labelOf: (field: string) => ProvenanceKind;
  ageGroup: string | null;
  achievements: Achievement[];
  highlights: Highlight[];
  gallery: string[];
  averages: Averages | null;
  // Fix 14: kept apart from `averages`, which only come from Official BasketID games
  outsideStats: ExternalStat[];
  technicalEvaluation: string | null;
  qr: string;
  publicUrl: string;
};

function isHttpsUrl(value: string) {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

const panel = PDF_PANEL;
const heading = PDF_HEADING;

export default function ProfilePdfPage() {
  const [state, setState] = useState<"loading" | "signed-out" | "not-player" | "no-profile" | "error" | "ready">(
    "loading"
  );
  const [error, setError] = useState("");
  const [data, setData] = useState<Data | null>(null);
  const [showLabels, setShowLabels] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) return setState("signed-out");
        const { data: appUser } = await supabase.from("app_user").select("role").eq("id", user.id).maybeSingle();
        if (appUser?.role !== "player") return setState("not-player");

        const { data: row, error: athleteError } = await supabase
          .from("athlete")
          .select(COLUMNS)
          .eq("user_id", user.id)
          .maybeSingle();
        if (athleteError) throw new Error(athleteError.message);
        if (!row) return setState("no-profile");
        const athlete = row as Athlete;

        const [
          { mode },
          labelOf,
          ageGroupResult,
          achievementResult,
          highlightResult,
          galleryResult,
          statResult,
          outsideResult,
          evaluationResult,
        ] = await Promise.all([
            fetchProfileMode(supabase, athlete.id),
            getFieldLabels(supabase, athlete.id),
            supabase.rpc("athlete_age_group", { p_athlete: athlete.id }),
            supabase
              .from("achievement")
              .select("title, description, achieved_on, provenance")
              .eq("athlete_id", athlete.id)
              .order("achieved_on", { ascending: false }),
            supabase.from("highlight_link").select("title, url").eq("athlete_id", athlete.id),
            supabase.from("athlete_photo").select("path").eq("athlete_id", athlete.id).order("created_at"),
            // Official games only; "Did not play" lines are left out
            supabase
              .from("player_game_stat")
              .select("points, rebounds, assists")
              .eq("athlete_id", athlete.id)
              .eq("played", true),
            // Fix 14 (read separately, so the PDF still works on a database without it)
            supabase.from("external_stat").select(EXTERNAL_STAT_COLUMNS).eq("athlete_id", athlete.id),
            supabase.from("athlete").select(TECHNICAL_EVALUATION_FIELD).eq("id", athlete.id).maybeSingle(),
          ]);
        for (const r of [outsideResult, evaluationResult]) {
          if (r.error && !isMissingFeature(r.error)) throw new Error(r.error.message);
        }

        const lines = (statResult.data as { points: number | null; rebounds: number | null; assists: number | null }[] | null) ?? [];
        const avg = (k: "points" | "rebounds" | "assists") =>
          (lines.reduce((s, l) => s + (l[k] ?? 0), 0) / lines.length).toFixed(1);
        const averages = lines.length
          ? { games: lines.length, points: avg("points"), rebounds: avg("rebounds"), assists: avg("assists") }
          : null;

        // A QR code only when the profile is public, otherwise the link would not open
        let qr = "";
        let publicUrl = "";
        if (athlete.public_profile) {
          const site = (process.env.NEXT_PUBLIC_SITE_URL || window.location.origin).replace(/\/+$/, "");
          publicUrl = `${site}/p/${athlete.profile_code}`;
          qr = await QRCode.toDataURL(publicUrl, { width: 240, margin: 1 });
        }

        document.title = pdfTitle(athlete.full_name);
        setShowLabels(mode === "verified");
        setData({
          athlete,
          mode,
          labelOf,
          ageGroup: (ageGroupResult.data as string | null) ?? null,
          achievements: (achievementResult.data as Achievement[] | null) ?? [],
          highlights: ((highlightResult.data as Highlight[] | null) ?? []).filter((h) => isHttpsUrl(h.url)),
          gallery: ((galleryResult.data as { path: string }[] | null) ?? [])
            .map((g) => g.path)
            .filter(isPhotoPath)
            .map((p) => photoUrl(p)!)
            .slice(0, 2),
          averages,
          outsideStats: (outsideResult.data as ExternalStat[] | null) ?? [],
          technicalEvaluation:
            (evaluationResult.data as { technical_evaluation?: string | null } | null)?.technical_evaluation ?? null,
          qr,
          publicUrl,
        });
        setState("ready");
      } catch (err) {
        setError((err as Error).message);
        setState("error");
      }
    })();
  }, []);

  if (state !== "ready" || !data) {
    const notes: Record<string, [string, string, string]> = {
      loading: ["", "", ""],
      "signed-out": ["Sign in first", "Sign in to download your profile PDF.", "/auth"],
      "not-player": ["Not a player account", "Only players have a profile PDF.", "/dashboard"],
      "no-profile": ["No profile yet", "Fill in My profile first, then come back for your PDF.", "/profile"],
      error: ["Could not load your profile", error, "/profile"],
    };
    const [title, text, href] = notes[state];
    return (
      <PageShell>
        {state === "loading" ? (
          <p className="text-steel">Loading your profile…</p>
        ) : (
          <SectionCard title={title}>
            <p className="mb-4">{text}</p>
            <Button href={href} variant="secondary">
              Continue
            </Button>
          </SectionCard>
        )}
      </PageShell>
    );
  }

  const { athlete: a, labelOf, ageGroup, achievements, highlights, gallery, averages, qr, publicUrl } = data;
  const { outsideStats, technicalEvaluation } = data;
  const labelsOn = data.mode === "verified" && showLabels;
  const chip = (field: string) => (labelsOn ? <ProvenanceChip kind={labelOf(field)} /> : null);
  const hero = photoUrl(a.photo_path) ?? photoUrl(a.cover_path);
  const clubs = splitList(a.former_clubs);
  const leagues = splitList(a.leagues);
  const handles = socialLinks(a);
  const availability = AVAILABILITY_TEXT[a.availability];
  const generated = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

  const facts = [
    a.height_cm && { field: "height_cm", label: "Height", value: String(a.height_cm), unit: "cm", sub: feetInches(a.height_cm) },
    a.wingspan_cm && { field: "wingspan_cm", label: "Wingspan", value: String(a.wingspan_cm), unit: "cm", sub: feetInches(a.wingspan_cm) },
    a.weight_kg && { field: "weight_kg", label: "Weight", value: String(a.weight_kg), unit: "kg", sub: `${Math.round(a.weight_kg * 2.2046)} lbs` },
    a.dominant_hand && { field: "dominant_hand", label: "Dominant hand", value: HAND_LABELS[a.dominant_hand] ?? a.dominant_hand, unit: "", sub: "" },
  ].filter(Boolean) as { field: string; label: string; value: string; unit: string; sub: string }[];

  return (
    <PageShell width="wide">
      <style>{PROFILE_PDF_CSS}</style>

      {/* Toolbar: not printed */}
      <div className="mx-auto flex w-full max-w-[794px] flex-col gap-3 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/profile#pdf"
            className="inline-flex min-h-12 items-center font-semibold text-circuit-soft underline underline-offset-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit"
          >
            ← Back to my profile
          </Link>
          <PrintButton />
        </div>
        {data.mode === "verified" ? (
          <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-line bg-surface px-4">
            <input
              type="checkbox"
              checked={showLabels}
              onChange={(e) => setShowLabels(e.target.checked)}
              className="size-5 accent-ball"
            />
            <span className="font-semibold">Show trust labels on the PDF</span>
          </label>
        ) : (
          <p className="text-sm text-steel">
            Your profile type is PDF only, so this PDF has no trust labels.{" "}
            <Link href="/profile#verification" className="text-circuit-soft underline underline-offset-4">
              Change profile type
            </Link>
          </p>
        )}
        <p className="text-sm text-steel">
          In the print window choose <span className="font-semibold text-chalk">Save as PDF</span> and turn on{" "}
          <span className="font-semibold text-chalk">Background graphics</span> so the colours are kept.
        </p>
      </div>

      <article className="pdf-doc mx-auto flex w-full max-w-[794px] flex-col gap-4 rounded-2xl border border-paper-line bg-paper p-4 text-ink sm:p-6">
        {/* Title strip */}
        <header className="flex flex-wrap items-center justify-between gap-2">
          <span className="border-l-4 border-ball pl-2 font-display text-xl font-extrabold uppercase tracking-wide">
            Player profile
          </span>
          <span className="font-display text-sm font-bold uppercase tracking-widest text-ink-soft">
            {a.full_name}
            {a.jersey_number !== null && ` · #${a.jersey_number}`}
          </span>
        </header>

        {/* Hero */}
        <section className="pdf-dark pdf-keep relative grid overflow-hidden rounded-2xl border border-line bg-surface text-chalk sm:grid-cols-[38%_1fr] print:grid-cols-[38%_1fr]">
          <div className="flex min-h-56 items-center justify-center bg-raised">
            {hero ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={hero} alt={`Photo of ${a.full_name}`} className="size-full max-h-[360px] object-cover" />
            ) : (
              <span aria-hidden className="font-display text-7xl font-extrabold text-ball">
                {initials(a.full_name)}
              </span>
            )}
          </div>
          <div className="relative flex flex-col justify-end gap-2 p-5">
            {a.jersey_number !== null && (
              <span
                aria-hidden
                className="pointer-events-none absolute right-4 top-1 font-display text-[88px] font-extrabold leading-none text-transparent opacity-60 [-webkit-text-stroke:2px_var(--color-ball)]"
              >
                {a.jersey_number}
              </span>
            )}
            {a.playing_position && (
              <p className="font-display text-sm font-bold uppercase tracking-[0.2em] text-ball">
                {positionText(a.playing_position)}
                {a.secondary_position && ` · also ${a.secondary_position}`}
              </p>
            )}
            <h1 className="font-display text-[40px] font-extrabold uppercase leading-[0.95] break-words">{a.full_name}</h1>
            {a.region && (
              <p className="flex flex-wrap items-center gap-2 text-steel">
                {a.region} {chip("region")}
              </p>
            )}
            <ul className="mt-2 flex flex-wrap gap-2 text-xs font-semibold">
              {availability && <li className="rounded-full border border-ball px-3 py-1 text-ball-soft">{availability}</li>}
              {ageGroup && <li className="rounded-full border border-outline px-3 py-1">Age group: {ageGroup}</li>}
              {a.international_ready && (
                <li className="rounded-full border border-outline px-3 py-1">International ready · valid passport</li>
              )}
            </ul>
          </div>
        </section>

        {/* Key facts */}
        {facts.length > 0 && (
          <dl className="pdf-keep grid grid-cols-2 gap-3 sm:grid-cols-4 print:grid-cols-4">
            {facts.map((f) => (
              <div key={f.field} className="pdf-dark flex flex-col gap-1 rounded-2xl border border-line bg-surface p-3 text-chalk">
                <dt className="text-xs font-semibold uppercase tracking-wider text-steel">{f.label}</dt>
                <dd className="font-display text-[30px] font-extrabold leading-none">
                  {f.value}
                  {f.unit && <span className="ml-1 text-sm font-semibold text-steel">{f.unit}</span>}
                </dd>
                {f.sub && <dd className="text-xs text-steel">{f.sub}</dd>}
                {labelsOn && <dd>{chip(f.field)}</dd>}
              </div>
            ))}
          </dl>
        )}

        {a.bio && (
          <section className={panel}>
            <h2 className={heading}>About</h2>
            {paragraphs(a.bio).map((p, i) => (
              <p key={i} className="mb-2 text-sm leading-relaxed last:mb-0">
                {p}
              </p>
            ))}
          </section>
        )}

        {(clubs.length > 0 || leagues.length > 0) && (
          <section className={panel}>
            <h2 className={heading}>Career and leagues</h2>
            <div className="grid gap-4 sm:grid-cols-2 print:grid-cols-2">
              {clubs.length > 0 && (
                <div>
                  <h3 className="mb-1 flex flex-wrap items-center gap-2 text-xs font-semibold text-steel">
                    <span className="uppercase tracking-wider">Former clubs</span> {chip("former_clubs")}
                  </h3>
                  <ul className="text-sm">
                    {clubs.map((c) => (
                      <li key={c} className="border-b border-dashed border-line py-1 last:border-0">
                        {c}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {leagues.length > 0 && (
                <div>
                  <h3 className="mb-1 flex flex-wrap items-center gap-2 text-xs font-semibold text-steel">
                    <span className="uppercase tracking-wider">Leagues and competitions</span> {chip("leagues")}
                  </h3>
                  <ul className="text-sm">
                    {leagues.map((l) => (
                      <li key={l} className="border-b border-dashed border-line py-1 last:border-0">
                        {l}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </section>
        )}

        {/* Page 2 */}
        <div className="pdf-page-break flex flex-col gap-4">
          {averages && (
            <section className={panel}>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-[18px] uppercase tracking-wider text-ball">Career averages</h2>
                {labelsOn && <ProvenanceChip kind="game_derived" />}
              </div>
              <dl className="grid grid-cols-4 gap-2 text-center">
                {(
                  [
                    ["Games", String(averages.games)],
                    ["PPG", averages.points],
                    ["RPG", averages.rebounds],
                    ["APG", averages.assists],
                  ] as const
                ).map(([l, v]) => (
                  <div key={l} className="rounded-xl bg-raised p-3">
                    <dd className="font-display text-[30px] font-extrabold leading-none text-ball">{v}</dd>
                    <dt className="mt-1 text-xs font-semibold uppercase tracking-wider text-steel">{l}</dt>
                  </div>
                ))}
              </dl>
              <p className="mt-2 text-xs text-steel">From Official league games recorded on BasketID.</p>
            </section>
          )}

          <OutsideStatsSection rows={outsideStats} kind={labelsOn ? labelOf(EXTERNAL_STATS_FIELD) : null} />

          <div className={`grid items-start gap-4 ${gallery.length ? "sm:grid-cols-[1fr_34%] print:grid-cols-[1fr_34%]" : ""}`}>
            {achievements.length > 0 && (
              <section className={panel}>
                <h2 className={heading}>Achievements</h2>
                <ol className="flex flex-col">
                  {achievements.map((x, i) => (
                    <li key={i} className="grid grid-cols-[64px_1fr] gap-3 border-b border-line py-2 last:border-0">
                      <span className="font-display text-lg font-extrabold leading-tight text-ball">
                        {achievementWhen(x.achieved_on)}
                      </span>
                      <span className="flex flex-col gap-1">
                        <span className="font-semibold">{x.title}</span>
                        {x.description && <span className="text-sm text-steel">{x.description}</span>}
                        {labelsOn && (
                          <span>
                            <ProvenanceChip kind={toKind(x.provenance)} />
                          </span>
                        )}
                      </span>
                    </li>
                  ))}
                </ol>
              </section>
            )}
            {gallery.length > 0 && (
              <div className="pdf-keep flex flex-col gap-3">
                {gallery.map((src) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={src}
                    src={src}
                    alt={`Photo of ${a.full_name} playing`}
                    className="aspect-[4/3] w-full rounded-2xl border border-paper-line object-cover"
                  />
                ))}
              </div>
            )}
          </div>

          {a.playing_style && (
            <section className={panel}>
              <h2 className={heading}>Playing style and evaluation</h2>
              {paragraphs(a.playing_style).map((p, i) => (
                <p key={i} className="mb-2 border-l-2 border-ball pl-3 text-sm leading-relaxed last:mb-0">
                  {p}
                </p>
              ))}
            </section>
          )}

          <TechnicalEvaluationSection
            text={technicalEvaluation}
            kind={labelsOn ? labelOf(TECHNICAL_EVALUATION_FIELD) : null}
          />

          {(highlights.length > 0 || handles.length > 0 || qr) && (
            <section className={`${panel} flex flex-col gap-4 sm:flex-row print:flex-row`}>
              <div className="flex min-w-0 flex-1 flex-col gap-3">
                <h2 className="font-display text-[18px] uppercase tracking-wider text-ball">Highlights and contact</h2>
                {highlights.length > 0 && (
                  <ul className="flex flex-col gap-1 text-sm">
                    {highlights.map((h) => (
                      <li key={h.url} className="break-all">
                        <span className="font-semibold">{h.title}: </span>
                        <a href={h.url} className="text-circuit-soft underline underline-offset-2">
                          {h.url.replace(/^https:\/\//, "")}
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
                {handles.length > 0 && (
                  <p className="text-sm text-steel">{handles.map((h) => `${h.label} @${h.handle}`).join(" · ")}</p>
                )}
              </div>
              {qr && (
                <div className="flex shrink-0 items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={qr} alt="QR code that opens the live profile" width={104} height={104} className="rounded-lg bg-white p-1" />
                  <p className="max-w-[160px] text-xs text-steel">
                    Scan for the live profile
                    <br />
                    <span className="break-all">{publicUrl.replace(/^https?:\/\//, "")}</span>
                  </p>
                </div>
              )}
            </section>
          )}

          {labelsOn && (
            <section className="surface-light pdf-keep flex flex-wrap items-center gap-2 text-xs text-ink-soft">
              <span className="font-semibold">How to read the labels:</span>
              <ProvenanceChip kind="player_provided" /> entered by the player ·
              <ProvenanceChip kind="team_verified" /> checked by their team ·
              <ProvenanceChip kind="coach_verified" /> checked by a coach they chose ·
              <ProvenanceChip kind="game_derived" /> from official games
            </section>
          )}
        </div>

        <footer className="flex flex-wrap justify-between gap-2 border-t border-paper-line pt-3 text-xs text-ink-soft">
          <span>
            {a.full_name} · Player profile{labelsOn ? " · Verified on BasketID" : " · Made with BasketID"}
          </span>
          <span>Generated {generated}</span>
        </footer>
      </article>
    </PageShell>
  );
}
