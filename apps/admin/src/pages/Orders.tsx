import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Mail, MessageCircle, Phone, Search, X } from 'lucide-react';
import { toast } from 'sonner';
import { api, ApiError } from '@/lib/api';
import { allowedOrderTransitions, relativeTime, whatsappLink, type OrderStatus } from '@/lib/orders';

type OrderListItem = {
  id: string;
  code: string;
  status: OrderStatus;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  deliveryMethod: 'pickup' | 'hotel';
  deliveryAddress: string | null;
  deliveryDate: string | null;
  paymentMethod: 'card' | 'qpay' | 'bank';
  notes: string;
  totalCents: number;
  createdAt: string;
  updatedAt: string;
  itemCount: number;
};

type OrderItem = { id: string; gearId: string; name: string; unitPriceCents: number; quantity: number };
type OrderDetail = Omit<OrderListItem, 'itemCount'> & { items: OrderItem[] };
type Counts = { all: number } & Record<OrderStatus, number>;
type ListResponse = { items: OrderListItem[]; nextCursor: string | null; counts: Counts };

const tabs: { value: 'all' | OrderStatus; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'pending_payment', label: 'Awaiting payment' },
  { value: 'paid', label: 'Paid' },
  { value: 'fulfilled', label: 'Fulfilled' },
  { value: 'cancelled', label: 'Cancelled' },
];

const statusLabels: Record<OrderStatus, string> = {
  pending_payment: 'Awaiting payment',
  paid: 'Paid',
  fulfilled: 'Fulfilled',
  cancelled: 'Cancelled',
};

const statusStyles: Record<OrderStatus, string> = {
  pending_payment: 'bg-amber-100 text-amber-900',
  paid: 'bg-blue/10 text-blue',
  fulfilled: 'bg-emerald-100 text-emerald-900',
  cancelled: 'bg-slate-200 text-slate-700',
};

const paymentLabels = { card: 'Card', qpay: 'QPay', bank: 'Bank transfer' } as const;
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const emptyCounts: Counts = { all: 0, pending_payment: 0, paid: 0, fulfilled: 0, cancelled: 0 };

function message(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === 'INVALID_TRANSITION') return 'That order changed elsewhere. Refresh and try again.';
    if (error.code === 'ORDER_NOT_FOUND') return 'That order no longer exists.';
    return error.message;
  }
  return 'Something went wrong. Try again.';
}

