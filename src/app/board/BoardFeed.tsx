"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase-browser";
import { useAccount } from "@/components/AccountNav";
import Button from "@/components/Button";
import { BasketballIcon } from "@/components/Art";
import { inputClass } from "@/components/FormField";
import PostCard from "@/components/board/PostCard";
import { useT } from "@/components/T";
import { BOARD_KINDS, KIND_LABELS, POST_COLUMNS, type BoardKindName, type BoardPost } from "@/lib/board";

type Filter = "all" | BoardKindName;

export default function BoardFeed() {
  const t = useT();
  const { role } = useAccount();
  const [posts, setPosts] = useState<BoardPost[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");

  useEffect(() => {
    let alive = true;
    (async () => {
      const { data, error } = await supabase
        .from("board_post")
        .select(POST_COLUMNS)
        .eq("status", "published")
        .order("pinned", { ascending: false })
        .order("published_at", { ascending: false })
        .limit(80);
      if (!alive) return;
      if (error) setFailed(true);
      else setPosts((data ?? []) as BoardPost[]);
    })();
    return () => {
      alive = false;
    };
  }, []);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: posts?.length ?? 0 };
    for (const k of BOARD_KINDS) c[k] = posts?.filter((p) => p.kind === k).length ?? 0;
    return c;
  }, [posts]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (posts ?? []).filter(
      (p) =>
        (filter === "all" || p.kind === filter) &&
        (!q || `${p.title} ${p.body} ${p.source_name ?? ""} ${p.location ?? ""}`.toLowerCase().includes(q)),
    );
  }, [posts, filter, query]);

  const canPost = role === "team_manager" || role === "league_admin";
  const tabs: Filter[] = ["all", ...BOARD_KINDS];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div role="group" aria-label={t("Filter by kind", "Chuja kwa aina")} className="flex flex-wrap gap-2">
          {tabs.map((k) => {
            const active = filter === k;
            const label = k === "all" ? t("All", "Zote") : t(KIND_LABELS[k].enPlural, KIND_LABELS[k].swPlural);
            return (
              <button
                key={k}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(k)}
                className={`min-h-12 rounded-full border px-4 text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit ${
                  active ? "border-ball bg-ball text-court" : "border-line bg-surface text-chalk hover:border-ball"
                }`}
              >
                {label} <span className={active ? "text-court/70" : "text-steel"}>{posts ? counts[k] : ""}</span>
              </button>
            );
          })}
        </div>
        <div className="flex w-full flex-col gap-2 md:w-72">
          <label htmlFor="board-search" className="sr-only">
            {t("Search the board", "Tafuta kwenye ubao")}
          </label>
          <input
            id="board-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("Search posts…", "Tafuta machapisho…")}
            className={inputClass}
          />
        </div>
      </div>

      {canPost && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-surface p-4">
          <p className="min-w-0 flex-1 text-sm text-steel">
            {role === "league_admin"
              ? t("You can publish news, highlights, opportunities and notices.", "Unaweza kuchapisha habari, vivutio, fursa na matangazo.")
              : t("Share news or an opportunity. A league administrator checks it before it goes live.", "Shiriki habari au fursa. Msimamizi wa ligi huikagua kabla ya kuchapishwa.")}
          </p>
          <Button href="/board/manage" size="sm">
            {role === "league_admin" ? t("Post or review", "Chapisha au kagua") : t("Post to the board", "Chapisha kwenye ubao")}
          </Button>
        </div>
      )}

      {failed && (
        <p role="alert" className="rounded-xl border border-bad-line bg-surface px-4 py-3 text-sm text-bad">
          <span className="font-semibold">{t("Error: ", "Hitilafu: ")}</span>
          {t("The board could not load. Check your connection and try again.", "Ubao haukuweza kupakia. Angalia mtandao wako ujaribu tena.")}
        </p>
      )}

      {!failed && posts === null && (
        <ul aria-label={t("Loading", "Inapakia")} className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <li key={i} className="h-64 animate-pulse rounded-2xl border border-line bg-surface" />
          ))}
        </ul>
      )}

      {posts && shown.length === 0 && (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-outline bg-surface px-6 py-12 text-center">
          <BasketballIcon size={64} className="ball-bob" />
          <p className="font-display text-2xl font-extrabold uppercase">
            {posts.length === 0 ? t("Nothing posted yet", "Hakuna kilichochapishwa bado") : t("No posts match", "Hakuna machapisho yanayolingana")}
          </p>
          <p className="max-w-md text-steel">
            {posts.length === 0
              ? t(
                  "News, highlights and opportunities from the league will appear here.",
                  "Habari, vivutio na fursa kutoka ligi zitaonekana hapa.",
                )
              : t("Try another word or choose All.", "Jaribu neno lingine au chagua Zote.")}
          </p>
        </div>
      )}

      {shown.length > 0 && (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((p) => (
            <li key={p.id} className="min-w-0">
              <PostCard post={p} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
