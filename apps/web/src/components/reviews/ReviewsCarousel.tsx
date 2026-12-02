import { ArrowUpRight, ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Link } from 'react-router';
import { listReviews, type PublicReviewDTO } from '../../api/reviews';
import { useCatalog } from '../../catalog';
import { useReviewCarouselMotion, useStackedHandoff } from '../../motion';
import { countryFlag } from './countries';
import { formatTripMonth } from './review-format';
import './reviews.css';

/** Seconds each review stays up while the carousel plays. */
const slideSeconds = 8;
/** Backdrop for a general review (no tour) or a tour without photos. */
const fallbackPhoto = '/banner/hero-river.jpg';
/** Quotes longer than this get a smaller type size so the slide keeps its height. */
const longQuote = 320;

const reducedMotionQuery = '(prefers-reduced-motion: reduce)';
function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia(reducedMotionQuery);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}
function subscribeVisibility(onChange: () => void) {
  document.addEventListener('visibilitychange', onChange);
  return () => document.removeEventListener('visibilitychange', onChange);
}

const pad = (value: number) => String(value).padStart(2, '0');

/**
 * Home page "Travel reviews": one approved review at a time across the full section, over the reviewed tour's
 * photo. Plays on its own, pausing while hovered or focused, off screen, in a background tab, or when paused by
 * the visitor; with reduced motion it only moves when asked. Hidden until there is at least one review.
 */
export default function ReviewsCarousel() {
  const [reviews, setReviews] = useState<PublicReviewDTO[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    listReviews({ signal: controller.signal })
      .then((result) => setReviews(result.reviews))
      .catch(() => {
        // The section simply stays hidden.
      });
    return () => controller.abort();
  }, []);

  return reviews.length > 0 ? <ReviewStage reviews={reviews} /> : null;
}

function ReviewStage({ reviews }: { reviews: PublicReviewDTO[] }) {
  const { tours } = useCatalog();
  const [active, setActive] = useState(0);
  const [userPaused, setUserPaused] = useState(false);
  const [held, setHeld] = useState(false);
  const [onScreen, setOnScreen] = useState(false);
  const pageVisible = useSyncExternalStore(subscribeVisibility, () => !document.hidden, () => true);
  const reducedMotion = useSyncExternalStore(subscribeReducedMotion, () => window.matchMedia(reducedMotionQuery).matches, () => false);
  const root = useRef<HTMLElement>(null);
  const swipeStart = useRef<number | null>(null);

  const count = reviews.length;
  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => setOnScreen(entry?.isIntersecting ?? false), { threshold: 0.35 });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const photos = useMemo(() => {
    const byTour = new Map(tours.map((tour) => [tour.id, tour.photo?.url ?? tour.video?.posterUrl ?? null]));
    return reviews.map((review) => (review.tourSlug && byTour.get(review.tourSlug)) || fallbackPhoto);
  }, [reviews, tours]);

  const go = useCallback((index: number) => setActive(((index % count) + count) % count), [count]);
  const next = useCallback(() => setActive((index) => (index + 1) % count), [count]);

  const autoplay = count > 1 && !reducedMotion;
  const playing = autoplay && !userPaused && !held && onScreen && pageVisible;
  useReviewCarouselMotion(root, active, count, playing, slideSeconds, next);
  useStackedHandoff(root);

  const review = reviews[active];
  if (!review) return null;

  const flag = countryFlag(review.countryCode);
  const tripMonth = formatTripMonth(review.tripMonth);

  return (
    <section
      ref={root}
      className="review-stage"
      id="travel-reviews"
      aria-roledescription="carousel"
      aria-labelledby="review-stage-title"
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setHeld(false);
      }}
      onPointerDown={(event) => {
        swipeStart.current = event.pointerType === 'mouse' ? null : event.clientX;
      }}
      onPointerUp={(event) => {
        const start = swipeStart.current;
        swipeStart.current = null;
        if (start === null || count < 2) return;
        const distance = event.clientX - start;
        if (Math.abs(distance) > 50) go(active + (distance < 0 ? 1 : -1));
      }}
    >
      <div className="review-stage-photos" aria-hidden="true">
        {reviews.map((entry, index) => (
          <img key={entry.id} src={photos[index]} alt="" data-review-photo data-active={index === active} decoding="async" />
        ))}
      </div>

      <div className="shell review-stage-inner">
        <div className="review-stage-heading">
          <p className="eyebrow"><span className="diamond" /> Travel reviews</p>
          <h2 id="review-stage-title">What travellers say.</h2>
        </div>

        <div className="review-stage-live" aria-live={playing ? 'off' : 'polite'}>
          <figure key={review.id} className="review-slide" role="group" aria-roledescription="slide" aria-label={`${active + 1} of ${count}`}>
            <span className="review-slide-stars" data-review-part role="img" aria-label={`${review.rating} out of 5 stars`}>
              {'★'.repeat(review.rating)}<span aria-hidden="true">{'★'.repeat(5 - review.rating)}</span>
            </span>
            <blockquote className={review.text.length > longQuote ? 'review-slide-quote review-slide-quote--long' : 'review-slide-quote'}>
              <p data-review-quote>{review.text}</p>
            </blockquote>
            <figcaption className="review-slide-footer" data-review-part>
              <p className="review-slide-author">
                <strong>{review.name}</strong>
                {flag && <span role="img" aria-label={`Country: ${review.countryCode}`}>{flag}</span>}
                {tripMonth && <span>{tripMonth}</span>}
              </p>
              {review.tourSlug && review.tourName && (
                <Link className="button review-slide-tour" to={'/tours/' + review.tourSlug}>
                  {review.tourName} <ArrowUpRight size={16} aria-hidden="true" />
                </Link>
              )}
            </figcaption>
          </figure>
        </div>

        {count > 1 && (
          <div className="review-stage-controls">
            <div className="review-stage-progress">
              {reviews.map((entry, index) => (
                <button
                  key={entry.id}
                  type="button"
                  data-review-progress
                  aria-current={index === active}
                  data-seen={index < active}
                  aria-label={`Show review ${index + 1} of ${count}`}
                  onClick={() => go(index)}
                >
                  <i><span /></i>
                </button>
              ))}
            </div>
            <span className="review-stage-count" aria-hidden="true">{pad(active + 1)} / {pad(count)}</span>
            {autoplay && (
              <button type="button" className="review-stage-button" aria-label={userPaused ? 'Play reviews' : 'Pause reviews'} onClick={() => setUserPaused((paused) => !paused)}>
                {userPaused ? <Play size={18} aria-hidden="true" /> : <Pause size={18} aria-hidden="true" />}
              </button>
            )}
            <button type="button" className="review-stage-button" aria-label="Previous review" onClick={() => go(active - 1)}>
              <ChevronLeft size={20} aria-hidden="true" />
            </button>
            <button type="button" className="review-stage-button" aria-label="Next review" onClick={() => go(active + 1)}>
              <ChevronRight size={20} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
