// Snapshot copied from apps/web/src/travel.ts and apps/web/src/gear.ts at commit 99264e1.

import type { Interest, RegionId, SeasonId } from '../types.js';

export type CatalogPhotoSnapshot = {
  file: string;
  alt: string;
};

export type CatalogItinerarySnapshot = {
  days: string;
  title: string;
  description: string;
  place: string;
  photo: CatalogPhotoSnapshot;
};

export type CatalogTourSnapshot = {
  id: string;
  name: string;
  region: RegionId;
  days: number;
  seasons: SeasonId[];
  timing: string;
  type: string;
  photo: CatalogPhotoSnapshot;
  introduction: string;
  itinerary: CatalogItinerarySnapshot[];
};

export type CatalogGearSnapshot = {
  id: string;
  name: string;
  why: string;
  priceCents: number;
  merch?: boolean;
  essential?: boolean;
  regions?: RegionId[];
  seasons?: SeasonId[];
  interests?: Interest[];
};

export const catalogPhotos = {
  dunes: { file: 'gobi-dunes', alt: 'Ridges of the Khongoryn Els sand dunes in southern Mongolia' },
  eagle: { file: 'altai-eagle', alt: 'A Kazakh eagle hunter and his golden eagle in western Mongolia' },
  lake: { file: 'khuvsgul', alt: 'Clear blue water along a rocky shore of Lake Khövsgöl' },
  ger: { file: 'ger', alt: 'A round felt ger on the Mongolian steppe under streaked clouds' },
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
} satisfies Record<string, CatalogPhotoSnapshot>;

