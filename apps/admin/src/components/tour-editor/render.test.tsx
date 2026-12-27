import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { toDraft, type AdminTour } from '@/lib/tour-editor';
import BasicsSection from './BasicsSection';
import DeparturesSection from './DeparturesSection';
import InclusionsSection from './InclusionsSection';
import ItinerarySection from './ItinerarySection';
import PhotosSection from './PhotosSection';
import PreviewPanel from './PreviewPanel';
import PricingSection from './PricingSection';
import PublishChecklist from './PublishChecklist';

/*
 * Render smoke tests: the sections render on the server without throwing and carry the labels, states and
 * accessible names the editor promises. Behaviour (typing, dragging, saving) is covered by the pure helpers in
 * lib/tour-editor.test.ts and has to be tried in a browser.
 */

const day = (n: number) => ({
  id: `00000000-0000-4000-8000-00000000000${n}`,
  position: n - 1,
  daysLabelEn: `Day ${n}`,
  daysLabelMn: null,
  titleEn: `Title ${n}`,
  titleMn: null,
  descriptionEn: `Description ${n}`,
  descriptionMn: null,
  placeEn: '',
  placeMn: null,
  overnightEn: null,
  overnightMn: null,
  driveEn: null,
  driveMn: null,
  meals: [],
  photoId: null,
  panoramaUrl: null,
});

const tour: AdminTour = {
  id: '11111111-1111-4111-8111-111111111111',
  slug: 'gobi',
  status: 'draft',
  region: 'gobi',
  days: 3,
  seasons: ['summer'],
  difficulty: 'moderate',
  maxGroup: 8,
  nameEn: 'Gobi Odyssey',
  nameMn: null,
  typeEn: 'Desert',
  typeMn: null,
  timingEn: 'May–Sep',
  timingMn: null,
  introductionEn: 'Intro',
  introductionMn: null,
  priceFromCents: 235_000,
  inclusions: [{ kind: 'included', textEn: 'Guide' }],
  featured: false,
  video: null,
  slugLocked: false,
  publishedAt: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-02T00:00:00.000Z',
  completeness: { en: 100, mn: 0 },
  photos: [{ id: 'p1', url: '/a.webp', width: 10, height: 10, altEn: 'Dunes', altMn: null, position: 0 }],
  itinerary: [day(1), day(2), day(3)],
  departures: [
    {
      id: 'd1',
      startDate: '2999-06-01',
      capacity: 8,
      seatsTaken: 3,
      seatsLeft: 5,
      priceCents: 235_050,
      noteEn: 'Full moon',
      noteMn: null,
    },
  ],
};

const draft = toDraft(tour);
const noop = vi.fn();

