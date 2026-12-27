import ProvenanceChip, { type ProvenanceKind } from "@/components/ProvenanceChip";
import { paragraphs, PDF_PANEL } from "@/lib/profile-pdf";
import { SECTION_TITLE, outsideKind, rowHeading, sortExternalStats, statTiles, type ExternalStat } from "@/lib/external-stats";

// Page 2 of the profile PDF: stats from outside BasketID (big numbers, one block per season) and the
// technical evaluation. `kind` is the current trust label, or null when labels are off (PDF-only
// profiles never show labels). These are never Game-Derived and never part of the BasketID averages.

export function OutsideStatsSection({ rows, kind }: { rows: ExternalStat[]; kind: ProvenanceKind | null }) {
  if (rows.length === 0) return null;
  return (
    <section className={PDF_PANEL} aria-labelledby="pdf-outside-stats">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="pdf-outside-stats" className="font-display text-[18px] uppercase tracking-wider text-ball">
          {SECTION_TITLE}
        </h2>
        {kind && <ProvenanceChip kind={outsideKind(kind)} />}
      </div>
      <div className="flex flex-col gap-3">
        {sortExternalStats(rows).map((r) => {
          const tiles = statTiles(r);
          return (
            <div key={r.id} className="pdf-keep flex flex-col gap-2">
              <h3 className="text-sm font-semibold break-words">{rowHeading(r)}</h3>
              {tiles.length > 0 && (
                <dl className="grid grid-cols-3 gap-2 text-center sm:grid-cols-5 print:grid-cols-5">
                  {tiles.map((t) => (
                    <div key={t.key} className="rounded-xl bg-raised p-3">
                      <dd className="font-display text-[30px] font-extrabold leading-none">{t.value}</dd>
                      <dt className="mt-1 text-xs font-semibold uppercase tracking-wider text-steel">{t.label}</dt>
                    </div>
                  ))}
                </dl>
              )}
              {r.source_note && <p className="text-xs text-steel break-words">Source: {r.source_note}</p>}
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-steel">
        Entered by the player from competitions not recorded on BasketID. Not included in the BasketID averages.
      </p>
    </section>
  );
}

export function TechnicalEvaluationSection({ text, kind }: { text: string | null; kind: ProvenanceKind | null }) {
  const parts = paragraphs(text);
  if (parts.length === 0) return null;
  return (
    <section className={PDF_PANEL} aria-labelledby="pdf-technical-evaluation">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="pdf-technical-evaluation" className="font-display text-[18px] uppercase tracking-wider text-ball">
          Technical evaluation
        </h2>
        {kind && <ProvenanceChip kind={outsideKind(kind)} />}
      </div>
      {parts.map((p, i) => (
        <p key={i} className="mb-2 border-l-2 border-ball pl-3 text-sm leading-relaxed whitespace-pre-line last:mb-0">
          {p}
        </p>
      ))}
    </section>
  );
}
