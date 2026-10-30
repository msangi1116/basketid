import ProvenanceChip, { type ProvenanceKind } from "./ProvenanceChip";

type Props = {
  label: string;
  value: string | number;
  unit?: string;
  chip?: ProvenanceKind;
};

export default function StatTile({ label, value, unit, chip }: Props) {
  return (
    <div className="flex flex-col gap-2 rounded-xl bg-raised p-4">
      <span className="text-sm text-steel">{label}</span>
      <span className="font-display text-[40px] font-extrabold leading-none">
        {value}
        {unit && <span className="ml-1 text-base font-bold text-steel">{unit}</span>}
      </span>
      {chip && (
        <span>
          <ProvenanceChip kind={chip} />
        </span>
      )}
    </div>
  );
}
