import { ArrowDown, ArrowRight, ArrowUpRight, CalendarDays, Compass, MapPin, Plus, Search, Timer } from 'lucide-react';
import { useId, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { Footer, Header, PhotoImage, TourCard, TripCallout } from './Site';
import { useDestinationMotion, useHomeMotion } from './motion';
import { lengths, photos, questions, readFilters, regions, seasons, stories, tours } from './travel';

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

function Hero() {
  const navigate = useNavigate();

  return (
    <section className="hero" aria-labelledby="hero-title">
      <picture className="hero-photo" data-hero-photo>
        <source media="(max-width: 660px)" srcSet="/photos/gobi-hero-small.webp" />
        <img src="/photos/gobi-hero.webp" alt={photos.hero.alt} fetchPriority="high" />
      </picture>
      <div className="hero-shade" />
      <div className="shell hero-inner">
        <div className="hero-content">
          <p className="eyebrow hero-kicker" data-hero-reveal><span className="diamond" /> Mongolia Tours &amp; Travel Agency | Inbound and Outbound Tours</p>
          <h1 id="hero-title">
            <span className="hero-line"><span data-hero-line>Mongolia.</span></span>
            <span className="hero-line hero-line--accent"><span data-hero-line>Beyond the road.</span></span>
          </h1>
          <p className="hero-description" data-hero-reveal>Follow the dunes, ride the open steppe and share a pot of milk tea under the eternal blue sky.</p>
          <div className="hero-actions">
            <Link className="button button--gold" to="/tours">Explore tours <ArrowUpRight size={19} aria-hidden="true" /></Link>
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
  const feature = useRef<HTMLDivElement>(null);
  const region = regions[selected];
  useDestinationMotion(feature, selected);

  return (
    <section className="shell section-space" id="destinations" aria-labelledby="destinations-title" data-scroll-section>
      <div className="section-rule" data-section-rule />
      <div className="section-heading" data-reveal>
        <div>
          <p className="eyebrow"><span className="diamond" /> Destinations</p>
          <h2 id="destinations-title">Where do you<br />want to wake up?</h2>
        </div>
        <p>Choose a part of Mongolia to explore, from southern dunes to the mountain lakes of the north.</p>
      </div>
      <div className="destination-picker">
        <div className="destination-options" role="group" aria-label="Choose a destination">
          {regions.map((item, index) => (
            <button className="destination-option" key={item.id} type="button" aria-controls="destination-feature" aria-pressed={selected === index} onClick={() => setSelected(index)}>
              <MapPin size={18} aria-hidden="true" /><span>{item.name}</span><ArrowUpRight size={19} aria-hidden="true" />
            </button>
          ))}
        </div>
        <div ref={feature} className="destination-feature" id="destination-feature" aria-live="polite">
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
