import type { PhotoDTO, TourDTO } from '@cirrus/db/types';
import { ArrowRight, ArrowUpRight, Menu, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router';
import { marketplaceEnabled } from './features';
import { formatPrice } from './gear';
import { regions } from './travel';
import { captureTourCard } from './tour-transition';

const homeSections = [
  { id: 'destinations', label: 'Destinations' },
  { id: 'stories', label: 'Stories' },
  { id: 'travel-guide', label: 'Travel guide' },
  { id: 'travel-reviews', label: 'Reviews' },
];

export function RoutePosition() {
  const { pathname, hash } = useLocation();

  useLayoutEffect(() => {
    const target = hash && document.getElementById(hash.slice(1));
    if (target) {
      target.scrollIntoView({ behavior: 'instant' });
    } else {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }, [pathname, hash]);

  return null;
}

const brandImageLight = '/cirrus-logo.webp';
/** Same artwork with a navy "CIRRUS" and brand-blue "TOURS", for light backgrounds. */
const brandImageDark = '/cirrus-logo-dark.webp';

export function Brand({ stacked = false, linked = true, onLight = false }: { stacked?: boolean; linked?: boolean; onLight?: boolean }) {
  const brandImage = onLight ? brandImageDark : brandImageLight;
  const artwork = (
    <>
      {stacked ? (
        <span className="brand-crop brand-crop--stacked"><img src={brandImage} alt="" /></span>
      ) : (
        <>
          <span className="brand-crop brand-crop--mark"><img src={brandImage} alt="" /></span>
          <span className="brand-crop brand-crop--wordmark"><img src={brandImage} alt="" /></span>
        </>
      )}
    </>
  );

  return linked ? (
    <Link className="brand" to="/" aria-label="Cirrus Tours home">{artwork}</Link>
  ) : (
    <span className="brand" role="img" aria-label="Cirrus Tours">{artwork}</span>
  );
}

/** True once the page has scrolled off its top, when the header turns into a solid bar. */
function useScrolledPastTop() {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 8);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);

  return scrolled;
}

/**
 * `overlay` lays the header over a dark photo hero (white text, the home page look).
 * Without it the same layout is drawn in ink for light page tops. The header always stays on
 * screen: once the page scrolls it becomes a solid light bar in ink, whatever it started as.
 */
export function Header({ home = false, overlay = home }: { home?: boolean; overlay?: boolean }) {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const scrolled = useScrolledPastTop();
  const close = () => setOpen(false);

  return (
    <header className={'site-header' + (overlay ? ' site-header--hero' : '') + (scrolled ? ' site-header--solid' : '')}>
      <div className="shell header-inner">
        <Brand onLight={!overlay || scrolled} />
        <button type="button" className="menu-toggle" aria-expanded={open} aria-controls="main-navigation" aria-label={open ? 'Close menu' : 'Open menu'} onClick={() => setOpen(!open)}>
          {open ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
        </button>
        <nav className={open ? 'navigation navigation--open' : 'navigation'} id="main-navigation" aria-label="Main navigation"
          onKeyDown={(event) => {
            if (event.key === 'Escape' && open) {
              close();
              event.currentTarget.parentElement?.querySelector<HTMLButtonElement>('.menu-toggle')?.focus();
            }
          }}
        >
          <NavLink onClick={close} to="/tours">Tours</NavLink>
          {homeSections.map(({ id, label }) => home ? (
            <a key={id} href={'#' + id} onClick={close}>{label}</a>
          ) : (
            <Link key={id} to={'/#' + id} onClick={close}>{label}</Link>
          ))}
          {marketplaceEnabled && <NavLink onClick={close} to="/marketplace">Marketplace</NavLink>}
          <NavLink onClick={close} to="/about">About us</NavLink>
          <Link onClick={close} className="button header-cta" to={pathname === '/plan' ? '/tours' : '/plan'}>
            {pathname === '/plan' ? 'Explore tours' : 'Plan a trip'} <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </nav>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="footer">
      <div className="shell">
        <div className="footer-main">
          <div>
            <Brand stacked />
            <p>Journeys into Mongolia, and from Mongolia out into the world.</p>
          </div>
          <nav aria-label="Footer navigation">
            <Link to="/tours">Tours</Link>
            <Link to="/#destinations">Destinations</Link>
            <Link to="/#travel-guide">Travel guide</Link>
            <Link to="/#travel-reviews">Reviews</Link>
            {marketplaceEnabled && <Link to="/marketplace">Marketplace</Link>}
            <Link to="/gift">Gift a journey</Link>
            <Link to="/about">About us</Link>
          </nav>
          <Link className="text-link" to="/plan">Plan your trip <ArrowUpRight size={18} aria-hidden="true" /></Link>
        </div>
        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} Cirrus Tours</span>
          <nav className="footer-legal" aria-label="Legal">
            <Link to="/privacy">Privacy policy</Link>
            <Link to="/terms">Terms &amp; conditions</Link>
            <Link to="/cancellation-policy">Cancellation &amp; refund policy</Link>
          </nav>
        </div>
      </div>
    </footer>
  );
}

export function PhotoImage({ photo, className, decorative = false, eager = false }: {
  photo: PhotoDTO | null;
  className?: string;
  decorative?: boolean;
  eager?: boolean;
}) {
  if (!photo) return null;
  return <img className={className} src={photo.url} alt={decorative ? '' : photo.alt} loading={eager ? 'eager' : 'lazy'} decoding="async" />;
}