export const catalogTours: CatalogTourSnapshot[] = [
  {
    id: 'gobi-desert-odyssey',
    name: 'Gobi Desert Odyssey',
    region: 'gobi',
    days: 8,
    seasons: ['spring', 'summer', 'autumn'],
    timing: 'Spring to autumn',
    type: 'Desert road trip',
    photo: catalogPhotos.dunes,
    introduction:
      'Cross the southern Gobi from the shaded walls of Yolyn Am to the open sands of Khongoryn Els. Spend the last light of the day among the rust-red cliffs of Bayanzag.',
    itinerary: [
      {
        days: 'Days 1–2',
        title: 'Ulaanbaatar to the South Gobi',
        place: 'South Gobi',
        photo: catalogPhotos.southGobi,
        description:
          'Start in the capital and head south into the desert steppe. Allow time to settle into the long drives and stop for views along the way.',
      },
      {
        days: 'Days 3–4',
        title: 'Yolyn Am and the Singing Dunes',
        place: 'Yolyn Am',
        photo: catalogPhotos.yolynAm,
        description:
          'Walk into the narrow gorge of Yolyn Am, then continue to Khongoryn Els for a dune walk and time in a ger camp.',
      },
      {
        days: 'Days 5–6',
        title: 'The Flaming Cliffs',
        place: 'Bayanzag',
        photo: catalogPhotos.bayanzag,
        description:
          'Explore the sandstone formations of Bayanzag and look out across the desert from the cliff edge at golden hour.',
      },
      {
        days: 'Days 7–8',
        title: 'Return to Ulaanbaatar',
        place: 'Ulaanbaatar',
        photo: catalogPhotos.ulaanbaatar,
        description: 'Head back through the open steppe, breaking up the drive before your final day in the capital.',
      },
    ],
  },
  {
    id: 'altai-eagle-country',
    name: 'Into Eagle Country',
    region: 'altai',
    days: 7,
    seasons: ['summer', 'autumn'],
    timing: 'Summer and autumn',
    type: 'Culture and mountains',
    photo: catalogPhotos.eagle,
    introduction:
      'Head west to Bayan-Ölgii for mountain valleys, Kazakh hospitality and a closer look at the relationship between hunters and golden eagles.',
    itinerary: [
      {
        days: 'Days 1–2',
        title: 'From the capital to Ölgii',
        place: 'Ölgii',
        photo: catalogPhotos.olgii,
        description: 'Begin in Ulaanbaatar, then make your way to the western gateway of Ölgii.',
      },
      {
        days: 'Days 3–5',
        title: 'Bayan-Ölgii and the Altai',
        place: 'Bayan-Ölgii',
        photo: catalogPhotos.eagle,
        description:
          'Visit the valleys of the Altai and, when hosts are available, learn how a Kazakh eagle hunter trains and cares for a golden eagle.',
      },
      {
        days: 'Days 6–7',
        title: 'Back through Ölgii',
        place: 'Ulaanbaatar',
        photo: catalogPhotos.ulaanbaatar,
        description: 'Make time for the town and a final meal before returning to Ulaanbaatar.',
      },
    ],
  },
  {
    id: 'khuvsgul-lake-escape',
    name: 'The Blue of Khövsgöl',
    region: 'khuvsgul',
    days: 6,
    seasons: ['summer', 'autumn'],
    timing: 'Summer and early autumn',
    type: 'Lake and forest',
    photo: catalogPhotos.lake,
    introduction:
      'Trade the city for larch forests and the blue water of Lake Khövsgöl. Leave the schedule loose enough for slow mornings on the shore.',
    itinerary: [
      {
        days: 'Days 1–2',
        title: 'North to the lake',
        place: 'Lake Khövsgöl',
        photo: catalogPhotos.lake,
        description: 'Travel via Mörön to the southern shore of Lake Khövsgöl and settle into a lakeside base.',
      },
      {
        days: 'Days 3–5',
        title: 'Larch forests and lake mornings',
        place: 'Lake Khövsgöl shoreline',
        photo: catalogPhotos.lakeShore,
        description:
          'Follow shoreline trails, walk through larch forest and make room for a horseback outing if conditions suit your group.',
      },
      {
        days: 'Day 6',
        title: 'Return from the north',
        place: 'Mörön',
        photo: catalogPhotos.moron,
        description: 'Take a last walk by the water before returning via Mörön.',
      },
    ],
  },
  {
    id: 'steppe-and-ger-stay',
    name: 'A Night on the Steppe',
    region: 'central',
    days: 3,
    seasons: ['spring', 'summer', 'autumn', 'winter'],
    timing: 'Year-round, weather permitting',
    type: 'Ger stay',
    photo: catalogPhotos.ger,
    introduction:
      'Leave Ulaanbaatar behind for open grassland, a warm stove and a night in a traditional felt ger near Gorkhi-Terelj.',
    itinerary: [
      {
        days: 'Day 1',
        title: 'Out into Gorkhi-Terelj',
        place: 'Turtle Rock, Gorkhi-Terelj',
        photo: catalogPhotos.turtleRock,
        description:
          'Drive into the park, take an easy walk among the granite formations and get settled in a ger.',
      },
      {
        days: 'Day 2',
        title: 'A day on the steppe',
        place: 'Gorkhi-Terelj steppe',
        photo: catalogPhotos.terelj,
        description:
          'Spend time outdoors at the pace of the group. Where a host visit can be arranged, share milk tea and learn how a ger is put together.',
      },
      {
        days: 'Day 3',
        title: 'A slow morning, then the city',
        place: 'Ulaanbaatar',
        photo: catalogPhotos.ulaanbaatar,
        description: 'Wake with the light, take one final walk and head back to Ulaanbaatar.',
      },
    ],
  },
  {
    id: 'naadam-and-the-steppe',
    name: 'Naadam & the Steppe',
    region: 'central',
    days: 6,
    seasons: ['summer'],
    timing: 'July, subject to the festival programme',
    type: 'Festival and heritage',
    photo: catalogPhotos.naadam,
    introduction:
      'Experience Mongolia’s summer celebration through wrestling, archery and horse racing, then travel west to Kharkhorin and Erdene Zuu monastery.',
    itinerary: [
      {
        days: 'Days 1–3',
        title: 'Naadam in Ulaanbaatar',
        place: 'Naadam horse races',
        photo: catalogPhotos.naadam,
        description:
          'Build your stay around the festival programme, with time for the arena events and the horse races out on the steppe.',
      },
      {
        days: 'Days 4–5',
        title: 'Kharkhorin and Erdene Zuu',
        place: 'Erdene Zuu, Kharkhorin',
        photo: catalogPhotos.monastery,
        description:
          'Follow the road to the area of the former Mongol Empire capital and visit the grounds of Erdene Zuu monastery.',
      },
      {
        days: 'Day 6',
        title: 'Return to the capital',
        place: 'Ulaanbaatar',
        photo: catalogPhotos.ulaanbaatar,
        description: 'Cross the central steppe back to Ulaanbaatar.',
      },
    ],
  },
  {
    id: 'khuvsgul-ice-caves',
    name: 'Khövsgöl on Ice',
    region: 'khuvsgul',
    days: 5,
    seasons: ['winter'],
    timing: 'Midwinter to early March, while the ice holds',
    type: 'Winter and ice',
    photo: catalogPhotos.iceCave,
    introduction:
      'See Lake Khövsgöl after it freezes solid. Cross the ice with a local driver to grottoes hung with icicles, then come back to a warm stove at the end of each day.',
    itinerary: [
      {
        days: 'Days 1–2',
        title: 'North to the frozen lake',
        place: 'Mörön',
        photo: catalogPhotos.moron,
        description:
          'Travel from Ulaanbaatar to Mörön, then continue north to Khatgal on the southern shore of the lake.',
      },
      {
        days: 'Days 3–4',
        title: 'Ice grottoes and blue ice',
        place: 'Frozen Lake Khövsgöl',
        photo: catalogPhotos.iceGrotto,
        description:
          'Head out onto the ice with an experienced driver when conditions allow, stopping at icicle-hung grottoes and fields of clear, cracked ice along the shore.',
      },
      {
        days: 'Day 5',
        title: 'Back to the capital',
        place: 'Ulaanbaatar',
        photo: catalogPhotos.ulaanbaatar,
        description: 'Leave the lake behind and return via Mörön to Ulaanbaatar.',
      },
    ],
  },
];

