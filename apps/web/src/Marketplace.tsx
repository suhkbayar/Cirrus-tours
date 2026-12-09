import { ShoppingBag } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { useCatalog } from './catalog';
import { GearGrid } from './components/GearGrid';
import { formatPrice, type GearItem } from './gear';
import { setGearQuantity, summarizeCart, useGearCart } from './gear-cart';
import { Page } from './TravelPages';

const filters: { id: string; label: string; matches: (item: GearItem) => boolean }[] = [
  { id: 'all', label: 'All', matches: () => true },
  { id: 'essentials', label: 'Essentials', matches: (item) => !!item.essential },
  { id: 'winter', label: 'Winter', matches: (item) => !!item.seasons?.includes('winter') },
  { id: 'merch', label: 'Cirrus merch', matches: (item) => !!item.merch },
];

export function MarketplacePage() {
  const { gear } = useCatalog();
  const cart = useGearCart();
  const [filterId, setFilterId] = useState('all');
  const filter = filters.find((entry) => entry.id === filterId) ?? filters[0];
  const items = gear.filter(filter.matches);
  const { count, totalCents } = summarizeCart(cart, gear);

  return (
    <Page title="Marketplace" photoHero>
      <section className="inner-hero inner-hero--marketplace">
        <div className="shell">
          <p className="eyebrow"><ShoppingBag size={16} aria-hidden="true" /> Marketplace</p>
          <h1>Gear for the steppe.</h1>
          <p>Travel gear and Cirrus Tours merch, chosen for Mongolian journeys. Everything you add waits for you on day one and is paid together with your trip.</p>
        </div>
      </section>
      <section className="shell marketplace" aria-label="Marketplace items">
        <div className="marketplace-toolbar">
          <div className="chip-list" role="group" aria-label="Filter items">
            {filters.map((entry) => (
              <button key={entry.id} type="button" className="chip" aria-pressed={entry.id === filter.id} onClick={() => setFilterId(entry.id)}>
                {entry.label}
              </button>
            ))}
          </div>
          <p role="status">{items.length} {items.length === 1 ? 'item' : 'items'}</p>
        </div>
        <GearGrid items={items} cart={cart} onQuantityChange={setGearQuantity} />
      </section>
      <div className="marketplace-bar" data-visible={count > 0}>
        <div className="shell marketplace-bar-inner">
          <p aria-live="polite">
            {count > 0 && <><strong>{count} {count === 1 ? 'item' : 'items'}</strong> · {formatPrice(totalCents)}</>}
          </p>
          {count > 0 && (
            <Link className="button button--blue" to="/marketplace/checkout">
              <ShoppingBag size={18} aria-hidden="true" /> Buy now
            </Link>
          )}
        </div>
      </div>
    </Page>
  );
}
