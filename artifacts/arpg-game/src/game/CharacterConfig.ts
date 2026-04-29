export type Gender = 'male' | 'female';
export type BodyProportionType = 'superhero' | 'regular';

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

export const STARTING_BUDGET = 20;
export const STAT_MIN = 0;
export const STAT_MAX = 6;
export const STAT_DEFAULT = 0;

export const STAT_COST: number[] = [0, 1, 2, 4, 8, 16, 32];

export function costToReach(level: number): number {
  let total = 0;
  for (let i = 1; i <= level; i++) total += STAT_COST[i];
  return total;
}

export function costForNext(currentLevel: number): number {
  if (currentLevel >= STAT_MAX) return Infinity;
  return STAT_COST[currentLevel + 1];
}

export function computeSpentPoints(stats: GrudgeStats): number {
  return (Object.keys(stats) as (keyof GrudgeStats)[]).reduce(
    (sum, k) => sum + costToReach(stats[k]),
    0,
  );
}

export interface MilestonePerk {
  perkName: string;
  perkDesc: string;
  icon: string;
}

export const STAT_MILESTONE_PERKS: Record<keyof GrudgeStats, MilestonePerk[]> = {
  bio: [
    { perkName: 'Iron Constitution',     perkDesc: '+5 Max HP. Minor bleed resistance.',                                        icon: '🩸' },
    { perkName: 'Cellular Regen',        perkDesc: '+10 Max HP. Toxin Resist I. Natural regen 0.5 HP/s.',                       icon: '🔄' },
    { perkName: 'Augment Compatibility', perkDesc: '+20 Max HP. Implant Slot unlocked. Toxin Resist II.',                        icon: '🔩' },
    { perkName: 'Nanoflesh Matrix',      perkDesc: '+35 Max HP. Rapid Heal I. Disease Immunity.',                                icon: '🧬' },
    { perkName: 'Apex Physiology',       perkDesc: '+55 Max HP. Rapid Heal II. Combat Regen.',                                   icon: '💪' },
    { perkName: 'Undying Protocol',      perkDesc: '+80 Max HP. Death Defiance: survive one lethal blow once per mission.',      icon: '☠️' },
  ],
  neu: [
    { perkName: 'Signal Clarity',        perkDesc: '+5 Sanity. Psionic Shielding I.',                                           icon: '📡' },
    { perkName: 'Neural Firewall',       perkDesc: 'Hack Resist I. AI Co-Processor Tier I unlocked.',                           icon: '🧱' },
    { perkName: 'Deep Focus',            perkDesc: 'Psionic Shielding II. Neural Overclock (temp INT +20%).',                   icon: '🎯' },
    { perkName: 'Synaptic Overdrive',    perkDesc: 'Hack Resist II. AI Co-Proc Tier II. Mind Link with allies.',                icon: '⚡' },
    { perkName: 'Transcendent Logic',    perkDesc: 'Psionic Mastery. Reality Anchor. Neural Dominance.',                        icon: '🌐' },
    { perkName: 'Enlightened Arch.',     perkDesc: 'Full Psionic Immunity. Quantum Cognition. AI Symbiosis.',                   icon: '🧠' },
  ],
  kin: [
    { perkName: 'Fleet Footed',          perkDesc: '+5% movement speed. Minor fall damage resist.',                             icon: '🏃' },
    { perkName: 'Combat Cadence',        perkDesc: '+10% melee damage. Stamina Regen +0.5/s.',                                  icon: '⚔️' },
    { perkName: 'Zero-G Trained',        perkDesc: '+15% movement. Zero-G combat unlock. Dodge window +20ms.',                  icon: '🚀' },
    { perkName: 'Kinetic Amplifier',     perkDesc: '+25% melee damage. Momentum Strikes (combo chain bonus).',                  icon: '💥' },
    { perkName: 'Apex Predator',         perkDesc: 'Sprint never drains stamina. Aerial assault unlocked.',                     icon: '🐆' },
    { perkName: 'Unstoppable Force',     perkDesc: 'Immune to knockback. Ground slam ability. +40% melee damage total.',        icon: '🌪️' },
  ],
  qnt: [
    { perkName: 'Tech Intuition',        perkDesc: 'Quantum devices recognized on scan. +5 tech comprehension.',                icon: '🔭' },
    { perkName: 'Probability Sense',     perkDesc: 'Hazard pre-detection. +1 quantum device slot.',                             icon: '🎲' },
    { perkName: 'Field Theorist',        perkDesc: 'Quantum shield modulator. +2 device slots. Exotic material crafting.',      icon: '🧪' },
    { perkName: 'Phase Manipulator',     perkDesc: 'Phase-step dodge (short blink). Quantum grenade fabrication.',              icon: '🌀' },
    { perkName: 'Reality Weaver',        perkDesc: 'Probability bubble (slow projectiles near you). +3 device slots.',          icon: '🕸️' },
    { perkName: 'Quantum Sovereign',     perkDesc: 'Temporal suspension (stop time for 2s, 1×/mission). Max device slots.',     icon: '⏳' },
  ],
  syn: [
    { perkName: 'Network Aware',         perkDesc: 'Nearby devices show on minimap. +1 drone slot.',                            icon: '📶' },
    { perkName: 'Ghost Protocol',        perkDesc: 'Hack speed +30%. Basic AI negotiation unlocked.',                           icon: '👻' },
    { perkName: 'Swarm Link',            perkDesc: '+2 drone slots. Swarm intel (area scan). Firewall bypass I.',               icon: '🤖' },
    { perkName: 'Neural Mesh',           perkDesc: 'Passive drone repair. AI faction trust +20. Firewall bypass II.',           icon: '🕹️' },
    { perkName: 'Hive Mind Conduit',     perkDesc: 'Direct AI faction diplomacy. Drones inherit combat skills.',                icon: '🧿' },
    { perkName: 'Synthetic Ascension',   perkDesc: 'Become machine-recognized ally. Full drone autonomous control.',            icon: '💎' },
  ],
  chr: [
    { perkName: 'Temporal Grounding',    perkDesc: 'Anomaly resistance +10%. Chronal sickness immunity.',                       icon: '⏱️' },
    { perkName: 'Echo Perception',       perkDesc: 'See 2s into future (danger sense). Causality shield I.',                    icon: '👁️' },
    { perkName: 'Phase Anchor',          perkDesc: 'Cannot be displaced by temporal events. Rewind I (undo last action).',      icon: '⚓' },
    { perkName: 'Paradox Engine',        perkDesc: 'Duplicate self for 5s. Causality shield II. Chrono gear unlock.',           icon: '🔮' },
    { perkName: 'Timeline Bender',       perkDesc: 'Rewind II (15s window). Temporal stasis projectile.',                       icon: '🌊' },
    { perkName: 'Eternal Observer',      perkDesc: 'Outside timeline during death (1×/mission). Perfect chronal immunity.',     icon: '♾️' },
  ],
  ent: [
    { perkName: 'Hardy Materials',       perkDesc: 'Equipment durability +20%. Salvage yield +10%.',                            icon: '🪨' },
    { perkName: 'Decay Shield',          perkDesc: 'Resource spoilage –30%. Corrosion resist I.',                               icon: '🛡️' },
    { perkName: 'Reclamation Expert',    perkDesc: 'Craft from degraded materials. Gear repair costs –25%.',                    icon: '♻️' },
    { perkName: 'Entropy Sink',          perkDesc: 'Absorb environmental decay as energy. Gear never breaks below 10%.',        icon: '🌀' },
    { perkName: 'Void Preservation',     perkDesc: 'Slow entropy field (debuffs enemies in range). Full corrosion immunity.',   icon: '🫙' },
    { perkName: 'Eternal Engine',        perkDesc: 'Gear is indestructible. Entropy absorption heals 1 HP/s passively.',        icon: '⚙️' },
  ],
  gra: [
    { perkName: 'Light Footed',          perkDesc: 'Fall damage –25%. Minor zero-G stability.',                                 icon: '🪶' },
    { perkName: 'Grav Adapted',          perkDesc: 'Fall damage –50%. Zero-G navigation unlock. +5% spatial awareness.',       icon: '🌙' },
    { perkName: 'Force Sense',           perkDesc: 'Detect gravitational anomalies. Grav-pulse push (short range).',            icon: '🎯' },
    { perkName: 'Orbital Mastery',       perkDesc: 'Full zero-G combat. Grav anchor (pin enemies). Wall-running.',             icon: '🛸' },
    { perkName: 'Graviton Weave',        perkDesc: 'Personal gravity manipulation. Launch enemies skyward.',                    icon: '🌌' },
    { perkName: 'Event Horizon Body',    perkDesc: 'Micro singularity ability. Total fall immunity. Gravity reversal field.',   icon: '🕳️' },
  ],
};

