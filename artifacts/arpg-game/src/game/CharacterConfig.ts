export type Gender = 'male' | 'female';

export interface GrudgeStats {
  bio: number;
  neu: number;
  kin: number;
  qnt: number;
  syn: number;
  chr: number;
  ent: number;
  gra: number;
}

export interface StatMeta {
  key: keyof GrudgeStats;
  label: string;
  abbr: string;
  color: string;
  desc: string;
}

export const STAT_TOTAL_POINTS = 24;
export const STAT_MIN = 1;
export const STAT_MAX = 6;
export const STAT_DEFAULT = 2;

export const STAT_META: StatMeta[] = [
  { key: 'bio', abbr: 'BIO', label: 'Biomass',            color: '#4caf50', desc: 'Max health, natural healing, toxin resistance & implant compatibility' },
  { key: 'neu', abbr: 'NEU', label: 'Neural Integrity',   color: '#00bcd4', desc: 'Sanity, psionic defense, AI co-processor cap & neural hack resistance' },
  { key: 'kin', abbr: 'KIN', label: 'Kinetic Efficiency', color: '#ff9800', desc: 'Movement speed, melee damage, stamina regen & zero-G combat' },
  { key: 'qnt', abbr: 'QNT', label: 'Quantum Aptitude',   color: '#9c27b0', desc: 'Tech comprehension, quantum device operation & probability manipulation' },
  { key: 'syn', abbr: 'SYN', label: 'Synthetic Affinity', color: '#2196f3', desc: 'Hacking skill, drone control, AI negotiation & swarm intelligence' },
  { key: 'chr', abbr: 'CHR', label: 'Chronal Stability',  color: '#ffeb3b', desc: 'Temporal anomaly resistance, time perception & causality protection' },
  { key: 'ent', abbr: 'ENT', label: 'Entropic Resistance',color: '#f44336', desc: 'Equipment durability, resource preservation & decay resistance' },
  { key: 'gra', abbr: 'GRA', label: 'Gravitic Harmony',   color: '#009688', desc: 'Fall damage reduction, zero-G adaptation & spatial force manipulation' },
];

export interface CharacterBackground {
  id: string;
  label: string;
  icon: string;
  description: string;
  emphasis: string;
  proficiencies: string[];
}

export const BACKGROUNDS: CharacterBackground[] = [
  {
    id: 'military',
    label: 'Military Veteran',
    icon: '🪖',
    description: 'Hardened by years of conventional and augmented warfare. Trained to survive in hostile environments with minimal resources.',
    emphasis: 'KIN · ENT',
    proficiencies: ['Combat Tactics', 'Survival', 'Weapons Maintenance', 'Field Medicine'],
  },
  {
    id: 'scientist',
    label: 'Research Scientist',
    icon: '🔬',
    description: 'A brilliant academic who understands the quantum fabric of reality. Interfaces with advanced technology intuitively.',
    emphasis: 'QNT · NEU',
    proficiencies: ['Quantum Physics', 'Chemistry', 'Data Analysis', 'Lab Fabrication'],
  },
  {
    id: 'medic',
    label: 'Combat Medic',
    icon: '⚕️',
    description: 'Trained to heal under fire. Deep knowledge of biological systems and organic augmentation technology.',
    emphasis: 'BIO · NEU',
    proficiencies: ['Surgery', 'Pharmacology', 'Anatomy', 'Bio-Augmentation'],
  },
  {
    id: 'engineer',
    label: 'Systems Engineer',
    icon: '⚙️',
    description: 'Masters of machines and networks. Can repair, build, and hack almost any system encountered in the field.',
    emphasis: 'SYN · ENT',
    proficiencies: ['Electronics', 'Robotics', 'Fabrication', 'Network Intrusion'],
  },
  {
    id: 'drifter',
    label: 'Void Drifter',
    icon: '🌌',
    description: 'Spent years in deep space aboard fringe vessels. Adapted to microgravity, extreme cold, and temporal anomalies.',
    emphasis: 'GRA · CHR',
    proficiencies: ['Stellar Navigation', 'Zero-G Operations', 'Ship Systems', 'Temporal Reading'],
  },
  {
    id: 'psionic',
    label: 'Psionic Adept',
    icon: '🧠',
    description: 'Rare individuals whose neural architecture has evolved beyond normal limits. Resistant to mind control and reality distortion.',
    emphasis: 'NEU · QNT',
    proficiencies: ['Neural Hacking', 'Psionic Defense', 'Consciousness Upload', 'Reality Anchoring'],
  },
  {
    id: 'street',
    label: 'Street Survivor',
    icon: '🏚️',
    description: 'Grew up in the collapsed urban sprawls of the 22nd century. Pure instinct, fast reflexes, and a talent for improvisation.',
    emphasis: 'KIN · SYN',
    proficiencies: ['Parkour', 'Black Market Trade', 'Improvised Tech', 'Urban Survival'],
  },
  {
    id: 'chrono',
    label: 'Chrono-Marine',
    icon: '⏱️',
    description: 'Veteran of temporal warfare campaigns. Has survived multiple timeline resets and carries echoes of erased futures.',
    emphasis: 'CHR · GRA',
    proficiencies: ['Timeline Anchoring', 'Paradox Avoidance', 'Temporal Weapons', 'Gravity Manipulation'],
  },
];

