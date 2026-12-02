import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router';
import { useCatalog } from '../../catalog';
import { useReviewsMotion } from '../../motion';
import { listReviews, type PublicReviewDTO, type TourRatingDTO } from '../../api/reviews';
import ReviewDialog from './ReviewDialog';
import { countryFlag } from './countries';
import './reviews.css';

type ReviewsSectionProps = {
  /** Omit for the site-wide section: every approved review, each labelled with its tour, and no "Write a review" button. */
  tourSlug?: string;
  tourName?: string;
  rating?: TourRatingDTO | null;
  /** Anchor id for the section, e.g. "travel-reviews" on the home page. */
  id?: string;
};

function formatTripMonth(value: string | null): string | null {
  if (!value || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) return null;
  const [year, month] = value.split('-').map(Number);
  return new Intl.DateTimeFormat('en', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(year!, month! - 1, 1)));
}

function ReviewText({ children }: { children: string }) {
  const paragraph = useRef<HTMLParagraphElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [canExpand, setCanExpand] = useState(false);

  useLayoutEffect(() => {
    const element = paragraph.current;
    if (!element || expanded) return;
    const measure = () => setCanExpand(element.scrollHeight > element.clientHeight + 1);
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [children, expanded]);

  return (
    <div className="review-copy">
      <p ref={paragraph} data-expanded={expanded}>{children}</p>
      {(canExpand || expanded) && (
        <button type="button" className="text-link" aria-expanded={expanded} onClick={() => setExpanded((value) => !value)}>
          {expanded ? 'Read less' : 'Read more'}
        </button>
      )}
    </div>
  );
}

/** `showTour` (site-wide section) labels the card with its tour; `photoUrl` is that tour's cover, used as the card backdrop. */
function ReviewCard({ review, showTour, photoUrl }: { review: PublicReviewDTO; showTour: boolean; photoUrl?: string | null }) {
  const flag = countryFlag(review.countryCode);
  const tripMonth = formatTripMonth(review.tripMonth);
  const backdrop = photoUrl ? { '--review-photo': `url(${JSON.stringify(photoUrl)})` } as CSSProperties : undefined;
  return (
    <article className={photoUrl ? 'review-card review-card--photo' : 'review-card'} style={backdrop} data-review-card data-review-photo={photoUrl ? '' : undefined}>
      <div className="review-card-heading" data-review-part>
        <div>
          <h3>{review.name}</h3>
          {(flag || tripMonth) && (
            <p className="review-meta">
              {flag && <span role="img" aria-label={`Country: ${review.countryCode}`}>{flag}</span>}
              {flag && tripMonth && <span aria-hidden="true">·</span>}
              {tripMonth && <span>{tripMonth}</span>}
            </p>
          )}
        </div>
        <span className="review-card-stars" aria-label={`${review.rating} out of 5 stars`}>{'★'.repeat(review.rating)}<span aria-hidden="true">{'★'.repeat(5 - review.rating)}</span></span>
      </div>
      <div data-review-part><ReviewText>{review.text}</ReviewText></div>
      {showTour && review.tourSlug && review.tourName && (
        <Link className="review-tour" data-review-part to={'/tours/' + review.tourSlug}>{review.tourName}</Link>
      )}
    </article>
  );
}

export default function ReviewsSection({ tourSlug, tourName, rating = null, id }: ReviewsSectionProps) {
  const siteWide = !tourSlug;
  const root = useRef<HTMLElement>(null);
  const { tours } = useCatalog();
  const tourPhotos = useMemo(
    () => new Map(tours.map((tour) => [tour.id, tour.photo?.url ?? tour.video?.posterUrl ?? null])),
    [tours],
  );
  const [reviews, setReviews] = useState<PublicReviewDTO[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [dialogOpener, setDialogOpener] = useState<HTMLButtonElement | null>(null);
  useReviewsMotion(root, reviews.map((review) => review.id).join(' '));

  useEffect(() => {
    const controller = new AbortController();
    setReviews([]);
    setNextCursor(null);
    setLoading(true);
    setLoadError(false);
    listReviews({ tour: tourSlug, signal: controller.signal })
      .then((result) => {
        setReviews(result.reviews);
        setNextCursor(result.nextCursor);
      })
      .catch((error: unknown) => {
        if (!(error instanceof DOMException && error.name === 'AbortError')) setLoadError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [tourSlug]);

  async function showMore() {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    setLoadError(false);
    try {
      const result = await listReviews({ tour: tourSlug, cursor: nextCursor });
      setReviews((current) => {
        const known = new Set(current.map((review) => review.id));
        return [...current, ...result.reviews.filter((review) => !known.has(review.id))];
      });
      setNextCursor(result.nextCursor);
    } catch {
      setLoadError(true);
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <section ref={root} className="reviews-section" id={id} aria-labelledby="traveller-reviews-title">
      <div className="shell">
        <div className="reviews-heading">
          <div data-reviews-heading>
            <p className="eyebrow"><span className="diamond" /> {siteWide ? 'Travel reviews' : 'Past travellers'}</p>
            <h2 id="traveller-reviews-title">{siteWide ? 'What travellers say.' : 'Traveller reviews'}</h2>
            {rating && (
              <p className="reviews-summary" aria-label={`${rating.average.toFixed(1)} out of 5 stars from ${rating.count} reviews`}>
                <span aria-hidden="true">★</span> <strong>{rating.average.toFixed(1)}</strong> · {rating.count} {rating.count === 1 ? 'review' : 'reviews'}
              </p>
            )}
          </div>
          {!siteWide && <button type="button" className="button button--blue" onClick={(event) => setDialogOpener(event.currentTarget)}>Write a review</button>}
        </div>

        {loading ? (
          <p className="reviews-message" role="status">Loading traveller reviews…</p>
        ) : reviews.length === 0 ? (
          <p className="reviews-message">{siteWide ? 'Be the first to review a journey with us.' : 'Be the first to review this journey.'}</p>
        ) : (
          <div className="reviews-grid">{reviews.map((review) => (
            <ReviewCard
              key={review.id}
              review={review}
              showTour={siteWide}
              photoUrl={siteWide && review.tourSlug ? tourPhotos.get(review.tourSlug) : null}
            />
          ))}</div>
        )}

        {loadError && <p className="review-load-error" role="alert">We couldn't load more reviews right now. Please try again.</p>}
        {nextCursor && (
          <button type="button" className="button button--outline reviews-more" disabled={loadingMore} onClick={showMore}>
            {loadingMore ? 'Loading…' : 'Show more'}
          </button>
        )}
      </div>
      {dialogOpener && tourSlug && <ReviewDialog tourSlug={tourSlug} tourName={tourName ?? ''} opener={dialogOpener} onClose={() => setDialogOpener(null)} />}
    </section>
  );
}