export interface Badge {
  statKey: keyof GrudgeStats;
  milestone: number;
  perkName: string;
  perkDesc: string;
  icon: string;
}

export function getBadgesEarned(stats: GrudgeStats): Badge[] {
  const earned: Badge[] = [];
  for (const key of Object.keys(stats) as (keyof GrudgeStats)[]) {
    const val = stats[key];
    for (let m = 1; m <= val; m++) {
      const perk = STAT_MILESTONE_PERKS[key][m - 1];
      earned.push({ statKey: key, milestone: m, ...perk });
    }
  }
  return earned;
}

export function getBadgesPreview(stats: GrudgeStats): Badge[] {
  const preview: Badge[] = [];
  for (const key of Object.keys(stats) as (keyof GrudgeStats)[]) {
    const val = stats[key];
    const next = val + 1;
    if (next <= STAT_MAX) {
      const perk = STAT_MILESTONE_PERKS[key][next - 1];
      preview.push({ statKey: key, milestone: next, ...perk });
    }
  }
  return preview;
}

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

export interface BodyTypeConfig {
  id: BodyProportionType;
  gender: Gender;
  label: string;
  icon: string;
  scaleX: number;
  scaleY: number;
  gltfPath: string;
}

export const BODY_TYPES: BodyTypeConfig[] = [
  { id: 'superhero', gender: 'male',   label: 'Superhero M', icon: '🦸‍♂️', scaleX: 1.15, scaleY: 1.08, gltfPath: '/models/base/Superhero_Male_FullBody.gltf' },
  { id: 'superhero', gender: 'female', label: 'Superhero F', icon: '🦸‍♀️', scaleX: 1.12, scaleY: 1.06, gltfPath: '/models/base/Superhero_Female_FullBody.gltf' },
  { id: 'regular',   gender: 'male',   label: 'Regular M',   icon: '🧍‍♂️', scaleX: 1.00, scaleY: 1.00, gltfPath: '/models/characters/male/Casual_2.gltf' },
  { id: 'regular',   gender: 'female', label: 'Regular F',   icon: '🧍‍♀️', scaleX: 0.97, scaleY: 1.00, gltfPath: '/models/characters/female/Casual.gltf' },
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
  icon: string;
}

