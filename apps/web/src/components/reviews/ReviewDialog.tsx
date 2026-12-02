import { X } from 'lucide-react';
import { useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError } from '../../api/client';
import { createReview, type ReviewRequest } from '../../api/reviews';
import { countries } from './countries';

type ReviewDialogProps = {
  tourSlug: string;
  tourName: string;
  opener: HTMLButtonElement;
  onClose: () => void;
};

const successMessage = 'Thank you! Your review will appear once our team has checked it.';

function currentMonthInUlaanbaatar(): string {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Ulaanbaatar',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(new Date()).map((part) => [part.type, part.value]));
  return `${parts.year}-${parts.month}`;
}

function fieldError(errors: Record<string, string>, name: string) {
  const message = errors[name];
  return message ? <span className="review-field-error" id={`review-${name}-error`}>{message}</span> : null;
}

function describedBy(errors: Record<string, string>, name: string, extra?: string) {
  return [extra, errors[name] ? `review-${name}-error` : undefined].filter(Boolean).join(' ') || undefined;
}

function validateReview(request: ReviewRequest): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!request.name) errors.name = 'Enter your name.';
  else if (request.name.length > 80) errors.name = 'Use 80 characters or fewer.';
  if (!Number.isInteger(request.rating) || request.rating < 1 || request.rating > 5) errors.rating = 'Choose a star rating.';
  if (request.text.length < 20) errors.text = 'Use at least 20 characters.';
  else if (request.text.length > 2000) errors.text = 'Use 2,000 characters or fewer.';
  if (request.tripMonth && request.tripMonth > currentMonthInUlaanbaatar()) errors.tripMonth = 'The trip cannot be in the future.';
  if (request.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(request.email)) errors.email = 'Enter a valid email address.';
  return errors;
}

