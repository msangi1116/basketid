import type { SocialKey } from "@/lib/social";

// Simple outline icons (not the brands' official logos); the name is always written next to them
const ICONS: Record<SocialKey, React.ReactNode> = {
  instagram: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="0.5" fill="currentColor" />
    </>
  ),
  tiktok: <path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5M14 3c.5 2.5 2.5 4.5 5 4.5" />,
  youtube: (
    <>
      <rect x="2.5" y="5.5" width="19" height="13" rx="4" />
      <path d="M10 9.5v5l4.5-2.5z" fill="currentColor" />
    </>
  ),
  x_handle: <path d="M4 4l16 16M20 4L4 20" />,
};

// Links are built on the server from checked handles only
export default function FollowLinks({
  links,
}: {
  links: { key: SocialKey; label: string; handle: string; href: string }[];
}) {
  return (
    <ul className="flex flex-wrap gap-2">
      {links.map((l) => (
        <li key={l.key}>
          <a
            href={l.href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-circuit px-3 text-sm font-semibold text-circuit-soft hover:bg-circuit/12 focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit"
          >
            <svg
              width={20}
              height={20}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              {ICONS[l.key]}
            </svg>
            {l.label}
            <span className="sr-only"> @{l.handle} (opens in a new tab)</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