export interface OutfitPreset {
  id: string;
  label: string;
  icon: string;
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
  { id: 'none',              label: 'Bald',        gltfPath: '',                                                    gender: 'both',   icon: '🧑' },
  { id: 'Hair_Buzzed',       label: 'Buzzed',      gltfPath: '/models/hairstyles/Hair_Buzzed.gltf',                 gender: 'both',   icon: '✂️' },
  { id: 'Hair_SimpleParted', label: 'Parted',      gltfPath: '/models/hairstyles/Hair_SimpleParted.gltf',           gender: 'both',   icon: '💇' },
  { id: 'Hair_Buns',         label: 'Buns',        gltfPath: '/models/hairstyles/Hair_Buns.gltf',                   gender: 'both',   icon: '🎀' },
  { id: 'Hair_Long',         label: 'Long',        gltfPath: '/models/hairstyles/Hair_Long.gltf',                   gender: 'both',   icon: '💁' },
  { id: 'Hair_BuzzedFemale', label: 'Short Crop',  gltfPath: '/models/hairstyles/Hair_BuzzedFemale.gltf',           gender: 'both',   icon: '💆' },
  { id: 'Hair_Beard',        label: 'Beard',       gltfPath: '/models/hairstyles/Hair_Beard.gltf',                  gender: 'both',   icon: '🧔' },
  { id: 'Hair_Mohawk',       label: 'Mohawk',      gltfPath: '/models/hairstyles/Hair_Buzzed.gltf',                 gender: 'both',   icon: '⚡' },
  { id: 'Hair_Undercut',     label: 'Undercut',    gltfPath: '/models/hairstyles/Hair_SimpleParted.gltf',           gender: 'both',   icon: '🪄' },
  { id: 'Hair_Ponytail',     label: 'Ponytail',    gltfPath: '/models/hairstyles/Hair_Long.gltf',                   gender: 'both',   icon: '🐎' },
  { id: 'Hair_Topknot',      label: 'Top Knot',    gltfPath: '/models/hairstyles/Hair_Buns.gltf',                   gender: 'both',   icon: '🔮' },
  { id: 'Hair_Dreadlocks',   label: 'Dreads',      gltfPath: '/models/hairstyles/Hair_Long.gltf',                   gender: 'both',   icon: '🌿' },
  { id: 'Hair_Cornrows',     label: 'Cornrows',    gltfPath: '/models/hairstyles/Hair_SimpleParted.gltf',           gender: 'both',   icon: '〰️' },
  { id: 'Hair_FauxHawk',     label: 'Faux Hawk',   gltfPath: '/models/hairstyles/Hair_Buzzed.gltf',                 gender: 'both',   icon: '🦅' },
  { id: 'Hair_CurlyAfro',    label: 'Afro',        gltfPath: '/models/hairstyles/Hair_Buns.gltf',                   gender: 'both',   icon: '☁️' },
  { id: 'Hair_Pixie',        label: 'Pixie',       gltfPath: '/models/hairstyles/Hair_BuzzedFemale.gltf',           gender: 'female', icon: '🌸' },
  { id: 'Hair_BobCut',       label: 'Bob Cut',     gltfPath: '/models/hairstyles/Hair_BuzzedFemale.gltf',           gender: 'female', icon: '💎' },
  { id: 'Hair_Braids',       label: 'Braids',      gltfPath: '/models/hairstyles/Hair_Long.gltf',                   gender: 'female', icon: '💫' },
  { id: 'Hair_Slick',        label: 'Slick Back',  gltfPath: '/models/hairstyles/Hair_SimpleParted.gltf',           gender: 'male',   icon: '🕶️' },
  { id: 'Hair_Military',     label: 'Military',    gltfPath: '/models/hairstyles/Hair_Buzzed.gltf',                 gender: 'male',   icon: '🪖' },
];

