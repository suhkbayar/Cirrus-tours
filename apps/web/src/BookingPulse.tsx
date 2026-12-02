import { X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { useCatalog } from './catalog';
import { nextPulseDelay, randomBooking, timeAgo, type BookingPulse } from './lib/booking-pulse';

const visibleMs = 6_500;
const dismissedKey = 'cirrus-booking-pulse-off';
const hiddenOn = ['/chat', '/marketplace/checkout'];
const enabled = import.meta.env.VITE_BOOKING_PULSE !== 'off';

/** DEMO: bottom-left "someone just booked" notices at random intervals. See lib/booking-pulse.ts. */
export default function BookingPulseToast() {
  const { tours } = useCatalog();
  const { pathname } = useLocation();
  const [booking, setBooking] = useState<BookingPulse | null>(null);
  const [visible, setVisible] = useState(false);
  const [dismissed, setDismissed] = useState(() => {
    try {
      return sessionStorage.getItem(dismissedKey) === '1';
    } catch {
      return false;
    }
  });
  const previous = useRef<BookingPulse | null>(null);
  const hidden = hiddenOn.includes(pathname);

  useEffect(() => {
    if (!enabled || dismissed || hidden || tours.length === 0) return;
    let timer: number;
    let first = true;
    const schedule = () => {
      timer = window.setTimeout(() => {
        if (document.hidden) return schedule();
        const next = randomBooking(tours, Math.random, previous.current);
        previous.current = next;
        setBooking(next);
        setVisible(true);
        timer = window.setTimeout(() => {
          setVisible(false);
          schedule();
        }, visibleMs);
      }, nextPulseDelay(first));
      first = false;
    };
    schedule();
    return () => {
      window.clearTimeout(timer);
      setVisible(false);
    };
  }, [tours, dismissed, hidden]);

  if (!enabled || dismissed || hidden || !booking) return null;

  const dismiss = () => {
    setVisible(false);
    setDismissed(true);
    try {
      sessionStorage.setItem(dismissedKey, '1');
    } catch {
      // Storage unavailable: stays off until reload.
    }
  };

  return (
    <div className="booking-pulse" data-visible={visible} role="status" aria-live="polite" aria-hidden={!visible}>
      <Link className="booking-pulse-body" to={'/tours/' + booking.tourId} tabIndex={visible ? 0 : -1}>
        {booking.photoUrl
          ? <img className="booking-pulse-photo" src={booking.photoUrl} alt="" loading="lazy" decoding="async" />
          : <span className="booking-pulse-photo" aria-hidden="true" />}
        <span className="booking-pulse-text">
          <span className="booking-pulse-who">
            <span aria-hidden="true">{booking.flag}</span> {booking.name} from {booking.country}
          </span>
          <span>
            booked <strong>{booking.tourName}</strong>
            {booking.travellers > 1 ? ` for ${booking.travellers} travellers` : ''}
          </span>
          <span className="booking-pulse-time">
            <span className="booking-pulse-dot" aria-hidden="true" /> {timeAgo(booking.minutesAgo)}
          </span>
        </span>
      </Link>
      <button className="booking-pulse-close" type="button" onClick={dismiss} aria-label="Hide booking notices" tabIndex={visible ? 0 : -1}>
        <X size={14} aria-hidden="true" />
      </button>
    </div>
  );
}
