import type { Bi } from "./lang";

// The step-by-step instructions shown on the home page and on /how-it-works, in English and Kiswahili.
// Only describes what the app really does today.

export type GuideStep = { title: Bi; text: Bi; tip?: Bi };
export type GuideRole = {
  id: "player" | "manager" | "scout";
  label: Bi;
  intro: Bi;
  cta: { href: string; label: Bi };
  steps: GuideStep[];
};

export const GUIDE_ROLES: GuideRole[] = [
  {
    id: "player",
    label: { en: "I am a player", sw: "Mimi ni mchezaji" },
    intro: {
      en: "Build a profile you are proud of, and share it with one scan.",
      sw: "Jenga wasifu unaojivunia, na uushiriki kwa kuskani mara moja.",
    },
    cta: { href: "/auth", label: { en: "Create your profile", sw: "Fungua wasifu wako" } },
    steps: [
      {
        title: { en: "Create your account", sw: "Fungua akaunti" },
        text: {
          en: "Choose Player, enter your name and email, then open the confirmation link we send you.",
          sw: "Chagua Mchezaji, weka jina na barua pepe, kisha fungua kiungo cha uthibitisho tutakachokutumia.",
        },
        tip: {
          en: "Use an email you check often. You need it to sign in and to reset your password.",
          sw: "Tumia barua pepe unayoangalia mara kwa mara. Utaihitaji kuingia na kubadilisha nenosiri.",
        },
      },
      {
        title: { en: "Fill in your profile", sw: "Jaza wasifu wako" },
        text: {
          en: "Add your position, height, clubs, achievements, highlights and a photo. Your date of birth stays private.",
          sw: "Weka nafasi yako, urefu, vilabu, mafanikio, video na picha. Tarehe yako ya kuzaliwa hubaki siri.",
        },
        tip: {
          en: "A clear photo and your position and height make the biggest difference to scouts.",
          sw: "Picha safi pamoja na nafasi na urefu wako huwavutia skauti zaidi.",
        },
      },
      {
        title: { en: "Ask for verification (optional)", sw: "Omba uthibitisho (si lazima)" },
        text: {
          en: "Ask your team manager, or a coach or official you choose, to check details. Your profile looks good without it.",
          sw: "Muombe meneja wa timu yako, au kocha au afisa unayemchagua, akague taarifa. Wasifu wako unapendeza hata bila uthibitisho.",
        },
        tip: {
          en: "Verified details get a label that says who checked them.",
          sw: "Taarifa zilizothibitishwa hupata lebo inayoonyesha nani alizikagua.",
        },
      },
      {
        title: { en: "Add stats from other leagues", sw: "Ongeza takwimu za ligi nyingine" },
        text: {
          en: "Played in college, a club or a national team? Add those seasons and a short technical evaluation. They stay separate from BasketID stats.",
          sw: "Umecheza chuoni, klabuni au timu ya taifa? Ongeza misimu hiyo na tathmini fupi ya kiufundi. Hubaki zimetengwa na takwimu za BasketID.",
        },
      },
      {
        title: { en: "Share and print", sw: "Shiriki na chapisha" },
        text: {
          en: "Make your profile public, share your QR code or link, or download the two-page PDF player card.",
          sw: "Fanya wasifu wako uwe wa umma, shiriki msimbo wako wa QR au kiungo, au pakua kadi ya mchezaji ya PDF ya kurasa mbili.",
        },
        tip: {
          en: "Send your link on WhatsApp, or print the card and bring it to trials.",
          sw: "Tuma kiungo chako kwenye WhatsApp, au chapisha kadi uende nayo kwenye majaribio.",
        },
      },
    ],
  },
  {
    id: "manager",
    label: { en: "I manage a team", sw: "Ninaongoza timu" },
    intro: {
      en: "Put your roster and your games on the record, and verify your players.",
      sw: "Weka kikosi chako na mechi zako kwenye rekodi, na uthibitishe wachezaji wako.",
    },
    cta: { href: "/auth", label: { en: "Sign up as a team manager", sw: "Jisajili kama meneja wa timu" } },
    steps: [
      {
        title: { en: "Create a Team Manager account", sw: "Fungua akaunti ya Meneja wa Timu" },
        text: {
          en: "Sign up as a Team Manager. A league administrator then links your account to your team.",
          sw: "Jisajili kama Meneja wa Timu. Kisha msimamizi wa ligi huunganisha akaunti yako na timu yako.",
        },
      },
      {
        title: { en: "Build your roster", sw: "Jenga kikosi chako" },
        text: {
          en: "Add your players for the season, or read the roster from an uploaded box score.",
          sw: "Weka wachezaji wako wa msimu, au soma kikosi kutoka kwenye karatasi ya alama uliyopakia.",
        },
      },
      {
        title: { en: "Verify your players", sw: "Thibitisha wachezaji wako" },
        text: {
          en: "Open Verify details and confirm what you know to be true. Your confirmation shows as Team-Verified.",
          sw: "Fungua Thibitisha taarifa na uthibitishe unachokijua kuwa kweli. Uthibitisho wako huonekana kama Imethibitishwa na Timu.",
        },
        tip: {
          en: "Players can also ask you directly. Check the requests list.",
          sw: "Wachezaji wanaweza pia kukuomba moja kwa moja. Angalia orodha ya maombi.",
        },
      },
      {
        title: { en: "Enter game results", sw: "Weka matokeo ya mechi" },
        text: {
          en: "Upload a photo or PDF of the score sheet, or type the numbers. The AI reads the sheet and you check every line before saving.",
          sw: "Pakia picha au PDF ya karatasi ya alama, au andika namba. AI husoma karatasi na wewe hukagua kila mstari kabla ya kuhifadhi.",
        },
        tip: {
          en: "Each team enters the game on its own. When both entries agree, the game becomes Official.",
          sw: "Kila timu huweka mechi yake yenyewe. Maingizo yote mawili yakilingana, mechi inakuwa Rasmi.",
        },
      },
    ],
  },
  {
    id: "scout",
    label: { en: "I am a scout", sw: "Mimi ni skauti" },
    intro: {
      en: "Find players you can trust, and see where every fact comes from.",
      sw: "Tafuta wachezaji unaoweza kuwaamini, na uone kila taarifa inatoka wapi.",
    },
    cta: { href: "/players", label: { en: "Open the players directory", sw: "Fungua orodha ya wachezaji" } },
    steps: [
      {
        title: { en: "Open the players directory", sw: "Fungua orodha ya wachezaji" },
        text: {
          en: "Browse public players. You do not need an account to look.",
          sw: "Vinjari wachezaji wa umma. Huhitaji akaunti ili kutazama.",
        },
      },
      {
        title: { en: "Search and filter", sw: "Tafuta na chuja" },
        text: {
          en: "Search by name, position and region to shorten the list.",
          sw: "Tafuta kwa jina, nafasi na mkoa ili kupunguza orodha.",
        },
      },
      {
        title: { en: "Read the labels", sw: "Soma lebo" },
        text: {
          en: "Every fact says who vouches for it: the player, the team, a coach, or Official games.",
          sw: "Kila taarifa inasema nani anaithibitisha: mchezaji, timu, kocha, au mechi Rasmi.",
        },
        tip: {
          en: "Game-Derived numbers come only from Official games, so they are the strongest.",
          sw: "Namba za Game-Derived hutoka kwenye mechi Rasmi pekee, kwa hiyo ndizo zenye nguvu zaidi.",
        },
      },
      {
        title: { en: "Scan or save", sw: "Skani au hifadhi" },
        text: {
          en: "Scan a player's QR code to open the live profile, or open the printed player card.",
          sw: "Skani msimbo wa QR wa mchezaji kufungua wasifu hai, au fungua kadi ya mchezaji iliyochapishwa.",
        },
      },
    ],
  },
];

