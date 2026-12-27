import { ArrowLeft, ArrowRight, ArrowUpRight, CalendarDays, Gift, MapPin, Maximize2, Timer } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { TourFilters } from './Home';
import ItineraryGallery from './ItineraryGallery';
import PanoramaViewer from './PanoramaViewer';
import { useCatalog } from './catalog';
import ReviewsSection from './components/reviews/ReviewsSection';
import { formatPrice } from './gear';
import { departureAvailability, formatDepartureDate } from './lib/departures';
import { Footer, Header, PhotoImage, TourCard } from './Site';
import { useItineraryMotion, useItineraryPhotoMotion } from './motion';
import { useTourHeroMotion } from './tour-transition';
import { giftTours, lengths, photos, readFilters, regions, type ItineraryStop } from './travel';

/** `photoHero`: the page opens with a dark photo hero (.detail-hero, or a photo .inner-hero) that the header overlays. */
export function Page({ title, photoHero = false, children }: { title: string; photoHero?: boolean; children: ReactNode }) {
  useEffect(() => {
    const originalTitle = document.title;
    document.title = title + ' | Cirrus Tours';
    return () => { document.title = originalTitle; };
  }, [title]);

  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <Header overlay={photoHero} />
      <main id="main">{children}</main>
      <Footer />
    </>
  );
}

export function ToursPage() {
  const { tours } = useCatalog();
  const [filters, setFilters] = useSearchParams();
  const region = filters.get('region');
  const season = filters.get('season');
  const length = lengths.find((entry) => entry.id === filters.get('duration'));
  const matching = tours.filter((tour) => (
    (!region || tour.region === region) &&
    (!season || tour.seasons.some((entry) => entry === season)) &&
    (!length || (tour.days >= length.min && tour.days <= length.max))
  ));

  return (
    <Page title="Mongolia tours">
      <section className="inner-hero">
        <div className="shell">
          <p className="eyebrow"><span className="diamond" /> Inbound tours</p>
          <h1>Find your Mongolia.</h1>
          <p>Explore suggested routes from the Gobi to the Altai. Each itinerary gives you a starting point for your own trip.</p>
        </div>
      </section>
      <section className="shell catalog" aria-label="Tour catalogue">
        <TourFilters key={filters.toString()} values={filters} label="Filter tours" onSubmit={(event) => {
          event.preventDefault();
          setFilters(readFilters(event.currentTarget));
        }} />
        <div className="catalog-heading">
          <p role="status">{matching.length} {matching.length === 1 ? 'journey' : 'journeys'}</p>
          {filters.size > 0 && <button type="button" className="text-link" onClick={() => setFilters({})}>Clear filters</button>}
        </div>
        {matching.length > 0 ? (
          <div className="catalog-grid">{matching.map((tour) => <TourCard key={tour.id} tour={tour} />)}</div>
        ) : (
          <div className="empty-state">
            <h2>No matching journeys</h2>
            <p>Try another season or duration, or build an itinerary around your plans.</p>
            <Link className="button button--blue" to="/plan">Plan a trip <ArrowUpRight size={17} aria-hidden="true" /></Link>
          </div>
        )}
      </section>
    </Page>
  );
}

