export interface MemoryItem {
  id: string;
  src: string;
  alt: string;
  poeticTag: string;
  title: string;
  subtitle: string;
  caption: string;
  position: [number, number, number];
  rotation: [number, number, number];
  accentColor: string;
}

export const MEMORIES: readonly MemoryItem[] = [
  {
    id: 'radhika-01',
    src: '/images/radhika-01.jpeg',
    alt: 'Radhika smiling playfully beside a laughing friend',
    poeticTag: 'Memory I · Pink Dusk',
    title: 'A Quiet Spark',
    subtitle: 'Right before the laughter spills',
    caption:
      '[Editable caption] A candid little pause caught between smiles—soft, warm, and full of light.',
    position: [-2.85, -0.22, 0.35],
    rotation: [0.03, 0.24, -0.03],
    accentColor: '#f3c6d8',
  },
  {
    id: 'radhika-02',
    src: '/images/radhika-02.jpeg',
    alt: 'Radhika caught mid-twirl in flowing fabric',
    poeticTag: 'Memory II · Starlight Motion',
    title: 'Drifting in Light',
    subtitle: 'Grace suspended in the breeze',
    caption:
      '[Editable caption] Motion turned into poetry—effortless poise and warmth glowing in the afternoon air.',
    position: [-0.95, 0.14, -0.65],
    rotation: [-0.02, 0.1, 0.02],
    accentColor: '#c9b9f1',
  },
  {
    id: 'radhika-03',
    src: '/images/radhika-03.jpeg',
    alt: 'Radhika standing gracefully in a portrait frame',
    poeticTag: 'Memory III · Pearl Calm',
    title: 'Gentle Radiance',
    subtitle: 'A quiet presence that warms every room',
    caption:
      '[Editable caption] Stillness and kindness in one frame—timeless, gentle, and unmistakably yours.',
    position: [0.95, -0.16, -0.45],
    rotation: [0.02, -0.1, -0.02],
    accentColor: '#e9d2a5',
  },
  {
    id: 'radhika-04',
    src: '/images/radhika-04.jpeg',
    alt: 'Radhika laughing joyfully beside her friend',
    poeticTag: 'Memory IV · Golden Joy',
    title: 'Unfiltered Laughter',
    subtitle: 'The brightest kind of happiness',
    caption:
      '[Editable caption] May this new year bring endless mornings and evenings filled with laughter just like this.',
    position: [2.85, 0.08, 0.3],
    rotation: [-0.03, -0.24, 0.03],
    accentColor: '#f7d7c4',
  },
];
