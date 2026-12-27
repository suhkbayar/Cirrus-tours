import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';
import {
  addDay,
  addInclusion,
  centsToDollars,
  clientErrors,
  createDeparture,
  deleteDeparture,
  dollarsToCents,
  draftCompleteness,
  draftToPayload,
  fieldDomId,
  fieldTargetIds,
  firstErrorPath,
  formatDate,
  formatUsd,
  getTour,
  isDirty,
  moveDay,
  departureToForm,
  parseDepartureForm,
  previewModel,
  pruneErrors,
  publishChecklist,
  publishTour,
  removeDay,
  saveTour,
  sortDepartures,
  toDraft,
  unpublishTour,
  updateDeparture,
  type AdminTour,
} from './tour-editor';

vi.mock('./api', () => ({ api: vi.fn() }));

const tourId = '11111111-1111-4111-8111-111111111111';

function makeTour(overrides: Partial<AdminTour> = {}): AdminTour {
  const day = (n: number) => ({
    id: `00000000-0000-4000-8000-00000000000${n}`,
    position: n - 1,
    daysLabelEn: `Day ${n}`,
    daysLabelMn: null,
    titleEn: `Title ${n}`,
    titleMn: n === 1 ? 'Гарчиг 1' : null,
    descriptionEn: `Description ${n}`,
    descriptionMn: null,
    placeEn: 'Place',
    placeMn: null,
    overnightEn: null,
    overnightMn: null,
    driveEn: null,
    driveMn: null,
    meals: ['breakfast' as const],
    photoId: null,
    panoramaUrl: null,
  });
  return {
    id: tourId,
    slug: 'gobi',
    status: 'draft',
    region: 'gobi',
    days: 3,
    seasons: ['summer'],
    difficulty: 'moderate',
    maxGroup: 8,
    nameEn: 'Gobi',
    nameMn: null,
    typeEn: 'Desert',
    typeMn: null,
    timingEn: 'May–Sep',
    timingMn: null,
    introductionEn: 'Intro',
    introductionMn: null,
    priceFromCents: 235_050,
    inclusions: [
      { kind: 'included', textEn: 'Guide', textMn: 'Хөтөч' },
      { kind: 'excluded', textEn: 'Flights' },
    ],
    featured: false,
    video: null,
    slugLocked: false,
    publishedAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
    completeness: { en: 100, mn: 10 },
    photos: [
      { id: 'p1', url: '/a.webp', width: 10, height: 10, altEn: 'A', altMn: null, position: 0 },
    ],
    itinerary: [day(1), day(2), day(3)],
    departures: [],
    ...overrides,
  };
}

describe('money', () => {
  it('converts cents to a dollar string and back', () => {
    expect(centsToDollars(235_000)).toBe('2350');
    expect(centsToDollars(235_050)).toBe('2350.50');
    expect(centsToDollars(5)).toBe('0.05');
    expect(dollarsToCents('2350')).toBe(235_000);
    expect(dollarsToCents('2,350.5')).toBe(235_050);
    expect(dollarsToCents(' 0.05 ')).toBe(5);
    expect(dollarsToCents('')).toBeNull();
  });

  it('formats dollars and dates for display', () => {
    expect(formatUsd(235_000)).toBe('$2,350');
    expect(formatUsd(235_050)).toBe('$2,350.50');
    expect(formatDate('2027-03-12')).toBe('12 Mar 2027');
    expect(formatDate('nope')).toBe('nope');
  });

  it('returns NaN for anything that is not a price', () => {
    for (const bad of ['abc', '-5', '1.234', '1e3', '$10', '1.']) {
      expect(dollarsToCents(bad), bad).toBeNaN();
    }
  });
});

