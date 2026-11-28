import { useState } from 'react';
import type { GearCart } from '../gear-cart';
import type { GearItem } from '../gear';
import { GearCard } from './GearCard';
import { GearPreview } from './GearPreview';

type GearGridProps = {
  items: GearItem[];
  cart: GearCart;
  onQuantityChange: (id: string, quantity: number) => void;
};

export function GearGrid({ items, cart, onQuantityChange }: GearGridProps) {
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
        {items.map((item) => (
          <GearCard
            key={item.id}
            item={item}
            quantity={cart[item.id] ?? 0}
            autoFocus={!preview && focusId === item.id}
            onOpen={(opener) => setPreview({ item, opener })}
            onQuantityChange={(value) => changeQuantity(item.id, value)}
          />
        ))}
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
