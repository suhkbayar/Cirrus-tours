const departureDateFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

/** Parse a database date as a local calendar date, without a UTC timezone shift. */
export function parseDepartureDate(value: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) throw new RangeError('Invalid departure date');

  const [, year, month, day] = match;
  const date = new Date(Number(year), Number(month) - 1, Number(day));
  if (
    date.getFullYear() !== Number(year) ||
    date.getMonth() !== Number(month) - 1 ||
    date.getDate() !== Number(day)
  ) {
    throw new RangeError('Invalid departure date');
  }
  return date;
}

export function departureDateRange(startDate: string, days: number) {
  const from = parseDepartureDate(startDate);
  const to = new Date(from.getFullYear(), from.getMonth(), from.getDate() + Math.max(1, days) - 1);
  return { from, to };
}

export function formatDepartureDate(startDate: string) {
  return departureDateFormat.format(parseDepartureDate(startDate));
}

export function departureAvailability(seatsLeft: number) {
  if (seatsLeft <= 0) return 'Fully booked';
  const seats = `${seatsLeft} ${seatsLeft === 1 ? 'seat' : 'seats'} left`;
  return seatsLeft <= 3 ? `Last seats · ${seats}` : seats;
}
