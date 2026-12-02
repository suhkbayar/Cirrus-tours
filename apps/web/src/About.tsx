import { ArrowRight, ArrowUpRight, Compass, HeartHandshake, Route } from 'lucide-react';
import { Link } from 'react-router';
import { PhotoImage } from './Site';
import { Page } from './TravelPages';
import { photos } from './travel';

const promises = [
  { icon: Route, label: 'Tailor-made itineraries' },
  { icon: HeartHandshake, label: 'Reliable service' },
  { icon: Compass, label: 'Genuine local experiences' },
];

export function AboutPage() {
  return (
    <Page title="About us" photoHero>
      <section className="detail-hero about-hero">
        <img
          src="/photos/about-hero.webp"
          srcSet="/photos/about-hero-small.webp 900w, /photos/about-hero.webp 1600w"
          sizes="100vw"
          alt={photos.aboutHero.alt}
          fetchPriority="high"
          decoding="async"
        />
        <div className="shell detail-hero-copy">
          <p className="eyebrow">About Cirrus Tours</p>
          <h1>Above the clouds, beyond the borders</h1>
        </div>
      </section>

      <section className="shell about-intro section-space">
        <p className="about-lead">
          “Cirrus Tours” is a premier travel management company based in Ulaanbaatar, Mongolia, specializing in inbound adventures
          across the vast Mongolian steppes and outbound journeys to the world’s most captivating destinations.
        </p>
      </section>

      <section className="shell about-story">
        <figure className="about-story-photo">
          <PhotoImage photo={photos.aboutJourney} />
        </figure>
        <div className="about-story-copy">
          <p className="eyebrow"><span className="diamond" /> Who we are</p>
          <h2>Travel should be boundless.</h2>
          <p>
            Inspired by the high-altitude cirrus clouds that know no boundaries, we believe travel should be boundless, seamless,
            and enriching. Whether you are venturing into the nomadic heart of Mongolia or exploring global horizons, our dedicated
            team crafts tailor-made itineraries, ensures reliable service, and brings you genuine local experiences.
          </p>
          <ul className="about-promises">
            {promises.map(({ icon: Icon, label }) => (
              <li key={label}><Icon size={20} aria-hidden="true" /> {label}</li>
            ))}
          </ul>
        </div>
      </section>

      <section className="shell about-directions section-space" aria-label="What we offer">
        <article className="about-direction">
          <PhotoImage photo={photos.aboutNomad} decorative />
          <div className="about-direction-copy">
            <p className="eyebrow">Inbound</p>
            <h3>The nomadic heart of Mongolia</h3>
            <Link className="text-link" to="/tours">Explore Mongolia tours <ArrowUpRight size={17} aria-hidden="true" /></Link>
          </div>
        </article>
        <article className="about-direction">
          <PhotoImage photo={photos.aboutClouds} decorative />
          <div className="about-direction-copy">
            <p className="eyebrow">Outbound</p>
            <h3>Global horizons</h3>
            <Link className="text-link" to="/plan?direction=outbound">Travel from Mongolia <ArrowUpRight size={17} aria-hidden="true" /></Link>
          </div>
        </article>
      </section>

      <section className="about-closing">
        <div className="shell about-closing-inner">
          <h2>Wherever your next waypoint lies, soar with Cirrus Tours.</h2>
          <Link className="button button--sky" to="/plan">Plan a trip <ArrowRight size={18} aria-hidden="true" /></Link>
        </div>
      </section>
    </Page>
  );
}
