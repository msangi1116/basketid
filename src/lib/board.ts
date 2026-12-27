import { z } from "zod";

// News, highlights, opportunities and important notices (db/15). Everything shown here is plain text:
// React escapes it, and links are only allowed when they start with https://.

export const BOARD_KINDS = ["news", "highlight", "opportunity", "notice"] as const;
export type BoardKindName = (typeof BOARD_KINDS)[number];

export const KIND_LABELS: Record<BoardKindName, { en: string; sw: string; enPlural: string; swPlural: string; hint: [string, string] }> = {
  news: {
    en: "News",
    sw: "Habari",
    enPlural: "News",
    swPlural: "Habari",
    hint: ["Results, signings, league updates", "Matokeo, usajili, habari za ligi"],
  },
  highlight: {
    en: "Highlight",
    sw: "Kivutio",
    enPlural: "Highlights",
    swPlural: "Vivutio",
    hint: ["A great game, play or player moment", "Mchezo, tukio au mchezaji wa kuvutia"],
  },
  opportunity: {
    en: "Opportunity",
    sw: "Fursa",
    enPlural: "Opportunities",
    swPlural: "Fursa",
    hint: ["Trials, camps, scholarships, jobs", "Majaribio, kambi, ufadhili, kazi"],
  },
  notice: {
    en: "Notice",
    sw: "Tangazo",
    enPlural: "Notices",
    swPlural: "Matangazo",
    hint: ["Important information athletes must know", "Taarifa muhimu ambazo wanamichezo lazima wazijue"],
  },
};

export const POST_COLUMNS =
  "id, kind, title, body, source_name, location, deadline, link_url, pinned, author_role, created_at, published_at";

export type BoardPost = {
  id: string;
  kind: BoardKindName;
  title: string;
  body: string;
  source_name: string | null;
  location: string | null;
  deadline: string | null;
  link_url: string | null;
  pinned: boolean;
  author_role: string | null;
  created_at: string;
  published_at: string | null;
};

export type MyPost = Omit<BoardPost, "pinned" | "author_role"> & {
  status: "pending" | "published" | "rejected" | "removed";
  review_note: string | null;
};

export type QueuePost = Omit<BoardPost, "pinned" | "published_at"> & { author_name: string | null };

// The form. `t` gives the message in the person's language.
export function makePostSchema(t: (en: string, sw: string) => string) {
  const optional = (max: number, en: string, sw: string) =>
    z
      .string()
      .trim()
      .max(max, t(en, sw))
      .transform((v) => (v === "" ? null : v));
  return z.object({
    kind: z.enum(BOARD_KINDS, t("Choose what you are posting", "Chagua unachochapisha")),
    title: z
      .string()
      .trim()
      .min(3, t("The title needs at least 3 characters", "Kichwa kiwe na herufi 3 au zaidi"))
      .max(120, t("The title can be at most 120 characters", "Kichwa kisizidi herufi 120")),
    body: z
      .string()
      .trim()
      .min(10, t("Write at least 10 characters", "Andika herufi 10 au zaidi"))
      .max(4000, t("The text can be at most 4000 characters", "Maandishi yasizidi herufi 4000")),
    source_name: optional(120, "The organisation name can be at most 120 characters", "Jina la shirika lisizidi herufi 120"),
    location: optional(120, "The place can be at most 120 characters", "Mahali pasizidi herufi 120"),
    deadline: z
      .string()
      .trim()
      .transform((v) => (v === "" ? null : v))
      .pipe(z.iso.date(t("Choose a real date", "Chagua tarehe sahihi")).nullable()),
    link_url: z
      .string()
      .trim()
      .transform((v) => (v === "" ? null : v))
      .pipe(
        z
          .string()
          .max(300, t("The link is too long", "Kiungo ni kirefu mno"))
          .regex(/^https:\/\/\S+$/i, t("The link must start with https://", "Kiungo lazima kianze na https://"))
          .nullable(),
      ),
  });
}
export type PostInput = z.output<ReturnType<typeof makePostSchema>>;

// Whole days from today until a date (YYYY-MM-DD). Negative once it has passed.
export function daysUntil(date: string, today = new Date()) {
  const [y, m, d] = date.split("-").map(Number);
  const end = Date.UTC(y, m - 1, d);
  const start = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((end - start) / 86_400_000);
}

export type DeadlineState = { state: "none" } | { state: "closed" } | { state: "today" } | { state: "soon"; days: number } | { state: "open"; days: number };

export function deadlineState(deadline: string | null, today = new Date()): DeadlineState {
  if (!deadline) return { state: "none" };
  const days = daysUntil(deadline, today);
  if (days < 0) return { state: "closed" };
  if (days === 0) return { state: "today" };
  if (days <= 14) return { state: "soon", days };
  return { state: "open", days };
}

export function formatBoardDate(date: string | null, lang: "en" | "sw" = "en") {
  if (!date) return "";
  const dt = new Date(date.length === 10 ? `${date}T00:00:00` : date);
  if (Number.isNaN(dt.getTime())) return "";
  return dt.toLocaleDateString(lang === "sw" ? "sw-TZ" : "en-GB", { day: "numeric", month: "short", year: "numeric" });
}

// Who wrote it, in words a reader understands
export function authorLabel(role: string | null): [string, string] {
  if (role === "league_admin") return ["League administrator", "Msimamizi wa ligi"];
  if (role === "team_manager") return ["Team manager", "Meneja wa timu"];
  return ["BasketID", "BasketID"];
}

// A short piece of the text for a card, cut at a word
export function excerpt(text: string, max = 150) {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max - 20))}…`;
}