describe('draft <-> payload', () => {
  it('turns empty Mongolian text into null and dollars into cents', () => {
    const draft = toDraft(makeTour());
    const payload = draftToPayload(draft, '2026-01-02T00:00:00.000Z');

    expect(payload.nameMn).toBeNull();
    expect(payload.priceFromCents).toBe(235_050);
    expect(payload.days).toBe(3);
    expect(payload.maxGroup).toBe(8);
    expect(payload.updatedAt).toBe('2026-01-02T00:00:00.000Z');
    expect(payload.itinerary[0]).toMatchObject({
      id: '00000000-0000-4000-8000-000000000001',
      titleMn: 'Гарчиг 1',
      descriptionMn: null,
      overnightEn: null,
    });
    expect(payload.inclusions).toEqual([
      { kind: 'included', textEn: 'Guide', textMn: 'Хөтөч' },
      { kind: 'excluded', textEn: 'Flights' },
    ]);
  });

  it('trims text, clears optional numbers and omits the id of a new day', () => {
    const draft = toDraft(makeTour());
    draft.nameEn = '  Gobi Odyssey  ';
    draft.nameMn = '   ';
    draft.maxGroup = '';
    draft.price = '';
    draft.difficulty = '';
    draft.itinerary = addDay(draft.itinerary);

    const payload = draftToPayload(draft, 'x');
    expect(payload.nameEn).toBe('Gobi Odyssey');
    expect(payload.nameMn).toBeNull();
    expect(payload.maxGroup).toBeNull();
    expect(payload.priceFromCents).toBeNull();
    expect(payload.difficulty).toBeNull();
    expect(payload.itinerary).toHaveLength(4);
    expect(payload.itinerary[3]).not.toHaveProperty('id');
    expect(payload.itinerary[3].daysLabelEn).toBe('Day 4');
  });

  it('reports typos locally instead of sending a different value', () => {
    const draft = toDraft(makeTour());
    expect(clientErrors(draft)).toEqual({});

    draft.days = '0';
    draft.maxGroup = 'many';
    draft.price = '12.345';
    expect(Object.keys(clientErrors(draft)).sort()).toEqual(['days', 'maxGroup', 'priceFromCents']);
  });

  it('takes the pasted Street View code, sends its address, and flags anything else', () => {
    const url = 'https://www.google.com/maps/embed?pb=!4v1!6m8!1m7!1sAbC-dEf_123!2m2!1d47.98!2d107.46!3f90!4f0!5f0.78';
    const draft = toDraft(makeTour());
    draft.itinerary[0].panoramaUrl = `<iframe src="${url}" width="600"></iframe>`;
    expect(clientErrors(draft)).toEqual({});
    expect(draftToPayload(draft, 'now').itinerary[0].panoramaUrl).toBe(url);
    expect(draftToPayload(draft, 'now').itinerary[1].panoramaUrl).toBeNull();

    draft.itinerary[1].panoramaUrl = 'https://maps.app.goo.gl/abc';
    expect(Object.keys(clientErrors(draft))).toEqual(['itinerary.1.panoramaUrl']);

    // Correcting the field clears its error.
    const fixed = structuredClone(draft);
    fixed.itinerary[1].panoramaUrl = '';
    expect(pruneErrors(clientErrors(draft), draft, fixed)).toEqual({});
  });
});

describe('dirty check', () => {
  it('is clean after loading, dirty after an edit, clean again after undoing it', () => {
    const saved = toDraft(makeTour());
    const draft = structuredClone(saved);
    expect(isDirty(draft, saved)).toBe(false);

    draft.nameEn = 'Other';
    expect(isDirty(draft, saved)).toBe(true);

    draft.nameEn = saved.nameEn;
    expect(isDirty(draft, saved)).toBe(false);
  });

  it('counts a reorder as a change', () => {
    const saved = toDraft(makeTour());
    const draft = { ...saved, itinerary: moveDay(saved.itinerary, 0, 2) };
    expect(isDirty(draft, saved)).toBe(true);
  });
});

describe('itinerary edits', () => {
  const days = toDraft(makeTour()).itinerary;

  it('moves a day up and down without mutating the input', () => {
    const down = moveDay(days, 0, 1);
    expect(down.map((day) => day.titleEn)).toEqual(['Title 2', 'Title 1', 'Title 3']);
    const up = moveDay(days, 2, 1);
    expect(up.map((day) => day.titleEn)).toEqual(['Title 1', 'Title 3', 'Title 2']);
    expect(days.map((day) => day.titleEn)).toEqual(['Title 1', 'Title 2', 'Title 3']);
  });

  it('keeps the list when a move goes past either end or starts out of range', () => {
    expect(moveDay(days, 0, -1).map((day) => day.key)).toEqual(days.map((day) => day.key));
    expect(moveDay(days, 2, 3).map((day) => day.key)).toEqual(days.map((day) => day.key));
    expect(moveDay(days, 7, 0).map((day) => day.key)).toEqual(days.map((day) => day.key));
  });

  it('adds a numbered empty day and removes one by index', () => {
    const added = addDay(days);
    expect(added).toHaveLength(4);
    expect(added[3]).toMatchObject({ daysLabelEn: 'Day 4', titleEn: '', meals: [], photoId: null });
    expect(new Set(added.map((day) => day.key)).size).toBe(4);

    expect(removeDay(days, 1).map((day) => day.titleEn)).toEqual(['Title 1', 'Title 3']);
  });

  it('adds an empty inclusion of the requested kind', () => {
    const items = addInclusion([], 'excluded');
    expect(items).toMatchObject([{ kind: 'excluded', textEn: '', textMn: '' }]);
  });
});

