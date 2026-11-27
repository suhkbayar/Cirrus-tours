import { ArrowLeft, ArrowRight, ArrowUpRight, CalendarDays, Check, ChevronDown, Clipboard, Download, Heart, MapPin, Maximize2, MessageCircle, Minus, Plane, Plus, ShoppingBag, Timer, Users, X } from 'lucide-react';
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { DayPicker, type DateRange } from 'react-day-picker';
import 'react-day-picker/style.css';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { formatPrice, gear, recommendGear, seasonOf, type GearItem, type SeasonId } from './gear';
import { PhotoImage } from './Site';
import { Page } from './TravelPages';
import { photos, regions, tours } from './travel';

const interestOptions = [
  'Horse riding', 'Ger stays', 'Nomad families', 'Wildlife', 'Photography',
  'Hiking', 'Naadam & festivals', 'Local food', 'Comfort stays', 'Family-friendly',
];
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

function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (value: number) => void }) {
  return (
    <div className="stepper" role="group" aria-label={label}>
      <span className="stepper-label">{label}</span>
      <div className="stepper-controls">
        <button type="button" aria-label={'Fewer ' + label.toLowerCase()} disabled={value <= min} onClick={() => onChange(value - 1)}><Minus size={18} aria-hidden="true" /></button>
        <output aria-live="polite">{value}</output>
        <button type="button" aria-label={'More ' + label.toLowerCase()} disabled={value >= max} onClick={() => onChange(value + 1)}><Plus size={18} aria-hidden="true" /></button>
      </div>
    </div>
  );
}

const steps = [
  { id: 'details', label: 'Trip details' },
  { id: 'gear', label: 'Travel gear' },
  { id: 'brief', label: 'Trip brief' },
] as const;
type StepId = (typeof steps)[number]['id'];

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

function GearQuantity({ label, value, onChange, autoFocus }: { label: string; value: number; onChange: (value: number) => void; autoFocus: boolean }) {
  if (value === 0) {
    return (
      <button type="button" className="button button--outline gear-add" autoFocus={autoFocus} onClick={() => onChange(1)} aria-label={'Add ' + label}>
        <Plus size={16} aria-hidden="true" /> Add
      </button>
    );
  }

  return (
    <div className="stepper-controls gear-quantity" role="group" aria-label={'Quantity of ' + label}>
      <button type="button" aria-label={value === 1 ? 'Remove ' + label : 'One fewer'} onClick={() => onChange(value - 1)}><Minus size={16} aria-hidden="true" /></button>
      <output aria-live="polite">{value}</output>
      <button type="button" aria-label="One more" autoFocus={autoFocus} disabled={value >= 20} onClick={() => onChange(value + 1)}><Plus size={16} aria-hidden="true" /></button>
    </div>
  );
}

const gearPhoto = (id: string) => `${import.meta.env.BASE_URL}gear/${id}.webp`;