export interface SkinPreset { id: string; label: string; hex: string; }
export interface HairColorPreset { id: string; label: string; hex: string; }

export interface HairStyle {
  id: string;
  label: string;
  gltfPath: string;
  gender: Gender | 'both';
}

export interface OutfitPreset {
  id: string;
  label: string;
  gender: Gender;
  gltfPath: string;
  thumbnail?: string;
}

export const FACE_SHAPES = [
  { id: 'oval',    label: 'Oval' },
  { id: 'round',   label: 'Round' },
  { id: 'square',  label: 'Square' },
  { id: 'heart',   label: 'Heart' },
  { id: 'diamond', label: 'Diamond' },
];

export const SKIN_PRESETS: SkinPreset[] = [
  { id: 'light',       label: 'Fair',    hex: '#FDDBB4' },
  { id: 'medium_fair', label: 'Light',   hex: '#EFC97E' },
  { id: 'medium',      label: 'Medium',  hex: '#D4905A' },
  { id: 'tan',         label: 'Tan',     hex: '#C17A40' },
  { id: 'brown',       label: 'Brown',   hex: '#8B5E3C' },
  { id: 'dark',        label: 'Dark',    hex: '#4A2C1A' },
];

export const HAIR_COLOR_PRESETS: HairColorPreset[] = [
  { id: 'black',    label: 'Raven',    hex: '#1a1008' },
  { id: 'brown',    label: 'Chestnut', hex: '#5C3317' },
  { id: 'auburn',   label: 'Auburn',   hex: '#922B1E' },
  { id: 'blonde',   label: 'Blonde',   hex: '#D4A847' },
  { id: 'platinum', label: 'Platinum', hex: '#E8DACC' },
  { id: 'white',    label: 'Silver',   hex: '#C8C8C8' },
  { id: 'red',      label: 'Crimson',  hex: '#8B1A1A' },
  { id: 'blue',     label: 'Sapphire', hex: '#1A3A6B' },
  { id: 'teal',     label: 'Teal',     hex: '#1A5F5F' },
  { id: 'purple',   label: 'Violet',   hex: '#4B1A7A' },
];

export const EYE_COLOR_PRESETS = [
  { id: 'brown',  label: 'Brown',  hex: '#5C3D11' },
  { id: 'blue',   label: 'Blue',   hex: '#2E6EAA' },
  { id: 'green',  label: 'Green',  hex: '#2E7D32' },
  { id: 'hazel',  label: 'Hazel',  hex: '#8B6914' },
  { id: 'grey',   label: 'Grey',   hex: '#6B7C8B' },
  { id: 'amber',  label: 'Amber',  hex: '#B85C1A' },
  { id: 'violet', label: 'Violet', hex: '#6B3A8B' },
  { id: 'red',    label: 'Red',    hex: '#8B1A1A' },
];

export const HAIR_STYLES: HairStyle[] = [
  { id: 'none',              label: 'Bald',    gltfPath: '',                                           gender: 'both' },
  { id: 'Hair_Buzzed',       label: 'Buzzed',  gltfPath: '/models/hairstyles/Hair_Buzzed.gltf',       gender: 'both' },
  { id: 'Hair_SimpleParted', label: 'Parted',  gltfPath: '/models/hairstyles/Hair_SimpleParted.gltf', gender: 'both' },
  { id: 'Hair_Buns',         label: 'Buns',    gltfPath: '/models/hairstyles/Hair_Buns.gltf',         gender: 'both' },
  { id: 'Hair_Long',         label: 'Long',    gltfPath: '/models/hairstyles/Hair_Long.gltf',         gender: 'both' },
  { id: 'Hair_BuzzedFemale', label: 'Short',   gltfPath: '/models/hairstyles/Hair_BuzzedFemale.gltf', gender: 'both' },
  { id: 'Hair_Beard',        label: 'Beard',   gltfPath: '/models/hairstyles/Hair_Beard.gltf',        gender: 'both' },
];

