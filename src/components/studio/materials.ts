export interface ShowcaseMaterial {
  id: string;
  name: string;
  collection: string;
  surface: 'Floor' | 'Wall';
  finish: string;
  swatchSrc: string;
  previewSrc: string;
}

export const SHOWCASE_MATERIALS: ShowcaseMaterial[] = [
  {
    id: 'terracotta',
    name: 'Siena Terracotta',
    collection: 'Porcelain Floor Tile',
    surface: 'Floor',
    finish: 'Matte · 600×600 mm',
    swatchSrc: '/images/swatch-terracotta.jpg',
    previewSrc: '/images/preview-terracotta.jpg',
  },
  {
    id: 'oak',
    name: 'Smoked European Oak',
    collection: 'Engineered Flooring',
    surface: 'Floor',
    finish: 'Brushed Satin · Wide Plank',
    swatchSrc: '/images/swatch-oak.jpg',
    previewSrc: '/images/preview-oak.jpg',
  },
  {
    id: 'calacatta',
    name: 'Calacatta Viola',
    collection: 'Honed Marble Slab',
    surface: 'Floor',
    finish: 'Honed · Large Format',
    swatchSrc: '/images/swatch-calacatta.jpg',
    previewSrc: '/images/preview-calacatta.jpg',
  },
  {
    id: 'travertine',
    name: 'Roman Travertine',
    collection: 'Natural Stone Tile',
    surface: 'Floor',
    finish: 'Vein-cut · Unfilled',
    swatchSrc: '/images/swatch-travertine.jpg',
    previewSrc: '/images/preview-travertine.jpg',
  },
  {
    id: 'limewash',
    name: 'Mineral Sage',
    collection: 'Limewash Wall Finish',
    surface: 'Wall',
    finish: 'Hand-troweled Matte',
    swatchSrc: '/images/swatch-limewash.jpg',
    previewSrc: '/images/preview-limewash.jpg',
  },
  {
    id: 'granite',
    name: 'Basalt Speckle',
    collection: 'Architectural Granite',
    surface: 'Floor',
    finish: 'Flamed · Slip-Resistant',
    swatchSrc: '/images/swatch-granite.jpg',
    previewSrc: '/images/preview-granite.jpg',
  },
];
