"use client";

import { useState } from "react";

// Small SVG charts for the dashboards, no chart library (keeps pages light on slow networks).
// Colours come from the chart tokens in globals.css: on a dark card the main series is gold; on a light
// card (.surface-light) it is dark green with the latest value in deep amber, grid lines light grey.
// A comparison series (team average, earlier games) is drawn dashed or hollow and always named in a
// legend, so colour is never the only clue. Every chart has a text readout for hover, tap and keyboard
// focus, and a visible focus outline.

const MAIN = "var(--color-chart-main)";
const COMPARE = "var(--color-chart-compare)";
const GRID = "var(--color-chart-grid)";
// The current or latest value (last game, this month)
const HIGHLIGHT = "var(--color-chart-highlight)";
// Keyboard focus on a chart's hit area: an outline in the focus colour (orange on dark, burnt orange on light)
const FOCUS = "outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-circuit";

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

export function Legend({ items }: { items: { label: string; kind: "main" | "compare" }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-steel">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-2">
          <svg width={20} height={10} aria-hidden>
            {i.kind === "main" ? (
              <rect x={0} y={1} width={20} height={8} rx={2} fill={MAIN} />
            ) : (
              <rect x={1} y={2} width={18} height={6} rx={2} fill="none" stroke={COMPARE} strokeWidth={2} strokeDasharray="4 2" />
            )}
          </svg>
          {i.label}
        </li>
      ))}
    </ul>
  );
}

// Readout line under a chart: what the pointer or focus is on, or a default hint
function Readout({ text }: { text: string }) {
  return (
    <p aria-live="polite" className="min-h-6 text-sm text-steel">
      {text}
    </p>
  );
}

// ---------- completeness ring ----------

export function Ring({ percent, size = 120 }: { percent: number; size?: number }) {
  const p = Math.max(0, Math.min(100, percent));
  const r = 52;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" role="img" aria-label={`Profile ${p}% complete`}>
      <circle cx={60} cy={60} r={r} fill="none" stroke={GRID} strokeWidth={10} />
      <circle
        cx={60}
        cy={60}
        r={r}
        fill="none"
        stroke={MAIN}
        strokeWidth={10}
        strokeLinecap="round"
        strokeDasharray={`${(p / 100) * c} ${c}`}
        transform="rotate(-90 60 60)"
      />
      <text x={60} y={60} textAnchor="middle" dominantBaseline="central" className="fill-chalk font-display text-[30px] font-extrabold">
        {p}%
      </text>
    </svg>
  );
}

// ---------- line chart (one value per game) ----------

type LinePoint = { label: string; value: number; detail?: string };