export const FEMALE_OUTFITS: OutfitPreset[] = [
  { id: 'Adventurer', label: 'Adventurer', gender: 'female', gltfPath: '/models/characters/female/Adventurer.gltf' },
  { id: 'Casual',     label: 'Survivor',   gender: 'female', gltfPath: '/models/characters/female/Casual.gltf' },
  { id: 'Formal',     label: 'Formal',     gender: 'female', gltfPath: '/models/characters/female/Formal.gltf' },
  { id: 'Medieval',   label: 'Medieval',   gender: 'female', gltfPath: '/models/characters/female/Medieval.gltf' },
  { id: 'Punk',       label: 'Punk',       gender: 'female', gltfPath: '/models/characters/female/Punk.gltf' },
  { id: 'SciFi',      label: 'Sci-Fi',     gender: 'female', gltfPath: '/models/characters/female/SciFi.gltf' },
  { id: 'Soldier',    label: 'Soldier',    gender: 'female', gltfPath: '/models/characters/female/Soldier.gltf' },
  { id: 'Suit',       label: 'Elite',      gender: 'female', gltfPath: '/models/characters/female/Suit.gltf' },
  { id: 'Witch',      label: 'Witch',      gender: 'female', gltfPath: '/models/characters/female/Witch.gltf' },
  { id: 'Worker',     label: 'Engineer',   gender: 'female', gltfPath: '/models/characters/female/Worker.gltf' },
];

export const MALE_OUTFITS: OutfitPreset[] = [
  { id: 'Adventurer',    label: 'Adventurer', gender: 'male', gltfPath: '/models/characters/male/Adventurer.gltf' },
  { id: 'Beach',         label: 'Scout',      gender: 'male', gltfPath: '/models/characters/male/Beach.gltf' },
  { id: 'Casual_2',      label: 'Survivor',   gender: 'male', gltfPath: '/models/characters/male/Casual_2.gltf' },
  { id: 'Casual_Hoodie', label: 'Scavenger',  gender: 'male', gltfPath: '/models/characters/male/Casual_Hoodie.gltf' },
  { id: 'Farmer',        label: 'Settler',    gender: 'male', gltfPath: '/models/characters/male/Farmer.gltf' },
  { id: 'King',          label: 'Warlord',    gender: 'male', gltfPath: '/models/characters/male/King.gltf' },
  { id: 'Punk',          label: 'Raider',     gender: 'male', gltfPath: '/models/characters/male/Punk.gltf' },
  { id: 'Spacesuit',     label: 'Vanguard',   gender: 'male', gltfPath: '/models/characters/male/Spacesuit.gltf' },
  { id: 'Suit',          label: 'Commander',  gender: 'male', gltfPath: '/models/characters/male/Suit.gltf' },
  { id: 'Swat',          label: 'Enforcer',   gender: 'male', gltfPath: '/models/characters/male/Swat.gltf' },
  { id: 'Worker',        label: 'Builder',    gender: 'male', gltfPath: '/models/characters/male/Worker.gltf' },
];

export const STARTING_MODEL: Record<Gender, string> = {
  female: '/models/characters/female/Casual.gltf',
  male:   '/models/characters/male/Casual_2.gltf',
};

export const DEFAULT_STATS: GrudgeStats = {
  bio: STAT_DEFAULT,
  neu: STAT_DEFAULT,
  kin: STAT_DEFAULT,
  qnt: STAT_DEFAULT,
  syn: STAT_DEFAULT,
  chr: STAT_DEFAULT,
  ent: STAT_DEFAULT,
  gra: STAT_DEFAULT,
};

export interface CharacterConfig {
  name: string;
  gender: Gender;
  hairStyleId: string;
  skinColor: string;
  hairColor: string;
  eyeColor: string;
  heightCm: number;
  build: number;
  faceShape: string;
  stats: GrudgeStats;
  backgroundId: string;
}

export const DEFAULT_CHARACTER_CONFIG: CharacterConfig = {
  name: 'Survivor',
  gender: 'female',
  hairStyleId: 'Hair_Long',
  skinColor: '#D4905A',
  hairColor: '#5C3317',
  eyeColor: '#2E6EAA',
  heightCm: 168,
  build: 40,
  faceShape: 'oval',
  stats: { ...DEFAULT_STATS },
  backgroundId: 'street',
};