// The four trust labels in words
export const TRUST_TEXT: Record<"player_provided" | "team_verified" | "coach_verified" | "game_derived", Bi> = {
  player_provided: {
    en: "The player entered it. Every new detail starts here.",
    sw: "Mchezaji ameiweka mwenyewe. Kila taarifa mpya huanzia hapa.",
  },
  team_verified: {
    en: "The player's team manager has checked and confirmed it.",
    sw: "Meneja wa timu ya mchezaji ameikagua na kuithibitisha.",
  },
  coach_verified: {
    en: "A coach or league official the player chose has checked it.",
    sw: "Kocha au afisa wa ligi aliyechaguliwa na mchezaji ameikagua.",
  },
  game_derived: {
    en: "Worked out from Official game records, like points and rebounds.",
    sw: "Imekokotolewa kutoka rekodi za mechi Rasmi, kama pointi na rebaundi.",
  },
};

// A game moves through these states
export const GAME_STATES: { name: Bi; text: Bi }[] = [
  {
    name: { en: "Pending", sw: "Inasubiri" },
    text: { en: "One team has entered the game. We wait for the other.", sw: "Timu moja imeweka mechi. Tunasubiri nyingine." },
  },
  {
    name: { en: "Reconciled", sw: "Imelinganishwa" },
    text: { en: "Both entries match.", sw: "Maingizo yote mawili yanalingana." },
  },
  {
    name: { en: "Disputed", sw: "Ina mgogoro" },
    text: { en: "The entries differ, so the teams must check them.", sw: "Maingizo yanatofautiana, kwa hiyo timu lazima zikague." },
  },
  {
    name: { en: "Official", sw: "Rasmi" },
    text: { en: "The game is confirmed. Its stats count for players.", sw: "Mechi imethibitishwa. Takwimu zake zinahesabiwa kwa wachezaji." },
  },
];