function ItineraryPhoto({ stops, active, mobile = false, onOpen, onPanorama }: {
  stops: ItineraryStop[];
  active: number;
  mobile?: boolean;
  onOpen: (index: number, opener: HTMLButtonElement) => void;
  onPanorama: (index: number, opener: HTMLButtonElement) => void;
}) {
  const figure = useRef<HTMLElement>(null);
  const selected = stops[active] ? active : 0;
  useItineraryPhotoMotion(figure, selected, mobile);
  const current = stops[selected];
  if (!current) return null;

  return (
    <div className={'itinerary-media itinerary-media--' + (mobile ? 'mobile' : 'desktop')}>
      <figure ref={figure} className="itinerary-photo">
        <div className="itinerary-photo-view">
          {stops.map((stop, index) => (
            <div key={stop.days} className="itinerary-photo-layer" data-itinerary-photo data-current={index === selected} aria-hidden={index !== selected}>
              <PhotoImage photo={stop.photo} />
            </div>
          ))}
        </div>
        <figcaption>
          <span className="eyebrow">{current.days}</span>
          <span><MapPin size={15} aria-hidden="true" /> {current.place}</span>
        </figcaption>
        <button
          type="button"
          className="itinerary-photo-open"
          aria-haspopup="dialog"
          aria-label={'Open photo of ' + current.place}
          onClick={(event) => onOpen(selected, event.currentTarget)}
        >
          <span><Maximize2 size={19} aria-hidden="true" /></span>
        </button>
      </figure>
      {current.panoramaUrl && (
        <button type="button" className="panorama-feature" aria-haspopup="dialog" aria-label={'Look around in 360°: ' + current.place} onClick={(event) => onPanorama(selected, event.currentTarget)}>
          {/* Keyed by stop, so the arrow is drawn around again when the photo changes. */}
          <span className="panorama-feature-badge" key={current.days} aria-hidden="true">
            <span>360°</span>
            <svg viewBox="0 0 64 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
              <path pathLength="1" d="M10 4C5 6 3 8 3 10c0 5 13 9 29 9s29-4 29-9c0-2-2-4-7-6" />
              <path d="m25 13 7 6-7 5" />
            </svg>
          </span>
          <span className="panorama-feature-copy">
            <strong>Look around in 360°</strong>
            <span>Turn in any direction</span>
          </span>
          <span className="panorama-feature-arrow" aria-hidden="true"><ArrowUpRight size={19} /></span>
        </button>
      )}
    </div>
  );
}