export const FEMALE_OUTFITS: OutfitPreset[] = [
  { id: 'Adventurer', label: 'Adventurer', icon: '⚔️',  gender: 'female', gltfPath: '/models/characters/female/Adventurer.gltf' },
  { id: 'Casual',     label: 'Survivor',   icon: '🧥',  gender: 'female', gltfPath: '/models/characters/female/Casual.gltf' },
  { id: 'Formal',     label: 'Formal',     icon: '👗',  gender: 'female', gltfPath: '/models/characters/female/Formal.gltf' },
  { id: 'Medieval',   label: 'Medieval',   icon: '🏰',  gender: 'female', gltfPath: '/models/characters/female/Medieval.gltf' },
  { id: 'Punk',       label: 'Punk',       icon: '⚡',  gender: 'female', gltfPath: '/models/characters/female/Punk.gltf' },
  { id: 'SciFi',      label: 'Sci-Fi',     icon: '🚀',  gender: 'female', gltfPath: '/models/characters/female/SciFi.gltf' },
  { id: 'Soldier',    label: 'Soldier',    icon: '🪖',  gender: 'female', gltfPath: '/models/characters/female/Soldier.gltf' },
  { id: 'Suit',       label: 'Elite',      icon: '💼',  gender: 'female', gltfPath: '/models/characters/female/Suit.gltf' },
  { id: 'Witch',      label: 'Witch',      icon: '🔮',  gender: 'female', gltfPath: '/models/characters/female/Witch.gltf' },
  { id: 'Worker',     label: 'Engineer',   icon: '🔧',  gender: 'female', gltfPath: '/models/characters/female/Worker.gltf' },
];