describe('field errors', () => {
  it('builds DOM ids from dotted paths', () => {
    expect(fieldDomId('itinerary.2.titleEn')).toBe('f-itinerary-2-titleEn');
  });

  it('finds the error that is highest on the page', () => {
    expect(firstErrorPath(undefined)).toBeUndefined();
    expect(firstErrorPath({})).toBeUndefined();
    expect(
      firstErrorPath({
        'itinerary.2.titleEn': 'x',
        'itinerary.10.titleEn': 'x',
        'itinerary.1.descriptionEn': 'x',
        'inclusions.0.textEn': 'x',
        typeEn: 'x',
      }),
    ).toBe('typeEn');
    expect(
      firstErrorPath({ 'itinerary.10.titleEn': 'x', 'itinerary.2.titleEn': 'x', 'itinerary.2.descriptionEn': 'x' }),
    ).toBe('itinerary.2.descriptionEn');
  });

  it('labels the NOT_PUBLISHABLE fields in page order', () => {
    const items = publishChecklist({
      'itinerary.1.titleEn': 'Required before publishing',
      photos: 'Add at least one photo',
      nameEn: 'Required before publishing',
      seasons: 'Pick at least one season',
      'photos.0.altEn': 'Required before publishing',
      'itinerary.0.descriptionEn': 'Required before publishing',
    });

    expect(items.map((item) => item.label)).toEqual([
      'English name',
      'At least one season',
      'At least one photo',
      'Photo 1 alt text',
      'Day 1 English description',
      'Day 2 English title',
    ]);
  });

  it('lists the elements to scroll to: the input, its language wrapper, then the section', () => {
    expect(fieldTargetIds('nameMn')).toEqual(['f-nameMn', 'w-name', 'section-basics']);
    expect(fieldTargetIds('itinerary.1.titleEn')).toEqual([
      'f-itinerary-1-titleEn',
      'w-itinerary-1-title',
      'section-itinerary',
    ]);
    expect(fieldTargetIds('photos.0.altEn')[2]).toBe('section-photos');
    expect(fieldTargetIds('inclusions.3.textEn')[2]).toBe('section-inclusions');
  });

  it('drops an error once its field is edited, and keeps the others', () => {
    const before = toDraft(makeTour());
    const errors = { nameEn: 'Required', 'itinerary.1.titleEn': 'Required', priceFromCents: 'Bad price' };

    const edited = { ...before, nameEn: 'New name' };
    expect(pruneErrors(errors, before, edited)).toEqual({
      'itinerary.1.titleEn': 'Required',
      priceFromCents: 'Bad price',
    });

    const dayEdited = {
      ...before,
      itinerary: before.itinerary.map((day, index) => (index === 1 ? { ...day, titleEn: 'x' } : day)),
    };
    expect(Object.keys(pruneErrors(errors, before, dayEdited))).toEqual(['nameEn', 'priceFromCents']);

    expect(Object.keys(pruneErrors(errors, before, { ...before, price: '10' }))).toEqual([
      'nameEn',
      'itinerary.1.titleEn',
    ]);
  });

  it('drops itinerary errors when days are reordered, added or removed', () => {
    const before = toDraft(makeTour());
    const errors = { 'itinerary.0.titleEn': 'Required', nameEn: 'Required' };

    expect(pruneErrors(errors, before, { ...before, itinerary: moveDay(before.itinerary, 0, 1) })).toEqual({
      nameEn: 'Required',
    });
    expect(pruneErrors(errors, before, { ...before, itinerary: addDay(before.itinerary) })).toEqual({
      nameEn: 'Required',
    });
    expect(pruneErrors(errors, before, { ...before })).toEqual(errors);
  });
});

