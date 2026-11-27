import { ArrowDown, ArrowRight, ArrowUpRight, CalendarDays, Compass, Gift, MapPin, Plus, Search, Timer } from 'lucide-react';
import { useId, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import DestinationMap from './DestinationMap';
import { Footer, Header, LoopingVideo, PhotoImage, TourCard, TripCallout, type LoopingVideoMedia } from './Site';
import { useDestinationMotion, useHomeMotion } from './motion';
import { giftTours, lengths, questions, readFilters, regions, seasons, stories, tours } from './travel';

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
            <span className="hero-line">Mongolia.</span>{' '}
            <span className="hero-line hero-line--accent">Beyond the road.</span>
          </h1>
          <p className="hero-description">Follow the dunes, ride the open steppe and share a pot of milk tea under the eternal blue sky.</p>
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

// Positions (in %) and twinkle delays for the stars scattered across the New Year panel.
const newYearStars = [
  [6, 18, 0], [17, 72, 1.4], [29, 9, 2.6], [41, 84, .7], [47, 30, 2], [58, 12, 3.1],
  [66, 64, 1.1], [74, 22, 2.3], [83, 80, .4], [91, 40, 1.8], [96, 10, 2.9], [12, 46, 3.4],
] as const;

// Snowflakes spread with fixed steps so the layout is identical on every render.
const snowflakes = Array.from({ length: 42 }, (_, i) => ({
  x: (i * 37 + 11) % 100,
  y: (i * 53 + 7) % 100,
  size: 3 + ((i * 7) % 5),
  duration: 8 + ((i * 13) % 9),
  delay: -((i * 29) % 17),
  drift: ((i * 17) % 50) - 25,
}));

// Ornaments on the fir tree: [cx, cy, radius, twinkle delay in seconds].
const treeLights = [
  [80, 50, 3.4, 0], [66, 74, 3, 1.2], [95, 82, 3.6, .5], [57, 106, 3.4, 2], [82, 113, 3, .9],
  [108, 122, 3.6, 1.6], [44, 151, 3.6, .3], [70, 158, 3.2, 2.4], [97, 162, 3.6, 1.1], [124, 172, 3.4, .7],
] as const;

function FirTree() {
  return (
    <svg className="fir-tree" viewBox="0 0 160 222" aria-hidden="true">
      <defs>
        <linearGradient id="fir-tier" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#9fd2f4" />
          <stop offset=".55" stopColor="#5aa8e4" />
          <stop offset="1" stopColor="#2f78b8" />
        </linearGradient>
      </defs>
      <rect x="72" y="190" width="16" height="26" rx="3" fill="#2f5f8a" />
      <path d="M80 72 L150 194 Q80 208 10 194 Z" fill="url(#fir-tier)" />
      <path d="M80 44 L132 142 Q80 154 28 142 Z" fill="url(#fir-tier)" />
      <path d="M80 18 L114 94 Q80 104 46 94 Z" fill="url(#fir-tier)" />
      <path className="fir-garland" d="M54 88 Q84 102 108 86 M38 136 Q82 156 124 134 M22 186 Q84 206 140 184" />
      {treeLights.map(([cx, cy, r, delay]) => (
        <circle className="fir-light" key={cx + '-' + cy} cx={cx} cy={cy} r={r} style={{ animationDelay: delay + 's' }} />
      ))}
      <path className="fir-star" d="M80 1 L84.4 11.2 L95.2 11.9 L86.9 18.8 L89.4 29.4 L80 23.6 L70.6 29.4 L73.1 18.8 L64.8 11.9 L75.6 11.2 Z" />
    </svg>
  );
}

function newYearCountdown(now = new Date()) {
  const year = now.getFullYear() + 1;
  const days = Math.ceil((new Date(year, 0, 1).getTime() - now.getTime()) / 86_400_000);
  return { year, days };
}

function NewYearGift() {
  const { year, days } = newYearCountdown();
  const featuredGift = giftTours.find((tour) => tour.id === 'khuvsgul-lake-escape')!;

  return (
    <section className="shell new-year section-space" id="new-year-gift" aria-labelledby="new-year-title" data-scroll-section>
      <div className="new-year-panel" data-reveal>
        <div className="new-year-sky" aria-hidden="true">
          {newYearStars.map(([x, y, delay]) => (
            <span key={x + '-' + y} style={{ '--x': x + '%', '--y': y + '%', '--delay': delay + 's' } as CSSProperties} />
          ))}
        </div>
        <div className="new-year-snow" aria-hidden="true">
          {snowflakes.map((flake, index) => (
            <span key={index} style={{
              '--x': flake.x + '%', '--y': flake.y, '--size': flake.size + 'px',
              '--duration': flake.duration + 's', '--delay': flake.delay + 's', '--drift': flake.drift + 'px',
            } as CSSProperties} />
          ))}
        </div>
        <span className="brand-crop new-year-cloud" aria-hidden="true"><img src="/cirrus-logo.webp" alt="" /></span>

        <div className="new-year-copy">
          <p className="eyebrow"><Gift size={16} aria-hidden="true" /> New Year {year} · Gift a journey</p>
          <h2 id="new-year-title">Give Mongolia<br />this New Year.</h2>
          <p>Wrap up a night in a ger, the blue of Khövsgöl or the dunes of the Gobi for someone you love. Choose a journey and share the trip brief before the clock strikes twelve.</p>
          <div className="new-year-actions">
            <Link className="button button--sky" to="/gift"><Gift size={18} aria-hidden="true" /> Gift a journey</Link>
            {days <= 62 && (
              <p className="new-year-countdown"><strong>{days}</strong> {days === 1 ? 'day' : 'days'} until {year}</p>
            )}
          </div>
        </div>

        <div className="new-year-gift">
          <div className="gift-scene" aria-hidden="true">
            <FirTree />
            <div className="gift-box">
              <PhotoImage photo={featuredGift.photo} decorative />
              <span className="gift-ribbon" />
              <span className="gift-bow"><i /></span>
              <span className="gift-tag">For you<small>{featuredGift.name}</small></span>
            </div>
          </div>
          <ul className="new-year-ideas" aria-label="Gift ideas">
            {giftTours.map((tour) => (
              <li key={tour.id}>
                <Link to={'/plan?gift=yes&tour=' + tour.id}>
                  <span className="new-year-days">{tour.days} days</span>
                  <span className="new-year-name">{tour.name}</span>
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

export default function Home() {
  const root = useRef<HTMLDivElement>(null);
  const [chapter, setChapter] = useState(0);
  useHomeMotion(root, setChapter);

  return (
    <div ref={root} className="home">
      <a className="skip-link" href="#main">Skip to content</a>
      <Header home />
      <main id="main">
        <Hero />
        <section className="shell featured section-space" aria-labelledby="featured-title" data-scroll-section>
          <div className="section-rule" data-section-rule />
          <div className="section-heading" data-reveal>
            <div><p className="eyebrow"><span className="diamond" /> Inbound tours</p><h2 id="featured-title">Find your Mongolia.</h2></div>
            <Link className="button button--outline" to="/tours">View all tours <ArrowUpRight size={17} aria-hidden="true" /></Link>
          </div>
          <div className="featured-grid">
            {tours.slice(0, 3).map((tour) => <TourCard key={tour.id} tour={tour} />)}
          </div>
        </section>
        <NewYearGift />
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
                  {stories.map((story) => (
                    <div className="story-frame" data-story-layer key={story.title}>
                      <PhotoImage photo={story.photo} decorative />
                      <div className="story-caption"><MapPin size={15} /> {story.place}</div>
                    </div>
                  ))}
                  <div className="story-progress"><span data-story-progress /></div>
                </div>
                <nav className="story-index" aria-label="Story chapters">
                  {stories.map((story, index) => (
                    <a key={story.title} href={'#chapter-' + (index + 1)} aria-label={story.title} aria-current={chapter === index ? 'step' : undefined}>
                      {String(index + 1).padStart(2, '0')}
                    </a>
                  ))}
                </nav>
              </div>
              <div className="story-chapters">
                {stories.map((story, index) => (
                  <article className="story-chapter" data-chapter={story.photo.file} id={'chapter-' + (index + 1)} key={story.title}>
                    <PhotoImage className="story-inline-photo" photo={story.photo} />
                    <div className="story-chapter-copy">
                      <p className="eyebrow"><span className="diamond" /> {story.place}</p>
                      <h3>{story.title}</h3>
                      <p>{story.text}</p>
                      <Link className="text-link" to={'/tours/' + story.tour}>See the journey <ArrowUpRight size={17} aria-hidden="true" /></Link>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </div>
        </section>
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
        <TripCallout />
      </main>
      <Footer />
    </div>
  );
}
