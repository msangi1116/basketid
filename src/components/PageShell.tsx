import { Suspense } from "react";
import SiteNav from "./SiteNav";
import Logo from "./Logo";

type Props = {
  // "narrow" (640px) for profile pages, "wide" (1160px) for the home page
  width?: "narrow" | "wide";
  children: React.ReactNode;
};

const widths = { narrow: "max-w-[640px]", wide: "max-w-[1160px]" };

// Same size and look as SiteNav, shown until it knows the current page, so the bar never jumps
function NavPlaceholder() {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-court/95 print:hidden">
      <div className="mx-auto flex min-h-16 w-full max-w-[1160px] items-center justify-between gap-3 px-4">
        <Logo />
        <span aria-hidden className="block h-12 w-24 animate-pulse rounded-xl bg-raised" />
      </div>
    </header>
  );
}

export default function PageShell({ width = "narrow", children }: Props) {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <Suspense fallback={<NavPlaceholder />}>
        <SiteNav />
      </Suspense>
      <main className={`mx-auto flex w-full flex-1 flex-col gap-4 px-4 py-6 ${widths[width]}`}>{children}</main>
    </div>
  );
}
