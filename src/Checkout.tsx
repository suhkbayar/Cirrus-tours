import { ArrowLeft, CircleCheck, CreditCard, Hotel, Landmark, LoaderCircle, QrCode, ShoppingBag, Store } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { placeOrder, type DeliveryMethod, type OrderConfirmation, type PaymentMethod } from './api/orders';
import { formatPrice, gearPhoto, type GearItem } from './gear';
import { clearGearCart, summarizeCart, useGearCart } from './gear-cart';
import { Page } from './TravelPages';

type Line = { item: GearItem; quantity: number };

type CheckoutState =
  | { status: 'editing'; error?: string }
  | { status: 'submitting' }
  | { status: 'done'; order: OrderConfirmation; lines: Line[]; totalCents: number; email: string };

const deliveryOptions: { id: DeliveryMethod; label: string; icon: ReactNode }[] = [
  { id: 'pickup', label: 'Pick up in Ulaanbaatar', icon: <Store size={17} aria-hidden="true" /> },
  { id: 'hotel', label: 'Deliver to my hotel', icon: <Hotel size={17} aria-hidden="true" /> },
];

const paymentOptions: { id: PaymentMethod; label: string; hint: string; icon: ReactNode }[] = [
  { id: 'card', label: 'Card', hint: 'Visa, Mastercard', icon: <CreditCard size={20} aria-hidden="true" /> },
  { id: 'qpay', label: 'QPay', hint: 'Scan with your bank app', icon: <QrCode size={20} aria-hidden="true" /> },
  { id: 'bank', label: 'Bank transfer', hint: 'Details sent by email', icon: <Landmark size={20} aria-hidden="true" /> },
];

/** Local YYYY-MM-DD; toISOString would give the UTC date, a day off near midnight. */
const today = () => new Date().toLocaleDateString('en-CA');