function StatusBadge({ status }: { status: OrderStatus }) {
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${statusStyles[status]}`}>{statusLabels[status]}</span>;
}

export default function Orders() {
  const [status, setStatus] = useState<'all' | OrderStatus>('all');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<OrderListItem[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [counts, setCounts] = useState<Counts>(emptyCounts);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [selected, setSelected] = useState<OrderDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [changing, setChanging] = useState(false);
  const requestId = useRef(0);

  const load = useCallback(
    async (cursor?: string) => {
      const id = ++requestId.current;
      if (cursor) setLoadingMore(true);
      else setItems(null);
      try {
        const params = new URLSearchParams();
        if (status !== 'all') params.set('status', status);
        if (query) params.set('q', query);
        if (cursor) params.set('cursor', cursor);
        const result = await api<ListResponse>(`/api/admin/orders${params.size ? `?${params}` : ''}`);
        if (id !== requestId.current) return;
        setItems((current) => (cursor ? [...(current ?? []), ...result.items] : result.items));
        setNextCursor(result.nextCursor);
        setCounts(result.counts);
        setLoadError(null);
      } catch (error) {
        if (id === requestId.current) setLoadError(message(error));
      } finally {
        if (id === requestId.current) setLoadingMore(false);
      }
    },
    [query, status],
  );

  useEffect(() => {
    void load();
  }, [load]);

  function submitSearch(event: FormEvent) {
    event.preventDefault();
    setQuery(search.trim());
  }

  async function openOrder(code: string) {
    setDetailLoading(true);
    try {
      setSelected(await api<OrderDetail>(`/api/admin/orders/${encodeURIComponent(code)}`));
    } catch (error) {
      toast.error(message(error));
    } finally {
      setDetailLoading(false);
    }
  }

  async function changeStatus(to: OrderStatus) {
    if (!selected || changing) return;
    if (to === 'cancelled' && !window.confirm(`Cancel order ${selected.code}? This cannot be undone.`)) return;
    setChanging(true);
    try {
      const updated = await api<Omit<OrderDetail, 'items'>>(`/api/admin/orders/${encodeURIComponent(selected.code)}`, {
        method: 'PATCH',
        body: { status: to },
      });
      setSelected({ ...selected, ...updated });
      toast.success(`Order marked ${statusLabels[to].toLowerCase()}.`);
      await load();
    } catch (error) {
      toast.error(message(error));
      if (error instanceof ApiError && (error.code === 'INVALID_TRANSITION' || error.code === 'ORDER_NOT_FOUND')) {
        setSelected(null);
        await load();
      }
    } finally {
      setChanging(false);
    }
  }

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Orders</h1>
          <p className="mt-2 text-muted">Find customer orders and move them through fulfilment.</p>
        </div>
        <form onSubmit={submitSearch} className="flex w-full max-w-sm gap-2" role="search">
          <label className="relative flex-1">
            <span className="sr-only">Search orders</span>
            <Search className="pointer-events-none absolute top-2.5 left-3 text-muted" size={17} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Code, email or customer"
              className="w-full rounded-md border border-line bg-white py-2 pr-3 pl-9 text-sm outline-none focus:border-blue focus:ring-2 focus:ring-blue/20"
            />
          </label>
          <button type="submit" className="rounded-md bg-blue px-4 py-2 text-sm font-medium text-white hover:opacity-90">
            Search
          </button>
        </form>
      </div>

      <div className="mt-6 flex gap-1 overflow-x-auto border-b border-line" aria-label="Order status">
        {tabs.map((tab) => (
          <button
            key={tab.value}
            type="button"
            onClick={() => setStatus(tab.value)}
            className={`whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium ${
              status === tab.value ? 'border-blue text-blue' : 'border-transparent text-muted hover:text-ink'
            }`}
          >
            {tab.label} <span className="ml-1 rounded-full bg-slate-200 px-1.5 py-0.5 text-xs text-ink">{counts[tab.value]}</span>
          </button>
        ))}
      </div>

      <div className="mt-5 overflow-x-auto rounded-lg border border-line bg-white">
        {loadError ? (
          <div className="p-6 text-sm" role="alert">
            <p className="text-red-800">{loadError}</p>
            <button type="button" onClick={() => void load()} className="mt-3 text-blue underline">Try again</button>
          </div>
        ) : !items ? (
          <p className="p-6 text-sm text-muted">Loading orders…</p>
        ) : items.length === 0 ? (
          <p className="p-6 text-sm text-muted">No orders match this view.</p>
        ) : (
          <table className="w-full min-w-4xl text-left text-sm">
            <thead className="bg-paper text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">Code</th>
                <th className="px-4 py-3 font-medium">Placed</th>
                <th className="px-4 py-3 font-medium">Customer</th>
                <th className="px-4 py-3 font-medium">Items</th>
                <th className="px-4 py-3 font-medium">Total</th>
                <th className="px-4 py-3 font-medium">Payment</th>
                <th className="px-4 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {items.map((order) => (
                <tr
                  key={order.id}
                  tabIndex={0}
                  onClick={() => void openOrder(order.code)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') void openOrder(order.code);
                  }}
                  className="cursor-pointer border-t border-line hover:bg-paper focus:bg-paper focus:outline-none"
                >
                  <td className="px-4 py-3 font-mono font-medium">{order.code}</td>
                  <td className="px-4 py-3 whitespace-nowrap" title={new Date(order.createdAt).toLocaleString()}>{relativeTime(order.createdAt)}</td>
                  <td className="px-4 py-3">
                    <p className="font-medium">{order.contactName}</p>
                    <p className="text-xs text-muted">{order.contactEmail}</p>
                  </td>
                  <td className="px-4 py-3">{order.itemCount}</td>
                  <td className="px-4 py-3 font-medium">{money.format(order.totalCents / 100)}</td>
                  <td className="px-4 py-3">{paymentLabels[order.paymentMethod]}</td>
                  <td className="px-4 py-3"><StatusBadge status={order.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {nextCursor && items && (
        <div className="mt-4 text-center">
          <button
            type="button"
            disabled={loadingMore}
            onClick={() => void load(nextCursor)}
            className="rounded-md border border-line bg-white px-4 py-2 text-sm font-medium hover:bg-paper disabled:opacity-60"
          >
            {loadingMore ? 'Loading…' : 'Load more'}
          </button>
        </div>
      )}

      {detailLoading && !selected && <p className="fixed right-8 bottom-8 rounded-md bg-navy px-4 py-2 text-sm text-white shadow-lg">Loading order…</p>}

      {selected && (
        <div className="fixed inset-0 z-20 flex justify-end bg-navy/35" role="presentation" onMouseDown={() => setSelected(null)}>
          <aside
            role="dialog"
            aria-modal="true"
            aria-labelledby="order-detail-title"
            onMouseDown={(event) => event.stopPropagation()}
            className="h-full w-full max-w-xl overflow-y-auto bg-white p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm text-muted">Order</p>
                <h2 id="order-detail-title" className="font-mono text-xl font-semibold">{selected.code}</h2>
                <div className="mt-2"><StatusBadge status={selected.status} /></div>
              </div>
              <button type="button" aria-label="Close order details" onClick={() => setSelected(null)} className="rounded-md p-2 hover:bg-paper"><X size={20} /></button>
            </div>

            <div className="mt-6 grid gap-6 sm:grid-cols-2">
              <section>
                <h3 className="text-sm font-semibold uppercase tracking-wide text-muted">Contact</h3>
                <p className="mt-2 font-medium">{selected.contactName}</p>
                <div className="mt-2 space-y-2 text-sm">
                  <a className="flex items-center gap-2 text-blue hover:underline" href={`mailto:${selected.contactEmail}`}><Mail size={15} /> {selected.contactEmail}</a>
                  <a className="flex items-center gap-2 text-blue hover:underline" href={`tel:${selected.contactPhone}`}><Phone size={15} /> {selected.contactPhone}</a>
                  {whatsappLink(selected.contactPhone) && (
                    <a className="flex items-center gap-2 text-blue hover:underline" href={whatsappLink(selected.contactPhone)!} target="_blank" rel="noreferrer"><MessageCircle size={15} /> WhatsApp</a>
                  )}
                </div>
              </section>
              <section>
                <h3 className="text-sm font-semibold uppercase tracking-wide text-muted">Delivery</h3>
                <p className="mt-2 font-medium">{selected.deliveryMethod === 'pickup' ? 'Pickup' : 'Hotel delivery'}</p>
                {selected.deliveryMethod === 'hotel' && (
                  <div className="mt-1 text-sm text-muted">
                    <p>{selected.deliveryAddress}</p>
                    <p>{selected.deliveryDate ? new Date(`${selected.deliveryDate}T00:00:00`).toLocaleDateString() : ''}</p>
                  </div>
                )}
              </section>
            </div>

            <section className="mt-7">
              <h3 className="text-sm font-semibold uppercase tracking-wide text-muted">Items</h3>
              <div className="mt-2 divide-y divide-line rounded-md border border-line">
                {selected.items.map((item) => (
                  <div key={item.id} className="flex justify-between gap-4 p-3 text-sm">
                    <div><p className="font-medium">{item.name}</p><p className="text-muted">{item.quantity} × {money.format(item.unitPriceCents / 100)}</p></div>
                    <p className="font-medium">{money.format((item.quantity * item.unitPriceCents) / 100)}</p>
                  </div>
                ))}
              </div>
              <div className="mt-3 flex justify-between text-base font-semibold"><span>Total</span><span>{money.format(selected.totalCents / 100)}</span></div>
              <p className="mt-1 text-sm text-muted">Payment: {paymentLabels[selected.paymentMethod]}</p>
            </section>

            <section className="mt-7">
              <h3 className="text-sm font-semibold uppercase tracking-wide text-muted">Notes</h3>
              <p className="mt-2 whitespace-pre-wrap text-sm">{selected.notes || 'No notes.'}</p>
            </section>

            {allowedOrderTransitions(selected.status).length > 0 && (
              <section className="mt-7 border-t border-line pt-5">
                <h3 className="text-sm font-semibold">Update status</h3>
                <div className="mt-3 flex flex-wrap gap-2">
                  {allowedOrderTransitions(selected.status).map((to) => (
                    <button
                      key={to}
                      type="button"
                      disabled={changing}
                      onClick={() => void changeStatus(to)}
                      className={`rounded-md px-4 py-2 text-sm font-medium disabled:opacity-60 ${
                        to === 'cancelled' ? 'border border-red-300 text-red-800 hover:bg-red-50' : 'bg-blue text-white hover:opacity-90'
                      }`}
                    >
                      {to === 'cancelled' ? 'Cancel order' : `Mark ${statusLabels[to].toLowerCase()}`}
                    </button>
                  ))}
                </div>
              </section>
            )}
          </aside>
        </div>
      )}
    </section>
  );
}
