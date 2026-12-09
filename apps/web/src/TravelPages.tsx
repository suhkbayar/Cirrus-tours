import { ArrowLeft, ArrowRight, ArrowUpRight, CalendarDays, Gift, MapPin, Maximize2, Timer } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { TourFilters } from './Home';
import ItineraryGallery from './ItineraryGallery';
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

function ItineraryPhoto({ stops, active, mobile = false, onOpen }: {
  stops: ItineraryStop[];
  active: number;
  mobile?: boolean;
  onOpen: (index: number, opener: HTMLButtonElement) => void;
}) {
  const figure = useRef<HTMLElement>(null);
  const selected = stops[active] ? active : 0;
  useItineraryPhotoMotion(figure, selected, mobile);
  const current = stops[selected];
  if (!current) return null;

  return (
    <figure ref={figure} className={'itinerary-photo itinerary-photo--' + (mobile ? 'mobile' : 'desktop')}>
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
  );
}

export function TourDetailPage() {
  const { tours } = useCatalog();
  const { tourId } = useParams();
  const tour = tours.find((entry) => entry.id === tourId);
  const [activeStop, setActiveStop] = useState(0);
  const [gallery, setGallery] = useState<{ tourId: string; index: number; opener: HTMLButtonElement } | null>(null);
  const hero = useRef<HTMLElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const itinerary = useRef<HTMLOListElement>(null);
  const animatePhoto = useTourHeroMotion(tour?.id, hero, overlay);
  useItineraryMotion(itinerary, tour?.id, setActiveStop);
  if (!tour) return <NotFoundPage />;
  const region = regions.find((entry) => entry.id === tour.region);
  const planUrl = '/plan?tour=' + tour.id;
  const openGallery = (index: number, opener: HTMLButtonElement) => setGallery({ tourId: tour.id, index, opener });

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
            <ItineraryPhoto key={tour.id + '-mobile'} stops={tour.itinerary} active={activeStop} mobile onOpen={openGallery} />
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
          <ItineraryPhoto key={tour.id} stops={tour.itinerary} active={activeStop} onOpen={openGallery} />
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

const credits = [
  { title: 'Khongoryn Els sand dunes', file: 'Khongoryn_Els_sand_dunes.jpg', author: 'Zoharby', license: 'CC BY-SA 3.0', licensePath: 'licenses/by-sa/3.0' },
  { title: 'Mongolian Man and his Eagle', file: 'Mongolian_Man_and_his_Eagle.jpg', author: 'NuclearApples', license: 'CC BY-SA 4.0', licensePath: 'licenses/by-sa/4.0' },
  { title: 'Lake Khövsgöl 01', file: 'Lake_Khövsgöl_01.jpg', author: 'Bernard Gagnon', license: 'CC0 1.0', licensePath: 'publicdomain/zero/1.0' },
  { title: 'Mongolian Ger', file: 'Mongolian_Ger.jpg', author: 'Mark Fischer', license: 'CC BY-SA 2.0', licensePath: 'licenses/by-sa/2.0' },
  { title: 'Mongolia yurt and a beautiful sunset', file: 'Mongolia_yurt_and_a_beautiful_sunset.jpg', author: 'Yumjirdulam0501', license: 'CC0 1.0', licensePath: 'publicdomain/zero/1.0' },
  { title: 'Naadam 2023 – Horse racing 10', file: 'Naadam_2023_-_Horse_racing_10.jpg', author: 'Bernard Gagnon', license: 'CC0 1.0', licensePath: 'publicdomain/zero/1.0' },
  { title: 'Terelj-Gorkhi steppe', file: 'Terelj-Gorkhi_steppe.jpg', author: 'P.Lechien', license: 'CC0 1.0', licensePath: 'publicdomain/zero/1.0' },
  { title: 'Erdene-Zuu', file: 'Erdene-Zuu.jpg', author: 'Frithjof Spangenberg', license: 'CC BY-SA 2.5', licensePath: 'licenses/by-sa/2.5' },
  { title: 'Khongoryn Els 01', file: 'Khongoryn_Els_01.jpg', author: 'Bernard Gagnon', license: 'CC0 1.0', licensePath: 'publicdomain/zero/1.0' },
  { title: 'Yolyn Am 02', file: 'Yolyn_Am_02.jpg', author: 'Bernard Gagnon', license: 'CC0 1.0', licensePath: 'publicdomain/zero/1.0' },
  { title: 'Bayanzag (Flaming Cliffs)', file: 'Bayanzag_(Flaming_Cliffs).jpg', author: 'Richard Mortel', license: 'CC BY 2.0', licensePath: 'licenses/by/2.0' },
  { title: 'Panaromic view of Ulaanbaatar from Zaisan', file: 'Panaromic_view_of_Ulaanbaatar_from_Zaisan.jpg', author: 'Ts. Yesui', license: 'CC0 1.0', licensePath: 'publicdomain/zero/1.0' },
  { title: 'Olgiy1111 01', file: 'Olgiy1111_01.jpg', author: 'Alexandr frolov', license: 'CC BY-SA 4.0', licensePath: 'licenses/by-sa/4.0' },
  { title: 'Lake Khövsgöl 02', file: 'Lake_Khövsgöl_02.jpg', author: 'Bernard Gagnon', license: 'CC0 1.0', licensePath: 'publicdomain/zero/1.0' },
  { title: 'Market in Mörön 01', file: 'Market_in_Mörön_01.jpg', author: 'Bernard Gagnon', license: 'CC0 1.0', licensePath: 'publicdomain/zero/1.0' },
  { title: 'Turtle Rock, Terelj National Park, Mongolia', file: 'Turtle_Rock,_Terelj_National_Park,_Mongolia_(48810785846).jpg', author: 'Dan Nevill', license: 'CC BY 2.0', licensePath: 'licenses/by/2.0' },
  { title: 'Mongolian Landscape with Clouds', file: 'Mongolian_Landscape_with_Clouds_(23155936319)_(3).jpg', author: 'Bernd Thaller', license: 'CC BY 2.0', licensePath: 'licenses/by/2.0' },
  { title: 'Cirrus clouds Haukipudas Oulu 20170611', file: 'Cirrus_clouds_Haukipudas_Oulu_20170611.jpg', author: 'Estormiz', license: 'CC0 1.0', licensePath: 'publicdomain/zero/1.0' },
  { title: 'Two brothers lead a herd of horses across a river in Western Mongolia', file: 'Two_brothers_lead_a_herd_of_horses_across_a_river_in_Western_Mongolia.jpg', author: 'Bfreeproductions', license: 'CC BY-SA 4.0', licensePath: 'licenses/by-sa/4.0' },
  { title: 'Offroad-Bus in der Mongolischen Steppe, Kreis Binder, Provinz Chentii', file: 'Offroad-Bus_in_der_Mongolischen_Steppe,_Kreis_Binder,_Provinz_Chentii.jpg', author: 'GerritR', license: 'CC BY-SA 4.0', licensePath: 'licenses/by-sa/4.0' },
];

export function CreditsPage() {
  return (
    <Page title="Photo credits">
      <section className="shell credits-page">
        <h1>Photo credits</h1>
        <p>Photographs from Wikimedia Commons, resized and converted to WebP. The site crops some images to fit the layout.</p>
        <ul>
          {credits.map((item) => (
            <li key={item.file}>
              <a href={'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(item.file)}>{item.title}</a> by {item.author} · <a href={'https://creativecommons.org/' + item.licensePath + '/'}>{item.license}</a>
            </li>
          ))}
        </ul>
      </section>
    </Page>
  );
}

export function NotFoundPage() {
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
