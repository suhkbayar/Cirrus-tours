type SwitchProps = {
  checked: boolean;
  /** The accessible name, e.g. "Active: Headlamp". */
  label: string;
  disabled?: boolean;
  title?: string;
  onChange: (checked: boolean) => void;
};

/** An on/off toggle (role="switch"). The label is for screen readers; put visible text next to it if needed. */
export default function Switch({ checked, label, disabled, title, onChange }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={title}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:ring-2 focus-visible:ring-blue/40 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${
        checked ? 'bg-blue' : 'bg-slate-300'
      }`}
    >
      <span
        aria-hidden="true"
        className={`inline-block size-5 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-5.5' : 'translate-x-0.5'}`}
      />
    </button>
  );
}
