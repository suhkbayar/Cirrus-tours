import { DIETARY_OPTIONS, INTERESTS } from '@cirrus/db/types';
import { ArrowLeft, ArrowRight, ArrowUpRight, CalendarDays, Check, ChevronDown, Clipboard, Download, Heart, LoaderCircle, MapPin, MessageCircle, Minus, Plane, Plus, ShoppingBag, Timer, Users, Utensils, X } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { DayPicker, type DateRange } from 'react-day-picker';
import 'react-day-picker/style.css';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { GearGrid } from './components/GearGrid';
import { useCatalog } from './catalog';
import { createBooking, type BookingConfirmation, type BookingRequest } from './api/bookings';
import { ApiError } from './api/client';
import { formatPrice, recommendGear, seasonOf, type SeasonId } from './gear';
import { setGearQuantity, summarizeCart, useGearCart, type GearCart } from './gear-cart';
import { marketplaceEnabled } from './features';
import { departureDateRange, formatDepartureDate } from './lib/departures';
import { buildPlannerBooking } from './lib/planner-booking';
import { useSiteSettings } from './lib/site-settings';
import { PhotoImage } from './Site';
import { Page } from './TravelPages';
import { photos, regions } from './travel';

const interestOptions = INTERESTS;
const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const dayMs = 24 * 60 * 60 * 1000;

function startOfToday() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return today;
}