describe('completeness and preview', () => {
  it('computes the share of filled fields per language like the server', () => {
    // EN: name, type, timing, intro + 3 titles + 3 descriptions = 10, all filled. MN: only 'Гарчиг 1'.
    expect(draftCompleteness(toDraft(makeTour()))).toEqual({ en: 100, mn: 10 });
  });

  it('shows English where Mongolian is missing', () => {
    const draft = toDraft(makeTour());
    const tour = makeTour();
    const mn = previewModel(draft, 'mn', tour);
    expect(mn.title).toBe('Gobi');
    expect(mn.itinerary.map((day) => day.title)).toEqual(['Гарчиг 1', 'Title 2', 'Title 3']);

    draft.nameMn = 'Говь';
    expect(previewModel(draft, 'mn', tour).title).toBe('Говь');
    expect(previewModel(draft, 'en', tour).title).toBe('Gobi');
  });

  it('prices from the draft, else from the cheapest upcoming departure, else nothing', () => {
    const draft = toDraft(makeTour({ priceFromCents: null }));
    const departure = (priceCents: number, startDate: string) => ({
      id: startDate,
      startDate,
      capacity: 8,
      seatsTaken: 0,
      seatsLeft: 8,
      priceCents,
      noteEn: null,
      noteMn: null,
    });
    const tour = makeTour({
      departures: [departure(100_000, '2000-01-01'), departure(300_000, '2999-01-01'), departure(250_000, '2999-02-01')],
    });

    expect(previewModel(draft, 'en', tour).priceCents).toBe(250_000);
    expect(previewModel(draft, 'en', makeTour()).priceCents).toBeNull();
    draft.price = '99';
    expect(previewModel(draft, 'en', tour).priceCents).toBe(9_900);
  });
});

describe('departure form', () => {
  const form = { startDate: '2027-06-01', capacity: '8', price: '2,350.50', noteEn: ' Full moon ', noteMn: '' };

  it('turns a valid form into the API input', () => {
    expect(parseDepartureForm(form)).toEqual({
      input: { startDate: '2027-06-01', capacity: 8, priceCents: 235_050, noteEn: 'Full moon', noteMn: null },
    });
  });

  it('names every problem with the server field names', () => {
    const result = parseDepartureForm({ ...form, startDate: '', capacity: '0', price: '' });
    expect(result.input).toBeUndefined();
    expect(Object.keys(result.errors ?? {}).sort()).toEqual(['capacity', 'priceCents', 'startDate']);
    expect(parseDepartureForm({ ...form, startDate: '2027-13-45' }).errors).toHaveProperty('startDate');
  });

  it('round-trips a departure through the form and sorts soonest first', () => {
    const departure = {
      id: 'b',
      startDate: '2027-06-01',
      capacity: 8,
      seatsTaken: 2,
      seatsLeft: 6,
      priceCents: 235_050,
      noteEn: null,
      noteMn: 'Тэмдэглэл',
    };
    expect(departureToForm(departure)).toEqual({
      startDate: '2027-06-01',
      capacity: '8',
      price: '2350.50',
      noteEn: '',
      noteMn: 'Тэмдэглэл',
    });
    expect(departureToForm()).toMatchObject({ startDate: '', capacity: '' });
    expect(sortDepartures([departure, { ...departure, id: 'a', startDate: '2027-01-01' }]).map((d) => d.id)).toEqual([
      'a',
      'b',
    ]);
  });
});

describe('API calls', () => {
  beforeEach(() => {
    vi.mocked(api).mockReset();
    vi.mocked(api).mockResolvedValue(undefined);
  });

  it('loads, saves and publishes through the tour endpoints', async () => {
    const payload = draftToPayload(toDraft(makeTour()), 'ts');
    await getTour(tourId);
    await saveTour(tourId, payload);
    await publishTour(tourId);
    await unpublishTour(tourId);

    expect(vi.mocked(api).mock.calls).toEqual([
      [`/api/admin/tours/${tourId}`],
      [`/api/admin/tours/${tourId}`, { method: 'PUT', body: payload }],
      [`/api/admin/tours/${tourId}/publish`, { method: 'POST' }],
      [`/api/admin/tours/${tourId}/unpublish`, { method: 'POST' }],
    ]);
  });

  it('calls the departure endpoints directly', async () => {
    const input = { startDate: '2027-06-01', capacity: 8, priceCents: 100, noteEn: null, noteMn: null };
    await createDeparture(tourId, input);
    await updateDeparture('d1', { capacity: 10 });
    await deleteDeparture('d1');

    expect(vi.mocked(api).mock.calls).toEqual([
      [`/api/admin/tours/${tourId}/departures`, { body: input }],
      ['/api/admin/departures/d1', { method: 'PATCH', body: { capacity: 10 } }],
      ['/api/admin/departures/d1', { method: 'DELETE' }],
    ]);
  });
});