export const MALE_OUTFITS: OutfitPreset[] = [
  { id: 'Adventurer',    label: 'Adventurer', icon: '⚔️',  gender: 'male', gltfPath: '/models/characters/male/Adventurer.gltf' },
  { id: 'Beach',         label: 'Scout',      icon: '🏖️', gender: 'male', gltfPath: '/models/characters/male/Beach.gltf' },
  { id: 'Casual_2',      label: 'Survivor',   icon: '🧥',  gender: 'male', gltfPath: '/models/characters/male/Casual_2.gltf' },
  { id: 'Casual_Hoodie', label: 'Scavenger',  icon: '🪝',  gender: 'male', gltfPath: '/models/characters/male/Casual_Hoodie.gltf' },
  { id: 'Farmer',        label: 'Settler',    icon: '🌾',  gender: 'male', gltfPath: '/models/characters/male/Farmer.gltf' },
  { id: 'King',          label: 'Warlord',    icon: '👑',  gender: 'male', gltfPath: '/models/characters/male/King.gltf' },
  { id: 'Punk',          label: 'Raider',     icon: '💀',  gender: 'male', gltfPath: '/models/characters/male/Punk.gltf' },
  { id: 'Spacesuit',     label: 'Vanguard',   icon: '🚀',  gender: 'male', gltfPath: '/models/characters/male/Spacesuit.gltf' },
  { id: 'Suit',          label: 'Commander',  icon: '🕴️', gender: 'male', gltfPath: '/models/characters/male/Suit.gltf' },
  { id: 'Swat',          label: 'Enforcer',   icon: '🛡️', gender: 'male', gltfPath: '/models/characters/male/Swat.gltf' },
  { id: 'Worker',        label: 'Builder',    icon: '🔧',  gender: 'male', gltfPath: '/models/characters/male/Worker.gltf' },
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
  bodyProportion: BodyProportionType;
  outfitId: string;
  hairStyleId: string;
  skinColor: string;
  hairColor: string;
  eyeColor: string;
  heightCm: number;
  build: number;
  faceShape: string;
  stats: GrudgeStats;
  backgroundId: string;
  /** Pick-1-of-3 selections from the level-up choice tree. Optional for backward compatibility. */
  perkChoices?: PerkChoices;
}

/**
 * Player selections from the tier-4 (active) and tier-5 (passive) choice rows.
 * Tier-6 upgrades are implicit: when stat >= 6, the chosen tier-4 active is upgraded.
 * Maps stat key → chosen perk id.
 */
export interface PerkChoices {
  /** Tier-4 active skill id chosen for each stat that has reached level 4. */
  tier4: { [K in keyof GrudgeStats]?: string };
  /** Tier-5 passive perk id chosen for each stat that has reached level 5. */
  tier5: { [K in keyof GrudgeStats]?: string };
}

export const DEFAULT_PERK_CHOICES: PerkChoices = {
  tier4: {},
  tier5: {},
};

export const DEFAULT_CHARACTER_CONFIG: CharacterConfig = {
  name: 'Survivor',
  gender: 'female',
  bodyProportion: 'regular',
  outfitId: 'none',
  hairStyleId: 'Hair_Long',
  skinColor: '#D4905A',
  hairColor: '#5C3317',
  eyeColor: '#2E6EAA',
  heightCm: 168,
  build: 40,
  faceShape: 'oval',
  stats: { ...DEFAULT_STATS },
  backgroundId: 'street',
  perkChoices: { tier4: {}, tier5: {} },
};
