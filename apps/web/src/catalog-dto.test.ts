import { REGIONS, type GearItemDTO, type ItineraryStopDTO, type TourDTO } from '@cirrus/db/types';
import { describe, expect, it } from 'vitest';
import { regions } from './travel';

// Type-level checks (enforced by `tsc` in build and check-types) for the legacy seed-to-DTO mapping.

type TourBase = Pick<TourDTO, 'id' | 'name' | 'region' | 'days' | 'seasons' | 'timing' | 'type' | 'introduction'>;
type StopBase = Pick<ItineraryStopDTO, 'days' | 'title' | 'description' | 'place'>;
type GearBase = Pick<GearItemDTO, 'id' | 'name' | 'why' | 'priceCents' | 'merch' | 'essential' | 'regions' | 'seasons' | 'interests'>;

type LegacyPhoto = { file: string; alt: string };
const toPhotoDTO = (photo: LegacyPhoto) => ({ url: '/photos/' + photo.file + '.webp', alt: photo.alt });

const tourFixture: TourBase & { photo: LegacyPhoto; itinerary: (StopBase & { photo: LegacyPhoto })[] } = {
  id: 'gobi-desert-odyssey',
  name: 'Gobi Desert Odyssey',
  region: 'gobi',
  days: 8,
  seasons: ['spring', 'summer', 'autumn'],
  timing: 'Spring to autumn',
  type: 'Desert road trip',
  introduction: 'Cross the southern Gobi.',
  photo: { file: 'gobi-dunes', alt: 'Ridges of the Khongoryn Els sand dunes in southern Mongolia' },
  itinerary: [{
    days: 'Days 1–2', title: 'Ulaanbaatar to the South Gobi', description: 'Head south.', place: 'South Gobi',
    photo: { file: 'south-gobi', alt: 'Open desert steppe' },
  }],
};

const gearFixture: GearBase = {
  id: 'poncho', name: 'Packable rain poncho', why: 'Folds to the size of a fist.', priceCents: 776,
  essential: true, seasons: ['spring', 'summer', 'autumn'], interests: ['Horse riding', 'Hiking'],
};

function toDto(tour: typeof tourFixture) {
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

describe('catalog DTOs against literal seed fixtures', () => {
  it('maps the tour fixture onto TourDTO with only the photo shape changed', () => {
    const dto = toDto(tourFixture);
    expect(dto.id).toBe('gobi-desert-odyssey');
    expect(dto.photo).toEqual({ url: '/photos/gobi-dunes.webp', alt: tourFixture.photo.alt });
    expect(dto.itinerary).toHaveLength(tourFixture.itinerary.length);
    expect(Object.keys(dto.itinerary[0]).sort()).toEqual(['days', 'description', 'photo', 'place', 'title']);
  });

  it('maps the gear fixture onto GearItemDTO base fields', () => {
    const { ...rest } = gearFixture;
    const base: GearBase = rest;
    expect(base.id).toBe(gearFixture.id);
    expect(base.priceCents).toBe(gearFixture.priceCents);
  });

  it('keeps each web region paired with the matching REGIONS id and name', () => {
    expect(regions.map((region) => region.id)).toEqual(REGIONS.map((region) => region.id));
    for (const region of regions) {
      expect(region.name).toBe(REGIONS.find((entry) => entry.id === region.id)?.name);
    }
  });
});
