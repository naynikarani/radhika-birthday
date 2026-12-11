export interface RealmNavItem {
  id: string;
  label: string;
}

export const REALM_SECTIONS: readonly RealmNavItem[] = [
  { id: 'particle-carousel', label: 'Stardust Reel' },
  { id: 'memory-universe', label: 'Dream Gallery' },
  { id: 'blooming-garden', label: 'Blooming Sky' },
  { id: 'birthday-cake', label: 'The Cake' },
  { id: 'keepsakes-realm', label: 'Keepsakes' },
  { id: 'guestbook-realm', label: 'Wishes' },
];

export interface KeepsakeData {
  id: string;
  kind: 'envelope' | 'locket' | 'crystal' | 'book';
  label: string;
  title: string;
  subtitle: string;
  message: string;
  color: string;
  position: [number, number, number];
}

export interface BlossomNote {
  id: string;
  title: string;
  message: string;
  position: [number, number, number];
  color: string;
  scale: number;
}

export interface HeartWish {
  id: string;
  title: string;
  message: string;
  position: [number, number, number];
  color: string;
}

export const INTRO_COPY = {
  lineOne: 'Some people make the world a little more beautiful.',
  lineTwo: 'Today, the universe celebrates YOU.',
  greeting: 'Happy Birthday,',
  name: 'Radhika ♡',
  enterLabel: 'Enter My Little Universe',
  skipLabel: 'Skip',
};

export const BIRTHDAY_LETTER = {
  eyebrow: 'A Birthday Note · Editable Letter',
  heading: 'Dearest Radhika,',
  paragraphs: [
    '[Editable message] This little dreamscape was woven out of pink clouds, starlight, and quiet magic—just to remind you how rare and luminous your warmth truly is.',
    '[Editable message] May every day of this new year feel soft on your heart: full of gentle mornings, laughter that lingers, small unexpected miracles, and dreams that bloom effortlessly.',
    '[Editable message] Keep shining in your own lovely way. Today and always, you are deeply celebrated.',
  ],
  signature: 'With all the warmth in the stars ♡',
};

export const KEEPSAKES: readonly KeepsakeData[] = [
  {
    id: 'keepsake-envelope',
    kind: 'envelope',
    label: 'First Keepsake',
    title: 'The Pearl Envelope',
    subtitle: 'Folded from moonlit silk',
    message:
      '[Editable keepsake] May every quiet wish you carry find its way to you in the gentlest, brightest ways this year.',
    color: '#f6dce8',
    position: [-3.3, 0.25, 0.3],
  },
  {
    id: 'keepsake-locket',
    kind: 'locket',
    label: 'Second Keepsake',
    title: 'Celestial Glass Locket',
    subtitle: 'Holding a spark of starlight',
    message:
      '[Editable keepsake] You make ordinary days feel a little softer and much more magical just by being in them.',
    color: '#e9d2a5',
    position: [-1.1, -0.25, -0.35],
  },
  {
    id: 'keepsake-crystal',
    kind: 'crystal',
    label: 'Third Keepsake',
    title: 'Glowing Memory Crystal',
    subtitle: 'Faceted in lavender light',
    message:
      '[Editable keepsake] Here is to new adventures, bright horizons, and sweet memories waiting just ahead of you.',
    color: '#c9b9f1',
    position: [1.1, 0.3, -0.2],
  },
  {
    id: 'keepsake-book',
    kind: 'book',
    label: 'Fourth Keepsake',
    title: 'Miniature Magical Storybook',
    subtitle: 'Pages for a brand-new chapter',
    message:
      '[Editable keepsake] May this next chapter be your happiest, kindest, and most enchanting one yet.',
    color: '#f7d7c4',
    position: [3.3, -0.15, 0.4],
  },
];

export const BLOSSOM_NOTES: readonly BlossomNote[] = [
  {
    id: 'blossom-1',
    title: 'Blush Peony',
    message: '[Editable flower note] A wish for gentle days and soft pink skies.',
    position: [-2.75, -0.22, 0.4],
    color: '#f6dce8',
    scale: 1.05,
  },
  {
    id: 'blossom-2',
    title: 'Lavender Lotus',
    message: '[Editable flower note] May every dream you plant bloom in its own sweet time.',
    position: [0.0, 0.14, -0.25],
    color: '#c9b9f1',
    scale: 1.18,
  },
  {
    id: 'blossom-3',
    title: 'Peach Blossom',
    message: '[Editable flower note] Sending endless sunshine and sweet laughter your way.',
    position: [2.75, -0.18, 0.35],
    color: '#f7d7c4',
    scale: 1.02,
  },
];

export const HEART_WISHES: readonly HeartWish[] = [
  {
    id: 'heart-1',
    title: 'Rose Quartz Heart',
    message: '[Editable heart note] Wishing you love that feels effortless and warm.',
    position: [-4.2, 1.3, -0.8],
    color: '#f3c6d8',
  },
  {
    id: 'heart-2',
    title: 'Periwinkle Heart',
    message: '[Editable heart note] Wishing you calm nights, bright mornings, and joyful surprises.',
    position: [4.2, 1.1, -0.6],
    color: '#b8c7f5',
  },
];
