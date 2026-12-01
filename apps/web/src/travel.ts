import { REGIONS, SEASONS, type RegionId } from '@cirrus/db/types';

export const photos = {
  dunes: { file: 'gobi-dunes', alt: 'Ridges of the Khongoryn Els sand dunes in southern Mongolia' },
  eagle: { file: 'altai-eagle', alt: 'A Kazakh eagle hunter and his golden eagle in western Mongolia' },
  lake: { file: 'khuvsgul', alt: 'Clear blue water along a rocky shore of Lake Khövsgöl' },
  ger: { file: 'ger', alt: 'A round felt ger on the Mongolian steppe under streaked clouds' },
  sunset: { file: 'ger-sunset', alt: 'Two Mongolian gers below an orange sunset' },
  naadam: { file: 'naadam', alt: 'A young horseback rider at a Naadam race' },
  terelj: { file: 'terelj', alt: 'A green hillside in Gorkhi-Terelj National Park under a blue sky' },
  monastery: { file: 'erdene-zuu', alt: 'The white stupas of Erdene Zuu monastery catching the evening light' },
  southGobi: { file: 'south-gobi', alt: 'Open desert steppe below the dunes and ridges of Khongoryn Els' },
  yolynAm: { file: 'yolyn-am', alt: 'Riders in the green valley of Yolyn Am beneath rocky mountain slopes' },
  bayanzag: { file: 'bayanzag', alt: 'Red sandstone ridges at the Flaming Cliffs of Bayanzag' },
  ulaanbaatar: { file: 'ulaanbaatar', alt: 'The skyline of Ulaanbaatar seen from Zaisan Hill' },
  olgii: { file: 'olgii', alt: 'The low rooftops of Ölgii in western Mongolia' },
  lakeShore: { file: 'khuvsgul-shore', alt: 'Trees along the stony shore of Lake Khövsgöl' },
  moron: { file: 'moron-market', alt: 'Shops and market stalls in central Mörön' },
  turtleRock: { file: 'terelj-turtle-rock', alt: 'Turtle Rock rising against the sky in Gorkhi-Terelj National Park' },
  iceCave: { file: 'ice-cave', alt: 'Looking out from a blue ice cave towards a rocky mountainside' },
  iceGrotto: { file: 'ice-grotto', alt: 'Icicles hanging over a frozen lake, with two vans parked on the ice' },
  aboutHero: { file: 'about-hero', alt: 'Sunlit mountain ridges and green grassland in Mongolia below a sky of rain clouds' },
  aboutClouds: { file: 'about-clouds', alt: 'Feathery white cirrus clouds streaking across a deep blue sky' },
  aboutNomad: { file: 'about-nomad', alt: 'Two mounted herders guiding a herd of horses through a river in western Mongolia' },
  aboutJourney: { file: 'about-journey', alt: 'An off-road van following a dirt track across the green steppe of Khentii, Mongolia' },
};

export type Photo = (typeof photos)[keyof typeof photos];
export const photoUrl = (photo: Photo) => '/photos/' + photo.file + '.webp';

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

export type ItineraryStop = {
  days: string;
  title: string;
  description: string;
  place: string;
  photo: Photo;
};

type Tour = {
  id: string;
  name: string;
  region: (typeof regions)[number]['id'];
  days: number;
  seasons: (typeof seasons)[number]['id'][];
  timing: string;
  type: string;
  photo: Photo;
  introduction: string;
  itinerary: ItineraryStop[];
};