export function TourDetailPage() {
  const { tours } = useCatalog();
  const { tourId } = useParams();
  const tour = tours.find((entry) => entry.id === tourId);
  const [activeStop, setActiveStop] = useState(0);
  const [gallery, setGallery] = useState<{ tourId: string; index: number; opener: HTMLButtonElement } | null>(null);
  const [panorama, setPanorama] = useState<{ tourId: string; index: number; opener: HTMLButtonElement } | null>(null);
  const hero = useRef<HTMLElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const itinerary = useRef<HTMLOListElement>(null);
  const animatePhoto = useTourHeroMotion(tour?.id, hero, overlay);
  useItineraryMotion(itinerary, tour?.id, setActiveStop);
  if (!tour) return <NotFoundPage />;
  const region = regions.find((entry) => entry.id === tour.region);
  const planUrl = '/plan?tour=' + tour.id;
  const openGallery = (index: number, opener: HTMLButtonElement) => setGallery({ tourId: tour.id, index, opener });
  const openPanorama = (index: number, opener: HTMLButtonElement) => setPanorama({ tourId: tour.id, index, opener });
  const panoramaStop = panorama?.tourId === tour.id ? tour.itinerary[panorama.index] : undefined;

  return (
    <Page title={tour.name} photoHero>
      <section className="detail-hero" ref={hero}>
        <PhotoImage photo={tour.photo} eager />
        <div className="shell detail-hero-copy">
          <Link to="/tours" className="text-link"><ArrowLeft size={17} aria-hidden="true" /> All tours</Link>
          <p className="eyebrow"><span className="diamond" /> {region?.name} · {tour.type}</p>
          <h1>{tour.name}</h1>
        </div>
      </section>
      {animatePhoto && (
        <div className="tour-transition-photo" ref={overlay} aria-hidden="true">
          <PhotoImage photo={tour.photo} decorative eager />
        </div>
      )}
      <section className="shell detail-layout">
        <div>
          <p className="detail-intro">{tour.introduction}</p>
          <h2 id="itinerary-title">Suggested itinerary</h2>
          <div className="itinerary-photo-stops">
            <ItineraryPhoto key={tour.id + '-mobile'} stops={tour.itinerary} active={activeStop} mobile onOpen={openGallery} onPanorama={openPanorama} />
            <ol className="itinerary" ref={itinerary} role="list" aria-labelledby="itinerary-title">
              {tour.itinerary.map((step) => (
                <li key={step.days}>
                  <span className="itinerary-dot" aria-hidden="true" />
                  <div className="itinerary-stop">
                    <p className="eyebrow">{step.days}</p>
                    <div className="itinerary-copy"><h3>{step.title}</h3><p>{step.description}</p></div>
                  </div>
                </li>
              ))}
            </ol>
          </div>
          <section className="planner-summary" aria-labelledby="departures-title" style={{ marginTop: 'clamp(32px, 5vw, 64px)' }}>
            <h2 id="departures-title">Departures</h2>
            {tour.departures.length > 0 ? (
              <dl>
                {tour.departures.map((departure) => (
                  <div key={departure.id}>
                    <dt><CalendarDays size={17} aria-hidden="true" /> {formatDepartureDate(departure.startDate)}</dt>
                    <dd style={{ display: 'grid', gap: 6 }}>
                      <span>{formatPrice(departure.priceCents)} per person · {departureAvailability(departure.seatsLeft)}</span>
                      {departure.seatsLeft > 0 && (
                        <Link className="text-link" to={`/plan?tour=${encodeURIComponent(tour.id)}&departure=${encodeURIComponent(departure.id)}`}>
                          Request this departure <ArrowUpRight size={16} aria-hidden="true" />
                        </Link>
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : (
              <>
                <p>Private dates on request</p>
                <Link className="text-link" to={planUrl}>Request private dates <ArrowUpRight size={16} aria-hidden="true" /></Link>
              </>
            )}
          </section>
        </div>
        <div className="tour-sidebar">
          <ItineraryPhoto key={tour.id} stops={tour.itinerary} active={activeStop} onOpen={openGallery} onPanorama={openPanorama} />
          <aside className="tour-summary" aria-label="Tour overview">
            <h2>At a glance</h2>
            <p><Timer size={18} aria-hidden="true" /> {tour.days} suggested days</p>
            <p><MapPin size={18} aria-hidden="true" /> {region?.location}</p>
            <p><CalendarDays size={18} aria-hidden="true" /> {tour.timing}</p>
            <Link className="button button--blue" to={planUrl}>Plan this trip <ArrowUpRight size={17} aria-hidden="true" /></Link>
            <span className="small-copy">Dates, availability and pricing to be confirmed.</span>
          </aside>
        </div>
      </section>
      <ReviewsSection tourSlug={tour.id} tourName={tour.name} rating={tour.rating} />
      {gallery?.tourId === tour.id && (
        <ItineraryGallery stops={tour.itinerary} start={gallery.index} opener={gallery.opener} onClose={() => setGallery(null)} />
      )}
      {panorama && panoramaStop?.panoramaUrl && (
        <PanoramaViewer place={panoramaStop.place} days={panoramaStop.days} url={panoramaStop.panoramaUrl} opener={panorama.opener} onClose={() => setPanorama(null)} />
      )}
    </Page>
  );
}

export function GiftPage() {
  const { tours } = useCatalog();
  const gifts = giftTours.flatMap((id) => tours.find((tour) => tour.id === id) ?? []);
  return (
    <Page title="Gift a journey" photoHero>
      <section className="detail-hero">
        <PhotoImage photo={photos.sunset} eager />
        <div className="shell detail-hero-copy">
          <p className="eyebrow"><Gift size={16} aria-hidden="true" /> Gift a journey</p>
          <h1>Give them Mongolia.</h1>
          <p>Pick a journey and prepare a trip brief to share with someone you’d love to travel with.</p>
        </div>
      </section>
      <section className="shell gift-selection">
        <h2>Choose a journey to give.</h2>
        <div className="catalog-grid">
          {gifts.map((tour) => (
            <article className="gift-option" key={tour.id}>
              <PhotoImage photo={tour.photo} decorative />
              <div><p className="eyebrow">{tour.days} suggested days</p><h3>{tour.name}</h3>
                <Link className="text-link" to={'/plan?gift=yes&tour=' + tour.id}>Prepare a gift trip <ArrowUpRight size={17} aria-hidden="true" /></Link>
              </div>
            </article>
          ))}
        </div>
      </section>
    </Page>
  );
}

/**
 * Unknown paths get a real 404 from Vercel (vercel.json); a well-formed but unknown tour URL is still served
 * as the app with 200, so the page also asks search engines not to index it.
 */
export function NotFoundPage() {
  useEffect(() => {
    const robots = document.createElement('meta');
    robots.name = 'robots';
    robots.content = 'noindex';
    document.head.append(robots);
    return () => robots.remove();
  }, []);

  return (
    <Page title="Page not found">
      <section className="shell empty-state not-found">
        <h1>This trail ends here.</h1>
        <p>Choose a different route or go back to the home page.</p>
        <Link className="button button--blue" to="/">Back to Cirrus Tours <ArrowRight size={18} aria-hidden="true" /></Link>
      </section>
    </Page>
  );
}
