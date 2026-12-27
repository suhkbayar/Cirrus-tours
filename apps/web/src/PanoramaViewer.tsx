import { X } from 'lucide-react';
import { useLayoutEffect, useRef } from 'react';

/** A stop's Google Street View in a dialog. Mounted only while open, so Google loads nothing before the visitor asks. */
export default function PanoramaViewer({ place, days, url, opener, onClose }: {
  place: string;
  days: string;
  url: string;
  opener: HTMLButtonElement;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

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
      className="itinerary-gallery panorama"
      aria-labelledby="panorama-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="panorama-panel">
        <div className="itinerary-gallery-header">
          <div className="itinerary-gallery-caption">
            <span className="eyebrow">{days} · 360° view</span>
            <h2 id="panorama-title">{place}</h2>
          </div>
          <button ref={closeButton} type="button" className="gallery-control" aria-label="Close 360° view" onClick={onClose}>
            <X size={22} aria-hidden="true" />
          </button>
        </div>
        <iframe className="panorama-frame" src={url} title={'360° view of ' + place} allow="fullscreen" referrerPolicy="strict-origin-when-cross-origin" />
      </div>
    </dialog>
  );
}