describe('tour editor sections render', () => {
  it('basics: every field of the mock-up, with EN/MN switches', () => {
    const html = renderToStaticMarkup(<BasicsSection draft={draft} errors={{}} itineraryCount={3} onChange={noop} />);
    for (const text of ['Tour name', 'Tour type', 'Timing', 'Introduction', 'Region', 'Difficulty', 'Max group', 'Days', 'Seasons']) {
      expect(html).toContain(text);
    }
    expect(html).toContain('Gobi Odyssey');
    expect(html).toContain('Challenging');
    expect(html).toContain('aria-pressed="true"');
  });

  it('basics: shows an inline error and a Days/itinerary mismatch hint', () => {
    const html = renderToStaticMarkup(
      <BasicsSection draft={draft} errors={{ nameEn: 'Required' }} itineraryCount={5} onChange={noop} />,
    );
    expect(html).toContain('role="alert"');
    expect(html).toContain('Required');
    expect(html).toContain('The itinerary below has 5 days.');
  });

  it('itinerary: day cards with a handle, up/down buttons (disabled at the ends) and Add day', () => {
    const html = renderToStaticMarkup(
      <ItinerarySection days={draft.itinerary} photos={tour.photos} errors={{}} onChange={noop} />,
    );
    expect(html).toContain('Itinerary · 3 days');
    expect(html).toContain('Add day');
    expect(html).toContain('Drag day 2 to reorder');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*aria-label="Move day 1 up"|aria-label="Move day 1 up"[^>]*disabled=""/);
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*aria-label="Move day 3 down"|aria-label="Move day 3 down"[^>]*disabled=""/);
    expect(html).not.toMatch(/aria-label="Move day 2 up"[^>]*disabled=""/);
    expect(html).toContain('Remove day 1');
    expect(html).toContain('Photo 1 (cover) · Dunes');
  });

  it('itinerary: an empty list says so', () => {
    const html = renderToStaticMarkup(<ItinerarySection days={[]} photos={[]} errors={{}} onChange={noop} />);
    expect(html).toContain('Itinerary · 0 days');
    expect(html).toContain('No days yet');
  });

  it('inclusions: both lists, with Add item', () => {
    const html = renderToStaticMarkup(<InclusionsSection items={draft.inclusions} errors={{}} onChange={noop} />);
    expect(html).toContain('Included');
    expect(html).toContain('Not included');
    expect(html.match(/Add item/g)).toHaveLength(2);
    expect(html).toContain('value="Guide"');
  });

  it('photos: drop zone, cover badge, alt text fields and remove button', () => {
    const html = renderToStaticMarkup(<PhotosSection tourId={tour.id} photos={tour.photos} errors={{}} onChange={noop} />);
    expect(html).toContain('Drag photos here');
    expect(html).toContain('browse');
    expect(html).toContain('at least 1600 px wide');
    expect(html).toContain('Cover');
    expect(html).toContain('alt="Dunes"');
    expect(html).toContain('value="Dunes"');
    expect(html).toContain('Alt text (EN), required for publishing');
    expect(html).toContain('Remove photo 1');
    expect(html).toContain('Reorder photo 1');
  });

  it('photos: shows the alt text error under the field and the empty state', () => {
    const withError = renderToStaticMarkup(
      <PhotosSection tourId={tour.id} photos={tour.photos} errors={{ 'photos.0.altEn': 'Required' }} onChange={noop} />,
    );
    expect(withError).toContain('aria-invalid="true"');
    expect(withError).toContain('Required');
    const empty = renderToStaticMarkup(<PhotosSection tourId={tour.id} photos={[]} errors={{}} onChange={noop} />);
    expect(empty).toContain('This tour has no photos yet.');
  });

  it('pricing: dollars in the input', () => {
    const html = renderToStaticMarkup(<PricingSection price="2350" errors={{}} onChange={noop} />);
    expect(html).toContain('Price from (USD)');
    expect(html).toContain('value="2350"');
  });

  it('departures: table with read-only seats left, Add departure, Edit and Delete', () => {
    const html = renderToStaticMarkup(<DeparturesSection tourId={tour.id} departures={tour.departures} onChange={noop} />);
    expect(html).toContain('Available dates');
    expect(html).toContain('Add departure');
    expect(html).toContain('Seats left');
    expect(html).toContain('$2,350.50');
    expect(html).toContain('Full moon');
    expect(html).toContain('Edit departure 1 Jun 2999');
    expect(html).toContain('Delete departure 1 Jun 2999');
  });

  it('preview: title, price, itinerary headings, completeness and photo count', () => {
    const html = renderToStaticMarkup(
      <PreviewPanel draft={draft} tour={tour} status="draft" lang="en" onLangChange={noop} />,
    );
    expect(html).toContain('Live preview');
    expect(html).toContain('Gobi Odyssey');
    expect(html).toContain('Desert · May–Sep');
    expect(html).toContain('$2,350');
    expect(html).toContain('Title 2');
    expect(html).toContain('EN 100% · MN 0%');
    expect(html).toContain('1 photo');
  });

  it('publish checklist: lists what is missing', () => {
    const html = renderToStaticMarkup(
      <PublishChecklist fields={{ nameEn: 'x', 'itinerary.0.titleEn': 'x' }} onJump={noop} onDismiss={noop} />,
    );
    expect(html).toContain('2 things need attention');
    expect(html).toContain('English name');
    expect(html).toContain('Day 1 English title');
  });
});