export const FAQ: { q: Bi; a: Bi }[] = [
  {
    q: { en: "Do I need verification to have a nice profile?", sw: "Je, ninahitaji uthibitisho ili kuwa na wasifu mzuri?" },
    a: {
      en: "No. Your profile and your PDF player card look great without it. Verification is optional. It adds a label that shows who checked a detail.",
      sw: "Hapana. Wasifu wako na kadi yako ya PDF vinapendeza hata bila uthibitisho. Uthibitisho si lazima. Unaongeza lebo inayoonyesha nani alikagua taarifa.",
    },
  },
  {
    q: { en: "Who can see my profile?", sw: "Nani anaweza kuona wasifu wangu?" },
    a: {
      en: "Only you, until you make it public. Even then, scouts see your age group, never your date of birth, phone number or address.",
      sw: "Ni wewe tu, hadi uufanye wa umma. Hata hivyo, skauti huona kundi lako la umri, kamwe si tarehe ya kuzaliwa, namba ya simu au anwani.",
    },
  },
  {
    q: { en: "What is an Official game?", sw: "Mechi Rasmi ni nini?" },
    a: {
      en: "A game that both teams entered and whose entries agree. Only Official games feed the Game-Derived stats on a profile.",
      sw: "Mechi ambayo timu zote mbili ziliiweka na maingizo yake yanalingana. Mechi Rasmi pekee ndizo hutoa takwimu za Game-Derived kwenye wasifu.",
    },
  },
  {
    q: { en: "Is AI deciding my stats?", sw: "Je, AI ndiyo inayoamua takwimu zangu?" },
    a: {
      en: "No. AI only helps read score sheets. A person checks every number before it is saved, and only people can verify a detail.",
      sw: "Hapana. AI husaidia tu kusoma karatasi za alama. Mtu hukagua kila namba kabla ya kuhifadhi, na watu pekee ndio wanaweza kuthibitisha taarifa.",
    },
  },
  {
    q: { en: "Can I print my profile?", sw: "Je, naweza kuchapisha wasifu wangu?" },
    a: {
      en: "Yes. Open your profile and choose the PDF player card. It prints on two A4 pages.",
      sw: "Ndiyo. Fungua wasifu wako na uchague kadi ya mchezaji ya PDF. Inachapishwa kwenye kurasa mbili za A4.",
    },
  },
  {
    q: { en: "Will it work on my phone?", sw: "Je, itafanya kazi kwenye simu yangu?" },
    a: {
      en: "Yes. BasketID is made for phones, and its pages are kept light for slow networks.",
      sw: "Ndiyo. BasketID imeundwa kwa ajili ya simu, na kurasa zake ni nyepesi kwa mitandao polepole.",
    },
  },
  {
    q: { en: "Where do I find trials, news and important notices?", sw: "Ninapata wapi majaribio, habari na matangazo muhimu?" },
    a: {
      en: "Open News on the top bar. Team managers and league administrators post there, and a league administrator checks every manager's post before it appears. Always check an opportunity with the organiser before you pay or travel.",
      sw: "Fungua Habari kwenye upau wa juu. Mameneja wa timu na wasimamizi wa ligi huchapisha huko, na msimamizi wa ligi hukagua kila chapisho la meneja kabla ya kuonekana. Thibitisha kila fursa na mwandaaji kabla ya kulipa pesa au kusafiri.",
    },
  },
  {
    q: { en: "Can I use Kiswahili?", sw: "Je, naweza kutumia Kiswahili?" },
    a: {
      en: "Yes. Tap the language button at the top at any time. The main pages are in Kiswahili. Some detailed forms are still in English.",
      sw: "Ndiyo. Gusa kitufe cha lugha juu wakati wowote. Kurasa kuu ziko kwa Kiswahili. Baadhi ya fomu za kina bado ziko kwa Kiingereza.",
    },
  },
];
