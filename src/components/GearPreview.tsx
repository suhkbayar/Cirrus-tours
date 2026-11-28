import { X } from 'lucide-react';
import { useId, useLayoutEffect, useRef } from 'react';
import { formatPrice, gearPhoto, type GearItem } from '../gear';
import { GearQuantity } from './GearQuantity';

type GearPreviewProps = {
  item: GearItem;
  opener: HTMLButtonElement;
  quantity: number;
  autoFocus: boolean;
  onQuantityChange: (quantity: number) => void;
  onClose: () => void;
};

export function GearPreview({ item, opener, quantity, autoFocus, onQuantityChange, onClose }: GearPreviewProps) {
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
