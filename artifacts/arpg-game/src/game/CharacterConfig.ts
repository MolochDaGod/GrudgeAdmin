export type Gender = 'male' | 'female';

export interface SkinPreset {
  id: string;
  label: string;
  hex: string;
}

export interface HairColorPreset {
  id: string;
  label: string;
  hex: string;
}

export interface OutfitPreset {
  id: string;
  label: string;
  gender: Gender;
  gltfPath: string;
  thumbnail?: string;
}

export interface HairStyle {
  id: string;
  label: string;
  gltfPath: string;
  gender: Gender | 'both';
}

export interface CharacterConfig {
  name: string;
  gender: Gender;
  outfitId: string;
  hairStyleId: string;
  skinColor: string;
  hairColor: string;
  eyeColor: string;
  outfitTint?: string;
}

export const SKIN_PRESETS: SkinPreset[] = [
  { id: 'light',       label: 'Fair',       hex: '#FDDBB4' },
  { id: 'medium_fair', label: 'Light',      hex: '#EFC97E' },
  { id: 'medium',      label: 'Medium',     hex: '#D4905A' },
  { id: 'tan',         label: 'Tan',        hex: '#C17A40' },
  { id: 'brown',       label: 'Brown',      hex: '#8B5E3C' },
  { id: 'dark',        label: 'Dark',       hex: '#4A2C1A' },
];

export const HAIR_COLOR_PRESETS: HairColorPreset[] = [
  { id: 'black',    label: 'Raven',     hex: '#1a1008' },
  { id: 'brown',    label: 'Chestnut',  hex: '#5C3317' },
  { id: 'auburn',   label: 'Auburn',    hex: '#922B1E' },
  { id: 'blonde',   label: 'Blonde',    hex: '#D4A847' },
  { id: 'platinum', label: 'Platinum',  hex: '#E8DACC' },
  { id: 'white',    label: 'Silver',    hex: '#C8C8C8' },
  { id: 'red',      label: 'Crimson',   hex: '#8B1A1A' },
  { id: 'blue',     label: 'Sapphire',  hex: '#1A3A6B' },
  { id: 'teal',     label: 'Teal',      hex: '#1A5F5F' },
  { id: 'purple',   label: 'Violet',    hex: '#4B1A7A' },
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
  { id: 'Adventurer',    label: 'Adventurer',  gender: 'male', gltfPath: '/models/characters/male/Adventurer.gltf' },
  { id: 'Beach',         label: 'Scout',       gender: 'male', gltfPath: '/models/characters/male/Beach.gltf' },
  { id: 'Casual_2',      label: 'Survivor',    gender: 'male', gltfPath: '/models/characters/male/Casual_2.gltf' },
  { id: 'Casual_Hoodie', label: 'Scavenger',   gender: 'male', gltfPath: '/models/characters/male/Casual_Hoodie.gltf' },
  { id: 'Farmer',        label: 'Settler',     gender: 'male', gltfPath: '/models/characters/male/Farmer.gltf' },
  { id: 'King',          label: 'Warlord',     gender: 'male', gltfPath: '/models/characters/male/King.gltf' },
  { id: 'Punk',          label: 'Raider',      gender: 'male', gltfPath: '/models/characters/male/Punk.gltf' },
  { id: 'Spacesuit',     label: 'Vanguard',    gender: 'male', gltfPath: '/models/characters/male/Spacesuit.gltf' },
  { id: 'Suit',          label: 'Commander',   gender: 'male', gltfPath: '/models/characters/male/Suit.gltf' },
  { id: 'Swat',          label: 'Enforcer',    gender: 'male', gltfPath: '/models/characters/male/Swat.gltf' },
  { id: 'Worker',        label: 'Builder',     gender: 'male', gltfPath: '/models/characters/male/Worker.gltf' },
];

export const HAIR_STYLES: HairStyle[] = [
  { id: 'none',          label: 'Bald',         gltfPath: '',                                           gender: 'both' },
  { id: 'Hair_Buzzed',   label: 'Buzzed',        gltfPath: '/models/hairstyles/Hair_Buzzed.gltf',       gender: 'both' },
  { id: 'Hair_SimpleParted', label: 'Parted',    gltfPath: '/models/hairstyles/Hair_SimpleParted.gltf', gender: 'both' },
  { id: 'Hair_Buns',     label: 'Buns',          gltfPath: '/models/hairstyles/Hair_Buns.gltf',         gender: 'both' },
  { id: 'Hair_Long',     label: 'Long',          gltfPath: '/models/hairstyles/Hair_Long.gltf',         gender: 'both' },
  { id: 'Hair_BuzzedFemale', label: 'Short',     gltfPath: '/models/hairstyles/Hair_BuzzedFemale.gltf', gender: 'female' },
  { id: 'Hair_Beard',    label: 'Beard',         gltfPath: '/models/hairstyles/Hair_Beard.gltf',        gender: 'male' },
];

export const DEFAULT_CHARACTER_CONFIG: CharacterConfig = {
  name: 'Survivor',
  gender: 'female',
  outfitId: 'Adventurer',
  hairStyleId: 'Hair_Long',
  skinColor: '#D4905A',
  hairColor: '#5C3317',
  eyeColor: '#2E6EAA',
};