const warm: SeasonId[] = ['spring', 'summer', 'autumn'];

export const catalogGear: CatalogGearSnapshot[] = [
  {
    id: 'poncho',
    name: 'Packable rain poncho',
    why: 'Summer showers roll across the steppe fast. Folds to the size of a fist.',
    priceCents: 776,
    essential: true,
    seasons: warm,
    interests: ['Horse riding', 'Hiking'],
  },
  {
    id: 'umbrella',
    name: 'Compact travel umbrella',
    why: 'Shade on bright Gobi afternoons, shelter when the rain comes in.',
    priceCents: 970,
    regions: ['gobi', 'central', 'khuvsgul'],
    seasons: warm,
  },
  {
    id: 'sun-hat',
    name: 'Wide-brim sun hat',
    why: 'There is little shade in the desert. A chin strap keeps it on in the wind.',
    priceCents: 887,
    regions: ['gobi'],
    seasons: warm,
    interests: ['Hiking', 'Photography'],
  },
  {
    id: 'gaiter',
    name: 'Sand & dust neck gaiter',
    why: 'Keeps wind-blown sand and dust off your face on dunes and dirt roads.',
    priceCents: 499,
    regions: ['gobi', 'altai'],
  },
  {
    id: 'sunglasses',
    name: 'Polarised sunglasses',
    why: 'Cuts the glare of desert sun, snowfields and frozen lake ice.',
    priceCents: 1247,
    regions: ['gobi', 'khuvsgul', 'altai'],
    interests: ['Photography'],
  },
  {
    id: 'headlamp',
    name: 'Rechargeable headlamp',
    why: 'Ger camps get very dark once the stove dies down.',
    priceCents: 1081,
    essential: true,
    interests: ['Ger stays', 'Nomad families'],
  },
  {
    id: 'power-bank',
    name: 'Power bank, 20,000 mAh',
    why: 'Charging points are few once you leave the city.',
    priceCents: 1912,
    essential: true,
    interests: ['Photography'],
  },
  {
    id: 'riding-gloves',
    name: 'Horse-riding gloves',
    why: 'A better grip on the reins and no blisters after a long ride.',
    priceCents: 804,
    interests: ['Horse riding', 'Naadam & festivals'],
  },
  {
    id: 'bug-net',
    name: 'Insect repellent & head net',
    why: 'Lakeside and forest evenings bring out the midges in summer.',
    priceCents: 610,
    regions: ['khuvsgul'],
    seasons: ['summer'],
    interests: ['Hiking', 'Wildlife'],
  },
  {
    id: 'dry-bag',
    name: 'Waterproof dry bag, 20 L',
    why: 'Keeps cameras and spare layers dry by the lake or on horseback.',
    priceCents: 1053,
    regions: ['khuvsgul'],
    interests: ['Horse riding', 'Photography'],
  },
  {
    id: 'base-layer',
    name: 'Merino thermal base layer',
    why: 'Mountain nights and winter days drop well below freezing.',
    priceCents: 3298,
    regions: ['altai'],
    seasons: ['autumn', 'winter', 'spring'],
  },
  {
    id: 'warmers',
    name: 'Hand & toe warmers, 10 pairs',
    why: 'Instant heat for long stops out on the ice or in the snow.',
    priceCents: 693,
    seasons: ['winter'],
  },
  {
    id: 'ice-cleats',
    name: 'Ice cleats',
    why: 'Steady footing on frozen Lake Khövsgöl and icy trails.',
    priceCents: 1330,
    regions: ['khuvsgul'],
    seasons: ['winter'],
  },
  {
    id: 'bottle',
    name: 'Insulated steel bottle',
    why: 'Hot milk tea in winter, cold water in the Gobi heat.',
    priceCents: 1164,
    essential: true,
  },
  {
    id: 'camp-mug',
    name: 'Cirrus Tours enamel camp mug',
    why: 'For milk tea at the ger, and a keepsake once you are home.',
    priceCents: 831,
    merch: true,
  },
  {
    id: 'cap',
    name: 'Cirrus Tours cap',
    why: 'Embroidered cloud logo, breathable cotton, adjustable strap.',
    priceCents: 1053,
    merch: true,
  },
  {
    id: 'tote',
    name: 'Cirrus Tours canvas tote',
    why: 'Carries market finds from Ulaanbaatar and folds flat in a bag.',
    priceCents: 720,
    merch: true,
  },
];
