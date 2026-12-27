import type { Metadata } from "next";
import PageShell from "@/components/PageShell";
import T from "@/components/T";
import { Halftone, Silhouette, Sunburst } from "@/components/Scene";
import BoardFeed from "./BoardFeed";

export const metadata: Metadata = {
  title: "News and opportunities | BasketID",
  description: "News, highlights, trials, scholarships and important notices for basketball players in Tanzania.",
};

export default function BoardPage() {
  return (
    <PageShell width="wide">
      <header className="relative isolate overflow-hidden rounded-3xl border border-line bg-[linear-gradient(135deg,#0A4F34,#0E6B45_60%,#0A3F5C)] p-6 text-[#F6F8F2] md:p-10">
        <Sunburst color="255,255,255" className="-z-10 opacity-60" />
        <Halftone className="-z-10 right-0 top-0 h-full w-2/3" color="#B8F44A" opacity={0.3} />
        <div aria-hidden className="pointer-events-none absolute -bottom-3 right-4 -z-10 hidden h-[110%] w-52 text-[#06121F]/80 sm:block md:right-12 md:w-64">
          <Silhouette pose="dunk" className="h-full w-full" />
        </div>
        <div className="flex max-w-xl flex-col gap-3">
          <p className="text-sm font-semibold uppercase tracking-widest text-[#B8F44A]">
            <T en="The BasketID board" sw="Ubao wa BasketID" />
          </p>
          <h1 className="font-display text-[40px] font-extrabold uppercase leading-[0.95] break-words sm:text-[56px]">
            <T en="News & opportunities" sw="Habari na fursa" />
          </h1>
          <p className="text-lg opacity-90">
            <T
              en="Highlights, trials, scholarships and the important information every athlete needs to know, in one place."
              sw="Vivutio, majaribio, ufadhili na taarifa muhimu ambazo kila mwanamichezo anapaswa kujua, sehemu moja."
            />
          </p>
          <p className="text-sm opacity-80">
            <T
              en="Every post from a team manager is checked by a league administrator before it appears."
              sw="Kila chapisho la meneja wa timu hukaguliwa na msimamizi wa ligi kabla ya kuonekana."
            />
          </p>
        </div>
      </header>
      <BoardFeed />
    </PageShell>
  );
}
