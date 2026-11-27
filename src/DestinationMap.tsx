import { ArrowRight, Compass, Route } from 'lucide-react';
import { mapHeight, mapWidth, mongoliaOutline, mongoliaRoutes, ulaanbaatar } from './mongolia-map';
import { regions } from './travel';

function pinPosition({ x, y }: typeof ulaanbaatar) {
  return { left: (x / mapWidth) * 100 + '%', top: (y / mapHeight) * 100 + '%' };
}

export default function DestinationMap({ selected, onSelect }: { selected: number; onSelect: (index: number) => void }) {
  const route = mongoliaRoutes[regions[selected].id];

  return (
    <figure className="destination-map" aria-labelledby="destination-map-caption">
      <div className="destination-map-stage">
        <span className="destination-map-title">Mongolia</span>
        <span className="destination-map-north" aria-label="North"><Compass size={17} aria-hidden="true" /> N</span>
        <svg viewBox={'0 0 ' + mapWidth + ' ' + mapHeight} aria-hidden="true" focusable="false">
          <path className="destination-map-outline" d={mongoliaOutline} />
          {Object.entries(mongoliaRoutes).map(([id, item]) => (
            <path className="destination-route-guide" key={id} d={item.path} />
          ))}
          <path className="destination-route-active" data-destination-route d={route.path} pathLength="1" />
        </svg>
        <div className="destination-map-origin" style={pinPosition(ulaanbaatar)} aria-hidden="true">
          <span>Ulaanbaatar</span>
        </div>
        {regions.map(({ id, name }, index) => (
          <button
            key={id}
            type="button"
            className="destination-map-pin"
            style={pinPosition(mongoliaRoutes[id].point)}
            aria-label={'Show ' + name + ' on map'}
            aria-controls="destination-feature"
            aria-pressed={selected === index}
            onClick={() => onSelect(index)}
          >
            <span aria-hidden="true" />
          </button>
        ))}
      </div>
      <figcaption id="destination-map-caption" className="destination-map-caption">
        <p><Route size={17} aria-hidden="true" /> <span>Ulaanbaatar <ArrowRight size={14} aria-hidden="true" /> {route.place}</span></p>
        <small>Illustrative route</small>
      </figcaption>
    </figure>
  );
}
