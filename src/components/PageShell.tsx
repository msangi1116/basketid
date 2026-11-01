import Link from "next/link";
import Logo from "./Logo";

type Props = {
  // "narrow" (640px) for profile pages, "wide" (1160px) for the home page
  width?: "narrow" | "wide";
  actions?: React.ReactNode;
  children: React.ReactNode;
};

const widths = { narrow: "max-w-[640px]", wide: "max-w-[1160px]" };

export default function PageShell({ width = "narrow", actions, children }: Props) {
  const column = `mx-auto w-full px-4 ${widths[width]}`;
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="border-b border-line bg-court">
        <div className={`${column} flex min-h-16 items-center justify-between gap-3`}>
          <Link
            href="/"
            aria-label="BasketID home"
            className="rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit"
          >
            <Logo />
          </Link>
          {actions && <nav className="flex items-center gap-1 sm:gap-2">{actions}</nav>}
        </div>
      </header>
      <main className={`${column} flex flex-1 flex-col gap-4 py-6`}>{children}</main>
    </div>
  );
}
