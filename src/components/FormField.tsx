import { useId } from "react";

// Shared look for inputs, selects and textareas so pages stay consistent.
export const inputClass =
  "w-full min-h-12 rounded-xl border border-outline bg-court px-4 py-3 text-base text-chalk placeholder:text-steel focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit";

type Props = React.InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  hint?: string;
};

export default function FormField({ label, hint, id, className = "", ...inputProps }: Props) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const hintId = hint ? `${inputId}-hint` : undefined;

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={inputId} className="text-sm font-semibold text-chalk">
        {label}
      </label>
      <input
        id={inputId}
        aria-describedby={hintId}
        className={`${inputClass} ${className}`}
        {...inputProps}
      />
      {hint && (
        <p id={hintId} className="text-sm text-steel">
          {hint}
        </p>
      )}
    </div>
  );
}
