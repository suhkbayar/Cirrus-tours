import { ArrowRight, ArrowUpRight, Menu, X } from 'lucide-react';
import { useLayoutEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router';
import { photoUrl, regions, type Photo, type tours } from './travel';
import { captureTourCard } from './tour-transition';

const homeSections = [
  { id: 'destinations', label: 'Destinations' },
  { id: 'stories', label: 'Stories' },
  { id: 'travel-guide', label: 'Travel guide' },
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

const brandImage = '/Cirrus%20logo%20cutout.png';

function Brand({ stacked = false }: { stacked?: boolean }) {
  return (
    <Link className="brand" to="/" aria-label="Cirrus Tours home">
      {stacked ? (
        <span className="brand-crop brand-crop--stacked"><img src={brandImage} alt="" /></span>
      ) : (
        <>
          <span className="brand-crop brand-crop--mark"><img src={brandImage} alt="" /></span>
          <span className="brand-crop brand-crop--wordmark"><img src={brandImage} alt="" /></span>
        </>
      )}
    </Link>
  );
}

export function Header({ home = false }: { home?: boolean }) {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const close = () => setOpen(false);

  return (
    <header className={'site-header' + (home ? ' site-header--hero' : '')}>
      <div className="shell header-inner">
        <Brand />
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
            <Link to="/gift">Gift a journey</Link>
          </nav>
          <Link className="text-link" to="/plan">Plan your trip <ArrowUpRight size={18} aria-hidden="true" /></Link>
        </div>
        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} Cirrus Tours</span>
          <Link to="/photo-credits">Photo credits</Link>
        </div>
      </div>
    </footer>
  );
}

export function PhotoImage({ photo, className, decorative = false, eager = false }: {
  photo: Photo;
  className?: string;
  decorative?: boolean;
  eager?: boolean;
}) {
  return <img className={className} src={photoUrl(photo)} alt={decorative ? '' : photo.alt} loading={eager ? 'eager' : 'lazy'} decoding="async" />;
}

export function TourCard({ tour }: { tour: (typeof tours)[number] }) {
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
        <PhotoImage photo={tour.photo} decorative />
        <div className="tour-card-shade" />
        <span className="tour-duration">{tour.days} days</span>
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

export function TripCallout() {
  return (
    <section className="trip-callout section-space">
      <div className="shell callout-panel" data-reveal>
        <div>
          <p className="eyebrow"><span className="diamond" /> Inbound & outbound</p>
          <h2>Where to next?</h2>
          <p>Start with the Gobi or a country you’ve always wanted to visit. Build a trip around the people, places and moments you want to spend time with.</p>
        </div>
        <div className="callout-actions">
          <Link className="button button--gold" to="/plan">Plan a Mongolia trip <ArrowRight size={18} aria-hidden="true" /></Link>
          <Link className="button button--light-outline" to="/plan?direction=outbound">Travel from Mongolia <ArrowUpRight size={18} aria-hidden="true" /></Link>
        </div>
      </div>
    </section>
  );
}
