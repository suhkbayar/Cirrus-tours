import { Minus, Plus } from 'lucide-react';

type GearQuantityProps = {
  label: string;
  value: number;
  onChange: (value: number) => void;
  autoFocus: boolean;
};

export function GearQuantity({ label, value, onChange, autoFocus }: GearQuantityProps) {
  if (value === 0) {
    return (
      <button type="button" className="button button--outline gear-add" autoFocus={autoFocus} onClick={() => onChange(1)} aria-label={'Add ' + label}>
        <Plus size={16} aria-hidden="true" /> Add
      </button>
    );
  }

  return (
    <div className="stepper-controls gear-quantity" role="group" aria-label={'Quantity of ' + label}>
      <button type="button" aria-label={value === 1 ? 'Remove ' + label : 'One fewer'} onClick={() => onChange(value - 1)}><Minus size={16} aria-hidden="true" /></button>
      <output aria-live="polite">{value}</output>
      <button type="button" aria-label="One more" autoFocus={autoFocus} disabled={value >= 20} onClick={() => onChange(value + 1)}><Plus size={16} aria-hidden="true" /></button>
    </div>
  );
}
