type Props = {
  title?: string;
  className?: string;
  children: React.ReactNode;
};

export default function SectionCard({ title, className = "", children }: Props) {
  return (
    <section className={`rounded-2xl border border-line bg-surface p-4 ${className}`}>
      {title && (
        <h2 className="mb-4 font-display text-[22px] uppercase tracking-wider text-ball">
          {title}
        </h2>
      )}
      {children}
    </section>
  );
}
