import { REGIONS, SEASONS, type PhotoDTO, type RegionId, type TourDTO } from '@cirrus/db/types';

const photo = (file: string, alt: string): PhotoDTO => ({ url: '/photos/' + file + '.webp', alt });

export const photos = {
  dunes: photo('gobi-dunes', 'Ridges of the Khongoryn Els sand dunes in southern Mongolia'),
  eagle: photo('altai-eagle', 'A Kazakh eagle hunter and his golden eagle in western Mongolia'),
  lake: photo('khuvsgul', 'Clear blue water along a rocky shore of Lake Khövsgöl'),
  ger: photo('ger', 'A round felt ger on the Mongolian steppe under streaked clouds'),
  sunset: photo('ger-sunset', 'Two Mongolian gers below an orange sunset'),
  naadam: photo('naadam', 'A young horseback rider at a Naadam race'),
  terelj: photo('terelj', 'A green hillside in Gorkhi-Terelj National Park under a blue sky'),
  monastery: photo('erdene-zuu', 'The white stupas of Erdene Zuu monastery catching the evening light'),
  southGobi: photo('south-gobi', 'Open desert steppe below the dunes and ridges of Khongoryn Els'),
  yolynAm: photo('yolyn-am', 'Riders in the green valley of Yolyn Am beneath rocky mountain slopes'),
  bayanzag: photo('bayanzag', 'Red sandstone ridges at the Flaming Cliffs of Bayanzag'),
  ulaanbaatar: photo('ulaanbaatar', 'The skyline of Ulaanbaatar seen from Zaisan Hill'),
  olgii: photo('olgii', 'The low rooftops of Ölgii in western Mongolia'),
  lakeShore: photo('khuvsgul-shore', 'Trees along the stony shore of Lake Khövsgöl'),
  moron: photo('moron-market', 'Shops and market stalls in central Mörön'),
  turtleRock: photo('terelj-turtle-rock', 'Turtle Rock rising against the sky in Gorkhi-Terelj National Park'),
  iceCave: photo('ice-cave', 'Looking out from a blue ice cave towards a rocky mountainside'),
  iceGrotto: photo('ice-grotto', 'Icicles hanging over a frozen lake, with two vans parked on the ice'),
  aboutHero: photo('about-hero', 'Sunlit mountain ridges and green grassland in Mongolia below a sky of rain clouds'),
  aboutClouds: photo('about-clouds', 'Feathery white cirrus clouds streaking across a deep blue sky'),
  aboutNomad: photo('about-nomad', 'Two mounted herders guiding a herd of horses through a river in western Mongolia'),
  aboutJourney: photo('about-journey', 'An off-road van following a dirt track across the green steppe of Khentii, Mongolia'),
};

export type Photo = PhotoDTO;

// Ids and names live in @cirrus/db/types; the location, photo and description are web-only.
const regionDetails = {
  gobi: { location: 'Southern Mongolia', photo: photos.dunes, description: 'Follow camel tracks into the Singing Dunes and watch the Flaming Cliffs turn red at sunset.' },
  altai: { location: 'Western Mongolia', photo: photos.eagle, description: 'Travel to Bayan-Ölgii, where Kazakh eagle hunters keep a tradition alive among the Altai peaks.' },
  khuvsgul: { location: 'Northern Mongolia', photo: photos.lake, description: 'Slow down on the shore of a clear mountain lake, with larch forests and ridgelines all around.' },
  central: { location: 'Central Mongolia', photo: photos.monastery, description: 'Ride across the steppe, spend a night in a felt ger and follow Mongolia’s history to Kharkhorin.' },
} satisfies Record<RegionId, { location: string; photo: Photo; description: string }>;

export const regions = [
  { ...REGIONS[0], ...regionDetails.gobi },
  { ...REGIONS[1], ...regionDetails.altai },
  { ...REGIONS[2], ...regionDetails.khuvsgul },
  { ...REGIONS[3], ...regionDetails.central },
] as const;

export const lengths = [
  { id: 'short', label: '1–4 days', min: 1, max: 4 },
  { id: 'week', label: '5–7 days', min: 5, max: 7 },
  { id: 'long', label: '8+ days', min: 8, max: Infinity },
];

export const seasons = SEASONS;

export function readFilters(form: HTMLFormElement) {
  const values = new URLSearchParams();
  for (const [key, value] of new FormData(form)) if (typeof value === 'string' && value) values.set(key, value);
  return values;
}

export type ItineraryStop = TourDTO['itinerary'][number];

/** Journey slugs suggested as gifts on the gift page and in the New Year section. */
export const giftTours = ['steppe-and-ger-stay', 'khuvsgul-lake-escape', 'gobi-desert-odyssey'] as const;

export const stories = [
  { title: 'The singing dunes', place: 'Khongoryn Els · South Gobi', photo: photos.dunes, tour: 'gobi-desert-odyssey', text: 'Climb a ridge of sand before the heat arrives. The dunes of Khongoryn Els are called the Singing Dunes for the low sound the sand can make as it moves.' },
  { title: 'A home that moves', place: 'The central steppe', photo: photos.ger, tour: 'steppe-and-ger-stay', text: 'Step over the threshold of a ger. Its round felt walls and wooden frame can come down and travel with a household as families move between seasonal pastures.' },
  { title: 'Raised with eagles', place: 'Bayan-Ölgii · Western Mongolia', photo: photos.eagle, tour: 'altai-eagle-country', text: 'In the valleys of the Altai, Kazakh hunters pass on the skill of hunting with golden eagles. It begins with months of care and patient training.' },
  { title: 'The sound of Naadam', place: 'The summer festival', photo: photos.naadam, tour: 'naadam-and-the-steppe', text: 'Hear the crowd at the wrestling arena, then follow the horse races onto the open steppe. Archery is the third of Naadam’s traditional sports.' },
  { title: 'The road to Karakorum', place: 'Orkhon Valley · Central Mongolia', photo: photos.monastery, tour: 'naadam-and-the-steppe', text: 'Follow the Orkhon Valley to Karakorum, the old capital of Chinggis Khaan’s Mongol Empire. Nearby, the white stupas of Erdene Zuu mark a later chapter in the valley’s history.' },
];

export const questions = [
  { question: 'When is a good time to visit Mongolia?', answer: 'Summer is a good starting point for steppe stays and Lake Khövsgöl. July brings Naadam. Spring and autumn suit many Gobi journeys, and winter trips call for a flexible route and cold-weather preparation.' },
  { question: 'Can I build a private itinerary?', answer: 'Use the trip planner to put together a brief with your dates, group size and interests. You can start from one of the suggested routes or describe a trip of your own.' },
  { question: 'What is a ger stay like?', answer: 'A ger is a round, felt-covered dwelling. A stay can range from a family ger with simple facilities to a camp with shared bathrooms. Ask what facilities are available on your route before you travel.' },
  { question: 'Can I plan a trip from Mongolia to another country?', answer: 'Yes. Choose “Outbound from Mongolia” in the trip planner and include your destination, departure city and approximate travel dates.' },
];