export const tours: Tour[] = [
  {
    id: 'gobi-desert-odyssey', name: 'Gobi Desert Odyssey', region: 'gobi', days: 8,
    seasons: ['spring', 'summer', 'autumn'], timing: 'Spring to autumn', type: 'Desert road trip', photo: photos.dunes,
    introduction: 'Cross the southern Gobi from the shaded walls of Yolyn Am to the open sands of Khongoryn Els. Spend the last light of the day among the rust-red cliffs of Bayanzag.',
    itinerary: [
      { days: 'Days 1–2', title: 'Ulaanbaatar to the South Gobi', place: 'South Gobi', photo: photos.southGobi, description: 'Start in the capital and head south into the desert steppe. Allow time to settle into the long drives and stop for views along the way.' },
      { days: 'Days 3–4', title: 'Yolyn Am and the Singing Dunes', place: 'Yolyn Am', photo: photos.yolynAm, description: 'Walk into the narrow gorge of Yolyn Am, then continue to Khongoryn Els for a dune walk and time in a ger camp.' },
      { days: 'Days 5–6', title: 'The Flaming Cliffs', place: 'Bayanzag', photo: photos.bayanzag, description: 'Explore the sandstone formations of Bayanzag and look out across the desert from the cliff edge at golden hour.' },
      { days: 'Days 7–8', title: 'Return to Ulaanbaatar', place: 'Ulaanbaatar', photo: photos.ulaanbaatar, description: 'Head back through the open steppe, breaking up the drive before your final day in the capital.' },
    ],
  },
  {
    id: 'altai-eagle-country', name: 'Into Eagle Country', region: 'altai', days: 7,
    seasons: ['summer', 'autumn'], timing: 'Summer and autumn', type: 'Culture and mountains', photo: photos.eagle,
    introduction: 'Head west to Bayan-Ölgii for mountain valleys, Kazakh hospitality and a closer look at the relationship between hunters and golden eagles.',
    itinerary: [
      { days: 'Days 1–2', title: 'From the capital to Ölgii', place: 'Ölgii', photo: photos.olgii, description: 'Begin in Ulaanbaatar, then make your way to the western gateway of Ölgii.' },
      { days: 'Days 3–5', title: 'Bayan-Ölgii and the Altai', place: 'Bayan-Ölgii', photo: photos.eagle, description: 'Visit the valleys of the Altai and, when hosts are available, learn how a Kazakh eagle hunter trains and cares for a golden eagle.' },
      { days: 'Days 6–7', title: 'Back through Ölgii', place: 'Ulaanbaatar', photo: photos.ulaanbaatar, description: 'Make time for the town and a final meal before returning to Ulaanbaatar.' },
    ],
  },
  {
    id: 'khuvsgul-lake-escape', name: 'The Blue of Khövsgöl', region: 'khuvsgul', days: 6,
    seasons: ['summer', 'autumn'], timing: 'Summer and early autumn', type: 'Lake and forest', photo: photos.lake,
    introduction: 'Trade the city for larch forests and the blue water of Lake Khövsgöl. Leave the schedule loose enough for slow mornings on the shore.',
    itinerary: [
      { days: 'Days 1–2', title: 'North to the lake', place: 'Lake Khövsgöl', photo: photos.lake, description: 'Travel via Mörön to the southern shore of Lake Khövsgöl and settle into a lakeside base.' },
      { days: 'Days 3–5', title: 'Larch forests and lake mornings', place: 'Lake Khövsgöl shoreline', photo: photos.lakeShore, description: 'Follow shoreline trails, walk through larch forest and make room for a horseback outing if conditions suit your group.' },
      { days: 'Day 6', title: 'Return from the north', place: 'Mörön', photo: photos.moron, description: 'Take a last walk by the water before returning via Mörön.' },
    ],
  },
  {
    id: 'steppe-and-ger-stay', name: 'A Night on the Steppe', region: 'central', days: 3,
    seasons: ['spring', 'summer', 'autumn', 'winter'], timing: 'Year-round, weather permitting', type: 'Ger stay', photo: photos.ger,
    introduction: 'Leave Ulaanbaatar behind for open grassland, a warm stove and a night in a traditional felt ger near Gorkhi-Terelj.',
    itinerary: [
      { days: 'Day 1', title: 'Out into Gorkhi-Terelj', place: 'Turtle Rock, Gorkhi-Terelj', photo: photos.turtleRock, description: 'Drive into the park, take an easy walk among the granite formations and get settled in a ger.' },
      { days: 'Day 2', title: 'A day on the steppe', place: 'Gorkhi-Terelj steppe', photo: photos.terelj, description: 'Spend time outdoors at the pace of the group. Where a host visit can be arranged, share milk tea and learn how a ger is put together.' },
      { days: 'Day 3', title: 'A slow morning, then the city', place: 'Ulaanbaatar', photo: photos.ulaanbaatar, description: 'Wake with the light, take one final walk and head back to Ulaanbaatar.' },
    ],
  },
  {
    id: 'naadam-and-the-steppe', name: 'Naadam & the Steppe', region: 'central', days: 6,
    seasons: ['summer'], timing: 'July, subject to the festival programme', type: 'Festival and heritage', photo: photos.naadam,
    introduction: 'Experience Mongolia’s summer celebration through wrestling, archery and horse racing, then travel west to Kharkhorin and Erdene Zuu monastery.',
    itinerary: [
      { days: 'Days 1–3', title: 'Naadam in Ulaanbaatar', place: 'Naadam horse races', photo: photos.naadam, description: 'Build your stay around the festival programme, with time for the arena events and the horse races out on the steppe.' },
      { days: 'Days 4–5', title: 'Kharkhorin and Erdene Zuu', place: 'Erdene Zuu, Kharkhorin', photo: photos.monastery, description: 'Follow the road to the area of the former Mongol Empire capital and visit the grounds of Erdene Zuu monastery.' },
      { days: 'Day 6', title: 'Return to the capital', place: 'Ulaanbaatar', photo: photos.ulaanbaatar, description: 'Cross the central steppe back to Ulaanbaatar.' },
    ],
  },  {
    id: 'khuvsgul-ice-caves', name: 'Khövsgöl on Ice', region: 'khuvsgul', days: 5,
    seasons: ['winter'], timing: 'Midwinter to early March, while the ice holds', type: 'Winter and ice',
    photo: photos.iceCave,
    introduction: 'See Lake Khövsgöl after it freezes solid. Cross the ice with a local driver to grottoes hung with icicles, then come back to a warm stove at the end of each day.',
    itinerary: [
      { days: 'Days 1–2', title: 'North to the frozen lake', place: 'Mörön', photo: photos.moron, description: 'Travel from Ulaanbaatar to Mörön, then continue north to Khatgal on the southern shore of the lake.' },
      { days: 'Days 3–4', title: 'Ice grottoes and blue ice', place: 'Frozen Lake Khövsgöl', photo: photos.iceGrotto, description: 'Head out onto the ice with an experienced driver when conditions allow, stopping at icicle-hung grottoes and fields of clear, cracked ice along the shore.' },
      { days: 'Day 5', title: 'Back to the capital', place: 'Ulaanbaatar', photo: photos.ulaanbaatar, description: 'Leave the lake behind and return via Mörön to Ulaanbaatar.' },
    ],
  },
];

