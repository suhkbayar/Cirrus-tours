import { ArrowLeft, ArrowRight, ArrowUpRight, CalendarDays, Clipboard, Download, Gift, MapPin, Maximize2, Timer } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { TourFilters } from './Home';
import ItineraryGallery from './ItineraryGallery';
import { Footer, Header, PhotoImage, TourCard } from './Site';
import { useItineraryMotion, useItineraryPhotoMotion } from './motion';
import { useTourHeroMotion } from './tour-transition';
import { lengths, photos, readFilters, regions, tours, type ItineraryStop } from './travel';

function Page({ title, children }: { title: string; children: ReactNode }) {
  useEffect(() => {
    const originalTitle = document.title;
    document.title = title + ' | Cirrus Tours';
    return () => { document.title = originalTitle; };
  }, [title]);

  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <Header />
      <main id="main">{children}</main>
      <Footer />
    </>
  );
}

export function ToursPage() {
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
    <Page title={tour.name}>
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
      {gallery?.tourId === tour.id && (
        <ItineraryGallery stops={tour.itinerary} start={gallery.index} opener={gallery.opener} onClose={() => setGallery(null)} />
      )}
    </Page>
  );
}

export function PlannerPage() {
  const [query] = useSearchParams();
  return <Planner key={query.toString()} query={query} />;
}

function Planner({ query }: { query: URLSearchParams }) {
  const startingTour = tours.find((tour) => tour.id === query.get('tour'));
  const [direction, setDirection] = useState(query.get('direction') === 'outbound' ? 'outbound' : 'inbound');
  const [draft, setDraft] = useState('');
  const [status, setStatus] = useState('');
  const gift = query.get('gift') === 'yes';
  const email = import.meta.env.VITE_INQUIRY_EMAIL?.trim();

  function createDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const tour = tours.find((item) => item.id === values.get('tour'));
    const fields = [
      'Cirrus Tours — ' + (gift ? 'gift journey brief' : 'travel brief'),
      'Trip: ' + (direction === 'inbound' ? 'Explore Mongolia' : 'Outbound from Mongolia'),
      tour && 'Itinerary: ' + tour.name,
      values.get('destination') && 'Destination: ' + values.get('destination'),
      'Travel dates: ' + values.get('dates'),
      'Travellers: ' + values.get('travellers'),
      values.get('details') && 'Interests and notes: ' + values.get('details'),
    ];
    setDraft(fields.filter(Boolean).join('\n'));
    setStatus('Your trip brief is ready.');
  }

  async function copyDraft() {
    try {
      await navigator.clipboard.writeText(draft);
      setStatus('Trip brief copied.');
    } catch {
      setStatus('Select the text below to copy it, or download the brief.');
    }
  }

  function downloadDraft() {
    const url = URL.createObjectURL(new Blob([draft], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'cirrus-tours-trip-brief.txt';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <Page title={gift ? 'Plan a gift journey' : 'Plan a trip'}>
      <section className="inner-hero">
        <div className="shell">
          <p className="eyebrow"><span className="diamond" /> {gift ? 'Gift a journey' : 'Trip planner'}</p>
          <h1>{gift ? 'Give them Mongolia.' : 'Make it your trip.'}</h1>
          <p>Put your ideas into a trip brief you can save and share.</p>
        </div>
      </section>
      <div className="shell planner-layout">
        <form className="planner-form" onSubmit={createDraft} onChange={() => { setDraft(''); setStatus(''); }}>
          <label>Trip direction
            <select value={direction} onChange={(event) => setDirection(event.target.value)}>
              <option value="inbound">Explore Mongolia</option>
              <option value="outbound">Outbound from Mongolia</option>
            </select>
          </label>
          {direction === 'outbound' ? (
            <label>Where would you like to go?<input name="destination" type="text" placeholder="Country or city" required maxLength={100} /></label>
          ) : (
            <label>Itinerary
              <select name="tour" defaultValue={startingTour?.id ?? ''}>
                <option value="">Build a custom itinerary</option>
                {tours.map((tour) => <option key={tour.id} value={tour.id}>{tour.name}</option>)}
              </select>
            </label>
          )}
          <div className="planner-row">
            <label>Approximate travel dates<input name="dates" type="text" placeholder="e.g. July next year" required maxLength={100} /></label>
            <label>Travellers<input name="travellers" type="number" min="1" max="100" defaultValue="2" required /></label>
          </div>
          <label>Interests and notes<textarea name="details" placeholder="What would you love to see or do?" rows={4} maxLength={2000} /></label>
          <button className="button button--blue" type="submit">Create trip brief <ArrowRight size={18} aria-hidden="true" /></button>
        </form>
        <aside className="planner-aside">
          <PhotoImage photo={startingTour?.photo ?? photos.sunset} />
          <div>
            <h2>{startingTour?.name ?? 'Start with what excites you.'}</h2>
            <p>{startingTour?.introduction ?? 'A first night in a ger, sunrise over the dunes, or a new country you’ve been thinking about for years.'}</p>
          </div>
        </aside>
        {draft && (
          <section className="brief-panel" aria-labelledby="brief-heading">
            <div>
              <h2 id="brief-heading">Your trip brief</h2>
              <p role="status">{status}</p>
            </div>
            <textarea aria-label="Travel brief" value={draft} readOnly rows={7} />
            <div className="brief-actions">
              <button type="button" className="button button--blue" onClick={downloadDraft}><Download size={18} aria-hidden="true" /> Download brief</button>
              <button type="button" className="button button--outline" onClick={copyDraft}><Clipboard size={18} aria-hidden="true" /> Copy brief</button>
              {email && <a className="button button--outline" href={'mailto:' + email + '?subject=' + encodeURIComponent('Cirrus Tours trip enquiry') + '&body=' + encodeURIComponent(draft)}>Open email draft <ArrowUpRight size={17} aria-hidden="true" /></a>}
            </div>
          </section>
        )}
      </div>
    </Page>
  );
}

export function GiftPage() {
  const giftTours = [tours[3], tours[2], tours[0]];

  return (
    <Page title="Gift a journey">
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
          {giftTours.map((tour) => (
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
  { title: 'Camels at Khongoryn Els 01', file: 'Camels_at_Khongoryn_Els_01.jpg', author: 'Bernard Gagnon', license: 'CC0 1.0', licensePath: 'publicdomain/zero/1.0' },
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
