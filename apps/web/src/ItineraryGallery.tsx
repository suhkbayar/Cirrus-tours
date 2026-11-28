import { useGSAP } from '@gsap/react';
import { gsap } from 'gsap';
import { ArrowLeft, ArrowRight, X } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import { PhotoImage } from './Site';
import type { ItineraryStop } from './travel';

gsap.registerPlugin(useGSAP);

export default function ItineraryGallery({ stops, start, opener, onClose }: {
  stops: ItineraryStop[];
  start: number;
  opener: HTMLButtonElement;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const [index, setIndex] = useState(start);
  const previous = useRef(start);
  const current = stops[index];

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

  useGSAP(() => {
    const media = gsap.matchMedia();
    media.add('(prefers-reduced-motion: no-preference)', () => {
      gsap.from('.itinerary-gallery-panel', {
        opacity: 0, y: 12, scale: 0.985, duration: 0.26, ease: 'power2.out', clearProps: 'opacity,transform',
      });
    });
    return () => media.revert();
  }, { scope: dialog });

  useGSAP(() => {
    const from = previous.current;
    previous.current = index;
    if (from === index) return;

    const within = gsap.utils.selector(dialog);
    const layers = within<HTMLElement>('[data-gallery-photo]');
    const incoming = layers[index];
    const outgoing = layers[from];
    const direction = Math.sign(index - from);
    const media = gsap.matchMedia();

    media.add('(prefers-reduced-motion: no-preference)', () => {
      gsap.set(outgoing, { opacity: 1 });
      gsap.timeline({ defaults: { ease: 'power2.out' } })
        .fromTo(incoming, { opacity: 0 }, { opacity: 1, duration: 0.4 }, 0)
        .fromTo(incoming.querySelector('img'), { x: direction * 18 }, { x: 0, duration: 0.46, clearProps: 'transform' }, 0)
        .fromTo(within('.itinerary-gallery-caption'), { opacity: 0.45 }, { opacity: 1, duration: 0.24 }, 0.12)
        .set(outgoing, { clearProps: 'opacity' }, 0.4);
    });

    return () => media.revert();
  }, { scope: dialog, dependencies: [index], revertOnUpdate: true });

  function move(direction: -1 | 1) {
    setIndex((value) => Math.min(stops.length - 1, Math.max(0, value + direction)));
  }

  return (
    <dialog
      ref={dialog}
      className="itinerary-gallery"
      aria-labelledby="itinerary-gallery-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      onKeyDown={(event) => {
        if (event.altKey || event.metaKey || event.ctrlKey) return;
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault();
          move(event.key === 'ArrowLeft' ? -1 : 1);
        }
      }}
    >
      <div className="itinerary-gallery-panel">
        <div className="itinerary-gallery-header">
          <h2 id="itinerary-gallery-title">Itinerary photos</h2>
          <button ref={closeButton} type="button" className="gallery-control" aria-label="Close photo gallery" onClick={onClose}>
            <X size={22} aria-hidden="true" />
          </button>
        </div>
        <figure className="itinerary-gallery-figure">
          <div className="itinerary-gallery-stage">
            {stops.map((stop, i) => (
              <div key={stop.days} className="itinerary-gallery-photo" data-gallery-photo data-current={i === index} aria-hidden={i !== index}>
                <PhotoImage photo={stop.photo} eager />
              </div>
            ))}
          </div>
          <figcaption className="itinerary-gallery-footer">
            <div className="itinerary-gallery-caption" aria-live="polite" aria-atomic="true">
              <span className="eyebrow">{current.days}</span>
              <strong>{current.place}</strong>
            </div>
            <div className="itinerary-gallery-controls" role="group" aria-label="Browse itinerary photos">
              <button type="button" className="gallery-control" aria-label="Previous stop photo" aria-disabled={index === 0} onClick={() => move(-1)}>
                <ArrowLeft size={21} aria-hidden="true" />
              </button>
              <span className="itinerary-gallery-count">{index + 1} / {stops.length}</span>
              <button type="button" className="gallery-control" aria-label="Next stop photo" aria-disabled={index === stops.length - 1} onClick={() => move(1)}>
                <ArrowRight size={21} aria-hidden="true" />
              </button>
            </div>
          </figcaption>
        </figure>
      </div>
    </dialog>
  );
}
