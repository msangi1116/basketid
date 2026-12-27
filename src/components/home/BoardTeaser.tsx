"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase-browser";
import T from "@/components/T";
import PostCard from "@/components/board/PostCard";
import { BasketballIcon } from "@/components/Art";
import { KindArt } from "@/components/Scene";
import { POST_COLUMNS, type BoardPost } from "@/lib/board";

// The three newest posts on the home page. Without any post it shows what the board is for.
export default function BoardTeaser() {
  const [posts, setPosts] = useState<BoardPost[] | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const { data } = await supabase
        .from("board_post")
        .select(POST_COLUMNS)
        .eq("status", "published")
        .order("pinned", { ascending: false })
        .order("published_at", { ascending: false })
        .limit(3);
      if (alive) setPosts((data ?? []) as BoardPost[]);
    })();
    return () => {
      alive = false;
    };
  }, []);

  return (
    <section id="board" aria-labelledby="board-title" className="reveal scroll-mt-20 flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-2">
          <p className="text-sm font-semibold uppercase tracking-widest text-circuit-soft">
            <T en="The board" sw="Ubao" />
          </p>
          <h2 id="board-title" className="font-display text-[34px] font-extrabold uppercase leading-tight tracking-wide md:text-[44px]">
            <T en="News, highlights & opportunities" sw="Habari, vivutio na fursa" />
          </h2>
          <p className="max-w-2xl text-steel">
            <T
              en="Trials, camps, scholarships and the important information every athlete needs to know."
              sw="Majaribio, kambi, ufadhili na taarifa muhimu ambazo kila mwanamichezo anapaswa kujua."
            />
          </p>
        </div>
        <Link
          href="/board"
          className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-circuit px-4 font-semibold text-circuit-soft hover:bg-circuit/12 focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit"
        >
          <T en="See the whole board" sw="Tazama ubao wote" /> <span aria-hidden>→</span>
        </Link>
      </div>

      {posts && posts.length > 0 ? (
        <ul className="grid gap-4 md:grid-cols-3">
          {posts.map((p) => (
            <li key={p.id} className="min-w-0">
              <PostCard post={p} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="grid gap-4 md:grid-cols-4">
          {(["news", "highlight", "opportunity", "notice"] as const).map((k) => (
            <div key={k} className="overflow-hidden rounded-2xl border border-line bg-surface">
              <KindArt kind={k} className="h-24 w-full" />
              <div className="flex flex-col gap-1 p-4">
                <p className="font-display text-xl font-extrabold uppercase">
                  {k === "news" && <T en="News" sw="Habari" />}
                  {k === "highlight" && <T en="Highlights" sw="Vivutio" />}
                  {k === "opportunity" && <T en="Opportunities" sw="Fursa" />}
                  {k === "notice" && <T en="Notices" sw="Matangazo" />}
                </p>
                <p className="text-sm text-steel">
                  {k === "news" && <T en="Results, signings and league updates." sw="Matokeo, usajili na habari za ligi." />}
                  {k === "highlight" && <T en="Great games, plays and players." sw="Michezo, matukio na wachezaji wa kuvutia." />}
                  {k === "opportunity" && <T en="Trials, camps, scholarships and jobs." sw="Majaribio, kambi, ufadhili na kazi." />}
                  {k === "notice" && <T en="What every athlete must know." sw="Anachopaswa kujua kila mwanamichezo." />}
                </p>
              </div>
            </div>
          ))}
          <p className="col-span-full flex items-center gap-2 text-sm text-steel">
            <BasketballIcon size={20} />
            <T en="The first posts will appear here soon." sw="Machapisho ya kwanza yataonekana hapa hivi karibuni." />
          </p>
        </div>
      )}
    </section>
  );
}
