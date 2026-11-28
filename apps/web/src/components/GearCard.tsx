import { Maximize2 } from 'lucide-react';
import { formatPrice, gearPhoto, type GearItem } from '../gear';
import { GearQuantity } from './GearQuantity';

type GearCardProps = {
  item: GearItem;
  quantity: number;
  autoFocus: boolean;
  onOpen: (opener: HTMLButtonElement) => void;
  onQuantityChange: (quantity: number) => void;
};

export function GearCard({ item, quantity, autoFocus, onOpen, onQuantityChange }: GearCardProps) {
  return (
    <li className="gear-card" data-added={quantity > 0}>
      <button
        type="button"
        className="gear-photo-button"
        aria-label={'View ' + item.name}
        aria-haspopup="dialog"
        onClick={(event) => onOpen(event.currentTarget)}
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
        <GearQuantity label={item.name} value={quantity} onChange={onQuantityChange} autoFocus={autoFocus} />
      </div>
    </li>
  );
}
