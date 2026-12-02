type MultiSelectProps<T extends string> = {
  legend: string;
  hint?: string;
  options: readonly { value: T; label: string }[];
  value: readonly T[];
  disabled?: boolean;
  onChange: (value: T[]) => void;
};

/** A group of toggle chips (real checkboxes, so keyboard and screen readers work). Nothing selected means "any". */
export default function MultiSelect<T extends string>({ legend, hint, options, value, disabled, onChange }: MultiSelectProps<T>) {
  function toggle(option: T) {
    // Keep the options' own order so two edits that pick the same tags look the same.
    const next = options.map((item) => item.value).filter((item) => (item === option ? !value.includes(item) : value.includes(item)));
    onChange(next);
  }

  return (
    <fieldset disabled={disabled} className="min-w-0">
      <legend className="text-sm font-medium">{legend}</legend>
      {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map((option) => {
          const checked = value.includes(option.value);
          return (
            <label
              key={option.value}
              className={`inline-flex cursor-pointer items-center rounded-full border px-3 py-1 text-sm has-focus-visible:ring-2 has-focus-visible:ring-blue/40 has-disabled:cursor-not-allowed has-disabled:opacity-60 ${
                checked ? 'border-blue bg-blue/10 text-navy' : 'border-line bg-white text-muted hover:text-ink'
              }`}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() => toggle(option.value)}
                className="sr-only"
              />
              {option.label}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