function GearPreview({ item, opener, quantity, autoFocus, onQuantityChange, onClose }: {
  item: GearItem;
  opener: HTMLButtonElement;
  quantity: number;
  autoFocus: boolean;
  onQuantityChange: (quantity: number) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    closeButton.current?.focus({ preventScroll: true });

    return () => {
      element.close();
      if (opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, [opener]);

  return (
    <dialog
      ref={dialog}
      className="gear-preview"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <button ref={closeButton} type="button" className="gear-preview-close" aria-label="Close item preview" onClick={onClose}>
        <X size={21} aria-hidden="true" />
      </button>
      <div className="gear-preview-panel">
        <img className="gear-photo" src={gearPhoto(item.id)} alt={item.name} width={480} height={480} decoding="async" />
        <div className="gear-preview-copy">
          {item.merch && <span className="gear-badge">Cirrus merch</span>}
          <h2 id={titleId}>{item.name}</h2>
          <p id={descriptionId}>{item.why}</p>
          <div className="gear-preview-actions">
            <strong>{formatPrice(item.priceCents)}</strong>
            <GearQuantity label={item.name} value={quantity} onChange={onQuantityChange} autoFocus={autoFocus} />
          </div>
        </div>
      </div>
    </dialog>
  );
}

function GearGrid({ items, cart, onQuantityChange }: {
  items: GearItem[];
  cart: Record<string, number>;
  onQuantityChange: (id: string, quantity: number) => void;
}) {
  const [preview, setPreview] = useState<{ item: GearItem; opener: HTMLButtonElement } | null>(null);
  // Add and Remove replace the active button, so focus follows the replacement.
  const [focusId, setFocusId] = useState('');

  function changeQuantity(id: string, quantity: number) {
    if (!cart[id] || quantity === 0) setFocusId(id);
    onQuantityChange(id, quantity);
  }

  return (
    <>
      <ul className="gear-grid">
        {items.map((item) => {
          const quantity = cart[item.id] ?? 0;
          return (
            <li key={item.id} className="gear-card" data-added={quantity > 0}>
              <button
                type="button"
                className="gear-photo-button"
                aria-label={'View ' + item.name}
                aria-haspopup="dialog"
                onClick={(event) => setPreview({ item, opener: event.currentTarget })}
              >
                <img className="gear-photo" src={gearPhoto(item.id)} alt="" width={480} height={480} loading="lazy" decoding="async" />
                <span className="gear-photo-zoom" aria-hidden="true"><Maximize2 size={13} /></span>
              </button>
              <div className="gear-card-copy">
                <h3>{item.name}</h3>
                <p>{item.why}</p>
                {item.merch && <span className="gear-badge">Cirrus merch</span>}
              </div>
              <div className="gear-card-foot">
                <strong>{formatPrice(item.priceCents)}</strong>
                <GearQuantity label={item.name} value={quantity} onChange={(value) => changeQuantity(item.id, value)} autoFocus={!preview && focusId === item.id} />
              </div>
            </li>
          );
        })}
      </ul>
      {preview && (
        <GearPreview
          item={preview.item}
          opener={preview.opener}
          quantity={cart[preview.item.id] ?? 0}
          autoFocus={focusId === preview.item.id}
          onQuantityChange={(value) => changeQuantity(preview.item.id, value)}
          onClose={() => setPreview(null)}
        />
      )}
    </>
  );
}

export function PlannerPage() {
  const [query] = useSearchParams();
  return <Planner key={query.toString()} query={query} />;
}

function Planner({ query }: { query: URLSearchParams }) {
  const [direction, setDirection] = useState<'inbound' | 'outbound'>(query.get('direction') === 'outbound' ? 'outbound' : 'inbound');
  const [tourId, setTourId] = useState(() => tours.find((tour) => tour.id === query.get('tour'))?.id ?? '');
  const [destination, setDestination] = useState('');
  const [range, setRange] = useState<DateRange | undefined>();
  const [flexible, setFlexible] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
  const [interests, setInterests] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [dateError, setDateError] = useState(false);
  const [cart, setCart] = useState<Record<string, number>>({});
  /** Set once the details form is valid, so a reload on a later step falls back to the form. */
  const [detailsDone, setDetailsDone] = useState(false);
  const [status, setStatus] = useState('');
  const location = useLocation();
  const navigate = useNavigate();
  const requestedStep: StepId = (location.state as { step?: StepId } | null)?.step ?? 'details';
  const step: StepId = detailsDone ? requestedStep : 'details';
  const [twoMonths, datePanel] = useFitsTwoMonths();
  const calendarId = useId();
  const gift = query.get('gift') === 'yes';
  const email = import.meta.env.VITE_INQUIRY_EMAIL?.trim();
  const tour = direction === 'inbound' ? tours.find((entry) => entry.id === tourId) : undefined;
  const region = regions.find((entry) => entry.id === tour?.region);
  const heroPhoto = tour?.photo ?? photos.sunset;
  const today = startOfToday();
  const travellers = `${adults} ${adults === 1 ? 'adult' : 'adults'}` + (children > 0 ? `, ${children} ${children === 1 ? 'child' : 'children'}` : '');
  const journeyName = direction === 'outbound' ? destination.trim() || null : tour?.name ?? 'Custom itinerary';
  const datesText = range?.from ? describeDates(range) + (flexible ? ' · flexible' : '') : flexible ? 'Flexible' : null;
  const tripSeasons: SeasonId[] = range?.from ? [seasonOf(range.from)] : tour?.seasons ?? [];
  const suggestions = recommendGear({ region: tour?.region, seasons: tripSeasons, interests });
  const cartItems = gear.filter((item) => cart[item.id] > 0).map((item) => ({ item, quantity: cart[item.id] }));
  const cartCount = cartItems.reduce((sum, { quantity }) => sum + quantity, 0);
  const cartTotalCents = cartItems.reduce((sum, { item, quantity }) => sum + item.priceCents * quantity, 0);
  const gearText = cartItems.map(({ item, quantity }) => `${quantity} × ${item.name}`).join(', ');
  const panel = useRef<HTMLElement>(null);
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

  /** Steps are history entries on the same URL, so the browser's Back button walks back through them. */
  function goTo(next: StepId) {
    setStatus(next === 'brief' ? 'Your trip brief is ready.' : '');
    navigate(location.pathname + location.search, { state: { step: next } });
  }

  function setQuantity(id: string, quantity: number) {
    setCart((current) => {
      const next = { ...current };
      if (quantity > 0) next[id] = quantity;
      else delete next[id];
      return next;
    });
  }

  function selectRange(next: DateRange | undefined) {
    setRange(next);
    setDateError(false);
   
    // Close once a full range is picked; a first tap only sets the start date.
    if (next?.from && next.to && next.to.getTime() !== next.from.getTime()) setCalendarOpen(false);
  }

  function toggleInterest(interest: string) {
    setInterests((current) => current.includes(interest) ? current.filter((entry) => entry !== interest) : [...current, interest]);
   
  }

  function submitDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!flexible && !range?.from) {
      setDateError(true);
      setCalendarOpen(true);
      return;
    }
    setDetailsDone(true);
    goTo('gear');
  }

  const draft = [
      'Cirrus Tours — ' + (gift ? 'gift journey brief' : 'travel brief'),
      'Trip: ' + (direction === 'inbound' ? 'Explore Mongolia' : 'Outbound from Mongolia'),
      direction === 'inbound' && 'Itinerary: ' + (tour?.name ?? 'Custom itinerary'),
      direction === 'outbound' && 'Destination: ' + destination.trim(),
      'Travel dates: ' + (range?.from ? describeDates(range) + (flexible ? ' (flexible)' : '') : 'Flexible'),
      'Travellers: ' + travellers,
      interests.length > 0 && 'Interests: ' + interests.join(', '),
    notes.trim() && 'Notes: ' + notes.trim(),
    'Travel gear: ' + (cartItems.length > 0 ? `${gearText} (${formatPrice(cartTotalCents)})` : 'None'),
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

  return (
    <Page title={gift ? 'Plan a gift journey' : 'Plan a trip'}>
      <section className="detail-hero planner-hero">
        {/* Keyed so a newly chosen journey's photo fades in. */}
        <PhotoImage key={heroPhoto.file} photo={heroPhoto} eager />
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
                <button key={value} type="button" aria-pressed={direction === value} onClick={() => { setDirection(value); }}>{label}</button>
              ))}
            </div>
            {direction === 'outbound' ? (
              <label>Destination
                <input type="text" value={destination} onChange={(event) => { setDestination(event.target.value); }} placeholder="Country or city" required maxLength={100} autoComplete="off" />
              </label>
            ) : (
              <label>Itinerary
                <span className="select-wrap">
                  <select value={tourId} onChange={(event) => { setTourId(event.target.value); }}>
                    <option value="">Build a custom itinerary</option>
                    {tours.map((entry) => <option key={entry.id} value={entry.id}>{entry.name} · {entry.days} days</option>)}
                  </select>
                  <ChevronDown size={18} aria-hidden="true" />
                </span>
              </label>
            )}
          </fieldset>

          <fieldset className="planner-field">
            <legend>When?</legend>
            <button
              type="button"
              className={'date-trigger' + (dateError ? ' date-trigger--error' : '')}
              aria-expanded={calendarOpen}
              aria-controls={calendarId}
              aria-describedby={dateError ? calendarId + '-error' : undefined}
              onClick={() => setCalendarOpen(!calendarOpen)}
            >
              <CalendarDays size={19} aria-hidden="true" />
              <span>{range?.from ? describeDates(range) : 'Choose your travel dates'}</span>
              <ChevronDown size={18} aria-hidden="true" className="date-trigger-chevron" />
            </button>
            {dateError && <p className="field-error" id={calendarId + '-error'}>Pick your dates, or tick “My dates are flexible”.</p>}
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
              <input type="checkbox" checked={flexible} onChange={(event) => { setFlexible(event.target.checked); setDateError(false); }} />
              <span className="check-box" aria-hidden="true"><Check size={14} /></span>
              My dates are flexible
            </label>
          </fieldset>

          <fieldset className="planner-field">
            <legend>Who’s travelling?</legend>
            <div className="stepper-row">
              <Stepper label="Adults" value={adults} min={1} max={50} onChange={(value) => { setAdults(value); }} />
              <Stepper label="Children" value={children} min={0} max={20} onChange={(value) => { setChildren(value); }} />
            </div>
          </fieldset>

          <fieldset className="planner-field">
            <legend>What would you love to do? <span className="optional">Optional</span></legend>
            <div className="chip-list">
              {interestOptions.map((interest) => (
                <button key={interest} type="button" className="chip" aria-pressed={interests.includes(interest)} onClick={() => toggleInterest(interest)}>
                  {interests.includes(interest) && <Check size={15} aria-hidden="true" />} {interest}
                </button>
              ))}
            </div>
            <label className="visually-hidden" htmlFor="planner-notes">Anything else</label>
            <textarea id="planner-notes" value={notes} onChange={(event) => { setNotes(event.target.value); }} placeholder="Anything else we should know? (optional)" rows={3} maxLength={2000} />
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
            <GearGrid items={suggestions} cart={cart} onQuantityChange={setQuantity} />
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
                <li><span>2</span>Add any travel gear you’d like, then send us your trip brief.</li>
                <li><span>3</span>We shape the route, stays and pace with you.</li>
              </ol>
            </section>
          )}
        </aside>
        {step === 'brief' && (
          <section ref={panel} className="brief-panel planner-panel" aria-labelledby="brief-heading">
            <Progress step={step} />
            <div>
              <h2 id="brief-heading" tabIndex={-1}>Your trip brief</h2>
              <p role="status">{status}</p>
            </div>
            <textarea aria-label="Travel brief" value={draft} readOnly rows={9} />
            <div className="brief-actions">
              <button type="button" className="button button--blue" onClick={downloadDraft}><Download size={18} aria-hidden="true" /> Download brief</button>
              <button type="button" className="button button--outline" onClick={copyDraft}><Clipboard size={18} aria-hidden="true" /> Copy brief</button>
              {email && <a className="button button--outline" href={'mailto:' + email + '?subject=' + encodeURIComponent('Cirrus Tours trip enquiry') + '&body=' + encodeURIComponent(draft)}>Open email draft <ArrowUpRight size={17} aria-hidden="true" /></a>}
            </div>
            <div className="brief-back">
              <button type="button" className="text-link" onClick={() => navigate(-1)}><ArrowLeft size={16} aria-hidden="true" /> Back to travel gear</button>
            </div>
          </section>
        )}
      </div>
    </Page>
  );
}
