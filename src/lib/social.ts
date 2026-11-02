// Social media handles are stored as handles only (no @, no links). The patterns match the database.

export type SocialKey = "instagram" | "tiktok" | "youtube" | "x_handle";

export const SOCIAL: Record<
  SocialKey,
  { label: string; pattern: RegExp; rule: string; url: (h: string) => string }
> = {
  instagram: {
    label: "Instagram",
    pattern: /^[A-Za-z0-9._]{1,30}$/,
    rule: "letters, numbers, dots and underscores, up to 30",
    url: (h) => `https://instagram.com/${h}`,
  },
  tiktok: {
    label: "TikTok",
    pattern: /^[A-Za-z0-9._]{1,30}$/,
    rule: "letters, numbers, dots and underscores, up to 30",
    url: (h) => `https://tiktok.com/@${h}`,
  },
  youtube: {
    label: "YouTube",
    pattern: /^[A-Za-z0-9._-]{1,40}$/,
    rule: "letters, numbers, dots, dashes and underscores, up to 40",
    url: (h) => `https://youtube.com/@${h}`,
  },
  x_handle: {
    label: "X",
    pattern: /^[A-Za-z0-9_]{1,15}$/,
    rule: "letters, numbers and underscores, up to 15",
    url: (h) => `https://x.com/${h}`,
  },
};

export const SOCIAL_KEYS = Object.keys(SOCIAL) as SocialKey[];

// Turns "@name", "instagram.com/name/" or "https://www.youtube.com/@name?si=…" into "name"
export function cleanHandle(input: string) {
  let s = input.trim();
  if (/^(https?:\/\/|www\.)|\.(com|net)\//i.test(s)) {
    const url = s.replace(/^(?!https?:\/\/)/i, "https://");
    try {
      const parts = new URL(url).pathname.split("/").filter(Boolean);
      // youtube.com/c/name and youtube.com/user/name keep the name after the prefix
      const at = parts.find((p) => p.startsWith("@"));
      s = at ?? (["c", "user", "channel"].includes(parts[0]) ? parts[1] : parts[0]) ?? "";
    } catch {
      // Not a link after all: leave it for the pattern check to reject
    }
  }
  return s.replace(/^@+/, "");
}

export const isValidHandle = (key: SocialKey, handle: string) => SOCIAL[key].pattern.test(handle);

// Links for the handles that exist and are valid, built on the server
export function socialLinks(values: Partial<Record<SocialKey, string | null>>) {
  return SOCIAL_KEYS.flatMap((key) => {
    const h = values[key];
    return h && isValidHandle(key, h) ? [{ key, label: SOCIAL[key].label, handle: h, href: SOCIAL[key].url(h) }] : [];
  });
}
