import type { regions, seasons } from './travel';

type RegionId = (typeof regions)[number]['id'];
export type SeasonId = (typeof seasons)[number]['id'];

export type GearItem = {
  id: string;
  name: string;
  /** Why it helps on a Mongolian journey, shown on the card. */
  why: string;
  /** Price in US cents. */
  priceCents: number;
  merch?: boolean;
  /** Worth suggesting on any trip. */
  essential?: boolean;
  regions?: RegionId[];
  /** When set, the item is only suggested for trips in these seasons. */
  seasons?: SeasonId[];
  interests?: string[];
};

const warm: SeasonId[] = ['spring', 'summer', 'autumn'];

// USD prices converted at 3,608.65 MNT per USD on 2026-11-27.
export const gear: GearItem[] = [
  { id: 'poncho', name: 'Packable rain poncho', why: 'Summer showers roll across the steppe fast. Folds to the size of a fist.', priceCents: 776, essential: true, seasons: warm, interests: ['Horse riding', 'Hiking'] },
  { id: 'umbrella', name: 'Compact travel umbrella', why: 'Shade on bright Gobi afternoons, shelter when the rain comes in.', priceCents: 970, regions: ['gobi', 'central', 'khuvsgul'], seasons: warm },
  { id: 'sun-hat', name: 'Wide-brim sun hat', why: 'There is little shade in the desert. A chin strap keeps it on in the wind.', priceCents: 887, regions: ['gobi'], seasons: warm, interests: ['Hiking', 'Photography'] },
  { id: 'gaiter', name: 'Sand & dust neck gaiter', why: 'Keeps wind-blown sand and dust off your face on dunes and dirt roads.', priceCents: 499, regions: ['gobi', 'altai'] },
  { id: 'sunglasses', name: 'Polarised sunglasses', why: 'Cuts the glare of desert sun, snowfields and frozen lake ice.', priceCents: 1247, regions: ['gobi', 'khuvsgul', 'altai'], interests: ['Photography'] },
  { id: 'headlamp', name: 'Rechargeable headlamp', why: 'Ger camps get very dark once the stove dies down.', priceCents: 1081, essential: true, interests: ['Ger stays', 'Nomad families'] },
  { id: 'power-bank', name: 'Power bank, 20,000 mAh', why: 'Charging points are few once you leave the city.', priceCents: 1912, essential: true, interests: ['Photography'] },
  { id: 'riding-gloves', name: 'Horse-riding gloves', why: 'A better grip on the reins and no blisters after a long ride.', priceCents: 804, interests: ['Horse riding', 'Naadam & festivals'] },
  { id: 'bug-net', name: 'Insect repellent & head net', why: 'Lakeside and forest evenings bring out the midges in summer.', priceCents: 610, regions: ['khuvsgul'], seasons: ['summer'], interests: ['Hiking', 'Wildlife'] },
  { id: 'dry-bag', name: 'Waterproof dry bag, 20 L', why: 'Keeps cameras and spare layers dry by the lake or on horseback.', priceCents: 1053, regions: ['khuvsgul'], interests: ['Horse riding', 'Photography'] },
  { id: 'base-layer', name: 'Merino thermal base layer', why: 'Mountain nights and winter days drop well below freezing.', priceCents: 3298, regions: ['altai'], seasons: ['autumn', 'winter', 'spring'] },
  { id: 'warmers', name: 'Hand & toe warmers, 10 pairs', why: 'Instant heat for long stops out on the ice or in the snow.', priceCents: 693, seasons: ['winter'] },
  { id: 'ice-cleats', name: 'Ice cleats', why: 'Steady footing on frozen Lake Khövsgöl and icy trails.', priceCents: 1330, regions: ['khuvsgul'], seasons: ['winter'] },
  { id: 'bottle', name: 'Insulated steel bottle', why: 'Hot milk tea in winter, cold water in the Gobi heat.', priceCents: 1164, essential: true },
  { id: 'camp-mug', name: 'Cirrus Tours enamel camp mug', why: 'For milk tea at the ger, and a keepsake once you are home.', priceCents: 831, merch: true },
  { id: 'cap', name: 'Cirrus Tours cap', why: 'Embroidered cloud logo, breathable cotton, adjustable strap.', priceCents: 1053, merch: true },
  { id: 'tote', name: 'Cirrus Tours canvas tote', why: 'Carries market finds from Ulaanbaatar and folds flat in a bag.', priceCents: 720, merch: true },
];

const usdFormatter = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

export const formatPrice = (priceCents: number) => usdFormatter.format(priceCents / 100);

export const gearPhoto = (id: string) => `${import.meta.env.BASE_URL}gear/${id}.webp`;

/** Meteorological seasons for the northern hemisphere. */
export function seasonOf(date: Date): SeasonId {
  const month = date.getMonth();
  if (month >= 2 && month <= 4) return 'spring';
  if (month >= 5 && month <= 7) return 'summer';
  if (month >= 8 && month <= 10) return 'autumn';
  return 'winter';
}

/**
 * Gear that suits a journey, best match first. Items tied to other seasons are left out; Cirrus merch
 * always comes last.
 */
export function recommendGear({ region, seasons: tripSeasons, interests }: { region?: RegionId; seasons: SeasonId[]; interests: string[] }) {
  const scored = gear.flatMap((item) => {
    if (item.seasons && tripSeasons.length > 0 && !item.seasons.some((season) => tripSeasons.includes(season))) return [];
    const interestMatches = item.interests?.filter((interest) => interests.includes(interest)).length ?? 0;
    // Gear meant for another region only makes the list when the traveller's interests call for it.
    if (region && item.regions && !item.regions.includes(region) && interestMatches === 0) return [];
    let score = item.essential ? 1 : 0;
    if (region && item.regions?.includes(region)) score += 3;
    // A single known season (from the chosen dates, or a one-season tour) makes seasonal gear a strong match.
    if (item.seasons && tripSeasons.length === 1) score += 2;
    score += 2 * interestMatches;
    if (score === 0 && !item.merch) return [];
    return [{ item, score: item.merch ? -1 : score }];
  });
  return scored.sort((a, b) => b.score - a.score).map(({ item }) => item);
}
