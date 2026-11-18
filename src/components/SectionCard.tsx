type Props = {
  title?: string;
  // Lets sidebar links such as /team#roster jump to this card
  id?: string;
  className?: string;
  children: React.ReactNode;
};

export default function SectionCard({ title, id, className = "", children }: Props) {
  return (
    <section id={id} className={`scroll-mt-24 rounded-2xl border border-line bg-surface p-4 ${className}`}>
      {title && (
        <h2 className="mb-4 font-display text-[22px] uppercase tracking-wider text-ball">
          {title}
        </h2>
      )}
      {children}
    </section>
  );
}
