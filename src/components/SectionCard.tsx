type Props = {
  title?: React.ReactNode;
  // Lets sidebar links such as /team#roster jump to this card
  id?: string;
  // "light": an off-white card on the dark page (dashboards). Everything inside switches to the light
  // variants of the colour tokens (see .surface-light in globals.css). Default "dark" is unchanged.
  tone?: "dark" | "light";
  className?: string;
  children: React.ReactNode;
};

export default function SectionCard({ title, id, tone = "dark", className = "", children }: Props) {
  return (
    <section
      id={id}
      className={`scroll-mt-24 rounded-2xl border border-line bg-surface p-4 ${tone === "light" ? "surface-light" : ""} ${className}`}
    >
      {title && (
        <h2 className="mb-4 font-display text-[22px] uppercase tracking-wider text-heading">
          {title}
        </h2>
      )}
      {children}
    </section>
  );
}
