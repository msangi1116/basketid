import Link from "next/link";

// Small text link back to the home page, for the PageShell top bar
export default function HomeLink() {
  return (
    <Link
      href="/"
      className="inline-flex min-h-12 items-center rounded-lg px-2 text-sm font-semibold text-circuit-soft underline-offset-4 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit"
    >
      Home
    </Link>
  );
}
