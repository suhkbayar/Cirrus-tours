import type { TourDTO, TourVideoDTO } from '@cirrus/db/types';
import { ArrowDown, ArrowRight, ArrowUpRight, CalendarDays, ChevronUp, Compass, Gift, MapPin, Plus, Search, Timer } from 'lucide-react';
import { useEffect, useId, useRef, useState, useSyncExternalStore, type CSSProperties, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import DestinationMap from './DestinationMap';
import { useCatalog } from './catalog';
import ReviewsSection from './components/reviews/ReviewsSection';
import { Footer, Header, LoopingVideo, PhotoImage, TourCard, TripCallout, type LoopingVideoMedia } from './Site';
import { useDestinationMotion, useFeaturedMotion, useHomeMotion } from './motion';
import { giftTours, lengths, questions, readFilters, regions, seasons } from './travel';

export function TourFilters({ values, onSubmit, label }: {
  values?: URLSearchParams;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  label: string;
}) {
  const id = useId();

  return (
    <form className="tour-filters" aria-label="Find a Mongolia tour" onSubmit={onSubmit}>
      <label>
        <MapPin size={21} aria-hidden="true" />
        <span><span className="filter-label" id={id + '-region'}>Destination</span>
          <select name="region" aria-labelledby={id + '-region'} defaultValue={values?.get('region') ?? ''}>
            <option value="">All destinations</option>
            {regions.map((region) => <option key={region.id} value={region.id}>{region.name}</option>)}
          </select>
        </span>
      </label>
      <label>
        <Timer size={21} aria-hidden="true" />
        <span><span className="filter-label" id={id + '-duration'}>Duration</span>
          <select name="duration" aria-labelledby={id + '-duration'} defaultValue={values?.get('duration') ?? ''}>
            <option value="">Any length</option>
            {lengths.map((length) => <option key={length.id} value={length.id}>{length.label}</option>)}
          </select>
        </span>
      </label>
      <label>
        <CalendarDays size={20} aria-hidden="true" />
        <span><span className="filter-label" id={id + '-season'}>Season</span>
          <select name="season" aria-labelledby={id + '-season'} defaultValue={values?.get('season') ?? ''}>
            <option value="">Any season</option>
            {seasons.map((season) => <option key={season.id} value={season.id}>{season.label}</option>)}
          </select>
        </span>
      </label>
      <button className="button button--blue" type="submit"><Search size={18} aria-hidden="true" /> {label}</button>
    </form>
  );
}

const heroMedia: LoopingVideoMedia = {
  video: '/banner/hero-river.mp4',
  videoSmall: '/banner/hero-river-small.mp4',
  poster: '/banner/hero-river.jpg',
  posterSmall: '/banner/hero-river-small.jpg',
};

function Hero() {
  const navigate = useNavigate();

  return (
    <section className="hero" aria-labelledby="hero-title">
      <LoopingVideo media={heroMedia} className="hero-photo" eager data-hero-photo />
      <div className="hero-shade" />
      <div className="shell hero-inner">
        <div className="hero-content">
          <p className="eyebrow hero-kicker"><span className="diamond" /> Mongolia Tours &amp; Travel Agency | Inbound and Outbound Tours</p>
          <h1 id="hero-title" tabIndex={-1}>
            <span className="hero-line">Above the clouds,</span>{' '}
            <span className="hero-line hero-line--accent">beyond the borders</span>
          </h1>
          <p className="hero-description">Guided by the sky, unbound by maps. Experience the soulful beauty of Mongolia and the vast wonders beyond.</p>
          <div className="hero-actions">
            <Link className="button button--sky" to="/tours">Explore tours <ArrowUpRight size={19} aria-hidden="true" /></Link>
            <a className="hero-story-link" href="#stories"><span><ArrowDown size={17} aria-hidden="true" /></span> Discover Mongolia</a>
          </div>
        </div>
        <div className="hero-location">
          <MapPin size={17} aria-hidden="true" />
          <span><strong>Khongoryn Els</strong><span>Gobi Desert, Mongolia</span></span>
        </div>
        <div className="hero-filters">
          <TourFilters label="Find a tour" onSubmit={(event) => {
            event.preventDefault();
            const query = readFilters(event.currentTarget).toString();
            navigate(query ? '/tours?' + query : '/tours');
          }} />
        </div>
      </div>
    </section>
  );
}

// The tours first shown in the carousel have wide backdrop photos in a region folder in /public
// (-small variants are for screens up to 760px). Any other tour uses its cover photo.
function regionBackdrop(folder: string, name: string) {
  // Encoded because folder names may hold spaces or non-ASCII letters, and srcSet splits on spaces.
  const base = encodeURI('/' + folder + '/' + name);
  return { backdrop: base + '-bg.jpg', backdropSmall: base + '-bg-small.jpg' };
}

const regionBackdrops: Record<string, { backdrop: string; backdropSmall: string }> = {
  'gobi-desert-odyssey': regionBackdrop('gobi', 'gobi'),
  'altai-eagle-country': regionBackdrop('altai', 'altai'),
  'khuvsgul-lake-escape': regionBackdrop('Khövsgöl', 'khuvsgul'),
  'khuvsgul-ice-caves': regionBackdrop('ice gave', 'ice'),
};

/** A tour clip as the looping video wants it; uploads have no -small files, so phones get the full ones. */
function videoMedia(video: TourVideoDTO): LoopingVideoMedia {
  return {
    video: video.url,
    videoSmall: video.smallUrl ?? video.url,
    poster: video.posterUrl,
    posterSmall: video.posterSmallUrl ?? video.posterUrl,
  };
}

/** The carousel media of a tour, all chosen in the admin except the four region backdrops. */
function featuredMedia(tour: TourDTO) {
  const fallback = tour.photo?.url ?? tour.video?.posterUrl ?? null;
  const backdrop = regionBackdrops[tour.id] ?? (fallback ? { backdrop: fallback, backdropSmall: fallback } : null);
  return { backdrop, video: tour.video ? videoMedia(tour.video) : null };
}

type FeaturedTour = TourDTO & { media: ReturnType<typeof featuredMedia> };
const twoDigits = (value: number) => String(value).padStart(2, '0');

function FeaturedTours({ featuredTours }: { featuredTours: FeaturedTour[] }) {
  const scope = useRef<HTMLElement>(null);
  const [active, setActive] = useState(0);
  const goTo = useFeaturedMotion(scope, setActive);
  const last = featuredTours.length - 1;
  const current = featuredTours[active] ?? featuredTours[0];

  return (
    <section ref={scope} className="featured" aria-labelledby="featured-title">
      <div className="featured-backdrop" aria-hidden="true">
        {featuredTours.map((tour, index) => (
          <div className="featured-backdrop-layer" key={tour.id} data-featured-bg data-current={index === active}>
            {tour.media.backdrop && (
              <picture>
                <source media="(max-width: 760px)" srcSet={tour.media.backdrop.backdropSmall} />
                {/* Not lazy: the hidden layers are clipped away, so lazy loading would only start mid-transition. */}
                <img src={tour.media.backdrop.backdrop} alt="" fetchPriority={index === 0 ? 'auto' : 'low'} decoding="async" />
              </picture>
            )}
          </div>
        ))}
        <div className="featured-shade" />
      </div>

      <div className="shell featured-inner">
        <div className="featured-copy">
          <p className="eyebrow"><span className="diamond" /> Inbound tours</p>
          <h2 id="featured-title">Find your Mongolia.</h2>
          <div className="featured-details">
            {featuredTours.map((tour, index) => (
              <div className="featured-detail" key={tour.id} data-featured-detail data-current={index === active} aria-hidden={index !== active}>
                <p className="featured-meta">{regions.find((region) => region.id === tour.region)?.name} · {tour.days} days</p>
                <h3>{tour.name}</h3>
                <p>{tour.introduction}</p>
              </div>
            ))}
          </div>
          <div className="featured-actions">
            <Link className="button button--sky" to={'/tours/' + current.id}>View this tour <ArrowUpRight size={18} aria-hidden="true" /></Link>
            <Link className="button button--light-outline" to="/tours">View all tours <ArrowUpRight size={17} aria-hidden="true" /></Link>
          </div>
        </div>

        <div className="featured-carousel">
          <div className="featured-stage" onScroll={(event) => {
            // Only scrolls in the swipeable layout; the pinned layout is driven by the page scroll.
            const stage = event.currentTarget;
            const [first, second] = stage.children as HTMLCollectionOf<HTMLElement>;
            if (!second) return;
            const step = second.offsetLeft - first.offsetLeft;
            const atEnd = stage.scrollLeft >= stage.scrollWidth - stage.clientWidth - 2;
            setActive(atEnd ? last : Math.min(last, Math.round(stage.scrollLeft / step)));
          }}>
            {featuredTours.map((tour, index) => (
              <div className="featured-slide" key={tour.id} data-featured-card>
                <TourCard tour={tour} video={tour.media.video ?? undefined} />
                <span className="featured-number" aria-hidden="true">{twoDigits(index + 1)}</span>
              </div>
            ))}
          </div>
          <div className="featured-controls">
            <span className="featured-count"><strong>{twoDigits(active + 1)}</strong> / {twoDigits(featuredTours.length)}</span>
            <div className="featured-dots" role="group" aria-label="Featured tours">
              {featuredTours.map((tour, index) => (
                <button key={tour.id} type="button" aria-label={tour.name} aria-current={index === active || undefined} onClick={() => goTo(index)} />
              ))}
            </div>
            <span className="featured-line" aria-hidden="true" style={{ '--progress': (active + 1) / featuredTours.length } as CSSProperties}>
              <span data-featured-progress />
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

// Phones get the featured tours as reels; must match `.reels` styles in index.css.
const reelsQuery = '(max-width: 900px)';

function useMediaQuery(query: string) {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query);
      list.addEventListener('change', onChange);
      return () => list.removeEventListener('change', onChange);
    },
    () => window.matchMedia(query).matches,
  );
}

