import { REGIONS, type GearItemDTO, type ItineraryStopDTO, type TourDTO } from '@cirrus/db/types';
import { describe, expect, it } from 'vitest';
import { gear } from './gear';
import { photoUrl, regions, tours, type Photo } from './travel';

// Type-level check (enforced by `tsc` in build and check-types): the static data in travel.ts and gear.ts
// maps onto the catalog DTOs with only the photo shape changed, from { file, alt } to { url, alt }.

type TourBase = Pick<TourDTO, 'id' | 'name' | 'region' | 'days' | 'seasons' | 'timing' | 'type' | 'introduction'>;
type StopBase = Pick<ItineraryStopDTO, 'days' | 'title' | 'description' | 'place'>;
type GearBase = Pick<GearItemDTO, 'id' | 'name' | 'why' | 'priceCents' | 'merch' | 'essential' | 'regions' | 'seasons' | 'interests'>;

const toPhotoDTO = (photo: Photo) => ({ url: photoUrl(photo), alt: photo.alt });

function toDto(tour: (typeof tours)[number]) {
  const { photo, itinerary, ...rest } = tour;
  const base: TourBase = rest;
  return {
    ...base,
    photo: toPhotoDTO(photo),
    itinerary: itinerary.map(({ photo: stopPhoto, ...stop }) => {
      const stopBase: StopBase = stop;
      return { ...stopBase, photo: toPhotoDTO(stopPhoto) };
    }),
  } satisfies Pick<TourDTO, keyof TourBase | 'photo'> & { itinerary: Pick<ItineraryStopDTO, keyof StopBase | 'photo'>[] };
}

describe('catalog DTOs against the static data', () => {
  it('maps tours[0] onto TourDTO with only the photo shape changed', () => {
    const dto = toDto(tours[0]);
    expect(dto.id).toBe('gobi-desert-odyssey');
    expect(dto.photo).toEqual({ url: '/photos/gobi-dunes.webp', alt: tours[0].photo.alt });
    expect(dto.itinerary).toHaveLength(tours[0].itinerary.length);
    expect(Object.keys(dto.itinerary[0]).sort()).toEqual(['days', 'description', 'photo', 'place', 'title']);
  });

  it('maps gear[0] onto GearItemDTO with the same base fields', () => {
    const { ...rest } = gear[0];
    const base: GearBase = rest;
    expect(base.id).toBe(gear[0].id);
    expect(base.priceCents).toBe(gear[0].priceCents);
  });

  it('keeps each web region paired with the matching REGIONS id and name', () => {
    expect(regions.map((region) => region.id)).toEqual(REGIONS.map((region) => region.id));
    for (const region of regions) {
      expect(region.name).toBe(REGIONS.find((entry) => entry.id === region.id)?.name);
    }
  });
});
