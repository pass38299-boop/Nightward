export type OutfitId =
  | 'operative'
  | 'medic'
  | 'hazmat'
  | 'shadow'
  | 'arctic'
  | 'vanguard';

export interface OutfitDefinition {
  id: OutfitId;
  name: string;
  tagline: string;
  price: number;
  requiredLevel: number;
  jacketColor: string;
  sleeveColor: string;
  accentColor: string;
  gloveColor: string;
  skinColor: string;
  pantsColor: string;
  trimHex: string;
  roughness: number;
  metalness: number;
}

export const OUTFITS: OutfitDefinition[] = [
  {
    id: 'operative',
    name: 'Field Operative',
    tagline: 'Standard dark tactical windbreaker & leather gloves',
    price: 0,
    requiredLevel: 1,
    jacketColor: '#2d3942',
    sleeveColor: '#26313a',
    accentColor: '#69c6b0',
    gloveColor: '#191d22',
    skinColor: '#cfa78a',
    pantsColor: '#1d2228',
    trimHex: '#69c6b0',
    roughness: 0.72,
    metalness: 0.14,
  },
  {
    id: 'medic',
    name: 'Night Paramedic',
    tagline: 'High-contrast slate rescue coat with crimson cuffs',
    price: 150,
    requiredLevel: 1,
    jacketColor: '#3c464f',
    sleeveColor: '#343e46',
    accentColor: '#e04c52',
    gloveColor: '#244d61',
    skinColor: '#c99b7c',
    pantsColor: '#1a2026',
    trimHex: '#e04c52',
    roughness: 0.56,
    metalness: 0.18,
  },
  {
    id: 'hazmat',
    name: 'Hazmat Recon',
    tagline: 'Sealed amber bio-containment suit & nitrile gloves',
    price: 280,
    requiredLevel: 2,
    jacketColor: '#b58d2e',
    sleeveColor: '#9c7722',
    accentColor: '#262b30',
    gloveColor: '#161a1e',
    skinColor: '#c79e82',
    pantsColor: '#6b5319',
    trimHex: '#f5be3d',
    roughness: 0.38,
    metalness: 0.24,
  },
  {
    id: 'shadow',
    name: 'Shadow Drifter',
    tagline: 'Matte obsidian stealth shell with brushed titanium trim',
    price: 420,
    requiredLevel: 3,
    jacketColor: '#1a1e24',
    sleeveColor: '#15181e',
    accentColor: '#6f8799',
    gloveColor: '#0e1114',
    skinColor: '#d1ab8f',
    pantsColor: '#121519',
    trimHex: '#8ba4b8',
    roughness: 0.85,
    metalness: 0.22,
  },
  {
    id: 'arctic',
    name: 'Arctic Ghost',
    tagline: 'Weathered frost parka with ice-blue tactical seams',
    price: 600,
    requiredLevel: 4,
    jacketColor: '#bcc7cf',
    sleeveColor: '#a6b3bd',
    accentColor: '#4fa8d9',
    gloveColor: '#2b353e',
    skinColor: '#d6b29a',
    pantsColor: '#45515c',
    trimHex: '#63b8e8',
    roughness: 0.68,
    metalness: 0.12,
  },
  {
    id: 'vanguard',
    name: 'Crimson Vanguard',
    tagline: 'Armored dark-oxblood shell worn by elite survivors',
    price: 850,
    requiredLevel: 5,
    jacketColor: '#591e23',
    sleeveColor: '#46161a',
    accentColor: '#d9a441',
    gloveColor: '#171416',
    skinColor: '#c89a7a',
    pantsColor: '#1d191b',
    trimHex: '#e3b34f',
    roughness: 0.44,
    metalness: 0.36,
  },
];

export const OUTFIT_MAP: Record<OutfitId, OutfitDefinition> = OUTFITS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<OutfitId, OutfitDefinition>,
);

export function getOutfit(id?: string): OutfitDefinition {
  if (id && id in OUTFIT_MAP) return OUTFIT_MAP[id as OutfitId];
  return OUTFIT_MAP.operative;
}

export function xpForNextLevel(level: number): number {
  return 100 + (Math.max(1, level) - 1) * 75;
}
