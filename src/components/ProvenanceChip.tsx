export type ProvenanceKind = "player_provided" | "team_verified" | "game_derived";

const STYLES: Record<ProvenanceKind, { label: string; className: string }> = {
  player_provided: {
    label: "Player-Provided",
    className: "border-player-line text-player",
  },
  team_verified: {
    label: "Team-Verified",
    className: "border-circuit bg-circuit/12 text-circuit-soft",
  },
  game_derived: {
    label: "Game-Derived",
    className: "border-ball bg-ball/14 text-ball-soft",
  },
};

function Icon({ kind }: { kind: ProvenanceKind }) {
  const common = {
    width: 14,
    height: 14,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": true,
  } as const;

  if (kind === "team_verified") {
    // shield with tick
    return (
      <svg {...common}>
        <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />
        <path d="M8.5 12l2.5 2.5 4.5-5" />
      </svg>
    );
  }
  if (kind === "game_derived") {
    // basketball: circle with cross
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 3v18M3 12h18" />
      </svg>
    );
  }
  // person
  return (
    <svg {...common}>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" />
    </svg>
  );
}

// Trust label shown next to every public fact. The text always names the source,
// so meaning never depends on colour alone.
export default function ProvenanceChip({ kind }: { kind: ProvenanceKind }) {
  const { label, className } = STYLES[kind];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold ${className}`}
    >
      <Icon kind={kind} />
      {label}
    </span>
  );
}