export function CheckoutPage() {
  const cart = useGearCart();
  const { items: lines, count, totalCents } = summarizeCart(cart);
  const [delivery, setDelivery] = useState<DeliveryMethod>('pickup');
  const [payment, setPayment] = useState<PaymentMethod>('card');
  const [state, setState] = useState<CheckoutState>({ status: 'editing' });
  const doneHeading = useRef<HTMLHeadingElement>(null);
  const errorMessage = useRef<HTMLParagraphElement>(null);
  const submitting = state.status === 'submitting';

  useEffect(() => {
    if (state.status === 'done') {
      window.scrollTo({ top: 0 });
      doneHeading.current?.focus({ preventScroll: true });
    }
    if (state.status === 'editing' && state.error) errorMessage.current?.focus();
  }, [state]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? '').trim();
    const email = text('email');
    setState({ status: 'submitting' });

    try {
      const order = await placeOrder({
        items: lines.map(({ item, quantity }) => ({ id: item.id, quantity })),
        contact: { name: text('name'), email, phone: text('phone') },
        delivery: delivery === 'pickup' ? { method: 'pickup' } : { method: 'hotel', address: text('address'), date: text('date') },
        payment,
        notes: text('notes'),
        expectedTotalCents: totalCents,
      });
      setState({ status: 'done', order, lines, totalCents, email });
      clearGearCart();
    } catch (error) {
      setState({ status: 'editing', error: error instanceof Error ? error.message : 'Something went wrong. Please try again.' });
    }
  }

  if (state.status === 'done') {
    return (
      <Page title="Order placed">
        <CheckoutHero title="Thank you!" text="Your order is in. We’ll have everything ready for you." />
        <div className="shell checkout-layout">
          <section className="checkout-panel checkout-done" aria-labelledby="order-done-heading">
            <CircleCheck size={40} aria-hidden="true" className="checkout-done-icon" />
            <h2 id="order-done-heading" tabIndex={-1} ref={doneHeading}>Order {state.order.orderId} placed</h2>
            <p>A confirmation and payment details will be sent to <strong>{state.email}</strong>.</p>
            <OrderLines lines={state.lines} totalCents={state.totalCents} />
            <div className="checkout-actions">
              <Link className="button button--outline" to="/marketplace">Back to marketplace</Link>
              <Link className="button button--blue" to="/plan">Plan a trip</Link>
            </div>
          </section>
        </div>
      </Page>
    );
  }

  if (count === 0) {
    return (
      <Page title="Checkout">
        <CheckoutHero title="Checkout" text="Review your gear, tell us where to send it and choose how to pay." />
        <section className="shell empty-state">
          <h2>Your cart is empty</h2>
          <p>Add some travel gear or Cirrus merch first.</p>
          <Link className="button button--blue" to="/marketplace"><ShoppingBag size={17} aria-hidden="true" /> Go to marketplace</Link>
        </section>
      </Page>
    );
  }

  return (
    <Page title="Checkout">
      <CheckoutHero title="Checkout" text="Review your gear, tell us where to send it and choose how to pay." />
      <div className="shell checkout-layout">
        <aside className="checkout-panel checkout-summary" aria-labelledby="order-summary-heading">
          <div className="checkout-summary-head">
            <h2 id="order-summary-heading">Your order</h2>
            <Link className="text-link" to="/marketplace">Edit</Link>
          </div>
          <OrderLines lines={lines} totalCents={totalCents} />
        </aside>

        <form className="planner-form checkout-form" onSubmit={submit} aria-busy={submitting}>
          <fieldset className="planner-field" disabled={submitting}>
            <legend>Contact details</legend>
            <label>Full name<input name="name" autoComplete="name" required /></label>
            <div className="checkout-row">
              <label>Email<input name="email" type="email" autoComplete="email" required /></label>
              <label>Phone <span className="optional">Optional</span><input name="phone" type="tel" autoComplete="tel" /></label>
            </div>
          </fieldset>

          <fieldset className="planner-field" disabled={submitting}>
            <legend>Delivery</legend>
            <div className="segmented">
              {deliveryOptions.map((option) => (
                <button key={option.id} type="button" aria-pressed={delivery === option.id} onClick={() => setDelivery(option.id)}>
                  {option.icon} {option.label}
                </button>
              ))}
            </div>
            {delivery === 'pickup' ? (
              <p className="checkout-note">Collect your order from the Cirrus Tours office in Ulaanbaatar. We’ll send the address with your confirmation.</p>
            ) : (
              <div className="checkout-row">
                <label>Hotel name and address<input name="address" autoComplete="street-address" required /></label>
                <label>Arrival date<input name="date" type="date" min={today()} required /></label>
              </div>
            )}
          </fieldset>

          <fieldset className="planner-field" disabled={submitting}>
            <legend>Payment</legend>
            <div className="payment-options">
              {paymentOptions.map((option) => (
                <label key={option.id} className="payment-option">
                  <input type="radio" name="payment" value={option.id} checked={payment === option.id} onChange={() => setPayment(option.id)} />
                  {option.icon}
                  <span><strong>{option.label}</strong><small>{option.hint}</small></span>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset className="planner-field" disabled={submitting}>
            <legend>Notes <span className="optional">Optional</span></legend>
            <textarea name="notes" rows={3} aria-label="Notes" placeholder="Sizes, gift wrapping, anything we should know" />
          </fieldset>

          {state.status === 'editing' && state.error && (
            <p className="field-error" role="alert" tabIndex={-1} ref={errorMessage}>{state.error}</p>
          )}

          <div className="checkout-actions">
            <Link className="button button--outline" to="/marketplace"><ArrowLeft size={18} aria-hidden="true" /> Back</Link>
            <button type="submit" className="button button--blue planner-submit" disabled={submitting}>
              {submitting
                ? <><LoaderCircle size={18} aria-hidden="true" className="spin" /> Placing order…</>
                : <>Pay {formatPrice(totalCents)}</>}
            </button>
          </div>
        </form>
      </div>
    </Page>
  );
}

function CheckoutHero({ title, text }: { title: string; text: string }) {
  return (
    <section className="inner-hero">
      <div className="shell">
        <p className="eyebrow"><ShoppingBag size={16} aria-hidden="true" /> Marketplace</p>
        <h1>{title}</h1>
        <p>{text}</p>
      </div>
    </section>
  );
}

function OrderLines({ lines, totalCents }: { lines: Line[]; totalCents: number }) {
  return (
    <>
      <ul className="checkout-lines">
        {lines.map(({ item, quantity }) => (
          <li key={item.id}>
            <img src={gearPhoto(item.id)} alt="" width={56} height={56} loading="lazy" decoding="async" />
            <span><strong>{item.name}</strong><small>{quantity} × {formatPrice(item.priceCents)}</small></span>
            <span>{formatPrice(item.priceCents * quantity)}</span>
          </li>
        ))}
      </ul>
      <p className="checkout-total"><span>Total</span><strong>{formatPrice(totalCents)}</strong></p>
    </>
  );
}