const addDays = (date: Date, days: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
const tripDays = (range: DateRange) => range.from && range.to ? Math.round((range.to.getTime() - range.from.getTime()) / dayMs) + 1 : 1;

function describeDates(range: DateRange | undefined) {
  if (!range?.from) return '';
  if (!range.to || range.to.getTime() === range.from.getTime()) return dateFormat.format(range.from);
  const days = tripDays(range);
  return `${dateFormat.format(range.from)} – ${dateFormat.format(range.to)} (${days} days)`;
}

/** Two months side by side only when the calendar panel itself has room (the form is half-width on desktop). */
function useFitsTwoMonths() {
  const [fits, setFits] = useState(false);
  const observer = useRef<ResizeObserver>(null);
  const ref = useCallback((element: HTMLElement | null) => {
    observer.current?.disconnect();
    if (!element) return;
    observer.current = new ResizeObserver(([entry]) => setFits(entry.contentRect.width >= 660));
    observer.current.observe(element);
  }, []);
  return [fits, ref] as const;
}

function Stepper({ id, label, value, min, max, onChange }: { id?: string; label: string; value: number; min: number; max: number; onChange: (value: number) => void }) {
  return (
    <div className="stepper" id={id} role="group" aria-label={label}>
      <span className="stepper-label">{label}</span>
      <div className="stepper-controls">
        <button type="button" aria-label={'Fewer ' + label.toLowerCase()} disabled={value <= min} onClick={() => onChange(value - 1)}><Minus size={18} aria-hidden="true" /></button>
        <output aria-live="polite">{value}</output>
        <button type="button" aria-label={'More ' + label.toLowerCase()} disabled={value >= max} onClick={() => onChange(value + 1)}><Plus size={18} aria-hidden="true" /></button>
      </div>
    </div>
  );
}

const allSteps = [
  { id: 'details', label: 'Trip details' },
  { id: 'gear', label: 'Travel gear' },
  { id: 'brief', label: 'Trip brief' },
] as const;
type StepId = (typeof allSteps)[number]['id'];
/** The travel gear step sells marketplace items, so it is left out while the marketplace is hidden. */
const steps = allSteps.filter((entry) => marketplaceEnabled || entry.id !== 'gear');
const noGear: GearCart = {};
type PreferredChannel = BookingRequest['preferredChannel'];
type BookingFieldErrors = Record<string, string>;

const channelOptions: { id: PreferredChannel; label: string }[] = [
  { id: 'email', label: 'Email' },
  { id: 'whatsapp', label: 'WhatsApp' },
  { id: 'phone', label: 'Phone' },
];

const channelLabel = (channel: PreferredChannel) => channel === 'email' ? 'email' : channel === 'whatsapp' ? 'WhatsApp' : 'phone';

/** Server paths in the order a keyboard user meets them in the planner. */
const bookingFieldOrder = [
  'direction', 'tourSlug', 'destination', 'departureId', 'dateFrom', 'dateTo', 'adults', 'children', 'interests', 'notes',
  'dietary', 'dietaryOther',
  'gear', 'contact.name', 'contact.email', 'contact.phone', 'preferredChannel',
];

function baseBookingPath(path: string) {
  if (path.startsWith('interests.')) return 'interests';
  if (path.startsWith('gear.')) return 'gear';
  if (path.startsWith('dietary.')) return 'dietary';
  return path;
}

function firstInvalidBookingPath(fields: BookingFieldErrors) {
  return Object.keys(fields).sort((a, b) => {
    const aIndex = bookingFieldOrder.indexOf(baseBookingPath(a));
    const bIndex = bookingFieldOrder.indexOf(baseBookingPath(b));
    return (aIndex < 0 ? bookingFieldOrder.length : aIndex) - (bIndex < 0 ? bookingFieldOrder.length : bIndex);
  })[0];
}

function stepForBookingPath(path: string): StepId {
  if (path.startsWith('contact.') || path === 'preferredChannel') return 'brief';
  if (path.startsWith('gear')) return 'gear';
  return 'details';
}

function Progress({ step }: { step: StepId }) {
  const current = steps.findIndex((entry) => entry.id === step);
  return (
    <ol className="planner-progress" aria-label="Planner steps">
      {steps.map((entry, index) => (
        <li key={entry.id} aria-current={index === current ? 'step' : undefined} data-done={index < current}>
          <span>{index < current ? <Check size={14} aria-hidden="true" /> : index + 1}</span>{entry.label}
        </li>
      ))}
    </ol>
  );
}

export function PlannerPage() {
  const [query] = useSearchParams();
  return <Planner key={query.toString()} query={query} />;
}

function Planner({ query }: { query: URLSearchParams }) {
  const { tours, gear } = useCatalog();
  const initialTour = tours.find((tour) => tour.id === query.get('tour'));
  const initialDeparture = initialTour?.departures.find((departure) => departure.id === query.get('departure'));
  const [direction, setDirection] = useState<'inbound' | 'outbound'>(query.get('direction') === 'outbound' ? 'outbound' : 'inbound');
  const [tourId, setTourId] = useState(() => initialTour?.id ?? '');
  const [destination, setDestination] = useState('');
  const [range, setRange] = useState<DateRange | undefined>(() => initialDeparture && initialTour
    ? departureDateRange(initialDeparture.startDate, initialTour.days)
    : undefined);
  const [departureId, setDepartureId] = useState(() => initialDeparture?.id ?? '');
  const [flexible, setFlexible] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
  const [interests, setInterests] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [dietary, setDietary] = useState<string[]>([]);
  const [dietaryOther, setDietaryOther] = useState('');
  const [dietaryError, setDietaryError] = useState('');
  const [dateError, setDateError] = useState(false);
  const storedCart = useGearCart();
  // A cart left in this tab from before the marketplace was hidden must not be sent with the request.
  const cart = marketplaceEnabled ? storedCart : noGear;
  /** Set once the details form is valid, so a reload on a later step falls back to the form. */
  const [detailsDone, setDetailsDone] = useState(false);
  const [status, setStatus] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [preferredChannel, setPreferredChannel] = useState<PreferredChannel>('email');
  const [bookingErrors, setBookingErrors] = useState<BookingFieldErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState<BookingConfirmation>();
  const [pendingFocusPath, setPendingFocusPath] = useState('');
  const location = useLocation();
  const navigate = useNavigate();
  const stateStep: StepId = (location.state as { step?: StepId } | null)?.step ?? 'details';
  const requestedStep: StepId = stateStep === 'gear' && !marketplaceEnabled ? 'brief' : stateStep;
  const step: StepId = detailsDone ? requestedStep : 'details';
  const [twoMonths, datePanel] = useFitsTwoMonths();
  const calendarId = useId();
  const gift = query.get('gift') === 'yes';
  const { inquiryEmail: email } = useSiteSettings();
  const tour = direction === 'inbound' ? tours.find((entry) => entry.id === tourId) : undefined;
  const departure = tour?.departures.find((entry) => entry.id === departureId);
  const region = regions.find((entry) => entry.id === tour?.region);
  const heroPhoto = tour?.photo ?? photos.sunset;
  const today = startOfToday();
  const travellers = `${adults} ${adults === 1 ? 'adult' : 'adults'}` + (children > 0 ? `, ${children} ${children === 1 ? 'child' : 'children'}` : '');
  const journeyName = direction === 'outbound' ? destination.trim() || null : tour?.name ?? 'Custom itinerary';
  const dietaryText = [
    ...dietary.filter((option) => option !== 'Other'),
    ...(dietary.includes('Other') ? [dietaryOther.trim() ? 'Other: ' + dietaryOther.trim() : 'Other'] : []),
  ].join(', ');
  const datesText = range?.from ? describeDates(range) + (flexible ? ' · flexible' : '') : flexible ? 'Flexible' : null;
  const tripSeasons: SeasonId[] = range?.from ? [seasonOf(range.from)] : tour?.seasons ?? [];
  const suggestions = recommendGear(gear, { region: tour?.region, seasons: tripSeasons, interests });
  const { items: cartItems, count: cartCount, totalCents: cartTotalCents } = summarizeCart(cart, gear);
  const gearText = cartItems.map(({ item, quantity }) => `${quantity} × ${item.name}`).join(', ');
  const serverDietaryError = Object.entries(bookingErrors).find(([path]) => path === 'dietary' || path.startsWith('dietary.'))?.[1];
  const otherFieldError = bookingErrors.dietaryOther ?? (dietaryError && dietary.includes('Other') && !dietaryOther.trim() ? dietaryError : undefined);
  const dietaryFieldError = otherFieldError ?? serverDietaryError ?? (dietaryError || undefined);
  const serverDateError = bookingErrors.departureId ?? bookingErrors.dateFrom ?? bookingErrors.dateTo;
  const serverGearError = Object.entries(bookingErrors).find(([path]) => path === 'gear' || path.startsWith('gear.'))?.[1];
  const panel = useRef<HTMLElement>(null);
  const doneHeading = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  // Each step replaces the panel in place, so bring its top into view and move focus to its heading.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    panel.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    panel.current?.querySelector('h2')?.focus({ preventScroll: true });
  }, [step]);

  useEffect(() => {
    if (!pendingFocusPath) return;
    if (stepForBookingPath(pendingFocusPath) !== step) return;

    const field = baseBookingPath(pendingFocusPath);
    const idByField: Record<string, string> = {
      direction: 'planner-direction-inbound',
      tourSlug: 'planner-tour',
      destination: 'planner-destination',
      departureId: 'planner-dates',
      dateFrom: 'planner-dates',
      dateTo: 'planner-dates',
      adults: 'planner-adults',
      children: 'planner-children',
      interests: 'planner-interests',
      notes: 'planner-notes',
      dietary: 'planner-dietary',
      dietaryOther: 'planner-dietary-other',
      'contact.name': 'planner-contact-name',
      'contact.email': 'planner-contact-email',
      'contact.phone': 'planner-contact-phone',
      preferredChannel: 'planner-channel-email',
    };
    const container = idByField[field] ? document.getElementById(idByField[field]) : null;
    let target: HTMLElement | null = container;

    if (container && !container.matches('button, input, select, textarea')) {
      target = container.querySelector('input, select, textarea, button:not(:disabled)');
    }
    if (field === 'gear') {
      const index = Number(/^gear\.(\d+)/.exec(pendingFocusPath)?.[1]);
      const line = Number.isInteger(index) ? cartItems[index] : undefined;
      const buttons = panel.current?.querySelectorAll<HTMLButtonElement>('.gear-grid button') ?? [];
      target = line
        ? Array.from(buttons).find((button) => button.getAttribute('aria-label')?.includes(line.item.name)) ?? null
        : null;
    }

    (target ?? panel.current?.querySelector<HTMLElement>('h2'))?.focus({ preventScroll: true });
    setPendingFocusPath('');
  }, [cartItems, pendingFocusPath, step]);

  useEffect(() => {
    if (!confirmation) return;
    panel.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    doneHeading.current?.focus({ preventScroll: true });
  }, [confirmation]);

  /** Steps are history entries on the same URL, so the browser's Back button walks back through them. */
  function goTo(next: StepId) {
    setStatus(next === 'brief' ? 'Your trip brief is ready.' : '');
    if (next === 'brief') setBookingErrors({});
    navigate(location.pathname + location.search, { state: { step: next } });
  }

  function selectRange(next: DateRange | undefined) {
    setRange(next);
    setDepartureId('');
    setDateError(false);
    clearBookingError('departureId');
    clearBookingError('dateFrom');
    clearBookingError('dateTo');
   
    // Close once a full range is picked; a first tap only sets the start date.
    if (next?.from && next.to && next.to.getTime() !== next.from.getTime()) setCalendarOpen(false);
  }

  function toggleInterest(interest: string) {
    setInterests((current) => current.includes(interest) ? current.filter((entry) => entry !== interest) : [...current, interest]);
   
  }

  /** 'None' stands alone: picking it clears the rest, and picking anything else clears it. */
  function toggleDietary(option: string) {
    setDietaryError('');
    clearBookingError('dietary');
    setDietary((current) => {
      if (current.includes(option)) return current.filter((entry) => entry !== option);
      if (option === 'None') return ['None'];
      return [...current.filter((entry) => entry !== 'None'), option];
    });
  }

  function submitDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!flexible && !range?.from) {
      setDateError(true);
      setCalendarOpen(true);
      return;
    }
    if (dietary.length === 0) {
      setDietaryError('Choose your dietary needs, or None.');
      document.getElementById('planner-dietary')?.querySelector('button')?.focus();
      return;
    }
    if (dietary.includes('Other') && !dietaryOther.trim()) {
      setDietaryError('Tell us about your dietary needs or allergies.');
      document.getElementById('planner-dietary-other')?.focus();
      return;
    }
    setDetailsDone(true);
    goTo(marketplaceEnabled ? 'gear' : 'brief');
  }

  const draft = [
      'Cirrus Tours — ' + (gift ? 'gift journey brief' : 'travel brief'),
      'Trip: ' + (direction === 'inbound' ? 'Explore Mongolia' : 'Outbound from Mongolia'),
      direction === 'inbound' && 'Itinerary: ' + (tour?.name ?? 'Custom itinerary'),
      direction === 'outbound' && 'Destination: ' + destination.trim(),
      'Travel dates: ' + (range?.from ? describeDates(range) + (flexible ? ' (flexible)' : '') : 'Flexible'),
      'Travellers: ' + travellers,
      interests.length > 0 && 'Interests: ' + interests.join(', '),
    'Dietary needs / allergies: ' + (dietaryText || 'Not given'),
    notes.trim() && 'Notes: ' + notes.trim(),
    marketplaceEnabled && 'Travel gear: ' + (cartItems.length > 0 ? `${gearText} (${formatPrice(cartTotalCents)})` : 'None'),
  ].filter(Boolean).join('\n');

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

  function clearBookingError(path: string) {
    if (!bookingErrors[path]) return;
    setBookingErrors((current) => Object.fromEntries(Object.entries(current).filter(([field]) => field !== path)));
  }

  async function submitBooking(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || confirmation) return;

    // `website` is the hidden honeypot field; it is empty for a person. The shared request type has no such key.
    const website = String(new FormData(event.currentTarget).get('website') ?? '');

    setSubmitting(true);
    setBookingErrors({});
    setStatus('Sending your request…');

    try {
      const booking: BookingRequest & { website?: string } = {
        ...buildPlannerBooking({
          direction,
          tourSlug: tourId,
          departureId,
          destination,
          dateFrom: range?.from,
          dateTo: range?.to,
          datesFlexible: flexible,
          adults,
          children,
          interests,
          dietary,
          dietaryOther,
          notes,
          gift,
          contact: { name: contactName, email: contactEmail, phone: contactPhone },
          preferredChannel,
          gear: cartItems.map(({ item, quantity }) => ({ id: item.id, quantity })),
        }),
        website,
      };
      const result = await createBooking(booking);
      setSubmitting(false);
      setConfirmation(result);
      setStatus(`Request ${result.reference} sent. We'll reply by ${channelLabel(preferredChannel)} soon.`);
    } catch (error) {
      setSubmitting(false);
      if (error instanceof ApiError && error.status === 422 && (error.code === 'VALIDATION_FAILED' || error.code === 'BOOKING_INVALID')) {
        setBookingErrors(error.fields);
        setStatus('Please check the highlighted details and try again.');
        const firstPath = firstInvalidBookingPath(error.fields);
        if (firstPath) {
          setPendingFocusPath(firstPath);
          const invalidStep = stepForBookingPath(firstPath);
          if (invalidStep !== step) navigate(location.pathname + location.search, { state: { step: invalidStep } });
        }
        return;
      }
      setStatus("We couldn't send your request. Please check your connection and try again.");
    }
  }

  return (
    <Page title={gift ? 'Plan a gift journey' : 'Plan a trip'} photoHero>
      <section className="detail-hero planner-hero">
        {/* Keyed so a newly chosen journey's photo fades in. */}
        <PhotoImage key={heroPhoto.url} photo={heroPhoto} eager />
        <div className="shell detail-hero-copy planner-hero-copy">
          <div>
            <p className="eyebrow"><span className="diamond" /> {gift ? 'Gift a journey' : 'Trip planner'}</p>
            <h1>{gift ? 'Give them Mongolia.' : 'Make it your trip.'}</h1>
            <p>A few taps and your trip brief is ready to save and share.</p>
          </div>
          <div className="planner-journey" aria-live="polite">
            <span className="planner-journey-label">Your journey</span>
            {direction === 'outbound' ? (
              <>
                <strong>{destination.trim() || 'Anywhere in the world'}</strong>
                <span className="planner-journey-meta"><span><Plane size={15} aria-hidden="true" /> Outbound from Mongolia</span></span>
              </>
            ) : tour ? (
              <>
                <strong>{tour.name}</strong>
                <span className="planner-journey-meta">
                  <span><Timer size={15} aria-hidden="true" /> {tour.days} days</span>
                  <span><MapPin size={15} aria-hidden="true" /> {region?.name}</span>
                  <span><CalendarDays size={15} aria-hidden="true" /> {tour.timing}</span>
                </span>
              </>
            ) : (
              <>
                <strong>Custom itinerary</strong>
                <span className="planner-journey-meta"><span><MapPin size={15} aria-hidden="true" /> Anywhere in Mongolia</span></span>
              </>
            )}
            {range?.from && <span className="planner-journey-dates">{describeDates(range)}</span>}
          </div>
        </div>
      </section>
      <div className="shell planner-layout">
        {step === 'details' && (
        <form ref={(element) => { panel.current = element; }} className="planner-form planner-panel" onSubmit={submitDetails}>
          <Progress step={step} />
          <h2 className="visually-hidden" tabIndex={-1}>Trip details</h2>
          <fieldset className="planner-field">
            <legend>Where are you going?</legend>
            <div className="segmented">
              {([['inbound', 'Explore Mongolia'], ['outbound', 'Travel from Mongolia']] as const).map(([value, label]) => (
                <button id={`planner-direction-${value}`} key={value} type="button" aria-pressed={direction === value} onClick={() => { setDirection(value); clearBookingError('direction'); if (value === 'outbound') setDepartureId(''); }}>{label}</button>
              ))}
            </div>
            {direction === 'outbound' ? (
              <label>Destination
                <input
                  id="planner-destination"
                  type="text"
                  value={destination}
                  onChange={(event) => { setDestination(event.target.value); clearBookingError('destination'); }}
                  placeholder="Country or city"
                  required
                  maxLength={200}
                  autoComplete="off"
                  aria-invalid={bookingErrors.destination ? true : undefined}
                  aria-describedby={bookingErrors.destination ? 'planner-destination-error' : undefined}
                />
                {bookingErrors.destination && <span id="planner-destination-error" className="field-error">{bookingErrors.destination}</span>}
              </label>
            ) : (
              <label>Itinerary
                <span className="select-wrap">
                  <select
                    id="planner-tour"
                    value={tourId}
                    onChange={(event) => { setTourId(event.target.value); setDepartureId(''); clearBookingError('tourSlug'); clearBookingError('departureId'); }}
                    aria-invalid={bookingErrors.tourSlug ? true : undefined}
                    aria-describedby={bookingErrors.tourSlug ? 'planner-tour-error' : undefined}
                  >
                    <option value="">Build a custom itinerary</option>
                    {tours.map((entry) => <option key={entry.id} value={entry.id}>{entry.name} · {entry.days} days</option>)}
                  </select>
                  <ChevronDown size={18} aria-hidden="true" />
                </span>
                {bookingErrors.tourSlug && <span id="planner-tour-error" className="field-error">{bookingErrors.tourSlug}</span>}
              </label>
            )}
          </fieldset>

          <fieldset className="planner-field">
            <legend>When?</legend>
            <button
              id="planner-dates"
              type="button"
              className={'date-trigger' + (dateError || serverDateError ? ' date-trigger--error' : '')}
              aria-expanded={calendarOpen}
              aria-controls={calendarId}
              aria-invalid={serverDateError ? true : undefined}
              aria-describedby={dateError || serverDateError ? calendarId + '-error' : undefined}
              onClick={() => setCalendarOpen(!calendarOpen)}
            >
              <CalendarDays size={19} aria-hidden="true" />
              <span>{range?.from ? describeDates(range) : 'Choose your travel dates'}</span>
              <ChevronDown size={18} aria-hidden="true" className="date-trigger-chevron" />
            </button>
            {(dateError || serverDateError) && <p className="field-error" id={calendarId + '-error'}>{serverDateError ?? 'Pick your dates, or tick “My dates are flexible”.'}</p>}
            {departure && (
              <div className="chip-list">
                <button
                  type="button"
                  className="chip"
                  aria-label={`Remove departure on ${formatDepartureDate(departure.startDate)}`}
                  onClick={() => { setDepartureId(''); clearBookingError('departureId'); }}
                >
                  <CalendarDays size={16} aria-hidden="true" />
                  {formatDepartureDate(departure.startDate)} · {formatPrice(departure.priceCents)} per person
                  <X size={15} aria-hidden="true" />
                </button>
              </div>
            )}
            {calendarOpen && (
              <div ref={datePanel} className="date-panel" id={calendarId}>
                <DayPicker
                  mode="range"
                  selected={range}
                  onSelect={selectRange}
                  numberOfMonths={twoMonths ? 2 : 1}
                  disabled={{ before: today }}
                  startMonth={today}
                  defaultMonth={range?.from ?? today}
                  weekStartsOn={1}
                />
                <div className="date-panel-actions">
                  {tour && range?.from && (
                    <button type="button" className="chip" onClick={() => selectRange({ from: range.from, to: addDays(range.from!, tour.days - 1) })}>
                      Use the {tour.days}-day itinerary
                    </button>
                  )}
                  {range?.from && <button type="button" className="text-link" onClick={() => selectRange(undefined)}>Clear</button>}
                  <button type="button" className="button button--outline date-done" onClick={() => setCalendarOpen(false)}>Done</button>
                </div>
              </div>
            )}
            <label className="check">
              <input type="checkbox" checked={flexible} onChange={(event) => { setFlexible(event.target.checked); setDateError(false); clearBookingError('dateFrom'); clearBookingError('dateTo'); }} />
              <span className="check-box" aria-hidden="true"><Check size={14} /></span>
              My dates are flexible
            </label>
          </fieldset>

          <fieldset className="planner-field">
            <legend>Who’s travelling?</legend>
            <div className="stepper-row">
              <Stepper id="planner-adults" label="Adults" value={adults} min={1} max={50} onChange={(value) => { setAdults(value); }} />
              <Stepper id="planner-children" label="Children" value={children} min={0} max={50} onChange={(value) => { setChildren(value); }} />
            </div>
          </fieldset>

          <fieldset className="planner-field">
            <legend>What would you love to do? <span className="optional">Optional</span></legend>
            <div className="chip-list" id="planner-interests" aria-invalid={bookingErrors.interests ? true : undefined}>
              {interestOptions.map((interest) => (
                <button key={interest} type="button" className="chip" aria-pressed={interests.includes(interest)} onClick={() => toggleInterest(interest)}>
                  {interests.includes(interest) && <Check size={15} aria-hidden="true" />} {interest}
                </button>
              ))}
            </div>
            {bookingErrors.interests && <p className="field-error">{bookingErrors.interests}</p>}
            <label className="visually-hidden" htmlFor="planner-notes">Anything else</label>
            <textarea
              id="planner-notes"
              value={notes}
              onChange={(event) => { setNotes(event.target.value); clearBookingError('notes'); }}
              placeholder="Anything else we should know? (optional)"
              rows={3}
              maxLength={2000}
              aria-invalid={bookingErrors.notes ? true : undefined}
              aria-describedby={bookingErrors.notes ? 'planner-notes-error' : undefined}
            />
            {bookingErrors.notes && <p id="planner-notes-error" className="field-error">{bookingErrors.notes}</p>}
          </fieldset>

          <fieldset className="planner-field" aria-describedby={dietaryFieldError ? 'planner-dietary-error' : undefined}>
            <legend>Dietary preferences / allergies <span className="required">Required</span></legend>
            <div className="chip-list" id="planner-dietary" aria-invalid={dietaryFieldError && !otherFieldError ? true : undefined}>
              {DIETARY_OPTIONS.map((option) => (
                <button key={option} type="button" className="chip" aria-pressed={dietary.includes(option)} onClick={() => toggleDietary(option)}>
                  {dietary.includes(option) && <Check size={15} aria-hidden="true" />} {option}
                </button>
              ))}
            </div>
            {dietary.includes('Other') && (
              <>
                <label className="visually-hidden" htmlFor="planner-dietary-other">Your dietary needs or allergies</label>
                <input
                  id="planner-dietary-other"
                  type="text"
                  value={dietaryOther}
                  onChange={(event) => { setDietaryOther(event.target.value); setDietaryError(''); clearBookingError('dietaryOther'); }}
                  placeholder="Tell us about your diet or allergies"
                  maxLength={500}
                  autoComplete="off"
                  aria-invalid={otherFieldError ? true : undefined}
                  aria-describedby={otherFieldError ? 'planner-dietary-error' : undefined}
                />
              </>
            )}
            {dietaryFieldError && <p id="planner-dietary-error" className="field-error">{dietaryFieldError}</p>}
          </fieldset>

          <button className="button button--blue planner-submit" type="submit">Next step <ArrowRight size={18} aria-hidden="true" /></button>
        </form>
        )}

        {step === 'gear' && (
          <section ref={panel} className="gear-panel planner-panel" aria-labelledby="gear-heading">
            <Progress step={step} />
            <header className="gear-intro">
              <p className="gear-eyebrow"><ShoppingBag size={16} aria-hidden="true" /> Travel gear · optional</p>
              <h2 id="gear-heading" tabIndex={-1}>Pack right for {journeyName ?? 'your trip'}</h2>
              <p>
                {tour ? `Picked for ${region?.name ?? 'your route'}` : 'Picked for your trip'}
                {tripSeasons.length === 1 ? ` in ${tripSeasons[0]}` : ''}. Add anything you’d like and it will be waiting for you
                on day one, paid together with your trip. Nothing here is required — skip ahead whenever you’re ready.
              </p>
            </header>
            <GearGrid items={suggestions} cart={cart} onQuantityChange={setGearQuantity} />
            {serverGearError && <p className="field-error" role="alert">{serverGearError}</p>}
            <footer className="gear-footer">
              <p className="gear-total" aria-live="polite">
                {cartCount > 0
                  ? <><strong>{cartCount} {cartCount === 1 ? 'item' : 'items'}</strong> · {formatPrice(cartTotalCents)}</>
                  : 'Nothing added yet — that’s fine.'}
              </p>
              <div className="gear-actions">
                <button type="button" className="button button--outline" onClick={() => navigate(-1)}><ArrowLeft size={18} aria-hidden="true" /> Back</button>
                <button type="button" className="button button--blue planner-submit" onClick={() => goTo('brief')}>
                  {cartCount > 0 ? 'Next step' : 'Skip and continue'} <ArrowRight size={18} aria-hidden="true" />
                </button>
              </div>
            </footer>
          </section>
        )}
        <aside className="planner-side" aria-label="Your trip so far">
          <section className="planner-summary">
            <h2>Your trip so far</h2>
            <dl>
              <div><dt><MapPin size={17} aria-hidden="true" /> Journey</dt><dd data-empty={!journeyName}>{journeyName ?? 'Add a destination'}</dd></div>
              <div><dt><CalendarDays size={17} aria-hidden="true" /> Dates</dt><dd data-empty={!datesText}>{datesText ?? 'Not chosen yet'}</dd></div>
              <div><dt><Users size={17} aria-hidden="true" /> Travellers</dt><dd>{travellers}</dd></div>
              <div><dt><Heart size={17} aria-hidden="true" /> Interests</dt><dd data-empty={interests.length === 0}>{interests.length > 0 ? interests.join(', ') : 'None picked yet'}</dd></div>
              <div><dt><Utensils size={17} aria-hidden="true" /> Dietary</dt><dd data-empty={!dietaryText}>{dietaryText || 'Not chosen yet'}</dd></div>
              {cartCount > 0 && <div><dt><ShoppingBag size={17} aria-hidden="true" /> Travel gear</dt><dd>{gearText} · {formatPrice(cartTotalCents)}</dd></div>}
            </dl>
            <Link className="text-link" to="/chat"><MessageCircle size={17} aria-hidden="true" /> Questions? Chat with us</Link>
          </section>
          {tour ? (
            <section className="planner-route">
              <h2>Route at a glance</h2>
              <ol>
                {tour.itinerary.map((stop) => (
                  <li key={stop.days}><span>{stop.days}</span>{stop.title}</li>
                ))}
              </ol>
              <Link className="text-link" to={'/tours/' + tour.id}>View the full itinerary <ArrowUpRight size={16} aria-hidden="true" /></Link>
            </section>
          ) : (
            <section className="planner-route">
              <h2>How it works</h2>
              <ol className="planner-steps">
                <li><span>1</span>Tell us where, when and who’s coming.</li>
                <li><span>2</span>{marketplaceEnabled ? 'Add any travel gear you’d like, then send us your trip brief.' : 'Add your contact details and send us your trip brief.'}</li>
                <li><span>3</span>We shape the route, stays and pace with you.</li>
              </ol>
            </section>
          )}
        </aside>
        {step === 'brief' && (
          <form
            ref={(element) => { panel.current = element; }}
            className="brief-panel planner-panel planner-form"
            aria-labelledby="brief-heading"
            aria-busy={submitting}
            onSubmit={submitBooking}
          >
            <Progress step={step} />
            <div>
              <h2 id="brief-heading" tabIndex={-1} ref={doneHeading}>{confirmation ? 'Request sent' : 'Your trip brief'}</h2>
              <p role="status" aria-live="polite">{status}</p>
            </div>

            {!confirmation && (
              <fieldset className="planner-field" disabled={submitting}>
                <legend>{gift ? 'Your details (the gift giver)' : 'Your details'}</legend>
                <label htmlFor="planner-contact-name">Name
                  <input
                    id="planner-contact-name"
                    name="name"
                    autoComplete="name"
                    required
                    maxLength={120}
                    value={contactName}
                    aria-invalid={bookingErrors['contact.name'] ? true : undefined}
                    aria-describedby={bookingErrors['contact.name'] ? 'planner-contact-name-error' : undefined}
                    onChange={(event) => { setContactName(event.target.value); clearBookingError('contact.name'); }}
                  />
                </label>
                {bookingErrors['contact.name'] && <p id="planner-contact-name-error" className="field-error">{bookingErrors['contact.name']}</p>}

                <label htmlFor="planner-contact-email">Email
                  <input
                    id="planner-contact-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    maxLength={254}
                    value={contactEmail}
                    aria-invalid={bookingErrors['contact.email'] ? true : undefined}
                    aria-describedby={bookingErrors['contact.email'] ? 'planner-contact-email-error' : undefined}
                    onChange={(event) => { setContactEmail(event.target.value); clearBookingError('contact.email'); }}
                  />
                </label>
                {bookingErrors['contact.email'] && <p id="planner-contact-email-error" className="field-error">{bookingErrors['contact.email']}</p>}

                <label htmlFor="planner-contact-phone">Phone / WhatsApp <span className="optional">{preferredChannel === 'email' ? 'Optional' : 'Required'}</span>
                  <input
                    id="planner-contact-phone"
                    name="phone"
                    type="tel"
                    autoComplete="tel"
                    required={preferredChannel !== 'email'}
                    minLength={5}
                    maxLength={40}
                    pattern="[0-9 +()\-]+"
                    value={contactPhone}
                    aria-invalid={bookingErrors['contact.phone'] ? true : undefined}
                    aria-describedby={bookingErrors['contact.phone'] ? 'planner-contact-phone-error' : undefined}
                    onChange={(event) => { setContactPhone(event.target.value); clearBookingError('contact.phone'); }}
                  />
                </label>
                {bookingErrors['contact.phone'] && <p id="planner-contact-phone-error" className="field-error">{bookingErrors['contact.phone']}</p>}

                <fieldset className="planner-field">
                  <legend>Preferred contact</legend>
                  <div className="segmented" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
                    {channelOptions.map((option) => (
                      <button
                        id={`planner-channel-${option.id}`}
                        key={option.id}
                        type="button"
                        aria-pressed={preferredChannel === option.id}
                        onClick={() => { setPreferredChannel(option.id); clearBookingError('preferredChannel'); }}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                </fieldset>
              </fieldset>
            )}

            {/* Honeypot: hidden from people and from the tab order, but a bot that fills every input will fill it. */}
            {!confirmation && (
              <div className="visually-hidden" aria-hidden="true">
                <input name="website" type="text" tabIndex={-1} autoComplete="off" defaultValue="" />
              </div>
            )}

            <textarea aria-label="Travel brief" value={draft} readOnly rows={9} />

            {confirmation ? (
              <>
                <div>
                  <p><strong>{confirmation.reference}</strong></p>
                  <p>We'll reply by {channelLabel(preferredChannel)} soon.</p>
                </div>
                <div className="brief-actions">
                  <button type="button" className="button button--outline" onClick={downloadDraft}><Download size={18} aria-hidden="true" /> Download brief</button>
                </div>
              </>
            ) : (
              <>
                <div className="brief-actions">
                  <button type="submit" className="button button--blue" disabled={submitting}>
                    {submitting ? <><LoaderCircle size={18} aria-hidden="true" className="spin" /> Sending…</> : 'Send to Cirrus Tours'}
                  </button>
                  <button type="button" className="button button--outline" onClick={downloadDraft}><Download size={18} aria-hidden="true" /> Download brief</button>
                  <button type="button" className="button button--outline" onClick={copyDraft}><Clipboard size={18} aria-hidden="true" /> Copy brief</button>
                  {email && <a className="button button--outline" href={'mailto:' + email + '?subject=' + encodeURIComponent('Cirrus Tours trip enquiry') + '&body=' + encodeURIComponent(draft)}>Open email draft <ArrowUpRight size={17} aria-hidden="true" /></a>}
                </div>
                <div className="brief-back">
                  <button type="button" className="text-link" onClick={() => navigate(-1)}><ArrowLeft size={16} aria-hidden="true" /> {marketplaceEnabled ? 'Back to travel gear' : 'Back to trip details'}</button>
                </div>
              </>
            )}
          </form>
        )}
      </div>
    </Page>
  );
}
