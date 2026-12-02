import { fieldDomId, fieldError, type FieldErrors } from '@/lib/tour-editor';
import { cardClass, inputClass, labelClass, sectionTitleClass } from './styles';

type PricingSectionProps = {
  price: string;
  errors: FieldErrors;
  onChange: (price: string) => void;
};

/** "Price from (USD)": typed in dollars, stored as cents. */
export default function PricingSection({ price, errors, onChange }: PricingSectionProps) {
  const id = fieldDomId('priceFromCents');
  const error = fieldError(errors, 'priceFromCents');

  return (
    <section id="section-pricing" aria-labelledby="pricing-title" className={cardClass}>
      <h2 id="pricing-title" className={sectionTitleClass}>
        Pricing
      </h2>
      <div className="mt-4 max-w-xs">
        <label htmlFor={id} className={labelClass}>
          Price from (USD)
        </label>
        <div className="relative mt-1.5">
          <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted">
            $
          </span>
          <input
            id={id}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={price}
            placeholder="2350"
            onChange={(event) => onChange(event.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-error` : `${id}-help`}
            className={`${inputClass} pl-7`}
          />
        </div>
        {error ? (
          <p id={`${id}-error`} role="alert" className="mt-1 text-xs text-red-700">
            {error}
          </p>
        ) : (
          <p id={`${id}-help`} className="mt-1 text-xs text-muted">
            Leave it empty to show the lowest upcoming departure price instead.
          </p>
        )}
      </div>
    </section>
  );
}