/** A tour tile. Pass `video` to play a silent looping clip in place of the tour photo. */
export function TourCard({ tour, video }: { tour: TourDTO; video?: LoopingVideoMedia }) {
  const navigate = useNavigate();
  const region = regions.find((entry) => entry.id === tour.region);
  const path = '/tours/' + tour.id;

  return (
    <article className="tour-card" data-card>
      <Link to={path} onClick={(event) => {
        const origin = captureTourCard(event, tour.id);
        if (!origin) return;
        event.preventDefault();
        navigate(path, { state: { tourCard: origin } });
      }}>
        {video ? <LoopingVideo media={video} className="tour-card-video" /> : <PhotoImage photo={tour.photo} decorative />}
        <div className="tour-card-shade" />
        <span className="tour-duration" style={{ display: 'inline-flex', flexWrap: 'wrap', gap: 6, padding: 0, background: 'transparent' }}>
          <span style={{ padding: '6px 10px', borderRadius: 999, background: '#fffefa' }}>{tour.days} days</span>
          {tour.priceFromCents !== null && (
            <span style={{ padding: '6px 10px', borderRadius: 999, background: '#fffefa' }}>From {formatPrice(tour.priceFromCents)}</span>
          )}
          {tour.rating && (
            <span style={{ padding: '6px 10px', borderRadius: 999, background: '#fffefae8', color: '#516377', fontWeight: 600 }}>
              ★ {tour.rating.average.toFixed(1)} ({tour.rating.count})
            </span>
          )}
        </span>
        <div className="tour-card-copy">
          <div>
            <p className="eyebrow">{region?.name}</p>
            <h3>{tour.name}</h3>
          </div>
          <span className="round-action"><ArrowUpRight size={20} aria-hidden="true" /></span>
        </div>
      </Link>
    </article>
  );
}

export type LoopingVideoMedia = { video: string; videoSmall: string; poster: string; posterSmall: string };

const calloutMedia: LoopingVideoMedia = {
  video: '/banner/steppe-clouds.mp4',
  videoSmall: '/banner/steppe-clouds-small.mp4',
  poster: '/banner/steppe-clouds.jpg',
  posterSmall: '/banner/steppe-clouds-small.jpg',
};

/**
 * Silent, looping background video with no controls. The poster image stays underneath and the video
 * only fades in once it is actually playing, so a blocked autoplay never shows a play button. Playback
 * is skipped for reduced motion and paused while the video is off screen. `eager` is for videos that are
 * visible on load (the hero): the poster is fetched with high priority and the video starts right away.
 */
/**
 * A muted looping clip over its poster, played only while on screen. `active` further gates it:
 * a reel feed passes false for every clip but the one in view, so off-screen reels never play.
 */
export function LoopingVideo({ media, className, eager = false, active, ...rest }: {
  media: LoopingVideoMedia;
  className: string;
  eager?: boolean;
  active?: boolean;
  [data: `data-${string}`]: string | boolean | undefined;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const allowed = useRef(active);
  const resync = useRef(() => {});

  // Declared before the setup effect so on mount it runs first, while resync is still a no-op.
  useEffect(() => {
    allowed.current = active;
    resync.current();
  }, [active]);

  useEffect(() => {
    const element = video.current;
    if (!element) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const smallScreen = window.matchMedia('(max-width: 760px)');
    let visible = eager;
    element.muted = true;

    const sync = () => {
      if (reducedMotion.matches || !visible || allowed.current === false) {
        element.pause();
        return;
      }
      const source = smallScreen.matches ? media.videoSmall : media.video;
      if (element.getAttribute('src') !== source) element.src = source;
      element.play().catch(() => {
        // Autoplay was blocked (e.g. low-power mode): keep showing the poster image.
      });
    };

    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    }, { rootMargin: '200px 0px' });
    observer.observe(element);
    sync();
    resync.current = sync;
    reducedMotion.addEventListener('change', sync);
    smallScreen.addEventListener('change', sync);
    return () => {
      observer.disconnect();
      reducedMotion.removeEventListener('change', sync);
      smallScreen.removeEventListener('change', sync);
      resync.current = () => {};
      element.pause();
    };
  }, [eager, media]);

  return (
    <div className={'looping-video ' + className} {...rest}>
      <picture>
        <source media="(max-width: 760px)" srcSet={media.posterSmall} />
        <img src={media.poster} alt="" loading={eager ? 'eager' : 'lazy'} fetchPriority={eager ? 'high' : 'auto'} decoding="async" />
      </picture>
      <video
        ref={video}
        data-playing={playing}
        muted
        loop
        playsInline
        preload={eager ? 'auto' : 'none'}
        disablePictureInPicture
        aria-hidden="true"
        tabIndex={-1}
        onPlaying={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEmptied={() => setPlaying(false)}
      />
    </div>
  );
}

export function TripCallout() {
  return (
    // Same full-bleed layout as the home review carousel (components/reviews/reviews.css → .review-stage).
    <section className="trip-callout" aria-labelledby="trip-callout-title">
      <LoopingVideo media={calloutMedia} className="callout-photo" />
      <div className="shell callout-inner">
        <div className="callout-heading" data-reveal>
          <p className="eyebrow"><span className="diamond" /> Inbound & outbound</p>
          <h2 id="trip-callout-title">Where to next?</h2>
        </div>
        <div className="callout-body" data-reveal>
          <p className="callout-lead">Start with the Gobi or a country you’ve always wanted to visit. Build a trip around the people, places and moments you want to spend time with.</p>
          <div className="callout-actions">
            <Link className="button button--sky" to="/plan">Plan a Mongolia trip <ArrowRight size={18} aria-hidden="true" /></Link>
            <Link className="button button--light-outline" to="/plan?direction=outbound">Travel from Mongolia <ArrowUpRight size={18} aria-hidden="true" /></Link>
          </div>
        </div>
      </div>
    </section>
  );
}
