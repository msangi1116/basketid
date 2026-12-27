import type { Metadata } from "next";
import PageShell from "@/components/PageShell";
import Button from "@/components/Button";
import T from "@/components/T";
import RoleTabs from "@/components/RoleTabs";
import ProvenanceChip, { type ProvenanceKind } from "@/components/ProvenanceChip";
import { BasketballIcon, CourtLines } from "@/components/Art";
import { FAQ, GAME_STATES, TRUST_TEXT } from "@/lib/guide-content";

export const metadata: Metadata = {
  title: "How BasketID works",
  description: "Step-by-step instructions for players, team managers and scouts, in English and Kiswahili.",
};

const sectionTitle = "font-display text-[32px] font-extrabold uppercase leading-tight tracking-wide md:text-[40px]";
const eyebrow = "text-sm font-semibold uppercase tracking-widest text-circuit-soft";

const TRUST: ProvenanceKind[] = ["player_provided", "team_verified", "coach_verified", "game_derived"];

const TIPS: [string, string][] = [
  ["Fill in your position and height first. Scouts look for them before anything else.", "Jaza nafasi na urefu wako kwanza. Skauti huvitafuta kabla ya kitu kingine."],
  ["Add a clear photo of your face. Good light matters more than a good camera.", "Weka picha safi ya uso wako. Mwanga mzuri ni muhimu kuliko kamera nzuri."],
  ["Ask your team manager to verify your height, position and region. Verified details stand out.", "Muombe meneja wa timu yako athibitishe urefu, nafasi na mkoa wako. Taarifa zilizothibitishwa zinaonekana."],
  ["Share your link or QR code on WhatsApp, or print your player card for trials.", "Shiriki kiungo chako au msimbo wa QR kwenye WhatsApp, au chapisha kadi yako ya mchezaji kwa majaribio."],
  ["Use the light mode button in bright sunlight. The page becomes easier to read outdoors.", "Tumia kitufe cha hali nyepesi kwenye jua kali. Ukurasa unasomeka kwa urahisi zaidi nje."],
  ["Use the language button to switch between English and Kiswahili at any time.", "Tumia kitufe cha lugha kubadilisha kati ya Kiingereza na Kiswahili wakati wowote."],
];