export function LineChart({
  points,
  reference,
  unit,
  title,
}: {
  points: LinePoint[];
  // A dashed horizontal line, such as the season average
  reference?: { value: number; label: string };
  unit: string;
  title: string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const W = 320;
  const H = 160;
  const pad = { l: 28, r: 8, t: 12, b: 24 };
  const max = Math.max(1, ...points.map((p) => p.value), reference?.value ?? 0);
  const top = Math.ceil(max / 5) * 5;
  const x = (i: number) => pad.l + (points.length === 1 ? (W - pad.l - pad.r) / 2 : (i * (W - pad.l - pad.r)) / (points.length - 1));
  const y = (v: number) => pad.t + (1 - v / top) * (H - pad.t - pad.b);
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(i)},${y(p.value)}`).join(" ");
  const step = points.length > 1 ? (W - pad.l - pad.r) / (points.length - 1) : W;
  const a = active !== null ? points[active] : null;

  return (
    <figure className="flex flex-col gap-2">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={title} onMouseLeave={() => setActive(null)}>
        {[0, top / 2, top].map((v) => (
          <g key={v}>
            <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} stroke={GRID} strokeWidth={1} />
            <text x={pad.l - 6} y={y(v)} textAnchor="end" dominantBaseline="central" className="fill-steel text-[10px]">
              {fmt(v)}
            </text>
          </g>
        ))}
        {reference && (
          <line x1={pad.l} x2={W - pad.r} y1={y(reference.value)} y2={y(reference.value)} stroke={COMPARE} strokeWidth={2} strokeDasharray="6 4" />
        )}
        {active !== null && <line x1={x(active)} x2={x(active)} y1={pad.t} y2={H - pad.b} stroke={GRID} strokeWidth={1} />}
        <path d={path} fill="none" stroke={MAIN} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {points.map((p, i) => (
          <g key={i}>
            <circle
              cx={x(i)}
              cy={y(p.value)}
              r={active === i ? 6 : i === points.length - 1 ? 5 : 4}
              fill={i === points.length - 1 ? HIGHLIGHT : MAIN}
              stroke="var(--color-surface)"
              strokeWidth={2}
            />
            {/* Hit target wider than the dot, and reachable by keyboard */}
            <rect
              x={x(i) - step / 2}
              y={pad.t}
              width={step}
              height={H - pad.t - pad.b}
              fill="transparent"
              tabIndex={0}
              aria-label={`${p.label}: ${fmt(p.value)} ${unit}`}
              onMouseEnter={() => setActive(i)}
              onFocus={() => setActive(i)}
              onBlur={() => setActive(null)}
              className={FOCUS}
            />
          </g>
        ))}
        {points.length > 0 && (
          <>
            <text x={x(0)} y={H - 6} textAnchor="start" className="fill-steel text-[10px]">
              {points[0].label}
            </text>
            {points.length > 1 && (
              <text x={x(points.length - 1)} y={H - 6} textAnchor="end" className="fill-steel text-[10px]">
                {points[points.length - 1].label}
              </text>
            )}
          </>
        )}
      </svg>
      <Readout
        text={
          a
            ? `${a.label}${a.detail ? ` · ${a.detail}` : ""}: ${fmt(a.value)} ${unit}`
            : reference
              ? `Dashed line: ${reference.label} ${fmt(reference.value)}. The larger dot is the latest game. Point at a game to see it.`
              : "The larger dot is the latest game. Point at a game to see it."
        }
      />
    </figure>
  );
}

// ---------- horizontal bars (one value per row) ----------

export function BarList({
  rows,
  unit,
  title,
}: {
  rows: { key: string; label: string; value: number }[];
  unit: string;
  title: string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <figure className="flex flex-col gap-2">
      <figcaption className="sr-only">{title}</figcaption>
      <ul className="flex flex-col gap-2">
        {rows.map((r) => (
          <li key={r.key} className="grid grid-cols-[minmax(0,8rem)_1fr_auto] items-center gap-2 text-sm">
            <span className="truncate" title={r.label}>
              {r.label}
            </span>
            <span className="h-3 rounded-full bg-court" aria-hidden>
              <span className="block h-3 rounded-r-full" style={{ width: `${(r.value / max) * 100}%`, background: MAIN, minWidth: r.value > 0 ? 4 : 0 }} />
            </span>
            <span className="w-14 text-right tabular-nums">
              {fmt(r.value)} <span className="text-steel">{unit}</span>
            </span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

// ---------- columns (one value per month) ----------

export function Columns({ data, title }: { data: { label: string; value: number }[]; title: string }) {
  const [active, setActive] = useState<number | null>(null);
  const W = 320;
  const H = 140;
  const pad = { t: 16, b: 20 };
  const max = Math.max(1, ...data.map((d) => d.value));
  const slot = W / Math.max(1, data.length);
  const bw = Math.min(36, slot - 8);
  const a = active !== null ? data[active] : null;
  return (
    <figure className="flex flex-col gap-2">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={title} onMouseLeave={() => setActive(null)}>
        <line x1={0} x2={W} y1={H - pad.b} y2={H - pad.b} stroke={GRID} />
        {data.map((d, i) => {
          const h = (d.value / max) * (H - pad.t - pad.b);
          const cx = i * slot + slot / 2;
          return (
            <g key={d.label + i}>
              {h > 0 && (
                <path
                  d={`M${cx - bw / 2},${H - pad.b} V${H - pad.b - h + 4} q0,-4 4,-4 H${cx + bw / 2 - 4} q4,0 4,4 V${H - pad.b} Z`}
                  fill={i === data.length - 1 ? HIGHLIGHT : MAIN}
                  opacity={active === null || active === i ? 1 : 0.6}
                />
              )}
              <text x={cx} y={H - pad.b - h - 4} textAnchor="middle" className={`fill-chalk text-[10px] ${i === data.length - 1 ? "font-extrabold" : "font-semibold"}`}>
                {d.value}
              </text>
              <text x={cx} y={H - 6} textAnchor="middle" className={`text-[10px] ${i === data.length - 1 ? "fill-chalk font-bold" : "fill-steel"}`}>
                {d.label}
              </text>
              <rect
                x={i * slot}
                y={0}
                width={slot}
                height={H}
                fill="transparent"
                tabIndex={0}
                aria-label={`${d.label}: ${d.value}`}
                onMouseEnter={() => setActive(i)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                className={FOCUS}
              />
            </g>
          );
        })}
      </svg>
      <Readout
        text={a ? `${a.label}: ${a.value}` : data.length ? `Latest month (highlighted): ${data[data.length - 1].label}, ${data[data.length - 1].value}. Point at a month to see it.` : ""}
      />
    </figure>
  );
}

// ---------- radar (player against team average) ----------

export function Radar({
  axes,
  mainName,
  compareName,
}: {
  axes: { label: string; player: number; team: number; max: number }[];
  mainName: string;
  compareName: string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const S = 240;
  const c = S / 2;
  const R = 80;
  const n = axes.length;
  const angle = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / n;
  const pt = (i: number, f: number) => [c + Math.cos(angle(i)) * R * f, c + Math.sin(angle(i)) * R * f] as const;
  const shape = (key: "player" | "team") => axes.map((a, i) => pt(i, a[key] / a.max).join(",")).join(" ");
  const a = active !== null ? axes[active] : null;

  return (
    <figure className="flex flex-col items-center gap-2">
      <svg viewBox={`0 0 ${S} ${S}`} className="w-full max-w-[280px]" role="img" aria-label={`${mainName} compared with ${compareName}`}>
        {[0.5, 1].map((f) => (
          <polygon key={f} points={axes.map((_, i) => pt(i, f).join(",")).join(" ")} fill="none" stroke={GRID} />
        ))}
        {axes.map((ax, i) => {
          const [ex, ey] = pt(i, 1);
          const [lx, ly] = pt(i, 1.25);
          return (
            <g key={ax.label}>
              <line x1={c} y1={c} x2={ex} y2={ey} stroke={GRID} />
              <text
                x={lx}
                y={ly}
                textAnchor={Math.abs(lx - c) < 4 ? "middle" : lx > c ? "start" : "end"}
                dominantBaseline="central"
                tabIndex={0}
                onMouseEnter={() => setActive(i)}
                onMouseLeave={() => setActive(null)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                className={`text-[12px] font-semibold ${FOCUS} ${active === i ? "fill-chalk underline" : "fill-steel"}`}
              >
                {ax.label}
              </text>
            </g>
          );
        })}
        <polygon points={shape("team")} fill="none" stroke={COMPARE} strokeWidth={2} strokeDasharray="6 4" />
        <polygon points={shape("player")} fill={MAIN} fillOpacity={0.2} stroke={MAIN} strokeWidth={2} strokeLinejoin="round" />
        {axes.map((ax, i) => {
          const [px, py] = pt(i, ax.player / ax.max);
          return <circle key={ax.label} cx={px} cy={py} r={4} fill={MAIN} stroke="var(--color-surface)" strokeWidth={2} />;
        })}
      </svg>
      <Legend
        items={[
          { label: mainName, kind: "main" },
          { label: compareName, kind: "compare" },
        ]}
      />
      <Readout
        text={a ? `${a.label} per game: ${mainName} ${fmt(a.player)}, ${compareName} ${fmt(a.team)}` : "Point at a stat name to compare."}
      />
    </figure>
  );
}

// ---------- paired bars (before and after) ----------

export function PairedBars({
  rows,
  beforeName,
  afterName,
}: {
  rows: { label: string; before: number; after: number }[];
  beforeName: string;
  afterName: string;
}) {
  const max = Math.max(1, ...rows.flatMap((r) => [r.before, r.after]));
  const diff = (r: { before: number; after: number }) => {
    const d = Math.round((r.after - r.before) * 10) / 10;
    return d > 0 ? `up ${fmt(d)}` : d < 0 ? `down ${fmt(-d)}` : "no change";
  };
  return (
    <figure className="flex flex-col gap-3">
      <Legend
        items={[
          { label: beforeName, kind: "compare" },
          { label: afterName, kind: "main" },
        ]}
      />
      <ul className="flex flex-col gap-3">
        {rows.map((r) => (
          <li key={r.label} className="flex flex-col gap-1 text-sm">
            <span className="flex justify-between gap-2">
              <span className="font-semibold">{r.label}</span>
              <span className="text-steel">
                {fmt(r.before)} → <span className="text-chalk">{fmt(r.after)}</span> ({diff(r)})
              </span>
            </span>
            <span className="flex flex-col gap-0.5" aria-hidden>
              <span className="h-2.5 rounded-r-full border-2 border-dashed" style={{ width: `${(r.before / max) * 100}%`, borderColor: COMPARE, minWidth: r.before > 0 ? 6 : 0 }} />
              <span className="h-2.5 rounded-r-full" style={{ width: `${(r.after / max) * 100}%`, background: MAIN, minWidth: r.after > 0 ? 4 : 0 }} />
            </span>
          </li>
        ))}
      </ul>
    </figure>
  );
}
