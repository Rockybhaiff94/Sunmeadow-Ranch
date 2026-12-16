export interface LegalArtworkItem {
  id: string;
  src: string;
  width: number;
  height: number;
  alt: string;
  caption: string;
}

/**
 * Swap or add custom ranch illustrations here without touching page layout code.
 */
export const LEGAL_ARTWORK = {
  heroCottage: {
    id: 'cottage',
    src: '/assets/legal/cottage.webp',
    width: 605,
    height: 415,
    alt: 'Half-timbered thatched farmhouse cottage with flower boxes and stone steps',
    caption: 'Starter farmhouse cottage',
  },
  heroWheelbarrow: {
    id: 'wheelbarrow',
    src: '/assets/legal/wheelbarrow.webp',
    width: 477,
    height: 269,
    alt: 'Wooden wheelbarrow next to a crate of harvested vegetables and a metal watering can',
    caption: 'Harvest crate and wheelbarrow',
  },
  termsBarn: {
    id: 'barn',
    src: '/assets/legal/barn.webp',
    width: 588,
    height: 445,
    alt: 'Red wooden barn with open loft doors, hay bale, fencing, and rooster weathervane',
    caption: 'Ranch barn and hay loft',
  },
  privacyGreenhouse: {
    id: 'greenhouse',
    src: '/assets/legal/greenhouse.webp',
    width: 440,
    height: 329,
    alt: 'Timber and glass greenhouse coop with wooden entry ramp',
    caption: 'Timber glass greenhouse',
  },
} as const satisfies Record<string, LegalArtworkItem>;
