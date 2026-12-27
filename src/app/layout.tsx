import type { Metadata, Viewport } from "next";
import { Barlow_Condensed, Inter } from "next/font/google";
import "./globals.css";
import { LangSync } from "@/components/T";
import SiteChrome from "@/components/SiteChrome";

const barlow = Barlow_Condensed({
  variable: "--font-barlow",
  weight: ["700", "800"],
  subsets: ["latin"],
  display: "swap",
});

const inter = Inter({
  variable: "--font-inter",
  weight: ["400", "500", "600", "700"],
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "BasketID",
  description:
    "Verified digital identity and career records for emerging basketball players in Tanzania.",
};

// Colour of the phone's address bar
export const viewport: Viewport = {
  themeColor: "#06121F",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${barlow.variable} ${inter.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        {/* Applies the saved theme and language before the page is drawn, so there is no flash */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var t=localStorage.getItem("basketid-theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t;var l=localStorage.getItem("basketid-lang");if(l==="sw"||l==="en")document.documentElement.lang=l}catch(e){}`,
          }}
        />
      </head>
      <body className="min-h-full flex flex-col overflow-x-clip">
        <LangSync />
        {children}
        <SiteChrome />
      </body>
    </html>
  );
}
