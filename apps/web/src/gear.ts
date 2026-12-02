import type { GearItemDTO } from '@cirrus/db/types';
import type { regions, seasons } from './travel';

type RegionId = (typeof regions)[number]['id'];
export type SeasonId = (typeof seasons)[number]['id'];

export type GearItem = GearItemDTO;

const usdFormatter = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

export const formatPrice = (priceCents: number) => usdFormatter.format(priceCents / 100);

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
export function recommendGear(gear: GearItem[], { region, seasons: tripSeasons, interests }: { region?: RegionId; seasons: SeasonId[]; interests: string[] }) {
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
