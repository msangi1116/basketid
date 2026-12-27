// Small building blocks shared by the three dashboards

export function DashboardHeading({ kicker, title, children }: { kicker: React.ReactNode; title: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <p className="text-sm font-semibold uppercase tracking-wider text-circuit-soft">{kicker}</p>
      <h1 className="font-display text-[36px] font-extrabold uppercase leading-none break-words sm:text-[44px]">{title}</h1>
      {children && <div className="text-steel">{children}</div>}
    </div>
  );
}

// A big number with a label, like StatTile but smaller, for rows of three or four.
// tone "light": its own off-white card (the stat tiles at the top of a dashboard). Without it, the tile
// takes its colours from the card it sits in. The short gold bar under the number is decoration only.
export function Figure({ label, value, note, tone }: { label: string; value: string | number; note?: string; tone?: "light" }) {
  return (
    <div className={`flex flex-col gap-1 rounded-xl p-4 ${tone === "light" ? "surface-light border border-line bg-surface" : "bg-raised"}`}>
      <span className="text-sm text-steel">{label}</span>
      <span className="font-display text-[36px] font-extrabold leading-none tabular-nums text-chalk">{value}</span>
      <span aria-hidden className="block h-1 w-8 rounded-full bg-accent" />
      {note && <span className="text-xs text-steel">{note}</span>}
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl border border-dashed border-line p-4 text-sm text-steel">{children}</p>;
}

export function Check({ done }: { done: boolean }) {
  return done ? (
    <svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-ball" aria-hidden>
      <circle cx={12} cy={12} r={10} />
      <path d="M7.5 12.5l3 3 6-6.5" />
    </svg>
  ) : (
    <svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="shrink-0 text-steel" aria-hidden>
      <circle cx={12} cy={12} r={10} />
    </svg>
  );
}

export const tableClass = "w-full min-w-[480px] border-collapse text-left text-sm";
export const thClass = "border-b border-line px-2 py-2 font-semibold text-steel";
export const tdClass = "border-b border-line/60 px-2 py-2 align-middle";