export default function HowItWorksPage() {
  return (
    <PageShell width="wide">
      <div className="flex flex-col gap-16 pb-4">
        {/* Header */}
        <header className="rise relative isolate overflow-hidden rounded-3xl border border-line bg-[linear-gradient(135deg,var(--color-surface),var(--color-raised))] p-6 md:p-10">
          <CourtLines className="pointer-events-none absolute -right-10 -top-10 -z-10 w-[380px] text-line opacity-50" />
          <div aria-hidden className="float-y pointer-events-none absolute bottom-5 right-6 hidden md:block">
            <BasketballIcon size={72} />
          </div>
          <p className={eyebrow}>
            <T en="Guide" sw="Mwongozo" />
          </p>
          <h1 className="mt-1 max-w-2xl font-display text-[44px] font-extrabold uppercase leading-[0.95] md:text-[64px]">
            <T en="How BasketID works" sw="Jinsi BasketID inavyofanya kazi" />
          </h1>
          <p className="mt-4 max-w-2xl text-lg text-steel">
            <T
              en="Pick who you are and follow the steps. It takes a few minutes to get started."
              sw="Chagua wewe ni nani na ufuate hatua. Kuanza kunachukua dakika chache."
            />
          </p>
        </header>

        {/* Steps by role */}
        <section aria-labelledby="steps-title" className="scroll-mt-20">
          <h2 id="steps-title" className={`${sectionTitle} mb-6`}>
            <T en="Step by step" sw="Hatua kwa hatua" />
          </h2>
          <RoleTabs detailed idPrefix="guide" />
        </section>

        {/* Tips */}
        <section aria-labelledby="tips-title" className="reveal">
          <h2 id="tips-title" className={`${sectionTitle} mb-6`}>
            <T en="Make your profile shine" sw="Ng'arisha wasifu wako" />
          </h2>
          <ul className="grid gap-3 md:grid-cols-2">
            {TIPS.map(([en, sw], i) => (
              <li key={en} className="flex items-start gap-3 rounded-2xl border border-line bg-surface p-4">
                <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-pulse/15 font-display text-xl font-extrabold text-pulse">
                  {i + 1}
                </span>
                <p className="text-steel">
                  <T en={en} sw={sw} />
                </p>
              </li>
            ))}
          </ul>
        </section>

        {/* The words used in the app */}
        <section aria-labelledby="words-title" className="reveal flex flex-col gap-8">
          <div>
            <h2 id="words-title" className={`${sectionTitle} mb-2`}>
              <T en="The labels on every fact" sw="Lebo kwenye kila taarifa" />
            </h2>
            <p className="mb-6 text-steel">
              <T
                en="Every detail on a profile says where it came from, so you know how much to trust it."
                sw="Kila taarifa kwenye wasifu inasema inatoka wapi, ili ujue kiasi cha kuiamini."
              />
            </p>
            <ul className="grid gap-3 md:grid-cols-2">
              {TRUST.map((kind) => (
                <li key={kind} className="flex flex-col items-start gap-2 rounded-2xl border border-line bg-surface p-4">
                  <ProvenanceChip kind={kind} />
                  <p className="text-steel">
                    <T en={TRUST_TEXT[kind].en} sw={TRUST_TEXT[kind].sw} />
                  </p>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h2 className={`${sectionTitle} mb-2`}>
              <T en="How a game becomes Official" sw="Jinsi mechi inavyokuwa Rasmi" />
            </h2>
            <p className="mb-6 text-steel">
              <T
                en="Each team enters the game on its own. A game moves through these states."
                sw="Kila timu huweka mechi yake yenyewe. Mechi hupitia hali hizi."
              />
            </p>
            <ol className="grid gap-3 md:grid-cols-4">
              {GAME_STATES.map((s, i) => (
                <li key={s.name.en} className="relative flex flex-col gap-1 rounded-2xl border border-line bg-surface p-4">
                  <span aria-hidden className="font-display text-[34px] font-extrabold leading-none text-line">
                    {i + 1}
                  </span>
                  <p className="font-display text-xl font-bold uppercase tracking-wider text-ball">
                    <T en={s.name.en} sw={s.name.sw} />
                  </p>
                  <p className="text-sm text-steel">
                    <T en={s.text.en} sw={s.text.sw} />
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Questions */}
        <section aria-labelledby="faq-title" className="reveal">
          <h2 id="faq-title" className={`${sectionTitle} mb-6`}>
            <T en="Quick answers" sw="Majibu ya haraka" />
          </h2>
          <div className="flex flex-col gap-3">
            {FAQ.map((f) => (
              <details key={f.q.en} className="group rounded-2xl border border-line bg-surface open:border-ball">
                <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 rounded-2xl px-5 py-3 text-lg font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit [&::-webkit-details-marker]:hidden">
                  <span>
                    <T en={f.q.en} sw={f.q.sw} />
                  </span>
                  <svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0 text-ball transition-transform group-open:rotate-180">
                    <path d="M6 9l6 6 6-6" />
                  </svg>
                </summary>
                <p className="px-5 pb-5 text-steel">
                  <T en={f.a.en} sw={f.a.sw} />
                </p>
              </details>
            ))}
          </div>
        </section>

        <div className="flex flex-col items-start gap-3 rounded-2xl border border-line bg-surface p-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="font-display text-[28px] font-extrabold uppercase leading-tight">
            <T en="Ready to start?" sw="Uko tayari kuanza?" />
          </p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button href="/auth">
              <T en="Create your profile" sw="Fungua wasifu wako" />
            </Button>
            <Button href="/players" variant="secondary">
              <T en="Browse players" sw="Vinjari wachezaji" />
            </Button>
          </div>
        </div>
      </div>
    </PageShell>
  );
}