/**
 * The featured tours as full-screen reels: one swipe moves exactly one tour (scroll-snap, mandatory
 * and stopping at every reel) and only the reel in view plays its clip.
 *
 * The feed is its own scroll container inside the page. It only takes touches once the section
 * fills the screen (the page settles there via scroll-snap on <html>); before that it is
 * overflow: hidden, so a swipe that lands on it while it is half in view still scrolls the page.
 * Past the first or last reel, the swipe chains back out to the page.
 */
function FeaturedReels({ featuredTours }: { featuredTours: FeaturedTour[] }) {
  const section = useRef<HTMLElement>(null);
  const feed = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [engaged, setEngaged] = useState(false);

  useEffect(() => {
    const element = section.current;
    if (!element) return;
    // A hair under 1 so sub-pixel rounding between 100dvh and the viewport still counts as full.
    const observer = new IntersectionObserver(([entry]) => setEngaged(entry.intersectionRatio >= 0.97), { threshold: [0, 0.97, 1] });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const goTo = (index: number) => {
    const list = feed.current;
    if (!list) return;
    if (!engaged) section.current?.scrollIntoView({ behavior: 'smooth' });
    list.scrollTo({ top: index * list.clientHeight, behavior: 'smooth' });
  };

  return (
    <section ref={section} className="reels" aria-labelledby="featured-title">
      <div className="reels-top">
        <div>
          <p className="eyebrow"><span className="diamond" /> Inbound tours</p>
          <h2 id="featured-title">Find your Mongolia.</h2>
        </div>
        <span className="reels-count"><strong>{twoDigits(active + 1)}</strong> / {twoDigits(featuredTours.length)}</span>
      </div>

      <div ref={feed} className="reels-feed" data-engaged={engaged} onScroll={(event) => {
        const list = event.currentTarget;
        setActive(Math.min(featuredTours.length - 1, Math.round(list.scrollTop / list.clientHeight)));
      }}>
        {featuredTours.map((tour, index) => (
          <article className="reel" key={tour.id} aria-label={`${index + 1} of ${featuredTours.length}: ${tour.name}`}>
            {tour.media.video ? (
              <LoopingVideo media={tour.media.video} className="reel-video" active={index === active} />
            ) : (
              <div className="looping-video reel-video"><PhotoImage photo={tour.photo} decorative /></div>
            )}
            <div className="reel-shade" />
            <div className="reel-copy">
              <p className="reel-meta">{regions.find((region) => region.id === tour.region)?.name} · {tour.days} days</p>
              <h3>{tour.name}</h3>
              <p className="reel-intro">{tour.introduction}</p>
              <div className="reel-actions">
                <Link className="button button--sky" to={'/tours/' + tour.id}>View this tour <ArrowUpRight size={18} aria-hidden="true" /></Link>
                <Link className="button button--light-outline" to="/tours">All tours</Link>
              </div>
            </div>
          </article>
        ))}
      </div>

      <div className="reels-dots" role="group" aria-label="Featured tours">
        {featuredTours.map((tour, index) => (
          <button key={tour.id} type="button" aria-label={tour.name} aria-current={index === active || undefined} onClick={() => goTo(index)} />
        ))}
      </div>
      <p className="reels-hint" data-hidden={active > 0} aria-hidden="true"><ChevronUp size={16} /> Swipe up</p>
    </section>
  );
}

function DestinationPicker() {
  const [selected, setSelected] = useState(0);
  const picker = useRef<HTMLDivElement>(null);
  const region = regions[selected];
  useDestinationMotion(picker, selected);

  return (
    <section className="shell section-space" id="destinations" aria-labelledby="destinations-title" data-scroll-section>
      <div className="section-rule" data-section-rule />
      <div className="section-heading" data-reveal>
        <div>
          <p className="eyebrow"><span className="diamond" /> Destinations</p>
          <h2 id="destinations-title">Where do you<br />want to wake up?</h2>
        </div>
        <p>Start in Ulaanbaatar and choose a region to explore, from southern dunes to the mountain lakes of the north.</p>
      </div>
      <div ref={picker} className="destination-picker">
        <div className="destination-options" role="group" aria-label="Choose a destination">
          {regions.map((item, index) => (
            <button className="destination-option" key={item.id} type="button" aria-controls="destination-feature" aria-pressed={selected === index} onClick={() => setSelected(index)}>
              <MapPin size={18} aria-hidden="true" /><span>{item.name}</span><ArrowUpRight size={19} aria-hidden="true" />
            </button>
          ))}
        </div>
        <DestinationMap selected={selected} onSelect={setSelected} />
        <div className="destination-feature" id="destination-feature" aria-live="polite">
          <div className="destination-photo" aria-hidden="true">
            {regions.map((item, index) => (
              <div className="destination-photo-layer" key={item.id} data-destination-photo data-current={index === selected}>
                <PhotoImage photo={item.photo} decorative />
              </div>
            ))}
          </div>
          <div className="destination-copy">
            <p className="eyebrow">{region.location}</p>
            <h3>{region.name}</h3>
            <p>{region.description}</p>
            <Link className="text-link" to={'/tours?region=' + region.id}>Explore this region <ArrowRight size={17} aria-hidden="true" /></Link>
          </div>
        </div>
      </div>
    </section>
  );
}

// A light snowfall, spread with fixed steps so the layout is identical on every render.
const snowflakes = Array.from({ length: 26 }, (_, i) => ({
  x: (i * 37 + 11) % 100,
  y: (i * 53 + 7) % 100,
  size: 2 + ((i * 7) % 4),
  duration: 10 + ((i * 13) % 9),
  delay: -((i * 29) % 17),
  drift: ((i * 17) % 50) - 25,
}));

function newYearCountdown(now = new Date()) {
  const year = now.getFullYear() + 1;
  const days = Math.ceil((new Date(year, 0, 1).getTime() - now.getTime()) / 86_400_000);
  return { year, days };
}

function NewYearGift({ tours }: { tours: TourDTO[] }) {
  const { year, days } = newYearCountdown();
  const gifts = giftTours.flatMap((id) => tours.find((tour) => tour.id === id) ?? []);
  const frontGift = gifts.find((tour) => tour.id === 'khuvsgul-lake-escape') ?? gifts[0];
  const backGift = gifts.find((tour) => tour.id === 'gobi-desert-odyssey') ?? gifts[1] ?? frontGift;
  if (!frontGift || !backGift) return null;

  return (
    <section className="shell new-year section-space" id="new-year-gift" aria-labelledby="new-year-title" data-scroll-section>
      <div className="new-year-panel" data-reveal>
        <div className="new-year-snow" aria-hidden="true">
          {snowflakes.map((flake, index) => (
            <span key={index} style={{
              '--x': flake.x + '%', '--y': flake.y, '--size': flake.size + 'px',
              '--duration': flake.duration + 's', '--delay': flake.delay + 's', '--drift': flake.drift + 'px',
            } as CSSProperties} />
          ))}
        </div>

        <div className="new-year-copy">
          <p className="eyebrow"><Gift size={16} aria-hidden="true" /> New Year {year} · Gift a journey</p>
          <h2 id="new-year-title">Give Mongolia this New Year.</h2>
          <p>Wrap up a night in a ger, the blue of Khövsgöl or the dunes of the Gobi for someone you love. Choose a journey and share the trip brief before the clock strikes twelve.</p>
          <div className="new-year-actions">
            <Link className="button button--sky" to="/gift"><Gift size={18} aria-hidden="true" /> Gift a journey</Link>
            {days <= 62 && (
              <p className="new-year-countdown"><strong>{days}</strong><span>{days === 1 ? 'day' : 'days'} until {year}</span></p>
            )}
          </div>
        </div>

        <div className="new-year-gift">
          {/* Two gift cards fanned out; the front one is wrapped with a ribbon. */}
          <div className="gift-cards" aria-hidden="true">
            <div className="gift-card gift-card--back" data-gift-card="back">
              <PhotoImage photo={backGift.photo} decorative />
            </div>
            <div className="gift-card gift-card--front" data-gift-card="front">
              <PhotoImage photo={frontGift.photo} decorative />
              <span className="gift-card-ribbon" />
              <div className="gift-card-copy">
                <span className="gift-card-brand">Gift journey</span>
                <strong>{frontGift.name}</strong>
                <span>{frontGift.days} days · For someone special</span>
              </div>
            </div>
          </div>
          <ul className="new-year-ideas" aria-label="Gift ideas">
            {gifts.map((tour) => (
              <li key={tour.id}>
                <Link to={'/plan?gift=yes&tour=' + tour.id}>
                  <PhotoImage className="new-year-thumb" photo={tour.photo} decorative />
                  <span className="new-year-name">{tour.name}<small>{tour.days} days · {regions.find((region) => region.id === tour.region)?.name}</small></span>
                  <ArrowUpRight size={18} aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

/** How many tours the Stories section shows, in the admin's tour order. */
const maxStories = 5;

/** One scroll chapter per published tour with a cover photo: cover, name, region, introduction and a link. */
function Stories({ storyTours, chapter }: { storyTours: TourDTO[]; chapter: number }) {
  return (
    <section className="stories section-space" id="stories" aria-labelledby="stories-title" data-scroll-section>
      <div className="shell">
        <div className="section-rule" data-section-rule />
        <div className="section-heading" data-reveal>
          <div><p className="eyebrow"><span className="diamond" /> Stories from Mongolia</p><h2 id="stories-title">A land still<br />in motion.</h2></div>
          <p>Follow the routes and traditions that have shaped life across Mongolia.</p>
        </div>
        <div className="story-layout">
          <div className="story-visual">
            <div className="story-frames" aria-hidden="true">
              {storyTours.map((tour) => (
                <div className="story-frame" data-story-layer key={tour.id}>
                  <PhotoImage photo={tour.photo} decorative />
                  <div className="story-caption"><MapPin size={15} /> {storyPlace(tour)}</div>
                </div>
              ))}
              <div className="story-progress"><span data-story-progress /></div>
            </div>
            <nav className="story-index" aria-label="Story chapters">
              {storyTours.map((tour, index) => (
                <a key={tour.id} href={'#chapter-' + (index + 1)} aria-label={tour.name} aria-current={chapter === index ? 'step' : undefined}>
                  {String(index + 1).padStart(2, '0')}
                </a>
              ))}
            </nav>
          </div>
          <div className="story-chapters">
            {storyTours.map((tour, index) => (
              <article className="story-chapter" data-chapter={tour.id} id={'chapter-' + (index + 1)} key={tour.id}>
                <PhotoImage className="story-inline-photo" photo={tour.photo} />
                <div className="story-chapter-copy">
                  <p className="eyebrow"><span className="diamond" /> {storyPlace(tour)} · {tour.days} days</p>
                  <h3>{tour.name}</h3>
                  <p className="story-text">{tour.introduction}</p>
                  <Link className="text-link" to={'/tours/' + tour.id}>See the journey <ArrowUpRight size={17} aria-hidden="true" /></Link>
                </div>
              </article>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function storyPlace(tour: TourDTO) {
  const region = regions.find((entry) => entry.id === tour.region);
  return region ? region.name + ' · ' + region.location : tour.type;
}

export default function Home() {
  const { tours } = useCatalog();
  const root = useRef<HTMLDivElement>(null);
  const [chapter, setChapter] = useState(0);
  const reels = useMediaQuery(reelsQuery);
  // Every published tour, already in the admin's tour order.
  const featuredTours: FeaturedTour[] = tours.map((tour) => ({ ...tour, media: featuredMedia(tour) }));
  const storyTours = tours.filter((tour) => tour.photo).slice(0, maxStories);
  useHomeMotion(root, setChapter, reels, storyTours.map((tour) => tour.id).join(' '));

  return (
    <div ref={root} className="home">
      <a className="skip-link" href="#main">Skip to content</a>
      <Header home />
      <main id="main">
        <Hero />
        {featuredTours.length > 0 && (reels ? <FeaturedReels featuredTours={featuredTours} /> : <FeaturedTours featuredTours={featuredTours} />)}
        <NewYearGift tours={tours} />
        {storyTours.length > 0 && <Stories storyTours={storyTours} chapter={chapter} />}
        <DestinationPicker />
        <section className="shell guide section-space" id="travel-guide" aria-labelledby="guide-title" data-scroll-section>
          <div className="section-rule" data-section-rule />
          <div className="guide-layout">
            <div data-reveal><p className="eyebrow"><Compass size={16} aria-hidden="true" /> Travel guide</p><h2 id="guide-title">Before you go.</h2></div>
            <div className="faq">
              {questions.map((item) => (
                <details key={item.question}>
                  <summary>{item.question} <Plus size={20} aria-hidden="true" /></summary>
                  <p>{item.answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
        <ReviewsSection id="travel-reviews" />
        <TripCallout />
      </main>
      <Footer />
    </div>
  );
}