export default function ReviewDialog({ tourSlug, tourName, opener, onClose }: ReviewDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const [rating, setRating] = useState(0);
  const [textLength, setTextLength] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const maxTripMonth = currentMonthInUlaanbaatar();

  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    closeButton.current?.focus({ preventScroll: true });

    return () => {
      if (element.open) element.close();
      if (opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, [opener]);

  function clearError(name: string) {
    if (!errors[name]) return;
    setErrors((current) => Object.fromEntries(Object.entries(current).filter(([field]) => field !== name)));
  }

  function focusFirstError(nextErrors: Record<string, string>) {
    const first = Object.keys(nextErrors)[0];
    if (!first) return;
    const control = form.current?.elements.namedItem(first);
    if (control instanceof HTMLElement) control.focus();
    else if (control instanceof RadioNodeList) (control.item(0) as HTMLElement | null)?.focus();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || submitted) return;

    const data = new FormData(event.currentTarget);
    const name = String(data.get('name') ?? '').trim();
    const countryCode = String(data.get('countryCode') ?? '');
    const tripMonth = String(data.get('tripMonth') ?? '');
    const text = String(data.get('text') ?? '').trim();
    const email = String(data.get('email') ?? '').trim();
    const request: ReviewRequest = { tourSlug, name, rating: Number(data.get('rating') ?? 0), text };
    if (countryCode) request.countryCode = countryCode;
    if (tripMonth) request.tripMonth = tripMonth;
    if (email) request.email = email;

    const nextErrors = validateReview(request);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setStatus('Please check the highlighted details and try again.');
      window.setTimeout(() => focusFirstError(nextErrors));
      return;
    }

    setSubmitting(true);
    setStatus('Sending your review…');
    try {
      // `website` is the hidden honeypot field; it is empty for a person. The shared request type has no such key.
      const body: ReviewRequest & { website?: string } = { ...request, website: String(data.get('website') ?? '') };
      await createReview(body);
      setSubmitted(true);
      setStatus(successMessage);
    } catch (error) {
      if (error instanceof ApiError && error.status === 422 && error.code === 'REVIEW_INVALID') {
        setErrors(error.fields);
        setStatus(error.message);
        window.setTimeout(() => focusFirstError(error.fields));
      } else {
        setStatus("We couldn't send your review. Please check your connection and try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      className="review-dialog"
      aria-labelledby="review-dialog-title"
      aria-describedby="review-dialog-description"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="review-dialog-panel">
        <div className="review-dialog-header">
          <div>
            <p className="eyebrow">Share your experience</p>
            <h2 id="review-dialog-title">Write a review</h2>
          </div>
          <button ref={closeButton} type="button" className="review-close" aria-label="Close review form" onClick={onClose}>
            <X size={22} aria-hidden="true" />
          </button>
        </div>

        {submitted ? (
          <div className="review-success" role="status">
            <span aria-hidden="true">★</span>
            <p>{successMessage}</p>
            <button type="button" className="button button--blue" onClick={onClose}>Close</button>
          </div>
        ) : (
          <form ref={form} className="review-form" noValidate onSubmit={submit} onInput={(event) => {
            const target = event.target;
            if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) {
              clearError(target.name);
            }
          }}>
            <p id="review-dialog-description">Tell future travellers about your journey on {tourName}.</p>
            <div className="review-form-row">
              <label>
                Name
                <input name="name" type="text" autoComplete="name" maxLength={80} aria-invalid={Boolean(errors.name)} aria-describedby={describedBy(errors, 'name')} />
                {fieldError(errors, 'name')}
              </label>
              <label>
                Country <span className="optional">Optional</span>
                <select name="countryCode" autoComplete="country" aria-invalid={Boolean(errors.countryCode)} aria-describedby={describedBy(errors, 'countryCode')}>
                  <option value="">Choose a country</option>
                  {countries.map((country) => <option key={country.code} value={country.code}>{country.name}</option>)}
                </select>
                {fieldError(errors, 'countryCode')}
              </label>
            </div>

            <div className="review-form-row review-form-row--short">
              <label>
                Month travelled <span className="optional">Optional</span>
                <input name="tripMonth" type="month" max={maxTripMonth} aria-invalid={Boolean(errors.tripMonth)} aria-describedby={describedBy(errors, 'tripMonth')} />
                {fieldError(errors, 'tripMonth')}
              </label>
              <fieldset className="review-rating" role="radiogroup" aria-labelledby="review-rating-legend" aria-invalid={Boolean(errors.rating)} aria-describedby={describedBy(errors, 'rating')}>
                <legend id="review-rating-legend">Star rating</legend>
                <div className="review-stars">
                  {[1, 2, 3, 4, 5].map((value) => (
                    <label key={value} title={`${value} ${value === 1 ? 'star' : 'stars'}`}>
                      <input
                        name="rating"
                        type="radio"
                        value={value}
                        checked={rating === value}
                        aria-label={`${value} ${value === 1 ? 'star' : 'stars'}`}
                        onChange={() => {
                          setRating(value);
                          clearError('rating');
                        }}
                      />
                      <span aria-hidden="true" data-active={value <= rating}>★</span>
                    </label>
                  ))}
                </div>
                {fieldError(errors, 'rating')}
              </fieldset>
            </div>

            <label>
              Your review
              <textarea
                name="text"
                rows={7}
                maxLength={2000}
                aria-invalid={Boolean(errors.text)}
                aria-describedby={describedBy(errors, 'text', 'review-text-count')}
                onChange={(event) => setTextLength(event.currentTarget.value.length)}
              />
              <span className="review-counter" id="review-text-count">{textLength.toLocaleString()} / 2,000 characters</span>
              {fieldError(errors, 'text')}
            </label>

            <label>
              Email <span className="optional">Optional — only used if we have a question</span>
              <input name="email" type="email" autoComplete="email" maxLength={254} aria-invalid={Boolean(errors.email)} aria-describedby={describedBy(errors, 'email')} />
              {fieldError(errors, 'email')}
            </label>

            {/* Honeypot: hidden from people and from the tab order, but a bot that fills every input will fill it. */}
            <div className="visually-hidden" aria-hidden="true">
              <input name="website" type="text" tabIndex={-1} autoComplete="off" defaultValue="" />
            </div>

            {status && <p className="review-form-status" role="alert" aria-live="polite">{status}</p>}
            <div className="review-form-actions">
              <button type="button" className="button button--outline" onClick={onClose}>Cancel</button>
              <button type="submit" className="button button--blue" disabled={submitting}>{submitting ? 'Sending…' : 'Submit review'}</button>
            </div>
          </form>
        )}
      </div>
    </dialog>
  );
}
