"use client";

import { useId, useState } from "react";
import { KindArt, KIND_STYLE } from "@/components/Scene";
import { useLang, useT } from "@/components/T";
import { authorLabel, deadlineState, excerpt, formatBoardDate, KIND_LABELS, type BoardPost } from "@/lib/board";

// One post. Closed it shows a picture, the title and a short piece of the text; opened it shows everything.
export default function PostCard({ post, compact = false }: { post: BoardPost; compact?: boolean }) {
  const t = useT();
  const lang = useLang();
  const [open, setOpen] = useState(false);
  const bodyId = useId();
  const kind = KIND_LABELS[post.kind];
  const style = KIND_STYLE[post.kind];
  const dl = deadlineState(post.deadline);
  const [authorEn, authorSw] = authorLabel(post.author_role);
  const closed = dl.state === "closed";

  return (
    <article
      className={`lift flex min-w-0 flex-col overflow-hidden rounded-2xl border bg-surface ${
        post.pinned ? "border-ball shadow-[0_0_0_1px_var(--color-ball)]" : "border-line"
      } ${closed ? "opacity-80" : ""}`}
    >
      <div className="relative">
        <KindArt kind={post.kind} className="h-24 w-full sm:h-28" />
        <span
          className="absolute left-3 top-3 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider"
          style={{ background: style.ink, color: post.kind === "opportunity" ? "#FFC72C" : "#06121F", boxShadow: "0 0 0 2px #06121F55" }}
        >
          {t(kind.en, kind.sw)}
        </span>
        {post.pinned && (
          <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-court/85 px-2.5 py-1 text-xs font-bold text-ball">
            <svg width={12} height={12} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <path d="M14 3l7 7-3 1-3 3 1 5-2 2-4-6-6 6-1-1 6-6-6-4 2-2 5 1 3-3z" />
            </svg>
            {t("Pinned", "Imebandikwa")}
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-3 p-4">
        <h3 className="font-display text-[22px] font-extrabold uppercase leading-tight break-words">{post.title}</h3>

        <dl className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-steel">
          {post.source_name && (
            <div className="flex gap-1">
              <dt className="sr-only">{t("From", "Kutoka")}</dt>
              <dd className="font-semibold text-chalk">{post.source_name}</dd>
            </div>
          )}
          {post.location && (
            <div className="flex gap-1">
              <dt className="sr-only">{t("Place", "Mahali")}</dt>
              <dd>📍 {post.location}</dd>
            </div>
          )}
          {post.published_at && (
            <div className="flex gap-1">
              <dt className="sr-only">{t("Posted", "Imechapishwa")}</dt>
              <dd>{formatBoardDate(post.published_at, lang)}</dd>
            </div>
          )}
        </dl>

        {post.deadline && (
          <p
            className={`inline-flex w-fit items-center gap-2 rounded-lg border px-2.5 py-1 text-sm font-semibold ${
              closed
                ? "border-line text-steel"
                : dl.state === "today" || dl.state === "soon"
                  ? "border-ball text-ball-soft"
                  : "border-line text-chalk"
            }`}
          >
            <span aria-hidden>⏳</span>
            {closed
              ? t("Closed", "Imefungwa")
              : dl.state === "today"
                ? t("Closes today", "Inafungwa leo")
                : t(`Closes ${formatBoardDate(post.deadline, "en")}`, `Inafungwa ${formatBoardDate(post.deadline, "sw")}`)}
            {dl.state === "soon" && (
              <span className="text-xs font-normal">
                ({t(`${dl.days} days left`, `siku ${dl.days} zimebaki`)})
              </span>
            )}
          </p>
        )}

        <p id={bodyId} className="whitespace-pre-line break-words text-[15px] leading-relaxed text-steel">
          {open || compact ? post.body : excerpt(post.body)}
        </p>

        {open && post.kind === "opportunity" && (
          <p className="rounded-lg border border-line bg-court px-3 py-2 text-sm text-steel">
            {t(
              "Check every opportunity with the organiser before you pay money or travel.",
              "Thibitisha kila fursa na mwandaaji kabla ya kulipa pesa au kusafiri.",
            )}
          </p>
        )}

        <div className="mt-auto flex flex-wrap items-center gap-3 pt-1">
          {!compact && post.body.length > 150 && (
            <button
              type="button"
              aria-expanded={open}
              aria-controls={bodyId}
              onClick={() => setOpen((o) => !o)}
              className="min-h-12 rounded-lg px-1 text-sm font-semibold text-circuit-soft underline-offset-4 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit"
            >
              {open ? t("Show less", "Onyesha kidogo") : t("Read more", "Soma zaidi")}
            </button>
          )}
          {post.link_url && (
            <a
              href={post.link_url}
              target="_blank"
              rel="noopener noreferrer nofollow ugc"
              className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-circuit px-4 text-sm font-semibold text-circuit-soft hover:bg-circuit/12 focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit"
            >
              {post.kind === "opportunity" ? t("Apply or find out more", "Omba au jua zaidi") : t("Open link", "Fungua kiungo")}
              <span aria-hidden>↗</span>
              <span className="sr-only">{t("(opens a new tab)", "(inafungua kichupo kipya)")}</span>
            </a>
          )}
        </div>

        <p className="border-t border-line pt-2 text-xs text-steel">
          {t("Posted by", "Imechapishwa na")} {t(authorEn, authorSw)}
        </p>
      </div>
    </article>
  );
}