/** Journeys suggested as gifts on the gift page and in the New Year section. */
export const giftTours = ['steppe-and-ger-stay', 'khuvsgul-lake-escape', 'gobi-desert-odyssey']
  .map((id) => tours.find((tour) => tour.id === id)!);

export const stories = [
  { title: 'The singing dunes', place: 'Khongoryn Els · South Gobi', photo: photos.dunes, tour: tours[0].id, text: 'Climb a ridge of sand before the heat arrives. The dunes of Khongoryn Els are called the Singing Dunes for the low sound the sand can make as it moves.' },
  { title: 'A home that moves', place: 'The central steppe', photo: photos.ger, tour: tours[3].id, text: 'Step over the threshold of a ger. Its round felt walls and wooden frame can come down and travel with a household as families move between seasonal pastures.' },
  { title: 'Raised with eagles', place: 'Bayan-Ölgii · Western Mongolia', photo: photos.eagle, tour: tours[1].id, text: 'In the valleys of the Altai, Kazakh hunters pass on the skill of hunting with golden eagles. It begins with months of care and patient training.' },
  { title: 'The sound of Naadam', place: 'The summer festival', photo: photos.naadam, tour: tours[4].id, text: 'Hear the crowd at the wrestling arena, then follow the horse races onto the open steppe. Archery is the third of Naadam’s traditional sports.' },
  { title: 'The road to Karakorum', place: 'Orkhon Valley · Central Mongolia', photo: photos.monastery, tour: tours[4].id, text: 'Follow the Orkhon Valley to Karakorum, the old capital of Chinggis Khaan’s Mongol Empire. Nearby, the white stupas of Erdene Zuu mark a later chapter in the valley’s history.' },
];

export const questions = [
  { question: 'When is a good time to visit Mongolia?', answer: 'Summer is a good starting point for steppe stays and Lake Khövsgöl. July brings Naadam. Spring and autumn suit many Gobi journeys, and winter trips call for a flexible route and cold-weather preparation.' },
  { question: 'Can I build a private itinerary?', answer: 'Use the trip planner to put together a brief with your dates, group size and interests. You can start from one of the suggested routes or describe a trip of your own.' },
  { question: 'What is a ger stay like?', answer: 'A ger is a round, felt-covered dwelling. A stay can range from a family ger with simple facilities to a camp with shared bathrooms. Ask what facilities are available on your route before you travel.' },
  { question: 'Can I plan a trip from Mongolia to another country?', answer: 'Yes. Choose “Outbound from Mongolia” in the trip planner and include your destination, departure city and approximate travel dates.' },
];
